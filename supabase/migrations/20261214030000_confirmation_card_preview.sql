-- Detalhes mínimos para o cartão de confirmação acessado por link assinado.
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
  v_plan text;
  v_service text;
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

  SELECT status, appointment_date, appointment_time, patient_name, calendar_uid, calendar_revision,
         service_name, duration_minutes
  INTO v_apt
  FROM public.appointments
  WHERE id = v_token.appointment_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('code', 'invalid_link');
  END IF;

  -- O convênio histórico aparece como "Plano: X" ou sufixo "(Plano: X)".
  -- Não retornar serviço, observações, contato ou identificador da consulta.
  v_service := btrim(v_apt.service_name);
  v_plan := COALESCE(
    substring(v_service FROM '(?i)^plano:[[:space:]]*([^()[:cntrl:]]{1,100})$'),
    substring(v_service FROM '(?i)\(plano:[[:space:]]*([^()[:cntrl:]]{1,100})\)$'),
    CASE lower(v_service)
      WHEN 'particular' THEN 'Particular'
      WHEN 'consulta odontológica (particular)' THEN 'Particular'
      WHEN 'convênio' THEN 'Convênio não informado'
      WHEN 'convenio' THEN 'Convênio não informado'
      WHEN 'consulta odontológica (convênio)' THEN 'Convênio não informado'
      WHEN 'consulta odontológica (convenio)' THEN 'Convênio não informado'
    END
  );

  RETURN jsonb_build_object(
    'code', 'ok',
    'appointment', jsonb_build_object(
      'patient_name', v_apt.patient_name,
      'appointment_date', v_apt.appointment_date,
      'appointment_time', v_apt.appointment_time,
      'status', v_apt.status,
      'allowed_actions', v_token.allowed_actions,
      'calendar_uid', v_apt.calendar_uid,
      'calendar_revision', v_apt.calendar_revision,
      'appointment_plan', NULLIF(btrim(v_plan), ''),
      'duration_minutes', CASE WHEN v_apt.duration_minutes > 0 THEN v_apt.duration_minutes END
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_preview_appointment(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clinical_preview_appointment(text) TO service_role;
