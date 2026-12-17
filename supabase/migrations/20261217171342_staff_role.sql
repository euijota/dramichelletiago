-- Perfil "equipe" (ASB/TSB): lança e lê os registros de Rotinas e Boas Práticas.
-- Valor novo do enum fica numa migration própria: não pode ser usado na mesma transação.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'staff';
