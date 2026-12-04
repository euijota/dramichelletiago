-- Histórico de acesso do prontuário para a aba do painel: trilha do paciente com o nome de
-- quem fez cada ação (perfis e e-mails da equipe não são legíveis direto pelo painel).
CREATE OR REPLACE FUNCTION public.clinical_patient_audit(p_patient_id uuid)
RETURNS TABLE(at timestamptz, action text, table_name text, detail text, actor_label text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT l.at, l.action, l.table_name, l.detail,
           CASE WHEN l.actor IS NULL THEN 'Sistema (site/rotina automática)'
                ELSE coalesce(nullif(p.full_name, ''), u.email::text, 'Usuário removido') END
    FROM public.clinical_audit_log l
    LEFT JOIN public.profiles p ON p.user_id = l.actor
    LEFT JOIN auth.users u ON u.id = l.actor
    WHERE l.patient_id = p_patient_id
    ORDER BY l.at DESC, l.id DESC
    LIMIT 300;
END;
$$;

REVOKE ALL ON FUNCTION public.clinical_patient_audit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_patient_audit(uuid) TO authenticated;
