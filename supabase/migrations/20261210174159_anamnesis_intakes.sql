-- Fila de entrada da anamnese web. O formulário público não cria mais paciente nem
-- registro clínico direto: grava aqui, e a equipe confere a identidade e vincula a um
-- paciente existente, cria um novo ou descarta.

CREATE TABLE IF NOT EXISTS public.anamnesis_intakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  patient_name text CHECK (patient_name IS NULL OR length(patient_name) <= 120),
  patient_phone text CHECK (patient_phone IS NULL OR length(patient_phone) <= 30),
  patient_email text CHECK (patient_email IS NULL OR length(patient_email) <= 160),
  protocol text CHECK (protocol IS NULL OR length(protocol) <= 20),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  source text NOT NULL CHECK (source IN ('agendamento_autenticado', 'formulario_publico_avulso')),
  content text CHECK (content IS NULL OR length(content) <= 20000),
  answers jsonb,
  warnings_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'linked', 'discarded')),
  patient_id uuid REFERENCES public.patients(id),
  clinical_record_id uuid REFERENCES public.clinical_records(id),
  reviewed_by uuid,
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS anamnesis_intakes_pending_idx
  ON public.anamnesis_intakes (created_at DESC) WHERE status = 'pending';

ALTER TABLE public.anamnesis_intakes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS anamnesis_intakes_admin_read ON public.anamnesis_intakes;
CREATE POLICY anamnesis_intakes_admin_read ON public.anamnesis_intakes FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
-- Só o servidor (formulário) insere; a equipe só lê e age pelas funções abaixo.
REVOKE ALL ON public.anamnesis_intakes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.anamnesis_intakes TO authenticated;

-- Vincula o envio a um paciente (ou cria um novo, se p_patient_id for nulo) e grava a
-- anamnese no prontuário. Devolve o id do paciente.
CREATE OR REPLACE FUNCTION public.anamnesis_intake_link(p_intake_id uuid, p_patient_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  i public.anamnesis_intakes;
  v_patient uuid := p_patient_id;
  v_record uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO i FROM public.anamnesis_intakes WHERE id = p_intake_id FOR UPDATE;
  IF NOT FOUND OR i.status <> 'pending' THEN
    RAISE EXCEPTION 'Envio não encontrado ou já tratado' USING ERRCODE = 'P0002';
  END IF;

  IF v_patient IS NULL THEN
    INSERT INTO public.patients(name, phone, email, origin)
      VALUES (coalesce(nullif(trim(i.patient_name), ''), 'Paciente (anamnese web)'),
              nullif(trim(i.patient_phone), ''), nullif(trim(i.patient_email), ''),
              'Anamnese Web')
      RETURNING id INTO v_patient;
  ELSIF NOT EXISTS (SELECT 1 FROM public.patients WHERE id = v_patient AND archived_at IS NULL) THEN
    RAISE EXCEPTION 'Paciente não encontrado' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.clinical_records(patient_id, record_type, record_date, title, content, metadata)
    VALUES (v_patient, 'formulario', i.created_at,
            'Anamnese Pré-Atendimento Online', coalesce(i.content, ''),
            jsonb_build_object(
              'submitted_at', i.created_at, 'is_verified', true, 'intake_id', i.id,
              'protocol', i.protocol, 'appointment_id', i.appointment_id,
              'answers', i.answers, 'source', i.source,
              'verified_by', auth.uid(), 'verified_at', now()))
    RETURNING id INTO v_record;

  UPDATE public.anamnesis_intakes
    SET status = 'linked', patient_id = v_patient, clinical_record_id = v_record,
        reviewed_by = auth.uid(), reviewed_at = now()
    WHERE id = i.id;
  RETURN v_patient;
END;
$$;

-- Descarta um envio (spam, teste, pessoa não identificada). Os dados pessoais e as
-- respostas são apagados; fica só o registro de que houve um envio descartado.
CREATE OR REPLACE FUNCTION public.anamnesis_intake_discard(p_intake_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  UPDATE public.anamnesis_intakes
    SET status = 'discarded', patient_name = NULL, patient_phone = NULL, patient_email = NULL,
        content = NULL, answers = NULL, reviewed_by = auth.uid(), reviewed_at = now()
    WHERE id = p_intake_id AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Envio não encontrado ou já tratado' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.anamnesis_intake_link(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.anamnesis_intake_discard(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.anamnesis_intake_link(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.anamnesis_intake_discard(uuid) TO authenticated;
