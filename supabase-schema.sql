-- Execute este script no Supabase: Dashboard > SQL Editor > New query > cole e rode.

-- Tabela única com os registros de todas as abas (comercial, crm, cs, leads, ind_*, sprints, margem, perfis, config, status, heartbeat).
create table if not exists public.registros (
  tabela     text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (tabela, id)
);
create index if not exists registros_tabela_idx on public.registros (tabela, updated_at desc);

-- ---------------------------------------------------------------------------
-- Permissões por perfil (aba Sistema → Permissões)
-- Os perfis ficam em registros com tabela = 'perfis' e id = e-mail do usuário (minúsculo):
--   papel: 'Administrador' | 'Utilizador' | 'Espectador'
--   area:  'Comercial' | 'CS' | 'MKT' | 'Todas as áreas' (só Espectador)
-- Enquanto nenhum Administrador for cadastrado, todo usuário logado tem acesso total
-- (assim ninguém fica trancado para fora ao ativar as permissões).
-- ---------------------------------------------------------------------------
alter table public.registros enable row level security;

create or replace function public.area_da_tabela(t text)
returns text language sql immutable as $$
  select case t
    when 'comercial' then 'Comercial' when 'crm' then 'Comercial' when 'ind_comercial' then 'Comercial' when 'propostas' then 'Comercial'
    when 'cs' then 'CS' when 'ind_cs' then 'CS' when 'milestones' then 'CS' when 'milestone_avisos' then 'CS'
    when 'cs_rotina' then 'CS' when 'cs_semana' then 'CS'
    when 'cs_faturamento' then 'CS' when 'cs_clientes' then 'CS' when 'cs_faturamento_status' then 'CS' when 'cs_onboarding' then 'CS' when 'mkt_investimento' then 'MKT' when 'mkt_conteudo' then 'MKT' when 'cs_rapidas' then 'CS' when 'cs_contatos' then 'CS' when 'sdr_rapidas' then 'Comercial'
    when 'leads' then 'MKT' when 'ind_mkt' then 'MKT' when 'visitas' then 'MKT' when 'form_sessoes' then 'MKT'
    when 'perfis' then 'admin' when 'margem' then 'admin'
    else 'geral' end
$$;

create or replace function public.existe_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from registros where tabela = 'perfis' and data->>'papel' = 'Administrador')
$$;

create or replace function public.perfil_atual()
returns jsonb language sql stable security definer set search_path = public as $$
  select data from registros where tabela = 'perfis' and id = lower(coalesce(auth.jwt()->>'email', ''))
$$;

