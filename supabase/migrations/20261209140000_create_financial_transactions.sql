-- Tabela estruturada para gestão financeira do consultório (entradas, despesas, caixa real e recebíveis).
-- Valores armazenados em centavos (INTEGER > 0).
-- Imutabilidade alinhada à produção: sem DELETE físico para authenticated; cancelamento apenas lógico via status = 'cancelled'.
-- Inclui RPCs atômicas com idempotência (proteção contra queda de conexão / duplo clique),
-- sincronização no arquivamento e identificador fixo (.ics) resistente a remarcações em public.appointments.

-- O CLI aplica as instruções da migração dentro de uma transação.
-- Se houver concorrência, abortar em vez de bloquear a agenda.
SET LOCAL lock_timeout = '750ms';
SET LOCAL statement_timeout = '15s';

CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('income', 'expense')),
  category TEXT NOT NULL DEFAULT 'Consulta / Procedimento',
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('pix', 'cash', 'debit', 'credit', 'transfer', 'other')),
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending', 'cancelled')),
  occurred_on DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Belem')::date),
  paid_on DATE,
  paid_at TIMESTAMPTZ,
  cash_received_cents INTEGER CHECK (cash_received_cents IS NULL OR cash_received_cents >= 0),
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  clinical_record_id UUID REFERENCES public.clinical_records(id) ON DELETE SET NULL,
  idempotency_key TEXT,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT financial_transactions_paid_on_check CHECK (status <> 'paid' OR paid_on IS NOT NULL)
);

DO $$ BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_created_by_fkey
      FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_occurred_on
  ON public.financial_transactions (occurred_on DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_financial_transactions_paid_on
  ON public.financial_transactions (paid_on DESC)
  WHERE paid_on IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_patient_id
  ON public.financial_transactions (patient_id)
  WHERE patient_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_financial_transactions_clinical_record_unique
  ON public.financial_transactions (clinical_record_id)
  WHERE clinical_record_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_financial_transactions_idempotency_key
  ON public.financial_transactions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_status_type
  ON public.financial_transactions (status, transaction_type, occurred_on DESC);

ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clinical_staff_admin_only ON public.financial_transactions;
CREATE POLICY clinical_staff_admin_only
  ON public.financial_transactions
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

REVOKE ALL ON TABLE public.financial_transactions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.financial_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.financial_transactions TO service_role;

-- ==============================================================================
-- SINCRONIZAÇÃO AUTOMÁTICA AO ARQUIVAR REGISTRO CLÍNICO (MESMA TRANSAÇÃO)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.sync_archived_clinical_record_finance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN
    UPDATE public.financial_transactions
    SET
      status = 'cancelled',
      updated_at = now()
    WHERE clinical_record_id = NEW.id
      AND status <> 'cancelled';
  END IF;
  RETURN NEW;
END;
$$;

DO $$ BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'clinical_records'
      AND column_name = 'archived_at'
  ) THEN
    DROP TRIGGER IF EXISTS trg_sync_archived_clinical_record_finance ON public.clinical_records;
    CREATE TRIGGER trg_sync_archived_clinical_record_finance
      AFTER UPDATE OF archived_at ON public.clinical_records
      FOR EACH ROW
      EXECUTE FUNCTION public.sync_archived_clinical_record_finance();
  END IF;
END $$;

-- ==============================================================================
-- RPC ATÔMICA E IDEMPOTENTE: PAGAMENTO NO PRONTUÁRIO + CAIXA
-- ==============================================================================
DROP FUNCTION IF EXISTS public.clinical_record_patient_payment(
  uuid, text, text, text, integer, text, text, text, text
);

