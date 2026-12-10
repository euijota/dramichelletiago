-- Verificação em duas etapas também no banco: quem ativou o app autenticador só é
-- reconhecido como admin numa sessão que passou pelo código (aal2). Sem isso, uma senha
-- vazada daria acesso direto pela API, pulando a tela do código.
-- Vale só para a própria pessoa (_user_id = usuário da sessão) e só depois que ela
-- concluiu o cadastro do app (fator "verified"). Quem não ativou segue como antes.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (
      SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
    )
    AND (
      _user_id IS DISTINCT FROM auth.uid()
      OR coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = _user_id AND f.status = 'verified'
      )
    );
$$;
