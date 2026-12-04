-- Prontuário não é mais apagado pelo painel: "excluir" vira arquivar (Lei 13.787/2018,
-- guarda mínima de 20 anos). Linhas arquivadas somem das leituras do painel via RLS e
-- só voltam por RPC. O service_role (rotinas do servidor) não é afetado.

ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid;
ALTER TABLE public.clinical_records
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid;
ALTER TABLE public.odontogram_procedures
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid;

-- Exclusão física fora do alcance do painel (apagar paciente cascateia o prontuário).
REVOKE DELETE ON public.patients, public.clinical_records, public.odontograms,
  public.odontogram_procedures FROM authenticated;

-- RESTRICTIVE soma (AND) com a política de admin já existente.
DROP POLICY IF EXISTS hide_archived ON public.patients;
CREATE POLICY hide_archived ON public.patients AS RESTRICTIVE FOR SELECT TO authenticated
  USING (archived_at IS NULL);

-- Evoluções de paciente arquivado também somem (a subconsulta respeita o RLS de patients).
DROP POLICY IF EXISTS hide_archived ON public.clinical_records;
CREATE POLICY hide_archived ON public.clinical_records AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    archived_at IS NULL
    AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = clinical_records.patient_id)
  );

DROP POLICY IF EXISTS hide_archived ON public.odontogram_procedures;
CREATE POLICY hide_archived ON public.odontogram_procedures AS RESTRICTIVE FOR SELECT
  TO authenticated USING (archived_at IS NULL);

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
  ELSE
    RAISE EXCEPTION 'Tipo inválido: %', p_kind USING ERRCODE = '22023';
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro não encontrado ou já arquivado' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.clinical_restore_patient(p_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  UPDATE public.patients SET archived_at = NULL, archived_by = NULL
    WHERE id = p_id AND archived_at IS NOT NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paciente não está arquivado' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.clinical_archived_patients()
RETURNS TABLE(id uuid, name text, record_number integer, archived_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT p.id, p.name, p.record_number, p.archived_at
    FROM public.patients p
    WHERE p.archived_at IS NOT NULL
    ORDER BY p.archived_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_archive(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clinical_restore_patient(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clinical_archived_patients() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_archive(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clinical_restore_patient(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clinical_archived_patients() TO authenticated;
