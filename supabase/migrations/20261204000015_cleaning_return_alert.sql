-- Alerta de retorno de 6 meses após limpeza (profilaxia), lido pelo CRC em
-- patients.return_alert_date. Fonte: evoluções do prontuário, que cobrem as limpezas
-- importadas da Clinicorp e as concluídas pelo app (odontograma, plano e evolução
-- gravam uma evolução com o nome do procedimento no título).
-- Um alerta já marcado para depois do novo prazo é mantido; nota manual também.

CREATE OR REPLACE FUNCTION public.clinical_cleaning_return_alert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_due date;
BEGIN
  IF NEW.record_type <> 'evolucao' OR NEW.patient_id IS NULL
     OR NEW.title IS NULL OR NEW.title !~* '(profilaxia|limpeza|tartarectomia)' THEN
    RETURN NEW;
  END IF;

  v_due := ((COALESCE(NEW.record_date, now()) AT TIME ZONE 'America/Belem')::date
            + interval '6 months')::date;

  UPDATE public.patients
  SET return_alert_date = v_due,
      return_alert_notes = CASE
        WHEN return_alert_notes IS NULL OR return_alert_notes LIKE 'Retorno de 6 meses%'
          THEN 'Retorno de 6 meses — limpeza em ' || to_char(v_due - interval '6 months', 'DD/MM/YYYY')
        ELSE return_alert_notes
      END
  WHERE id = NEW.patient_id
    AND (return_alert_date IS NULL OR return_alert_date < v_due);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_cleaning_return_alert() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_clinical_cleaning_return_alert ON public.clinical_records;
CREATE TRIGGER trg_clinical_cleaning_return_alert
  AFTER INSERT ON public.clinical_records
  FOR EACH ROW
  EXECUTE FUNCTION public.clinical_cleaning_return_alert();

-- Carga inicial: última limpeza de cada paciente (194 pacientes em 2026-12-03).
WITH last_cleaning AS (
  SELECT patient_id,
         ((max(record_date) AT TIME ZONE 'America/Belem')::date + interval '6 months')::date AS due
  FROM public.clinical_records
  WHERE record_type = 'evolucao' AND patient_id IS NOT NULL
    AND title ~* '(profilaxia|limpeza|tartarectomia)'
  GROUP BY patient_id
)
UPDATE public.patients p
SET return_alert_date = lc.due,
    return_alert_notes = CASE
      WHEN p.return_alert_notes IS NULL OR p.return_alert_notes LIKE 'Retorno de 6 meses%'
        THEN 'Retorno de 6 meses — limpeza em ' || to_char(lc.due - interval '6 months', 'DD/MM/YYYY')
      ELSE p.return_alert_notes
    END
FROM last_cleaning lc
WHERE p.id = lc.patient_id
  AND (p.return_alert_date IS NULL OR p.return_alert_date < lc.due);
