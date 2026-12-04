-- LGPD (2ª etapa): trilha de auditoria do prontuário, agendamento cancelado/arquivado em vez
-- de apagado e registro no servidor da ciência do aviso de privacidade.

-- 1. Ciência do aviso de privacidade no agendamento do site --------------------------------
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS privacy_notice_version text,
  ADD COLUMN IF NOT EXISTS privacy_notice_ack_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid;

-- 2. Agendamento: o painel não apaga mais; "remover" cancela e arquiva ----------------------
REVOKE DELETE ON public.appointments FROM authenticated;
DROP POLICY IF EXISTS hide_archived ON public.appointments;
CREATE POLICY hide_archived ON public.appointments AS RESTRICTIVE FOR SELECT TO authenticated
  USING (archived_at IS NULL);

CREATE OR REPLACE FUNCTION public.clinical_archive(p_kind text, p_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF p_kind = 'patient' THEN
    UPDATE public.patients SET archived_at = now(), archived_by = auth.uid()
      WHERE id = p_id AND archived_at IS NULL;
  ELSIF p_kind = 'record' THEN
    UPDATE public.clinical_records SET archived_at = now(), archived_by = auth.uid()
      WHERE id = p_id AND archived_at IS NULL;
  ELSIF p_kind = 'procedure' THEN
    UPDATE public.odontogram_procedures SET archived_at = now(), archived_by = auth.uid()
      WHERE id = p_id AND archived_at IS NULL;
  ELSIF p_kind = 'appointment' THEN
    -- Cancelado libera o horário e sai dos lembretes; arquivado some da agenda e dos índices.
    UPDATE public.appointments
      SET status = 'cancelled', archived_at = now(), archived_by = auth.uid(),
          cancellation_reason = coalesce(cancellation_reason, 'Removido da agenda pelo consultório')
      WHERE id = p_id AND archived_at IS NULL;
  ELSE
    RAISE EXCEPTION 'Tipo inválido: %', p_kind USING ERRCODE = '22023';
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro não encontrado ou já arquivado' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- 3. Trilha de auditoria do prontuário ------------------------------------------------------
-- Só metadados (quem, quando, o quê, qual registro). Nenhum conteúdo clínico é copiado.
CREATE TABLE IF NOT EXISTS public.clinical_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid,                -- null = rotina do sistema (service_role)
  action text NOT NULL CHECK (action IN ('view', 'export', 'insert', 'update', 'archive', 'restore', 'delete')),
  table_name text NOT NULL,
  record_id uuid,
  patient_id uuid,
  detail text CHECK (detail IS NULL OR length(detail) <= 80)
);
CREATE INDEX IF NOT EXISTS clinical_audit_log_patient_idx ON public.clinical_audit_log (patient_id, at DESC);

ALTER TABLE public.clinical_audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_admin_read ON public.clinical_audit_log;
CREATE POLICY audit_admin_read ON public.clinical_audit_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));
-- Ninguém escreve direto: só os gatilhos e a RPC abaixo (SECURITY DEFINER).
REVOKE ALL ON public.clinical_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.clinical_audit_log TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.clinical_audit_log FROM service_role;

CREATE OR REPLACE FUNCTION public.clinical_audit_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A trilha de auditoria não pode ser alterada' USING ERRCODE = '42501';
END;
$$;
DROP TRIGGER IF EXISTS trg_clinical_audit_immutable ON public.clinical_audit_log;
CREATE TRIGGER trg_clinical_audit_immutable
  BEFORE UPDATE OR DELETE ON public.clinical_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.clinical_audit_immutable();

CREATE OR REPLACE FUNCTION public.clinical_audit_row()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r record := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  v_action text := lower(TG_OP);
  v_patient uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN
      v_action := 'archive';
    ELSIF OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN
      v_action := 'restore';
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'patients' THEN
    v_patient := r.id;
  ELSIF TG_TABLE_NAME = 'odontogram_procedures' THEN
    SELECT o.patient_id INTO v_patient FROM public.odontograms o WHERE o.id = r.odontogram_id;
  ELSE
    v_patient := r.patient_id;
  END IF;
  INSERT INTO public.clinical_audit_log(actor, action, table_name, record_id, patient_id)
    VALUES (auth.uid(), v_action, TG_TABLE_NAME, r.id, v_patient);
  RETURN NULL;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['patients', 'clinical_records', 'odontogram_procedures'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_clinical_audit ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_clinical_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.clinical_audit_row()', t);
  END LOOP;
END;
$$;

-- Abertura e exportação de prontuário (o banco não vê leituras; o painel informa).
CREATE OR REPLACE FUNCTION public.clinical_log_access(
  p_action text, p_patient_id uuid, p_detail text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF p_action NOT IN ('view', 'export') THEN
    RAISE EXCEPTION 'Ação inválida: %', p_action USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.clinical_audit_log(actor, action, table_name, patient_id, detail)
    VALUES (auth.uid(), p_action, CASE WHEN p_patient_id IS NULL THEN 'appointments' ELSE 'patients' END,
            p_patient_id, left(p_detail, 80));
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_log_access(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_log_access(text, uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.clinical_audit_row() FROM PUBLIC, anon, authenticated;
