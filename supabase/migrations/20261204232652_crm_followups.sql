-- Follow-up ativo (CRC): registro de cada contato feito com o paciente e o resultado.
-- A fila do dia esconde quem já foi contatado recentemente; o histórico fica guardado.
CREATE TABLE IF NOT EXISTS public.crm_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES public.patients(id),
  phone_digits text,          -- para quem ainda não tem prontuário (agendou pelo site)
  reason text NOT NULL CHECK (reason IN ('falta', 'desmarcou', 'tratamento', 'orcamento', 'retorno')),
  outcome text NOT NULL CHECK (outcome IN ('agendou', 'retornar', 'sem_resposta', 'sem_interesse')),
  note text CHECK (note IS NULL OR length(note) <= 200),
  contacted_by uuid DEFAULT auth.uid(),
  contacted_at timestamptz NOT NULL DEFAULT now(),
  CHECK (patient_id IS NOT NULL OR phone_digits IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS crm_followups_patient_idx ON public.crm_followups (patient_id, contacted_at DESC);
CREATE INDEX IF NOT EXISTS crm_followups_phone_idx ON public.crm_followups (phone_digits, contacted_at DESC);

ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_followups_admin_read ON public.crm_followups;
CREATE POLICY crm_followups_admin_read ON public.crm_followups FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS crm_followups_admin_insert ON public.crm_followups;
CREATE POLICY crm_followups_admin_insert ON public.crm_followups FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) AND contacted_by = auth.uid());

-- Registro de contato não se edita nem se apaga pelo painel.
REVOKE ALL ON public.crm_followups FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.crm_followups TO authenticated;
