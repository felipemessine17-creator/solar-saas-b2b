-- =====================================================================
--  HELIVO: segurança (AINDA NÃO RODADO; precisa ser executado no Supabase)
--
--  Fecha dois problemas do schema.sql:
--   1) qualquer pessoa lia as regras internas de todas as empresas;
--   2) qualquer pessoa gravava leads direto no banco.
--
--  ANTES DE RODAR, nesta ordem:
--   1. Rode schema.sql e billing.sql (se ainda não rodou).
--   2. Configure SUPABASE_SERVICE_ROLE_KEY no servidor e publique o código novo.
--      Sem essa chave, os leads param de ser salvos depois deste script.
--   3. Só então: Supabase > SQL Editor > New query > cole tudo > Run.
--
--  Não apaga dados e pode rodar mais de uma vez.
--  ATENÇÃO: rodar o schema.sql de novo reabre o problema. Se fizer isso,
--  rode este arquivo logo em seguida.
-- =====================================================================
begin;

-- 1) PROFILES: cada dono lê só o próprio perfil; visitante não lê a tabela
drop policy if exists "profiles_public_read" on public.profiles;
drop policy if exists "profiles_owner_select" on public.profiles;
create policy "profiles_owner_select"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

revoke all on public.profiles from anon;

-- 2) Página pública: uma empresa por vez, só com os campos do simulador
create or replace function public.get_public_profile(p_slug text)
returns table (
  id uuid,
  slug text,
  company_name text,
  consultant_name text,
  whatsapp text,
  primary_color text,
  logo_url text,
  panel_power_w integer,
  generation_kwh_per_kwp numeric,
  price_per_kwp numeric,
  tariff_kwh numeric,
  monthly_interest_rate numeric,
  max_installments integer,
  is_active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.slug, p.company_name, p.consultant_name, p.whatsapp,
         p.primary_color, p.logo_url, p.panel_power_w, p.generation_kwh_per_kwp,
         p.price_per_kwp, p.tariff_kwh, p.monthly_interest_rate, p.max_installments,
         case p.subscription_status
           when 'active' then p.subscription_ends_at is null or now() < p.subscription_ends_at
           when 'trial'  then coalesce(now() < p.trial_ends_at, false)
           else false
         end
    from public.profiles p
   where p.slug = p_slug;
$$;

revoke all on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated, service_role;

-- 3) LEADS: só o servidor grava (o dono continua lendo, editando e excluindo)
drop policy if exists "leads_public_insert" on public.leads;
revoke all on public.leads from anon;
revoke insert on public.leads from authenticated;

grant select, insert, update, delete on public.leads to service_role;
grant select, update on public.profiles to service_role;

-- 4) Uso diário de IA por empresa
create table if not exists public.ai_usage (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  day        date not null,
  kind       text not null check (kind in ('chat', 'proposal', 'bill')),
  used       integer not null default 0,
  primary key (profile_id, day, kind)
);

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

create or replace function public.consume_ai_quota(p_profile_id uuid, p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_limit < 1 then
    return false;
  end if;

  insert into public.ai_usage as u (profile_id, day, kind, used)
  values (p_profile_id, (now() at time zone 'America/Sao_Paulo')::date, p_kind, 1)
  on conflict (profile_id, day, kind)
  do update set used = u.used + 1 where u.used < p_limit;

  return found; -- false = limite do dia atingido
end;
$$;

revoke all on function public.consume_ai_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text, integer) to service_role;

commit;
