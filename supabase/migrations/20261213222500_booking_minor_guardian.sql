-- Agendamento pelo site: data de nascimento do paciente e, para menor de 18 anos, o nome do
-- responsável legal. Colunas opcionais no banco: agendamentos antigos e os criados no painel
-- não têm esses dados. A obrigatoriedade fica no formulário e no servidor (src/lib/booking.ts).
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS patient_birth_date date,
  ADD COLUMN IF NOT EXISTS guardian_name text
    CHECK (guardian_name IS NULL OR length(guardian_name) <= 120);

-- LGPD: a anonimização de agendamentos vencidos limpa também os campos novos.
CREATE OR REPLACE FUNCTION public.lgpd_anonymize_expired_appointments()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cutoff date := (now() AT TIME ZONE 'America/Belem')::date - interval '5 years';
  v_ids uuid[];
BEGIN
  SELECT coalesce(array_agg(id), '{}') INTO v_ids
    FROM public.appointments
    WHERE patient_id IS NULL
      AND status <> 'completed'
      AND appointment_date < v_cutoff
      AND created_at < v_cutoff
      AND patient_name <> 'Anonimizado (LGPD)';

  UPDATE public.appointments
    SET patient_name = 'Anonimizado (LGPD)',
        patient_phone = '',
        patient_email = NULL,
        notes = NULL,
        patient_birth_date = NULL,
        guardian_name = NULL,
        legacy_patient_id = NULL,
        cancellation_reason = CASE WHEN cancellation_reason = 'Faltou' THEN 'Faltou' END
    WHERE id = ANY (v_ids);

  UPDATE public.clinical_notification_events
    SET patient_name = 'Anonimizado (LGPD)', patient_phone = NULL, frozen_payload = NULL
    WHERE appointment_id = ANY (v_ids);

  UPDATE public.crm_followups
    SET phone_digits = 'anonimizado'
    WHERE patient_id IS NULL
      AND phone_digits <> 'anonimizado'
      AND contacted_at < v_cutoff;

  RETURN coalesce(array_length(v_ids, 1), 0);
END;
$$;

REVOKE ALL ON FUNCTION public.lgpd_anonymize_expired_appointments() FROM PUBLIC, anon, authenticated;
