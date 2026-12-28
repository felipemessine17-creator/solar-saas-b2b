-- =====================================================================
--  HELIVO: registro de pagamentos (AINDA NÃO RODADO)
--
--  Rode depois de schema.sql e billing.sql:
--  Supabase > SQL Editor > New query > cole tudo > Run.
--  Não apaga nada e pode rodar mais de uma vez.
--
--  O que resolve:
--   - o mesmo pagamento nunca soma dias duas vezes, em qualquer ordem;
--   - estorno ou contestação retira só os dias ainda não usados daquele pagamento;
--   - histórico de pagamentos na tela de assinatura;
--   - teste grátis de 21 dias.
-- =====================================================================
begin;

create table if not exists public.payments (
  id            text primary key,          -- id do pagamento no Mercado Pago
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  plan          text not null check (plan in ('mensal', 'anual')),
  amount        numeric(10,2) not null check (amount >= 0),
  status        text not null check (status in ('approved', 'refunded', 'charged_back')),
  period_start  timestamptz,               -- nulo quando o pagamento nunca deu acesso
  period_end    timestamptz,
  created_at    timestamptz not null default now(),
  reversed_at   timestamptz
);

create index if not exists payments_profile_idx on public.payments (profile_id, created_at desc);

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant select on public.payments to service_role;

drop policy if exists "payments_owner_select" on public.payments;
create policy "payments_owner_select"
  on public.payments for select
  to authenticated
  using ((select auth.uid()) = profile_id);

-- Processa um pagamento já conferido na API do Mercado Pago (só o servidor chama).
-- Devolve: 'activated', 'already_processed', 'reversed' ou 'ignored'.
create or replace function public.process_payment(
  p_payment_id text,
  p_user_id    uuid,
  p_plan       text,
  p_amount     numeric,
  p_status     text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_payment public.payments%rowtype;
  v_exists  boolean;
  v_start   timestamptz;
  v_end     timestamptz;
  v_unused  interval;
begin
  if p_plan not in ('mensal', 'anual') or p_status not in ('approved', 'refunded', 'charged_back') then
    raise exception 'Pagamento inválido: % %', p_plan, p_status;
  end if;

  -- Trava a conta: avisos simultâneos são processados um de cada vez
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Perfil não encontrado: %', p_user_id;
  end if;

  select * into v_payment from public.payments where id = p_payment_id;
  v_exists := found;
  if v_exists and v_payment.profile_id <> p_user_id then
    raise exception 'Pagamento % pertence a outra conta', p_payment_id;
  end if;

  if p_status = 'approved' then
    -- Já contado, ou já estornado (aviso antigo que chegou atrasado)
    if v_exists then
      return 'already_processed';
    end if;

    -- Pagamento creditado pela versão antiga: registra sem somar de novo
    if v_profile.mp_last_payment_id = p_payment_id then
      insert into public.payments (id, profile_id, plan, amount, status, period_start, period_end)
      values (p_payment_id, p_user_id, p_plan, p_amount, 'approved',
              v_profile.subscription_ends_at - case when p_plan = 'anual' then interval '365 days' else interval '30 days' end,
              v_profile.subscription_ends_at);
      return 'already_processed';
    end if;

    -- Assinou durante o teste: os dias de teste que faltam não se perdem
    v_start := now();
    if v_profile.subscription_status = 'active' and v_profile.subscription_ends_at > now() then
      v_start := v_profile.subscription_ends_at;
    elsif v_profile.subscription_status = 'trial' and v_profile.trial_ends_at > now() then
      v_start := v_profile.trial_ends_at;
    end if;
    v_end := v_start + case when p_plan = 'anual' then interval '365 days' else interval '30 days' end;

    insert into public.payments (id, profile_id, plan, amount, status, period_start, period_end)
    values (p_payment_id, p_user_id, p_plan, p_amount, 'approved', v_start, v_end);

    update public.profiles
       set subscription_status = 'active', plan_type = p_plan,
           subscription_ends_at = v_end, mp_last_payment_id = p_payment_id
     where id = p_user_id;
    return 'activated';
  end if;

  -- Estorno ou contestação
  if not v_exists then
    -- Guarda o registro para um "aprovado" atrasado não liberar a conta
    insert into public.payments (id, profile_id, plan, amount, status, reversed_at)
    values (p_payment_id, p_user_id, p_plan, p_amount, p_status, now());
    return 'ignored';
  end if;
  if v_payment.status <> 'approved' then
    return 'already_processed';
  end if;

  v_unused := greatest(v_payment.period_end - greatest(v_payment.period_start, now()), interval '0');
  update public.payments set status = p_status, reversed_at = now() where id = p_payment_id;

  -- Os períodos comprados depois começam mais cedo, sem perder nenhum dia
  update public.payments
     set period_start = period_start - v_unused, period_end = period_end - v_unused
   where profile_id = p_user_id and status = 'approved' and period_start >= v_payment.period_end;

  update public.profiles
     set subscription_ends_at = subscription_ends_at - v_unused,
         subscription_status = case
           when subscription_ends_at - v_unused > now() then subscription_status
           when trial_ends_at > now() then 'trial'
           else 'expired' end
   where id = p_user_id and subscription_ends_at is not null;
  return 'reversed';
end;
$$;

revoke all on function public.process_payment(text, uuid, text, numeric, text) from public, anon, authenticated;
grant execute on function public.process_payment(text, uuid, text, numeric, text) to service_role;

-- Teste grátis de 21 dias (também para quem está em teste agora)
alter table public.profiles alter column trial_ends_at set default (now() + interval '21 days');
update public.profiles
   set trial_ends_at = created_at + interval '21 days'
 where subscription_status = 'trial'
   and trial_ends_at < created_at + interval '21 days';

commit;
