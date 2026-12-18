-- Anexos de Boas Práticas: só PDF, imagem e texto (log da autoclave).
-- Sem application/octet-stream, que aceitaria qualquer arquivo.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
  'text/plain'
]
WHERE id = 'practice-documents';
