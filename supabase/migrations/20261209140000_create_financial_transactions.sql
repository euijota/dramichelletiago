-- Tabela estruturada para gestão financeira do consultório (entradas, despesas, caixa real e recebíveis).
-- Valores armazenados em centavos (INTEGER > 0).
-- Imutabilidade alinhada à produção: sem DELETE físico para authenticated; cancelamento apenas lógico via status = 'cancelled'.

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

CREATE INDEX IF NOT EXISTS idx_financial_transactions_clinical_record_id
  ON public.financial_transactions (clinical_record_id)
  WHERE clinical_record_id IS NOT NULL;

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
