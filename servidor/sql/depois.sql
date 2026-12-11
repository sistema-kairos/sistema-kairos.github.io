-- Ajustes que rodam depois do supabase-schema.sql, só no Railway.

-- quem está logado lê e grava a tabela de registros; o que cada um pode é decidido pelas regras (policies) do schema
grant select, insert, update, delete on public.registros to authenticated;

-- pedido de importação da planilha: manda junto o endereço do Kairos, para o Apps Script saber para onde devolver
create or replace function privado.pedir_faturamento(origem text)
returns boolean language plpgsql security definer set search_path = public, privado as $$
declare
  url text := (select valor from privado.ajustes where chave = 'email_webhook_url');
  retorno text := (select valor from privado.ajustes where chave = 'supabase_url');
  codigo text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if url is null then return false; end if;
  insert into privado.ajustes values ('faturamento_codigo', codigo || '|' || extract(epoch from now() + interval '30 minutes')::bigint || '|' || origem)
    on conflict (chave) do update set valor = excluded.valor;
  perform net.http_post(url := url,
    body := jsonb_build_object('tipo', 'importar_faturamento', 'codigo', codigo, 'retorno', retorno),
    timeout_milliseconds := 10000);
  return true;
end;
$$;

-- limpeza: respostas HTTP e execuções da agenda guardadas por 7 dias
select cron.schedule('limpeza_kairos', '17 6 * * *', $$
  delete from net._http_response where created < now() - interval '7 days';
  delete from cron.execucao where minuto < now() - interval '30 days';
  delete from auth.sessoes where expira_em < now();
$$);

-- como no Supabase: 'anon' também tem acesso à tabela, mas as regras (policies) não liberam nada para quem não está logado
grant select, insert, update, delete on public.registros to anon;
