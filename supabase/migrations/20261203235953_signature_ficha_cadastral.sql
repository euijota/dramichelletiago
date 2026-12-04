-- Ficha de cadastro assinada pelo paciente ao terminar o cadastro.
-- Nome da restrição conferido em produção (pg_constraint) em 2026-12-03.
ALTER TABLE public.signature_requests
  DROP CONSTRAINT signature_requests_document_type_check;

ALTER TABLE public.signature_requests
  ADD CONSTRAINT signature_requests_document_type_check
  CHECK (document_type IN ('tcle', 'plano_tratamento', 'orcamento', 'ficha_cadastral'));
