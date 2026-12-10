-- Financeiro: sem exclusão e com trilha de auditoria.
-- A migração original concedia só SELECT/INSERT/UPDATE, mas os privilégios padrão do
-- Supabase deram também DELETE/TRUNCATE e UPDATE em todas as colunas ao `authenticated`.
-- Aqui fecha isso: lançamento não se apaga (cancela), e o painel só altera o status de
-- pagamento. Valor, descrição e vínculos só mudam pelas RPCs do sistema.

REVOKE DELETE, TRUNCATE, UPDATE ON public.financial_transactions FROM authenticated;
GRANT UPDATE (status, paid_on, paid_at, updated_at) ON public.financial_transactions TO authenticated;

-- Trilha: quem criou, baixou ou cancelou cada lançamento, sem copiar valores.
CREATE OR REPLACE FUNCTION public.financial_audit_row()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_action text := lower(TG_OP);
  v_detail text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_detail := CASE NEW.transaction_type WHEN 'income' THEN 'entrada' ELSE 'despesa' END
                || ' (' || NEW.status || ')';
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status IS NOT DISTINCT FROM OLD.status
       AND NEW.amount_cents = OLD.amount_cents
       AND NEW.description = OLD.description THEN
      RETURN NULL; -- só carimbo de data: não polui a trilha
    END IF;
    v_detail := CASE
      WHEN NEW.status IS DISTINCT FROM OLD.status THEN 'status: ' || OLD.status || ' → ' || NEW.status
      ELSE 'valor ou descrição alterados'
    END;
  ELSE
    v_detail := 'lançamento excluído';
  END IF;

  INSERT INTO public.clinical_audit_log(actor, action, table_name, record_id, patient_id, detail)
    VALUES (auth.uid(), v_action, TG_TABLE_NAME,
            CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END,
            CASE WHEN TG_OP = 'DELETE' THEN OLD.patient_id ELSE NEW.patient_id END,
            left(v_detail, 80));
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.financial_audit_row() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_financial_audit ON public.financial_transactions;
CREATE TRIGGER trg_financial_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.financial_transactions
  FOR EACH ROW EXECUTE FUNCTION public.financial_audit_row();

-- Avisos do Supabase: função de gatilho não precisa ser chamável pela API,
-- e a função da trilha imutável fica com search_path fixo.
REVOKE ALL ON FUNCTION public.sync_archived_clinical_record_finance() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.clinical_audit_immutable() SET search_path = public, pg_temp;
