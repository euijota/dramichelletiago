-- Existing templates keep their behavior. New quick messages are manual drafts only.
alter table public.message_templates
  add column if not exists quick_whatsapp_key text
  check (
    quick_whatsapp_key is null
    or quick_whatsapp_key = 'manual'
    or (quick_whatsapp_key = 'pos_falta' and type = 'custom')
  );

comment on column public.message_templates.quick_whatsapp_key is
  'NULL: existing standard template. manual/pos_falta: WhatsApp draft, excluded from automated jobs.';
