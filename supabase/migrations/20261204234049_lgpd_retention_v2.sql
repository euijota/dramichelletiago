-- Ajustes na anonimização de agendamentos (revisão de 04/12/2026):
--  * só entra quem foi CRIADO há mais de 5 anos, além da data da consulta. Assim um erro de
--    digitação na data (ex.: nascimento no lugar da consulta) não apaga um agendamento atual;
--  * limpa também o que ainda poderia identificar a pessoa: código antigo da importação,
--    texto livre do motivo do cancelamento ("Faltou" fica, para os índices), cópias de nome
--    e telefone na fila de notificações e o telefone em registros de follow-up sem prontuário.
-- O prazo de 5 anos é critério do consultório (referência: CDC, art. 27), a validar com o jurídico.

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
