-- Compatibilidade com o Supabase num Postgres comum (Railway).
-- Cria o que o supabase-schema.sql espera encontrar, para ele rodar sem mudanças:
--   papéis anon/authenticated, auth.jwt(), net.http_post/http_get (pg_net), cron.schedule (pg_cron) e storage (imagens).
-- O servidor (servidor/) faz o resto: login, chamadas HTTP da fila net, agenda cron e envio de imagens.
-- Pode rodar quantas vezes quiser.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  execute format('grant anon, authenticated to %I', current_user);
end $$;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- login (no lugar do Supabase Auth) ----------
create schema if not exists auth;
grant usage on schema auth to anon, authenticated;

-- dados do usuário logado, como no Supabase: auth.jwt()->>'email'
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function auth.email() returns text language sql stable as $$ select auth.jwt()->>'email' $$;

create table if not exists auth.usuarios (
  email         text primary key,
  senha_hash    text not null,                       -- bcrypt (o mesmo formato do Supabase)
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create table if not exists auth.sessoes (
  token_hash text primary key,                         -- sha256 do refresh token
  email      text not null references auth.usuarios (email) on delete cascade on update cascade,
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null
);
create index if not exists sessoes_email_idx on auth.sessoes (email);
revoke all on auth.usuarios, auth.sessoes from public, anon, authenticated;

-- ---------- chamadas HTTP (no lugar do pg_net) ----------
-- As funções só colocam o pedido na fila; o servidor envia e grava a resposta em net._http_response.
create schema if not exists net;
revoke all on schema net from public, anon, authenticated;
create table if not exists net.http_request_queue (
  id bigserial primary key, method text not null, url text not null, headers jsonb, body jsonb,
  timeout_milliseconds int not null default 5000, criado_em timestamptz not null default now());
create table if not exists net._http_response (
  id bigint primary key, status_code int, content_type text, headers jsonb, content text,
  timed_out boolean, error_msg text, created timestamptz not null default now());

create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds int default 5000)
returns bigint language plpgsql security definer set search_path = net, pg_catalog as $$
declare i bigint;
begin
  insert into net.http_request_queue (method, url, headers, body, timeout_milliseconds)
  values ('POST', url, headers, body, timeout_milliseconds) returning id into i;
  perform pg_notify('kairos_net', i::text);
  return i;
end;
$$;
create or replace function net.http_get(url text, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb,
  timeout_milliseconds int default 5000)
returns bigint language plpgsql security definer set search_path = net, pg_catalog as $$
declare i bigint;
begin
  insert into net.http_request_queue (method, url, headers, timeout_milliseconds)
  values ('GET', url, headers, timeout_milliseconds) returning id into i;
  perform pg_notify('kairos_net', i::text);
  return i;
end;
$$;

-- ---------- agenda (no lugar do pg_cron) ----------
-- O servidor confere a agenda a cada 30 segundos (horário UTC, como o pg_cron).
create schema if not exists cron;
revoke all on schema cron from public, anon, authenticated;
create table if not exists cron.job (
  jobid bigserial primary key, jobname text unique, schedule text not null, command text not null,
  active boolean not null default true);
create table if not exists cron.execucao (
  jobname text not null, minuto timestamptz not null, ok boolean, erro text, fim timestamptz,
  primary key (jobname, minuto));

create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
language plpgsql as $$
declare i bigint;
begin
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command, active = true
  returning jobid into i;
  return i;
end;
$$;
create or replace function cron.unschedule(job_id bigint) returns boolean language sql as $$
  with d as (delete from cron.job where jobid = job_id returning 1) select exists (select 1 from d)
$$;
create or replace function cron.unschedule(job_name text) returns boolean language sql as $$
  with d as (delete from cron.job where jobname = job_name returning 1) select exists (select 1 from d)
$$;

-- ---------- arquivos (no lugar do Supabase Storage) ----------
-- As imagens ficam no próprio banco. Quem pode enviar ou apagar é decidido pelas regras (policies) criadas no supabase-schema.sql.
create schema if not exists storage;
grant usage on schema storage to anon, authenticated;
create table if not exists storage.buckets (
  id text primary key, name text, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets (id),
  name text not null,
  mimetype text,
  tamanho int,
  dados bytea,
  owner_email text default auth.email(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name));
alter table storage.objects enable row level security;
grant select on storage.buckets to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
drop policy if exists "ler os próprios envios" on storage.objects;
create policy "ler os próprios envios" on storage.objects for select to authenticated using (true);

grant usage on schema public to anon, authenticated;
