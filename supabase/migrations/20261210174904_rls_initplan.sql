-- Desempenho das regras de acesso (aviso "auth_rls_initplan" do Supabase): com
-- `has_role(auth.uid(), ...)` direto, o Postgres reavalia a checagem a cada linha. Dentro de
-- `(SELECT ...)` ela roda uma vez por consulta. A regra continua a mesma: só admin.

DO $$
DECLARE
  p record;
  admin_check constant text := '(SELECT public.has_role((SELECT auth.uid()), ''admin''::public.app_role))';
BEGIN
  FOR p IN
    SELECT * FROM (VALUES
      ('appointments', 'clinical_staff_admin_only', true, true),
      ('clinic_recesses', 'Admin manages clinic_recesses', true, true),
      ('clinical_audit_log', 'audit_admin_read', true, false),
      ('clinical_records', 'clinical_staff_admin_only', true, true),
      ('crm_followups', 'crm_followups_admin_read', true, false),
      ('financial_transactions', 'clinical_staff_admin_only', true, true),
      ('inventory_products', 'clinical_staff_admin_only', true, true),
      ('inventory_transactions', 'clinical_staff_admin_only', true, true),
      ('odontogram_procedures', 'clinical_staff_admin_only', true, true),
      ('odontograms', 'clinical_staff_admin_only', true, true),
      ('patients', 'clinical_staff_admin_only', true, true),
      ('signature_evidence', 'Admin reads signature_evidence', true, false),
      ('signature_requests', 'Admin reads signature_requests', true, false)
    ) AS t(tbl, pol, has_using, has_check)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = p.tbl AND policyname = p.pol) THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)%s', p.pol, p.tbl, admin_check,
      CASE WHEN p.has_check THEN format(' WITH CHECK (%s)', admin_check) ELSE '' END);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'crm_followups'
             AND policyname = 'crm_followups_admin_insert') THEN
    ALTER POLICY crm_followups_admin_insert ON public.crm_followups
      WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
                  AND contacted_by = (SELECT auth.uid()));
  END IF;
END;
$$;
