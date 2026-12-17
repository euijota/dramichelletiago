-- Rotinas e Boas Práticas, Fase 1: Série de Documentos de Boas Práticas de Funcionamento
-- (SDBPF, RDC Anvisa 1.002/2025, arts. 110 a 113).
-- Cada linha é uma versão de um documento. Enquanto não é aprovada, é rascunho e pode ser
-- editada ou descartada. Depois de aprovada (art. 111 III), fica imutável. Uma revisão vira
-- uma linha nova, e o histórico fica guardado.
-- review_due = aprovação + 2 anos (art. 111 IV, prazo máximo).

CREATE TABLE IF NOT EXISTS public.practice_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_key text NOT NULL CHECK (doc_key ~ '^[a-z0-9_-]{1,60}$'),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  version integer NOT NULL CHECK (version > 0),
  content text NOT NULL DEFAULT '' CHECK (length(content) <= 200000),
  file_path text,
  file_name text,
  approved_by text CHECK (approved_by IS NULL OR length(btrim(approved_by)) BETWEEN 3 AND 200),
  approved_on date,
  review_due date GENERATED ALWAYS AS ((approved_on + interval '2 years')::date) STORED,
  approved_at timestamptz,
  approved_by_user uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (doc_key, version),
  CHECK ((approved_on IS NULL) = (approved_by IS NULL))
);

-- No máximo um rascunho por documento.
CREATE UNIQUE INDEX IF NOT EXISTS practice_documents_one_draft
  ON public.practice_documents (doc_key) WHERE approved_on IS NULL;

COMMENT ON TABLE public.practice_documents IS
  'SDBPF (RDC 1.002/2025 arts. 110-113). Uma linha por versão; aprovada = imutável.';

-- Autor, datas e aprovação são do banco, não do aparelho. Versão aprovada não muda nem sai.
CREATE OR REPLACE FUNCTION public.practice_documents_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.approved_on IS NOT NULL THEN
    RAISE EXCEPTION 'Versão aprovada não pode ser alterada nem apagada. Crie uma revisão.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF NEW.approved_on IS NOT NULL AND NEW.approved_on > current_date THEN
    RAISE EXCEPTION 'A data de aprovação não pode ser futura.' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.created_by := auth.uid();
  ELSE
    NEW.created_at := OLD.created_at;
    NEW.created_by := OLD.created_by;
    NEW.doc_key := OLD.doc_key;
    NEW.version := OLD.version;
  END IF;
  NEW.updated_at := now();

  IF NEW.approved_on IS NOT NULL THEN
    NEW.approved_at := now();
    NEW.approved_by_user := auth.uid();
  ELSE
    NEW.approved_at := NULL;
    NEW.approved_by_user := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_practice_documents_guard ON public.practice_documents;
CREATE TRIGGER trg_practice_documents_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.practice_documents
  FOR EACH ROW EXECUTE FUNCTION public.practice_documents_guard();

ALTER TABLE public.practice_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS practice_documents_admin ON public.practice_documents;
CREATE POLICY practice_documents_admin ON public.practice_documents
  FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

REVOKE ALL ON public.practice_documents FROM anon;

-- Anexos: PDF assinado, licenças, contratos, fotos. Bucket privado, abre por link assinado.
-- Sem UPDATE nem DELETE: o anexo é evidência.
-- ponytail: o anexo de um rascunho descartado fica órfão no bucket; limpar se o volume pesar.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'practice-documents', 'practice-documents', false, 20971520,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS practice_documents_files_read ON storage.objects;
CREATE POLICY practice_documents_files_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'practice-documents'
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

DROP POLICY IF EXISTS practice_documents_files_insert ON storage.objects;
CREATE POLICY practice_documents_files_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'practice-documents'
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );
