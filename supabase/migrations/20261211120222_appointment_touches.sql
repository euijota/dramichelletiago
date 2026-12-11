-- Protocolo de confirmação em 3 toques: registra quando cada toque foi feito.
-- Toque 2 (véspera) continua em `reminder_sent_at`, que já existia.
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS touch_48h_at timestamptz,
  ADD COLUMN IF NOT EXISTS touch_day_at timestamptz;
