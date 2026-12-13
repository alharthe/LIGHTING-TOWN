-- LIGHTING TOWN BOT - Supabase bootstrap
-- Safe to run repeatedly. Keep the service-role key only in Railway Variables.

create table if not exists public.bot_state (
  guild_id text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.identities (
  id text primary key,
  guild_id text not null,
  user_id text not null,
  name text not null,
  age integer not null check (age between 1 and 120),
  city text not null,
  gender text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists identities_guild_user_idx
  on public.identities (guild_id, user_id, created_at);

create table if not exists public.bank_balances (
  guild_id text not null,
  user_id text not null,
  account_id text not null default ('LT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  balance bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (guild_id, user_id),
  unique (guild_id, account_id)
);

create table if not exists public.bank_ledger (
  id bigint generated always as identity primary key,
  guild_id text not null,
  actor_id text not null,
  target_id text not null,
  action text not null check (action in ('add','deduct','transfer')),
  amount bigint not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists bank_ledger_guild_actor_idx
  on public.bank_ledger (guild_id, actor_id, created_at desc);
create index if not exists bank_ledger_guild_target_idx
  on public.bank_ledger (guild_id, target_id, created_at desc);

create or replace function public.adjust_bank_balance(
  p_guild_id text,
  p_actor_id text,
  p_target_id text,
  p_amount bigint,
  p_action text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance bigint;
begin
  if p_amount is null or p_amount <= 0 or p_action is null or p_action not in ('add', 'deduct') then
    raise exception 'INVALID_ADJUSTMENT';
  end if;

  insert into public.bank_balances (guild_id, user_id)
  values (p_guild_id, p_target_id)
  on conflict (guild_id, user_id) do nothing;

  select balance into v_balance
    from public.bank_balances
   where guild_id = p_guild_id and user_id = p_target_id
   for update;

  if p_action = 'deduct' and v_balance < p_amount then
    raise exception 'INSUFFICIENT_FUNDS';
  end if;

  update public.bank_balances
     set balance = case when p_action = 'add' then balance + p_amount else balance - p_amount end,
         updated_at = now()
   where guild_id = p_guild_id and user_id = p_target_id;

  insert into public.bank_ledger (guild_id, actor_id, target_id, action, amount)
  values (p_guild_id, p_actor_id, p_target_id, p_action, p_amount);

  return jsonb_build_object('ok', true, 'action', p_action, 'amount', p_amount);
end;
$$;

create or replace function public.transfer_bank_balance(
  p_guild_id text,
  p_actor_id text,
  p_target_id text,
  p_amount bigint
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_balance bigint;
begin
  if p_amount is null or p_amount <= 0 or p_actor_id = p_target_id then
    raise exception 'INVALID_TRANSFER';
  end if;

  insert into public.bank_balances (guild_id, user_id)
  values (p_guild_id, p_actor_id), (p_guild_id, p_target_id)
  on conflict (guild_id, user_id) do nothing;

  perform user_id
    from public.bank_balances
   where guild_id = p_guild_id and user_id in (p_actor_id, p_target_id)
   order by user_id
   for update;

  select balance into v_actor_balance
    from public.bank_balances
   where guild_id = p_guild_id and user_id = p_actor_id;

  if v_actor_balance < p_amount then
    raise exception 'INSUFFICIENT_FUNDS';
  end if;

  update public.bank_balances
     set balance = balance - p_amount, updated_at = now()
   where guild_id = p_guild_id and user_id = p_actor_id;

  update public.bank_balances
     set balance = balance + p_amount, updated_at = now()
   where guild_id = p_guild_id and user_id = p_target_id;

  insert into public.bank_ledger (guild_id, actor_id, target_id, action, amount)
  values (p_guild_id, p_actor_id, p_target_id, 'transfer', p_amount);

  return jsonb_build_object('ok', true, 'amount', p_amount);
end;
$$;

alter table public.bot_state enable row level security;
alter table public.identities enable row level security;
alter table public.bank_balances enable row level security;
alter table public.bank_ledger enable row level security;

grant all on public.bot_state, public.identities, public.bank_balances, public.bank_ledger to service_role;
revoke all on public.bot_state, public.identities, public.bank_balances, public.bank_ledger from anon, authenticated;

revoke all on function public.adjust_bank_balance(text,text,text,bigint,text) from public, anon, authenticated;
revoke all on function public.transfer_bank_balance(text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.adjust_bank_balance(text,text,text,bigint,text) to service_role;
grant execute on function public.transfer_bank_balance(text,text,text,bigint) to service_role;