-- Comercial e CS consultam (sem editar) os cadastros um do outro: os dashboards cruzam esses dados.
-- Marketing consulta (sem editar) o CRM: leads por canal, vendas, conversão, CPA e retorno.
create or replace function public.pode_ler(t text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  p jsonb;
  a text := area_da_tabela(t);
begin
  if not existe_admin() then return true; end if;
  p := perfil_atual();
  if p is null then return false; end if;
  if p->>'papel' = 'Administrador' then return true; end if;
  if a = 'geral' then return true; end if;
  if a = 'admin' then return false; end if;
  if p->>'papel' = 'Espectador' and coalesce(p->>'area', 'Todas as áreas') = 'Todas as áreas' then return true; end if;
  return p->>'area' = a or (p->>'area' in ('Comercial', 'CS') and t in ('comercial', 'cs'))
    or (p->>'area' = 'MKT' and t = 'crm');
end;
$$;

create or replace function public.pode_escrever(t text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  p jsonb;
begin
  if not existe_admin() then return true; end if;
  p := perfil_atual();
  if p is null then return false; end if;
  if p->>'papel' = 'Administrador' then return true; end if;
  if p->>'papel' <> 'Utilizador' then return false; end if;
  -- Sprints: toda a equipe (Utilizadores de qualquer área) edita; Status dos Sistemas: só administradores
  return t = 'sprints' or p->>'area' = area_da_tabela(t);
end;
$$;

-- perfil do usuário logado (usado pelo site para montar o menu)
create or replace function public.meu_perfil()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not existe_admin() then
    return jsonb_build_object('papel', 'Administrador', 'bootstrap', true);
  end if;
  return coalesce(perfil_atual(), '{}'::jsonb);
end;
$$;
revoke all on function public.meu_perfil() from public;
grant execute on function public.meu_perfil() to authenticated;

-- remove as regras antigas (acesso total a qualquer usuário logado)
drop policy if exists "usuarios logados leem" on public.registros;
drop policy if exists "usuarios logados gravam" on public.registros;
drop policy if exists "ler conforme perfil" on public.registros;
drop policy if exists "inserir conforme perfil" on public.registros;
drop policy if exists "alterar conforme perfil" on public.registros;
drop policy if exists "excluir conforme perfil" on public.registros;

create policy "ler conforme perfil" on public.registros
  for select to authenticated using (pode_ler(tabela));
create policy "inserir conforme perfil" on public.registros
  for insert to authenticated with check (pode_escrever(tabela));
create policy "alterar conforme perfil" on public.registros
  for update to authenticated using (pode_escrever(tabela)) with check (pode_escrever(tabela));
create policy "excluir conforme perfil" on public.registros
  for delete to authenticated using (pode_escrever(tabela));

-- Heartbeat: permite que sistemas externos (ex.: serviço de push de pedidos)
-- avisem que estão vivos sem precisar de login. Só aceita os IDs listados abaixo
-- e só altera o horário do último sinal.
create or replace function public.heartbeat(servico text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if servico not in ('push_pedidos', 'chatpro', 'hub_savassi', 'hub_cidadenova', 'hub_pampulha', 'hub_buritis') then
    raise exception 'servico desconhecido: %', servico;
  end if;
  insert into registros (tabela, id, data, updated_at)
  values ('heartbeat', servico, jsonb_build_object('at', now()), now())
  on conflict (tabela, id) do update set data = excluded.data, updated_at = now();
end;
$$;

revoke all on function public.heartbeat(text) from public;
grant execute on function public.heartbeat(text) to anon, authenticated;

-- Formulário público (formulario-midias-sociais.html): grava as respostas na tabela 'leads' sem precisar de login.
-- Aceita só os campos do formulário, limita o tamanho dos textos e não permite ler nem alterar nada.
create or replace function public.enviar_lead(dados jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  novo_id text := gen_random_uuid()::text;
  crm_id text := gen_random_uuid()::text;
  campos text[] := array['nome', 'telefone', 'email', 'objetivo', 'situacao_delivery', 'vende_apps', 'pedidos_mes',
                         'nome_loja', 'prazo_inicio', 'ideia', 'utm_source', 'utm_medium', 'utm_campaign'];
  limpo jsonb := '{}'::jsonb;
  c text;
  -- responsável pelos leads do formulário, escolhido no CRM (registro config/crm_leads)
  dono text := (select nullif(trim(data->>'responsavel'), '') from registros where tabela = 'config' and id = 'crm_leads');
  -- teste diário automático (Status dos Sistemas): grava e desfaz, sem entrar em Leads nem no CRM
  teste boolean := dados ? 'teste';
begin
  if teste and (dados->>'teste') is distinct from (select valor from privado.ajustes where chave = 'teste_formulario_segredo') then
    raise exception 'teste inválido';
  end if;
  if coalesce(trim(dados->>'nome'), '') = '' or coalesce(trim(dados->>'telefone'), '') = '' then
    raise exception 'nome e telefone são obrigatórios';
  end if;
  foreach c in array campos loop
    if jsonb_typeof(dados->c) = 'string' and trim(dados->>c) <> '' then
      limpo := limpo || jsonb_build_object(c, left(trim(dados->>c), case when c = 'ideia' then 4000 else 200 end));
    end if;
  end loop;
  limpo := limpo || jsonb_build_object('status', 'Novo', 'recebido_em', now(), 'crm_id', crm_id);
  begin
  insert into registros (tabela, id, data, updated_at) values ('leads', novo_id, limpo, now());

  -- cada resposta do formulário vira uma negociação no CRM, na etapa "Sem contato"
  insert into registros (tabela, id, data, updated_at) values ('crm', crm_id, jsonb_strip_nulls(jsonb_build_object(
    'titulo', limpo->>'nome' || coalesce(' - ' || (limpo->>'nome_loja'), ''),
    'etapa', 'Sem contato',
    'responsavel', dono,
    'etapa_desde', now(),
    'criado_em', now(),
    'fonte', 'Formulário - Mídias sociais' || coalesce(' (' || (limpo->>'utm_source') || ')', ''),
    'campanha', limpo->>'utm_campaign',
    'num_pedidos', limpo->>'pedidos_mes',
    'objetivo', limpo->>'objetivo',
    'situacao_delivery', limpo->>'situacao_delivery',
    'vende_apps', limpo->>'vende_apps',
    'prazo_inicio', limpo->>'prazo_inicio',
    'anotacoes', limpo->>'ideia',
    'contatos', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'nome', limpo->>'nome', 'telefone', limpo->>'telefone', 'email', limpo->>'email'))),
    'empresa', jsonb_strip_nulls(jsonb_build_object('nome', limpo->>'nome_loja', 'num_pedidos', limpo->>'pedidos_mes')),
    'lead_id', novo_id,
    'historico', jsonb_build_array(jsonb_build_object('etapa', 'Sem contato', 'em', now(), 'por', 'Formulário'))
  )), now());
  if teste then raise exception 'teste_formulario_ok'; end if;   -- desfaz as duas gravações
  exception when raise_exception then
    if teste and sqlerrm = 'teste_formulario_ok' then return 'teste-ok'; end if;
    raise;
  end;
  return novo_id;
end;
$$;

revoke all on function public.enviar_lead(jsonb) from public;
grant execute on function public.enviar_lead(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Aviso por e-mail: a cada nova solicitação de aviso prévio (tabela 'cs'), o banco
-- chama o Google Apps Script da conta arthurrocha@orioncloudkitchens.com.br, que envia
-- o e-mail para a lista definida em Configurações (config/notificacoes).
-- O endereço do Apps Script fica no esquema "privado", que não é acessível pela API.
-- ---------------------------------------------------------------------------
create extension if not exists pg_net;
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
create table if not exists privado.ajustes (chave text primary key, valor text);

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select not existe_admin() or coalesce(perfil_atual()->>'papel', '') = 'Administrador'
$$;

create or replace function public.enviar_email_aviso(registro jsonb, teste boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  url text;
  cfg jsonb;
begin
  select valor into url from privado.ajustes where chave = 'email_webhook_url';
  select data into cfg from registros where tabela = 'config' and id = 'notificacoes';
  if url is null or jsonb_typeof(cfg->'emails_aviso_previo') <> 'array' or jsonb_array_length(cfg->'emails_aviso_previo') = 0 then
    return false;
  end if;
  perform net.http_post(
    url := url,
    body := jsonb_build_object('tipo', 'aviso_previo', 'teste', teste, 'para', cfg->'emails_aviso_previo',
                               'registro', registro, 'link', coalesce(cfg->>'site_url', '') || 'cs.html'),
    timeout_milliseconds := 10000);
  return true;
end;
$$;
revoke all on function public.enviar_email_aviso(jsonb, boolean) from public, anon, authenticated;

create or replace function public.avisar_aviso_previo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform enviar_email_aviso(new.data);
  return new;
exception when others then
  raise warning 'aviso por e-mail não enviado: %', sqlerrm;  -- nunca impede o cadastro
  return new;
end;
$$;

-- só cadastros novos disparam o e-mail (edições não)
drop trigger if exists aviso_previo_email on public.registros;
create trigger aviso_previo_email after insert on public.registros
  for each row when (new.tabela = 'cs') execute function public.avisar_aviso_previo();

-- usadas pela página Configurações (somente administradores)
create or replace function public.definir_webhook_email(url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() then raise exception 'apenas administradores'; end if;
  if coalesce(trim(url), '') = '' then
    delete from privado.ajustes where chave = 'email_webhook_url';
  elsif trim(url) !~ '^https://script\.google\.com/' then
    raise exception 'o endereço deve ser do Google Apps Script (https://script.google.com/...)';
  else
    insert into privado.ajustes values ('email_webhook_url', trim(url))
      on conflict (chave) do update set valor = excluded.valor;
  end if;
end;
$$;

create or replace function public.status_email()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not eh_admin() then raise exception 'apenas administradores'; end if;
  return jsonb_build_object('configurado', exists (select 1 from privado.ajustes where chave = 'email_webhook_url'));
end;
$$;

create or replace function public.testar_email()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() then raise exception 'apenas administradores'; end if;
  return enviar_email_aviso(jsonb_build_object(
    'loja', 'Loja de teste', 'nome_cliente', 'Cliente de teste', 'hub', 'Savassi', 'mensalidade_fixa', 1500,
    'data_solicitacao', to_char(now(), 'YYYY-MM-DD'), 'aviso_previo_dias', 30,
    'data_saida_prevista', to_char(now() + interval '30 days', 'YYYY-MM-DD'), 'reuniao_ap', 'Pendente',
    'observacoes', 'Este é um e-mail de teste da automação de aviso prévio.'), true);
end;
$$;
revoke all on function public.definir_webhook_email(text) from public;
revoke all on function public.status_email() from public;
revoke all on function public.testar_email() from public;
grant execute on function public.definir_webhook_email(text) to authenticated;
grant execute on function public.status_email() to authenticated;
grant execute on function public.testar_email() to authenticated;

-- faz a API do Supabase enxergar as funções novas imediatamente
notify pgrst, 'reload schema';

-- Formulário público: conta uma visita por dia (o navegador só chama uma vez por dia).
-- Registro 'visitas' id 'formulario_AAAA-MM-DD' → { pagina, dia, n }
create or replace function public.registrar_visita(pagina text)
returns void language plpgsql security definer set search_path = public as $$
declare
  dia text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
begin
  if pagina not in ('formulario') then raise exception 'pagina desconhecida: %', pagina; end if;
  insert into registros (tabela, id, data, updated_at)
  values ('visitas', pagina || '_' || dia, jsonb_build_object('pagina', pagina, 'dia', dia, 'n', 1), now())
  on conflict (tabela, id) do update
    set data = jsonb_set(registros.data, '{n}', to_jsonb(coalesce((registros.data->>'n')::int, 0) + 1)), updated_at = now();
end;
$$;
revoke all on function public.registrar_visita(text) from public;
grant execute on function public.registrar_visita(text) to anon, authenticated;

-- Teste diário do formulário de leads (Status dos Sistemas), todo dia às 9h (12:00 UTC).
-- 1) baixa a página publicada e o config.js; 2) envia uma resposta de teste pela mesma API do formulário.
-- A resposta de teste passa por toda a validação e é gravada e desfeita na mesma hora: não entra em Leads nem no CRM.
-- O resultado fica em registros (tabela 'heartbeat', id 'formulario').
-- Endereços usados (privado.ajustes): site_url, supabase_url, supabase_anon_key e teste_formulario_segredo.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

insert into privado.ajustes values ('teste_formulario_segredo', md5(random()::text || clock_timestamp()::text) || md5(random()::text))
  on conflict (chave) do nothing;

create table if not exists privado.teste_formulario (
  id bigserial primary key,
  iniciado_em timestamptz not null default now(),
  req_pagina bigint, req_config bigint, req_envio bigint,
  concluido boolean not null default false);

create or replace function privado.teste_formulario_iniciar()
returns bigint language plpgsql security definer set search_path = public, privado as $$
declare
  v_site text := (select valor from privado.ajustes where chave = 'site_url');
  v_url text := (select valor from privado.ajustes where chave = 'supabase_url');
  v_key text := (select valor from privado.ajustes where chave = 'supabase_anon_key');
  v_seg text := (select valor from privado.ajustes where chave = 'teste_formulario_segredo');
  ts text := extract(epoch from now())::bigint::text;
  r1 bigint; r2 bigint; r3 bigint; novo bigint;
begin
  r1 := net.http_get(v_site || 'formulario-midias-sociais.html?verificacao=' || ts, timeout_milliseconds := 20000);
  r2 := net.http_get(v_site || 'config.js?verificacao=' || ts, timeout_milliseconds := 20000);
  r3 := net.http_post(url := v_url || '/rest/v1/rpc/enviar_lead',
    body := jsonb_build_object('dados', jsonb_build_object(
      'nome', 'Teste automático do sistema', 'telefone', '(31) 90000-0000', 'email', 'teste@orion.invalid',
      'nome_loja', 'Teste diário', 'ideia', 'Verificação automática diária do formulário', 'teste', v_seg)),
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key, 'Authorization', 'Bearer ' || v_key),
    timeout_milliseconds := 20000);
  insert into privado.teste_formulario (req_pagina, req_config, req_envio) values (r1, r2, r3) returning id into novo;
  delete from privado.teste_formulario where id < novo - 60;
  return novo;
end;
$$;

create or replace function privado.teste_formulario_concluir()
returns jsonb language plpgsql security definer set search_path = public, privado as $$
declare
  t privado.teste_formulario;
  p record; c record; e record;
  e_pag jsonb; e_cfg jsonb; e_env jsonb;
  ok boolean;
  antes jsonb := (select data from registros where tabela = 'heartbeat' and id = 'formulario');
  res jsonb;
begin
  select * into t from privado.teste_formulario where not concluido order by id desc limit 1;
  if not found then return null; end if;
  select status_code, content, error_msg, timed_out into p from net._http_response where id = t.req_pagina;
  select status_code, content, error_msg, timed_out into c from net._http_response where id = t.req_config;
  select status_code, content, error_msg, timed_out into e from net._http_response where id = t.req_envio;

  e_pag := case
    when p.status_code is null then jsonb_build_object('ok', false, 'detalhe', 'Página não respondeu' || coalesce(' (' || p.error_msg || ')', ''))
    when p.status_code <> 200 then jsonb_build_object('ok', false, 'detalhe', 'Página respondeu HTTP ' || p.status_code)
    when p.content not like '%rpc/enviar_lead%' then jsonb_build_object('ok', false, 'detalhe', 'Página publicada sem o envio de respostas')
    else jsonb_build_object('ok', true, 'detalhe', 'Página no ar') end;
  e_cfg := case
    when c.status_code is null then jsonb_build_object('ok', false, 'detalhe', 'config.js não respondeu')
    when c.status_code <> 200 then jsonb_build_object('ok', false, 'detalhe', 'config.js respondeu HTTP ' || c.status_code)
    when c.content !~ 'supabaseUrl:\s*''https://[^'']+''' or c.content !~ 'supabaseAnonKey:\s*''[^'']+'''
      then jsonb_build_object('ok', false, 'detalhe', 'config.js sem as chaves do Supabase (as respostas não seriam salvas)')
    else jsonb_build_object('ok', true, 'detalhe', 'Configuração ok') end;
  e_env := case
    when e.status_code is null then jsonb_build_object('ok', false, 'detalhe', 'Envio não respondeu' || coalesce(' (' || e.error_msg || ')', ''))
    when e.status_code <> 200 or e.content not like '%teste-ok%'
      then jsonb_build_object('ok', false, 'detalhe', 'Envio falhou: HTTP ' || e.status_code || ' ' || left(coalesce(e.content, ''), 200))
    else jsonb_build_object('ok', true, 'detalhe', 'Resposta de teste aceita') end;

  ok := (e_pag->>'ok')::boolean and (e_cfg->>'ok')::boolean and (e_env->>'ok')::boolean;
  res := jsonb_build_object('at', t.iniciado_em, 'ok', ok,
    'etapas', jsonb_build_object('pagina', e_pag, 'config', e_cfg, 'envio', e_env),
    'ultimo_ok', case when ok then to_jsonb(t.iniciado_em) else antes->'ultimo_ok' end);
  insert into registros (tabela, id, data, updated_at) values ('heartbeat', 'formulario', res, now())
    on conflict (tabela, id) do update set data = excluded.data, updated_at = now();
  update privado.teste_formulario set concluido = true where id = t.id;
  return res;
end;
$$;

-- botão "Testar agora" na aba Status dos Sistemas (só administradores)
create or replace function public.testar_formulario_agora()
returns bigint language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() then raise exception 'apenas administradores'; end if;
  return privado.teste_formulario_iniciar();
end;
$$;
create or replace function public.concluir_teste_formulario()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() then raise exception 'apenas administradores'; end if;
  return privado.teste_formulario_concluir();
end;
$$;
revoke all on function public.testar_formulario_agora() from public, anon;
revoke all on function public.concluir_teste_formulario() from public, anon;
grant execute on function public.testar_formulario_agora() to authenticated;
grant execute on function public.concluir_teste_formulario() to authenticated;

-- agenda: 9h00 dispara o teste, 9h03 lê as respostas e grava o resultado (horário de Brasília = UTC-3)
select cron.unschedule(jobid) from cron.job where jobname in ('teste_formulario_iniciar', 'teste_formulario_concluir');
select cron.schedule('teste_formulario_iniciar', '0 12 * * *', 'select privado.teste_formulario_iniciar()');
select cron.schedule('teste_formulario_concluir', '3 12 * * *', 'select privado.teste_formulario_concluir()');

-- Funil do formulário de leads: em que pergunta cada visitante parou (sem dados pessoais).
-- Registro 'form_sessoes' id = sessão (uma por abertura da página) →
--   { inicio, dia, atualizado, vistas: [chaves das perguntas vistas], ultima, enviado, respostas: {qualificação}, utm_source, utm_campaign, dispositivo }
-- Nome, telefone, e-mail, loja e ideia NUNCA são gravados aqui: só quais perguntas a pessoa viu e as opções de qualificação escolhidas.

create or replace function public.registrar_etapa(sessao text, dados jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  etapas text[] := array['intro', 'objetivo', 'nome', 'telefone', 'email', 'situacao_delivery', 'vende_apps', 'pedidos_mes', 'nome_loja', 'prazo_inicio', 'ideia', 'enviado'];
  escolhas text[] := array['objetivo', 'situacao_delivery', 'vende_apps', 'pedidos_mes', 'prazo_inicio'];
  etapa text := dados->>'etapa';
  atual jsonb;
  resp jsonb := '{}'::jsonb;
  c text;
  novo jsonb;
begin
  if sessao !~ '^[0-9a-f-]{36}$' then raise exception 'sessão inválida'; end if;
  if etapa is null or not (etapa = any(etapas)) then raise exception 'etapa inválida'; end if;
  foreach c in array escolhas loop
    if jsonb_typeof(dados->'respostas'->c) = 'string' then resp := resp || jsonb_build_object(c, left(dados->'respostas'->>c, 60)); end if;
  end loop;
  select data into atual from registros where tabela = 'form_sessoes' and id = sessao;
  if atual is null then
    novo := jsonb_strip_nulls(jsonb_build_object(
      'inicio', now(), 'dia', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), 'atualizado', now(),
      'vistas', jsonb_build_array(etapa), 'ultima', etapa, 'enviado', etapa = 'enviado', 'respostas', resp,
      'utm_source', left(dados->>'utm_source', 100), 'utm_campaign', left(dados->>'utm_campaign', 100),
      'dispositivo', case when dados->>'dispositivo' in ('celular', 'computador') then dados->>'dispositivo' end));
    insert into registros (tabela, id, data, updated_at) values ('form_sessoes', sessao, novo, now());
  else
    -- sessão antiga (mais de 6 horas) não é mais alterada
    if (atual->>'inicio')::timestamptz < now() - interval '6 hours' then return; end if;
    novo := atual || jsonb_build_object(
      'atualizado', now(),
      'vistas', case when atual->'vistas' ? etapa then atual->'vistas' else coalesce(atual->'vistas', '[]'::jsonb) || to_jsonb(etapa) end,
      'ultima', etapa,
      'enviado', coalesce((atual->>'enviado')::boolean, false) or etapa = 'enviado',
      'respostas', coalesce(atual->'respostas', '{}'::jsonb) || resp);
    update registros set data = novo, updated_at = now() where tabela = 'form_sessoes' and id = sessao;
  end if;
end;
$$;
revoke all on function public.registrar_etapa(text, jsonb) from public;
grant execute on function public.registrar_etapa(text, jsonb) to anon, authenticated;

-- Milestones dos clientes (aba CS → Milestones).
--   'milestones'        id = id do cliente (tabela comercial) → datas lançadas pelo CS:
--                         { pedidos_1000, faturado_1mm, novo_hub, super }  (AAAA-MM-DD)
--   'milestone_avisos'  id = '<cliente>|<marco>' → conquista já registrada:
--                         { cliente_id, marco, rotulo, data, loja, cliente, hub, historico, notificado_em, email, celebrado_em, celebrado_por }
-- Automáticos: dia da entrada, aniversários (1 ano, 2 anos…) e abertura em outro hub (mesmo CNPJ ou mesmo cliente em hub diferente).
-- privado.verificar_milestones() roda todo dia às 8h (e quando o CS lança uma data): registra as conquistas novas e avisa por e-mail
-- o CS e o gestor. Conquistas com mais de 7 dias quando entram no sistema ficam como histórico (sem e-mail), para não disparar o passado.

-- e-mail de milestones só é enviado depois que o Apps Script souber montar esse e-mail (ajuste 'milestones_email' = 'sim')
insert into privado.ajustes values ('milestones_email', 'nao') on conflict (chave) do nothing;

create or replace function privado.verificar_milestones(enviar boolean default true)
returns integer language plpgsql security definer set search_path = public, privado as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  linha record;
  novos jsonb := '[]'::jsonb;
  item jsonb;
  hist boolean;
  url text := (select valor from privado.ajustes where chave = 'email_webhook_url');
  ativo boolean := coalesce((select valor from privado.ajustes where chave = 'milestones_email'), 'nao') = 'sim';
  cfg jsonb := (select data from registros where tabela = 'config' and id = 'notificacoes');
  para jsonb;
begin
  for linha in
    with clientes as (
      select r.id, r.data d,
        case when coalesce(r.data->>'data_entrada_real', r.data->>'data_entrada_contrato') ~ '^\d{4}-\d{2}-\d{2}'
          then left(coalesce(r.data->>'data_entrada_real', r.data->>'data_entrada_contrato'), 10)::date end as entrada
      from registros r
      where r.tabela = 'comercial'
        -- quem já saiu (saída efetivada no CS) não recebe mais milestones
        and not exists (select 1 from registros s where s.tabela = 'cs'
          and lower(trim(s.data->>'loja')) = lower(trim(r.data->>'nome_loja'))
          and coalesce(s.data->>'data_saida_prevista', '') <> '' and s.data->>'data_saida_prevista' <= to_char(hoje, 'YYYY-MM-DD'))
    ), cand as (
      select id, 'entrada' as marco, 'Começou a operar na Órion' as rotulo, entrada as data from clientes where entrada is not null
      union all
      select c.id, 'ano_' || g, case when g = 1 then '1 ano de Órion' else g || ' anos de Órion' end, (c.entrada + make_interval(years => g))::date
        from clientes c cross join generate_series(1, 30) g
        where c.entrada is not null and (c.entrada + make_interval(years => g))::date <= hoje
      union all
      select c.id, k.marco, k.rotulo, left(m.data->>k.marco, 10)::date
        from clientes c join registros m on m.tabela = 'milestones' and m.id = c.id
        cross join (values ('pedidos_1000', 'Primeiros 1.000 pedidos'), ('faturado_1mm', 'R$ 1 milhão faturado'),
                           ('novo_hub', 'Abertura em um novo hub'), ('super', 'Atingiu a marca Super')) k(marco, rotulo)
        where m.data->>k.marco ~ '^\d{4}-\d{2}-\d{2}'
      union all
      -- abertura em outro hub, automática: mesmo CNPJ (ou mesmo nome de cliente) com entrada posterior em hub diferente
      select c.id, 'novo_hub', 'Abertura em um novo hub', min(o.entrada)
        from clientes c join clientes o on o.id <> c.id and o.entrada > c.entrada
          and coalesce(o.d->>'hub', '') <> coalesce(c.d->>'hub', '')
          and ((nullif(regexp_replace(coalesce(c.d->>'cnpj', ''), '\D', '', 'g'), '') = nullif(regexp_replace(coalesce(o.d->>'cnpj', ''), '\D', '', 'g'), ''))
            or (nullif(lower(trim(c.d->>'nome_cliente')), '') = nullif(lower(trim(o.d->>'nome_cliente')), '')))
        group by c.id
    )
    select distinct on (cand.id, cand.marco) cand.id, cand.marco, cand.rotulo, cand.data, cl.d
      from cand join clientes cl on cl.id = cand.id
      where cand.data is not null and cand.data <= hoje
        and not exists (select 1 from registros a where a.tabela = 'milestone_avisos' and a.id = cand.id || '|' || cand.marco)
      order by cand.id, cand.marco, cand.data
  loop
    hist := linha.data < hoje - 7;
    item := jsonb_strip_nulls(jsonb_build_object(
      'cliente_id', linha.id, 'marco', linha.marco, 'rotulo', linha.rotulo, 'data', to_char(linha.data, 'YYYY-MM-DD'),
      'loja', linha.d->>'nome_loja', 'cliente', linha.d->>'nome_cliente', 'hub', linha.d->>'hub',
      'historico', hist, 'notificado_em', now(), 'email', (not hist and enviar and ativo and url is not null)));
    insert into registros (tabela, id, data, updated_at) values ('milestone_avisos', linha.id || '|' || linha.marco, item, now())
      on conflict (tabela, id) do nothing;
    if not hist then novos := novos || item; end if;
  end loop;

  if jsonb_array_length(novos) > 0 and enviar and ativo and url is not null then
    -- destinatários: lista de Configurações; sem lista, todo o CS e os administradores
    para := case when jsonb_typeof(cfg->'emails_milestones') = 'array' and jsonb_array_length(cfg->'emails_milestones') > 0
      then cfg->'emails_milestones'
      else coalesce((select jsonb_agg(id) from registros where tabela = 'perfis' and (data->>'papel' = 'Administrador' or data->>'area' = 'CS')), '[]'::jsonb) end;
    if jsonb_array_length(para) > 0 then
      perform net.http_post(url := url,
        body := jsonb_build_object('tipo', 'milestone', 'para', para, 'itens', novos,
                                   'link', coalesce(cfg->>'site_url', '') || 'cs-milestones.html'),
        timeout_milliseconds := 10000);
    end if;
  end if;
  return jsonb_array_length(novos);
end;
$$;

-- botão/salvamento na tela: quem pode lançar milestones (CS e administradores) dispara a verificação na hora
create or replace function public.verificar_milestones_agora()
returns integer language plpgsql security definer set search_path = public as $$
begin
  if not pode_escrever('milestones') then raise exception 'sem permissão'; end if;
  return privado.verificar_milestones(true);
end;
$$;
revoke all on function public.verificar_milestones_agora() from public, anon;
grant execute on function public.verificar_milestones_agora() to authenticated;

-- todo dia às 8h (horário de Brasília = 11:00 UTC)
select cron.unschedule(jobid) from cron.job where jobname = 'verificar_milestones';
select cron.schedule('verificar_milestones', '0 11 * * *', 'select privado.verificar_milestones(true)');

-- ---------------------------------------------------------------------------
-- CS → Faturamento dos clientes: integração com a planilha "Faturamento Mensal" (Google Drive).
--   'cs_faturamento'   id = 'AAAA-MM' (mês da aba "Cobrança MM/AAAA") → { mes, aba, linhas: [...], importado_em }
--   'cs_clientes'      id = nome do cliente normalizado → { cliente, espaco }  (espaço ocupado, lançado pelo CS)
--   'cs_faturamento_status' id = 'ultimo' → { em, abas, linhas, origem }
-- Como funciona: o banco pede a importação ao Apps Script (o mesmo dos e-mails), que lê a planilha
-- e devolve as abas pela função importar_faturamento, usando um código de uso único que vale 30 minutos.
-- Automático nos dias 3 e 16 de cada mês às 9h (clientes com fechamento no dia 02 e no dia 15) e pelo botão "Importar agora".
-- (area_da_tabela, no início deste arquivo, já inclui cs_faturamento, cs_clientes e cs_faturamento_status)

-- pede a leitura da planilha ao Apps Script; devolve false se o endereço do Apps Script não estiver configurado
create or replace function privado.pedir_faturamento(origem text)
returns boolean language plpgsql security definer set search_path = public, privado as $$
declare
  url text := (select valor from privado.ajustes where chave = 'email_webhook_url');
  codigo text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if url is null then return false; end if;
  insert into privado.ajustes values ('faturamento_codigo', codigo || '|' || extract(epoch from now() + interval '30 minutes')::bigint || '|' || origem)
    on conflict (chave) do update set valor = excluded.valor;
  perform net.http_post(url := url,
    body := jsonb_build_object('tipo', 'importar_faturamento', 'codigo', codigo),
    timeout_milliseconds := 10000);
  return true;
end;
$$;

-- botão "Importar agora" (CS e administradores)
create or replace function public.importar_faturamento_agora()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not pode_escrever('cs_faturamento') then raise exception 'sem permissão'; end if;
  return privado.pedir_faturamento('manual: ' || coalesce(auth.jwt()->>'email', ''));
end;
$$;
revoke all on function public.importar_faturamento_agora() from public, anon;
grant execute on function public.importar_faturamento_agora() to authenticated;

-- chamada pelo Apps Script com as abas lidas da planilha (sem login, só com o código de uso único)
create or replace function public.importar_faturamento(codigo text, abas jsonb, fim boolean default true)
returns integer language plpgsql security definer set search_path = public, privado as $$
declare
  salvo text[] := string_to_array((select valor from privado.ajustes where chave = 'faturamento_codigo'), '|');
  aba jsonb;
  n integer := 0;
  linhas integer := 0;
begin
  if salvo is null or coalesce(codigo, '') = '' or salvo[1] <> codigo or salvo[2]::bigint < extract(epoch from now()) then
    raise exception 'código inválido ou vencido';
  end if;
  if jsonb_typeof(abas) <> 'array' or jsonb_array_length(abas) > 40 then raise exception 'formato inválido'; end if;
  for aba in select * from jsonb_array_elements(abas) loop
    if coalesce(aba->>'mes', '') !~ '^\d{4}-\d{2}$' or jsonb_typeof(aba->'linhas') <> 'array' or jsonb_array_length(aba->'linhas') > 400 then
      raise exception 'aba inválida: %', left(coalesce(aba->>'aba', '?'), 60);
    end if;
    insert into registros (tabela, id, data, updated_at)
    values ('cs_faturamento', aba->>'mes', jsonb_build_object('mes', aba->>'mes', 'aba', left(aba->>'aba', 80),
            'linhas', aba->'linhas', 'importado_em', now()), now())
    on conflict (tabela, id) do update set data = excluded.data, updated_at = now();
    n := n + 1;
    linhas := linhas + jsonb_array_length(aba->'linhas');
  end loop;
  insert into registros (tabela, id, data, updated_at)
  values ('cs_faturamento_status', 'ultimo', jsonb_build_object('em', now(), 'abas', n, 'linhas', linhas, 'origem', salvo[3]), now())
  on conflict (tabela, id) do update set data = excluded.data, updated_at = now();
  if fim then delete from privado.ajustes where chave = 'faturamento_codigo'; end if;
  return n;
end;
$$;
revoke all on function public.importar_faturamento(text, jsonb, boolean) from public;
grant execute on function public.importar_faturamento(text, jsonb, boolean) to anon, authenticated;

-- dias 3 e 16 de cada mês, às 9h (horário de Brasília = 12:00 UTC)
select cron.unschedule(jobid) from cron.job where jobname = 'importar_faturamento';
select cron.schedule('importar_faturamento', '0 12 3,16 * *', $$select privado.pedir_faturamento('automático')$$);

-- Blog do site (oriondelivery.com.br/blog)
-- Rode uma vez no Supabase: Dashboard > SQL Editor > New query > cole e rode.
-- Os posts ficam em registros com tabela = 'blog' (área MKT). O site lê só os publicados, por estas duas funções.

-- 1) 'blog' passa a ser da área MKT (quem é de MKT edita; o resto do sistema não muda)
create or replace function public.area_da_tabela(t text)
returns text language sql immutable as $$
  select case t
    when 'comercial' then 'Comercial' when 'crm' then 'Comercial' when 'ind_comercial' then 'Comercial' when 'propostas' then 'Comercial'
    when 'cs' then 'CS' when 'ind_cs' then 'CS' when 'milestones' then 'CS' when 'milestone_avisos' then 'CS'
    when 'cs_rotina' then 'CS' when 'cs_semana' then 'CS'
    when 'cs_faturamento' then 'CS' when 'cs_clientes' then 'CS' when 'cs_faturamento_status' then 'CS' when 'cs_onboarding' then 'CS' when 'mkt_investimento' then 'MKT' when 'mkt_conteudo' then 'MKT' when 'cs_rapidas' then 'CS' when 'cs_contatos' then 'CS' when 'sdr_rapidas' then 'Comercial'
    when 'leads' then 'MKT' when 'ind_mkt' then 'MKT' when 'visitas' then 'MKT' when 'form_sessoes' then 'MKT'
    when 'blog' then 'MKT'
    when 'perfis' then 'admin' when 'margem' then 'admin'
    else 'geral' end
