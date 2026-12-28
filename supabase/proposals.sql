-- =====================================================================
--  HELIVO: propostas salvas com link (AINDA NÃO RODADO)
--
--  Rode depois de schema.sql, billing.sql e security.sql:
--  Supabase > SQL Editor > New query > cole tudo > Run.
--  Não altera nem apaga nada do que já existe. Pode rodar mais de uma vez.
--
--  Regras:
--   - cada empresa vê só as próprias propostas;
--   - proposta enviada não muda: editar cria uma nova versão e desativa a antiga;
--   - o cliente acessa por um código impossível de adivinhar, uma por vez.
-- =====================================================================
begin;

create table if not exists public.proposals (
  id               uuid primary key default gen_random_uuid(),
  profile_id       uuid not null references public.profiles (id) on delete cascade,
  lead_id          uuid not null references public.leads (id) on delete cascade,
  version          integer not null check (version > 0),
  token            text not null unique check (token ~ '^[0-9a-f]{64}$'),
  content          jsonb not null check (jsonb_typeof(content) = 'object' and length(content::text) <= 20000),
  valid_until      date not null,
  created_at       timestamptz not null default now(),
  first_viewed_at  timestamptz,
  last_viewed_at   timestamptz,
  view_count       integer not null default 0,
  response         text check (response in ('aceita', 'ajuste')),
  response_message text not null default '' check (char_length(response_message) <= 1000),
  responded_at     timestamptz,
  canceled_at      timestamptz,
  replaced         boolean not null default false,
  unique (lead_id, version)
);

create index if not exists proposals_profile_idx on public.proposals (profile_id, created_at desc);

alter table public.proposals enable row level security;
revoke all on public.proposals from anon, authenticated;
grant select on public.proposals to authenticated;
grant select on public.proposals to service_role; -- aviso por e-mail ao integrador

drop policy if exists "proposals_owner_select" on public.proposals;
create policy "proposals_owner_select"
  on public.proposals for select
  to authenticated
  using ((select auth.uid()) = profile_id);

-- Criar (ou criar nova versão). Só o dono do lead, com a conta em dia.
create or replace function public.create_proposal(p_lead_id uuid, p_content jsonb, p_valid_until date)
returns setof public.proposals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := auth.uid();
  v_version integer;
  v_today   date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  -- Trava o lead: dois cliques ao mesmo tempo não criam a mesma versão
  perform 1 from public.leads l where l.id = p_lead_id and l.profile_id = v_user for update;
  if v_user is null or not found then
    raise exception 'Cliente não encontrado.' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.profiles p
     where p.id = v_user
       and ((p.subscription_status = 'active' and (p.subscription_ends_at is null or now() < p.subscription_ends_at))
         or (p.subscription_status = 'trial' and now() < p.trial_ends_at))
  ) then
    raise exception 'Assinatura inativa.' using errcode = '42501';
  end if;

  if p_valid_until < v_today or p_valid_until > v_today + 180 then
    raise exception 'A validade deve ficar entre hoje e 180 dias.' using errcode = '22023';
  end if;

  select coalesce(max(version), 0) + 1 into v_version from public.proposals where lead_id = p_lead_id;

  update public.proposals
     set canceled_at = now(), replaced = true
   where lead_id = p_lead_id and canceled_at is null;

  return query
  insert into public.proposals (profile_id, lead_id, version, token, content, valid_until)
  values (v_user, p_lead_id, v_version,
          replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
          p_content, p_valid_until)
  returning *;
end;
$$;

create or replace function public.cancel_proposal(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.proposals set canceled_at = now()
   where id = p_id and profile_id = auth.uid() and canceled_at is null;
  return found;
end;
$$;

-- Página do cliente. O conteúdo só sai se o link ainda estiver valendo.
create or replace function public.get_public_proposal(p_token text)
returns table (state text, content jsonb, version integer, valid_until date,
               created_at timestamptz, response text, company_name text, whatsapp text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.state,
         case when s.state = 'valid' then p.content end,
         p.version, p.valid_until, p.created_at, p.response, c.company_name, c.whatsapp
    from public.proposals p
    join public.profiles c on c.id = p.profile_id
    cross join lateral (
      select case
        when p.replaced then 'replaced'
        when p.canceled_at is not null then 'canceled'
        when p.response is distinct from 'aceita'
         and p.valid_until < (now() at time zone 'America/Sao_Paulo')::date then 'expired'
        else 'valid'
      end as state
    ) s
   where p.token = p_token;
$$;

create or replace function public.register_proposal_view(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.proposals
     set first_viewed_at = coalesce(first_viewed_at, now()),
         last_viewed_at  = now(),
         view_count      = view_count + 1
   where token = p_token and canceled_at is null
     -- recarregar a página em seguida não conta de novo
     and (last_viewed_at is null or last_viewed_at < now() - interval '5 minutes');
$$;

-- Resposta do cliente. "aceita" é definitiva; "ajuste" ainda pode virar "aceita".
create or replace function public.respond_proposal(p_token text, p_response text, p_message text default '')
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_response not in ('aceita', 'ajuste') then
    return false;
  end if;

  update public.proposals
     set response = p_response,
         response_message = left(coalesce(p_message, ''), 1000),
         responded_at = now(),
         first_viewed_at = coalesce(first_viewed_at, now())
   where token = p_token
     and canceled_at is null
     and response is distinct from 'aceita'
     and valid_until >= (now() at time zone 'America/Sao_Paulo')::date;
  return found;
end;
$$;

revoke all on function public.create_proposal(uuid, jsonb, date) from public, anon;
revoke all on function public.cancel_proposal(uuid) from public, anon;
grant execute on function public.create_proposal(uuid, jsonb, date) to authenticated;
grant execute on function public.cancel_proposal(uuid) to authenticated;

revoke all on function public.get_public_proposal(text) from public;
revoke all on function public.register_proposal_view(text) from public;
revoke all on function public.respond_proposal(text, text, text) from public;
grant execute on function public.get_public_proposal(text) to anon, authenticated;
grant execute on function public.register_proposal_view(text) to anon, authenticated;
grant execute on function public.respond_proposal(text, text, text) to anon, authenticated;

commit;
