-- Rotinas e Boas Práticas, Fase 3: checklist de adequação à RDC 1.002/2025 (51 itens).
-- Uma linha por item marcado; desmarcar apaga a linha. Só a Dra. (admin) marca; a equipe lê.
-- Quem marcou e quando vêm do banco.

CREATE TABLE IF NOT EXISTS public.practice_checklist (
  item_id integer PRIMARY KEY CHECK (item_id BETWEEN 1 AND 999),
  status text NOT NULL CHECK (status IN ('ok', 'bad', 'na')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_name text
);

CREATE OR REPLACE FUNCTION public.practice_checklist_stamp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by_name := public.practice_session_name();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_practice_checklist_stamp ON public.practice_checklist;
CREATE TRIGGER trg_practice_checklist_stamp
  BEFORE INSERT OR UPDATE ON public.practice_checklist
  FOR EACH ROW EXECUTE FUNCTION public.practice_checklist_stamp();

ALTER TABLE public.practice_checklist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_checklist FROM anon;

DROP POLICY IF EXISTS practice_checklist_read ON public.practice_checklist;
CREATE POLICY practice_checklist_read ON public.practice_checklist
  FOR SELECT TO authenticated
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );

DROP POLICY IF EXISTS practice_checklist_insert ON public.practice_checklist;
CREATE POLICY practice_checklist_insert ON public.practice_checklist
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS practice_checklist_update ON public.practice_checklist;
CREATE POLICY practice_checklist_update ON public.practice_checklist
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS practice_checklist_delete ON public.practice_checklist;
CREATE POLICY practice_checklist_delete ON public.practice_checklist
  FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