CREATE OR REPLACE FUNCTION public.clinical_record_patient_payment(
  p_patient_id uuid,
  p_title text,
  p_content text,
  p_description text,
  p_amount_cents integer,
  p_payment_method text,
  p_status text DEFAULT 'paid',
  p_category text DEFAULT 'Consulta / Procedimento',
  p_promote_stage text DEFAULT 'tratamento',
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date;
  v_is_paid boolean;
  v_idem_key text;
  v_record_id uuid;
  v_tx_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  v_idem_key := NULLIF(trim(p_idempotency_key), '');
  IF v_idem_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('pay:' || v_idem_key));

    SELECT id, clinical_record_id
    INTO v_tx_id, v_record_id
    FROM public.financial_transactions
    WHERE idempotency_key = v_idem_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'clinical_record_id', v_record_id,
        'transaction_id', v_tx_id,
        'idempotent', true
      );
    END IF;
  END IF;

  v_today := (now() AT TIME ZONE 'America/Belem')::date;
  v_is_paid := (p_status = 'paid');

  INSERT INTO public.clinical_records (
    patient_id,
    record_type,
    record_date,
    title,
    content
  )
  VALUES (
    p_patient_id,
    'pagamento',
    now(),
    p_title,
    p_content
  )
  RETURNING id INTO v_record_id;

  INSERT INTO public.financial_transactions (
    transaction_type,
    category,
    description,
    amount_cents,
    payment_method,
    status,
    occurred_on,
    paid_on,
    paid_at,
    patient_id,
    clinical_record_id,
    idempotency_key
  )
  VALUES (
    'income',
    COALESCE(NULLIF(trim(p_category), ''), 'Consulta / Procedimento'),
    p_description,
    p_amount_cents,
    p_payment_method,
    p_status,
    v_today,
    CASE WHEN v_is_paid THEN v_today ELSE NULL END,
    CASE WHEN v_is_paid THEN now() ELSE NULL END,
    p_patient_id,
    v_record_id,
    v_idem_key
  )
  RETURNING id INTO v_tx_id;

  IF p_promote_stage IS NOT NULL THEN
    UPDATE public.patients
    SET funnel_stage = p_promote_stage
    WHERE id = p_patient_id
      AND COALESCE(funnel_stage, '') <> 'tratamento';
  END IF;

  RETURN jsonb_build_object(
    'clinical_record_id', v_record_id,
    'transaction_id', v_tx_id,
    'idempotent', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_record_patient_payment(
  uuid, text, text, text, integer, text, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_record_patient_payment(
  uuid, text, text, text, integer, text, text, text, text, text
) TO authenticated, service_role;

-- ==============================================================================
-- RPC ATÔMICA E IDEMPOTENTE: APROVAÇÃO DE ORÇAMENTO + PAGAMENTO + CAIXA
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.clinical_approve_budget_with_payment(
  p_budget_id uuid,
  p_patient_id uuid,
  p_updated_title text,
  p_updated_content text,
  p_payment_title text,
  p_payment_content text,
  p_description text,
  p_amount_cents integer,
  p_payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date;
  v_idem_key text;
  v_existing_title text;
  v_existing_content text;
  v_record_id uuid;
  v_tx_id uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  v_idem_key := 'budget-approve:' || p_budget_id::text;
  PERFORM pg_advisory_xact_lock(hashtext(v_idem_key));

  SELECT title, content
  INTO v_existing_title, v_existing_content
  FROM public.clinical_records
  WHERE id = p_budget_id
    AND patient_id = p_patient_id
    AND record_type = 'orcamento'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orçamento não encontrado.' USING ERRCODE = 'P0002';
  END IF;

  SELECT id, clinical_record_id
  INTO v_tx_id, v_record_id
  FROM public.financial_transactions
  WHERE idempotency_key = v_idem_key
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'budget_id', p_budget_id,
      'clinical_record_id', v_record_id,
      'transaction_id', v_tx_id,
      'idempotent', true
    );
  END IF;

  IF COALESCE(v_existing_title, '') ILIKE '%[Aprovado]%'
     OR COALESCE(v_existing_content, '') ILIKE '%Aprovado pelo Paciente%' THEN
    RETURN jsonb_build_object(
      'budget_id', p_budget_id,
      'clinical_record_id', NULL,
      'transaction_id', NULL,
      'idempotent', true
    );
  END IF;

  v_today := (now() AT TIME ZONE 'America/Belem')::date;

  UPDATE public.clinical_records
  SET
    title = p_updated_title,
    content = p_updated_content
  WHERE id = p_budget_id;

  INSERT INTO public.clinical_records (
    patient_id,
    record_type,
    record_date,
    title,
    content
  )
  VALUES (
    p_patient_id,
    'pagamento',
    now(),
    p_payment_title,
    p_payment_content
  )
  RETURNING id INTO v_record_id;

  IF p_amount_cents IS NOT NULL THEN
    INSERT INTO public.financial_transactions (
      transaction_type,
      category,
      description,
      amount_cents,
      payment_method,
      status,
      occurred_on,
      paid_on,
      paid_at,
      patient_id,
      clinical_record_id,
      idempotency_key
    )
    VALUES (
      'income',
      'Orçamento Aprovado',
      p_description,
      p_amount_cents,
      p_payment_method,
      'paid',
      v_today,
      v_today,
      now(),
      p_patient_id,
      v_record_id,
      v_idem_key
    )
    RETURNING id INTO v_tx_id;
  END IF;

  UPDATE public.patients
  SET funnel_stage = 'tratamento'
  WHERE id = p_patient_id
    AND COALESCE(funnel_stage, '') <> 'tratamento';

  RETURN jsonb_build_object(
    'budget_id', p_budget_id,
    'clinical_record_id', v_record_id,
    'transaction_id', v_tx_id,
    'idempotent', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_approve_budget_with_payment(
  uuid, uuid, text, text, text, text, text, integer, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_approve_budget_with_payment(
  uuid, uuid, text, text, text, text, text, integer, text
) TO authenticated, service_role;

-- ==============================================================================
-- IDENTIFICADOR FIXO DO AGENDAMENTO PARA CONVITES .ICS (RESISTENTE A REMARCAÇÃO)
-- ==============================================================================
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS calendar_uid UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS calendar_revision INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_calendar_uid
  ON public.appointments (calendar_uid);

CREATE OR REPLACE FUNCTION public.bump_appointment_calendar_revision()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.appointment_date IS DISTINCT FROM OLD.appointment_date
     OR NEW.appointment_time IS DISTINCT FROM OLD.appointment_time
     OR NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.calendar_revision := COALESCE(OLD.calendar_revision, 0) + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bump_appointment_calendar_revision ON public.appointments;
CREATE TRIGGER trg_bump_appointment_calendar_revision
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_appointment_calendar_revision();

CREATE OR REPLACE FUNCTION public.clinical_preview_appointment(
  p_token_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token record;
  v_apt record;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('code', 'invalid_link');
  END IF;

  SELECT appointment_id, allowed_actions, expires_at, revoked_at
  INTO v_token
  FROM public.appointment_link_tokens
  WHERE token_hash = p_token_hash;

  IF NOT FOUND OR v_token.revoked_at IS NOT NULL OR now() > v_token.expires_at THEN
    RETURN jsonb_build_object('code', 'invalid_link');
  END IF;

  SELECT status, appointment_date, appointment_time, patient_name, calendar_uid, calendar_revision
  INTO v_apt
  FROM public.appointments
  WHERE id = v_token.appointment_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('code', 'invalid_link');
  END IF;

  RETURN jsonb_build_object(
    'code', 'ok',
    'appointment', jsonb_build_object(
      'patient_name', v_apt.patient_name,
      'appointment_date', v_apt.appointment_date,
      'appointment_time', v_apt.appointment_time,
      'status', v_apt.status,
      'allowed_actions', v_token.allowed_actions,
      'calendar_uid', v_apt.calendar_uid,
      'calendar_revision', v_apt.calendar_revision
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_preview_appointment(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clinical_preview_appointment(text) TO service_role;
