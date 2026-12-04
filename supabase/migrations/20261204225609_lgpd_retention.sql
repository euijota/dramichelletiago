-- LGPD: prazo de guarda dos agendamentos que não viraram atendimento.
-- Regra (decidida com base nos prazos legais):
--   * Prontuário, anamnese, documentos assinados e a trilha de auditoria: guarda mínima de
--     20 anos do último registro (Lei 13.787/2018, art. 6º). Nada é descartado automaticamente.
--   * Agendamento sem vínculo com prontuário e que não foi realizado: guardado por 5 anos
--     (prazo para reclamações do consumidor, CDC art. 27). Depois, os dados pessoais são
--     anonimizados; a linha fica, sem identificar ninguém, para os índices da agenda.

CREATE OR REPLACE FUNCTION public.lgpd_anonymize_expired_appointments()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.appointments
    SET patient_name = 'Anonimizado (LGPD)',
        patient_phone = '',
        patient_email = NULL,
        notes = NULL
    WHERE patient_id IS NULL
      AND status <> 'completed'
      AND appointment_date < (now() AT TIME ZONE 'America/Belem')::date - interval '5 years'
      AND patient_name <> 'Anonimizado (LGPD)';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.lgpd_anonymize_expired_appointments() FROM PUBLIC, anon, authenticated;

-- Roda todo dia 1º às 06:30 (horário de Brasília/UTC-3 ≈ 09:30 UTC).
DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'lgpd-anonymize-appointments';
    PERFORM cron.schedule(
      'lgpd-anonymize-appointments',
      '30 9 1 * *',
      'select public.lgpd_anonymize_expired_appointments()'
    );
  END IF;
END;
$$;
