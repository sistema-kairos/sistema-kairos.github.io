-- Propostas comerciais (Comercial → Propostas)
-- Rode uma vez no Supabase: Dashboard > SQL Editor > New query > cole e rode.
-- As propostas ficam em registros com tabela = 'propostas'. Esta mudança faz a tabela ser da área Comercial:
-- quem é do Comercial cria e edita; administradores também. O resto do sistema não muda.
create or replace function public.area_da_tabela(t text)
returns text language sql immutable as $$
  select case t
    when 'comercial' then 'Comercial' when 'crm' then 'Comercial' when 'ind_comercial' then 'Comercial' when 'propostas' then 'Comercial'
    when 'cs' then 'CS' when 'ind_cs' then 'CS' when 'milestones' then 'CS' when 'milestone_avisos' then 'CS'
    when 'cs_rotina' then 'CS' when 'cs_semana' then 'CS'
    when 'cs_faturamento' then 'CS' when 'cs_clientes' then 'CS' when 'cs_faturamento_status' then 'CS'
    when 'leads' then 'MKT' when 'ind_mkt' then 'MKT' when 'visitas' then 'MKT' when 'form_sessoes' then 'MKT'
    when 'blog' then 'MKT'
    when 'perfis' then 'admin' when 'margem' then 'admin'
    else 'geral' end
$$;
notify pgrst, 'reload schema';
