-- Rotinas e Boas Práticas, Fase 2: registros (RDC 1.002/2025).
-- Cargas da autoclave (arts. 88 a 92), livros de registro (arts. 72, 77, 99, 113, 114, 120 etc.)
-- e logs do pen-drive da autoclave. Registro não se apaga nem se edita: só se anula, uma vez,
-- com motivo (só admin). Quem lançou e quando vêm do banco.
-- Perfil "equipe" (staff): lê e lança registros, lê documentos aprovados (menos RH, art. 113 II).

CREATE TABLE IF NOT EXISTS public.practice_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('carga', 'livro', 'log')),
  book text CHECK (book IS NULL OR book ~ '^[a-z]{2,30}$'),
  occurred_on date NOT NULL,
  lote text CHECK (lote IS NULL OR length(btrim(lote)) BETWEEN 1 AND 60),
  data jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(data) = 'object' AND pg_column_size(data) <= 400000),
  file_path text,
  imported_from text CHECK (imported_from IS NULL OR imported_from = 'kit-rdc-v13'),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  created_by_name text,
  annulled_at timestamptz,
  annulled_by uuid,
  annulled_by_name text,
  annul_reason text,
  CHECK ((kind = 'livro') = (book IS NOT NULL)),
  CHECK ((kind = 'carga') = (lote IS NOT NULL)),
  CHECK (annulled_at IS NULL OR length(btrim(coalesce(annul_reason, ''))) >= 3)
);

-- Lote unívoco (art. 91 §2º), mesmo de carga anulada.
CREATE UNIQUE INDEX IF NOT EXISTS practice_records_lote_unique
  ON public.practice_records (lower(btrim(lote))) WHERE kind = 'carga';
CREATE INDEX IF NOT EXISTS practice_records_kind_date
  ON public.practice_records (kind, occurred_on DESC);

COMMENT ON TABLE public.practice_records IS
  'Registros da RDC 1.002/2025 (cargas, livros, logs). Sem apagar nem editar: só anular com motivo.';

-- Nome de quem está na sessão. Vem de app_metadata, que só o servidor grava (convite);
-- user_metadata a própria pessoa altera e não serve de prova de autoria. Sem nome, o e-mail.
CREATE OR REPLACE FUNCTION public.practice_session_name()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(
    nullif(btrim(auth.jwt() -> 'app_metadata' ->> 'full_name'), ''),
    auth.jwt() ->> 'email'
  );
$$;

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
    IF NEW.imported_from IS NULL THEN
      NEW.created_by_name := public.practice_session_name();
      NEW.annulled_at := NULL;
      NEW.annulled_by := NULL;
      NEW.annulled_by_name := NULL;
      NEW.annul_reason := NULL;
    END IF;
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

DROP TRIGGER IF EXISTS trg_practice_records_guard ON public.practice_records;
CREATE TRIGGER trg_practice_records_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.practice_records
  FOR EACH ROW EXECUTE FUNCTION public.practice_records_guard();

ALTER TABLE public.practice_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_records FROM anon;

DROP POLICY IF EXISTS practice_records_read ON public.practice_records;
CREATE POLICY practice_records_read ON public.practice_records
  FOR SELECT TO authenticated
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );

-- Importação do backup do Kit RDC v13: só admin.
DROP POLICY IF EXISTS practice_records_insert ON public.practice_records;
CREATE POLICY practice_records_insert ON public.practice_records
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (
      imported_from IS NULL
      AND (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
    )
  );

DROP POLICY IF EXISTS practice_records_annul ON public.practice_records;
CREATE POLICY practice_records_annul ON public.practice_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Perfil do consultório (rotinas que mudam o que aparece: vácuo, imersão, tecido, raio-X).
CREATE TABLE IF NOT EXISTS public.practice_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  profile jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(profile) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.practice_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_settings FROM anon;

DROP POLICY IF EXISTS practice_settings_read ON public.practice_settings;
CREATE POLICY practice_settings_read ON public.practice_settings
  FOR SELECT TO authenticated
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );
DROP POLICY IF EXISTS practice_settings_admin ON public.practice_settings;
CREATE POLICY practice_settings_admin ON public.practice_settings
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
DROP POLICY IF EXISTS practice_settings_admin_update ON public.practice_settings;
CREATE POLICY practice_settings_admin_update ON public.practice_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Validades (licença, calibrações, levantamento radiométrico...). O teste semanal da autoclave
-- não fica aqui: é calculado das cargas (art. 89).
CREATE TABLE IF NOT EXISTS public.practice_deadlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 200),
  due_on date,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.practice_deadlines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_deadlines FROM anon;

DROP POLICY IF EXISTS practice_deadlines_read ON public.practice_deadlines;
CREATE POLICY practice_deadlines_read ON public.practice_deadlines
  FOR SELECT TO authenticated
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );
DROP POLICY IF EXISTS practice_deadlines_admin ON public.practice_deadlines;
CREATE POLICY practice_deadlines_admin ON public.practice_deadlines
  FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Equipe lê os documentos aprovados (art. 111 I), menos RH (dados de funcionários).
DROP POLICY IF EXISTS practice_documents_staff_read ON public.practice_documents;
CREATE POLICY practice_documents_staff_read ON public.practice_documents
  FOR SELECT TO authenticated
  USING (
    approved_on IS NOT NULL
    AND doc_key <> 'rh'
    AND (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );

-- Arquivos: equipe envia e lê o que está em registros/ (arquivo do ciclo, log do pen-drive)
-- e lê os anexos dos documentos que ela pode ver.
DROP POLICY IF EXISTS practice_files_staff_read ON storage.objects;
CREATE POLICY practice_files_staff_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'practice-documents'
    AND (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
    AND (
      name LIKE 'registros/%'
      OR EXISTS (SELECT 1 FROM public.practice_documents d WHERE d.file_path = name)
    )
  );
DROP POLICY IF EXISTS practice_files_staff_insert ON storage.objects;
CREATE POLICY practice_files_staff_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'practice-documents'
    AND name LIKE 'registros/%'
    AND (SELECT public.has_role((SELECT auth.uid()), 'staff'::public.app_role))
  );

-- Arquivo do ciclo e log do pen-drive são texto.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
  'text/plain', 'application/octet-stream'
]
WHERE id = 'practice-documents';