$$;

-- 2) lista pública: só posts publicados, sem o texto completo
create or replace function public.blog_publico()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(p order by p->>'publicado_em' desc), '[]'::jsonb) from (
    select jsonb_build_object('slug', data->>'slug', 'titulo', data->>'titulo', 'resumo', data->>'resumo',
      'capa', data->>'capa', 'autor', data->>'autor', 'publicado_em', data->>'publicado_em') as p
    from registros
    where tabela = 'blog' and data->>'status' = 'Publicado' and coalesce(data->>'slug', '') <> ''
      and coalesce(data->>'publicado_em', '') <> '' and (data->>'publicado_em')::timestamptz <= now()
  ) x
$$;

-- 3) um post publicado, pelo endereço
create or replace function public.blog_post(slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', data->>'slug', 'titulo', data->>'titulo', 'resumo', data->>'resumo',
    'capa', data->>'capa', 'autor', data->>'autor', 'publicado_em', data->>'publicado_em',
    'texto', data->>'texto', 'atualizado_em', updated_at)
  from registros
  where tabela = 'blog' and data->>'status' = 'Publicado' and data->>'slug' = blog_post.slug
    and (data->>'publicado_em')::timestamptz <= now()
  limit 1
$$;

revoke all on function public.blog_publico() from public;
revoke all on function public.blog_post(text) from public;
grant execute on function public.blog_publico() to anon, authenticated;
grant execute on function public.blog_post(text) to anon, authenticated;
notify pgrst, 'reload schema';

-- 4) Imagens do blog (capa e fotos/gráficos no texto): espaço público 'blog' no Storage.
-- Qualquer pessoa vê as imagens (o site precisa); só quem pode editar o blog (MKT e administradores) envia, troca ou apaga.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog', 'blog', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "blog: enviar imagens" on storage.objects;
drop policy if exists "blog: trocar imagens" on storage.objects;
drop policy if exists "blog: apagar imagens" on storage.objects;
create policy "blog: enviar imagens" on storage.objects for insert to authenticated
  with check (bucket_id = 'blog' and public.pode_escrever('blog'));
create policy "blog: trocar imagens" on storage.objects for update to authenticated
  using (bucket_id = 'blog' and public.pode_escrever('blog')) with check (bucket_id = 'blog' and public.pode_escrever('blog'));
create policy "blog: apagar imagens" on storage.objects for delete to authenticated
  using (bucket_id = 'blog' and public.pode_escrever('blog'));
