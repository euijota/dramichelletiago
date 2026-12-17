-- Rotinas e Boas Práticas substitui o app avulso de vez: não há dados antigos a importar
-- (decisão do responsável do projeto em 17/12/2026). Sai a importação: todo registro é lançado
-- no sistema, com autor da sessão e sem anulação pré-preenchida.

DROP POLICY IF EXISTS practice_records_insert ON public.practice_records;
CREATE POLICY practice_records_insert ON public.practice_records
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );

CREATE OR REPLACE FUNCTION public.practice_records_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Registro não pode ser apagado. Anule com motivo.' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.created_by := auth.uid();
    NEW.created_by_name := public.practice_session_name();
    NEW.annulled_at := NULL;
    NEW.annulled_by := NULL;
    NEW.annulled_by_name := NULL;
    NEW.annul_reason := NULL;
    RETURN NEW;
  END IF;

  -- UPDATE: só anular, uma vez, sem mexer em mais nada.
  IF OLD.annulled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Registro já anulado.' USING ERRCODE = 'check_violation';
  END IF;
  IF (to_jsonb(NEW) - ARRAY['annulled_at', 'annulled_by', 'annulled_by_name', 'annul_reason'])
     IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['annulled_at', 'annulled_by', 'annulled_by_name', 'annul_reason']) THEN
    RAISE EXCEPTION 'Registro não pode ser editado. Anule com motivo e lance de novo.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF length(btrim(coalesce(NEW.annul_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo da anulação.' USING ERRCODE = 'check_violation';
  END IF;
  NEW.annul_reason := btrim(NEW.annul_reason);
  NEW.annulled_at := now();
  NEW.annulled_by := auth.uid();
  NEW.annulled_by_name := public.practice_session_name();
  RETURN NEW;
END;
$$;

ALTER TABLE public.practice_records DROP COLUMN IF EXISTS imported_from;
