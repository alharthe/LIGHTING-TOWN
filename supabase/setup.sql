-- LIGHTING TOWN BOT - Supabase bootstrap
-- Run once in Supabase SQL Editor. Keep the service-role key only in Railway Variables.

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

create or replace function public.adjust_bank_balance(
  p_guild_id text,
  p_actor_id text,
  p_target_id text,
  p_amount bigint,
  p_action text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_action not in ('add', 'deduct') then
    raise exception 'INVALID_ACTION';
  end if;

  insert into public.bank_balances (guild_id, user_id)
  values (p_guild_id, p_target_id)
  on conflict (guild_id, user_id) do nothing;

  if p_action = 'add' then
    update public.bank_balances
       set balance = balance + p_amount, updated_at = now()
     where guild_id = p_guild_id and user_id = p_target_id;
  else
    update public.bank_balances
       set balance = balance - p_amount, updated_at = now()
     where guild_id = p_guild_id and user_id = p_target_id
       and balance >= p_amount;
    if not found then
      raise exception 'INSUFFICIENT_FUNDS';
    end if;
  end if;
end;
$$;

create or replace function public.transfer_bank_balance(
  p_guild_id text,
  p_actor_id text,
  p_target_id text,
  p_amount bigint
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_actor_id = p_target_id then
    raise exception 'SELF_TRANSFER';
  end if;

  insert into public.bank_balances (guild_id, user_id)
  values (p_guild_id, p_actor_id)
  on conflict (guild_id, user_id) do nothing;

  -- The recipient must already have an account; the bot resolves it by account ID.
  update public.bank_balances
     set balance = balance - p_amount, updated_at = now()
   where guild_id = p_guild_id and user_id = p_actor_id
     and balance >= p_amount;
  if not found then
    raise exception 'INSUFFICIENT_FUNDS';
  end if;

  update public.bank_balances
     set balance = balance + p_amount, updated_at = now()
   where guild_id = p_guild_id and user_id = p_target_id;
  if not found then
    raise exception 'RECIPIENT_NOT_FOUND';
  end if;
end;
$$;

alter table public.bot_state enable row level security;
alter table public.identities enable row level security;
alter table public.bank_balances enable row level security;

grant all on public.bot_state, public.identities, public.bank_balances to service_role;
revoke all on public.bot_state, public.identities, public.bank_balances from anon, authenticated;
revoke all on function public.adjust_bank_balance(text,text,text,bigint,text) from public, anon, authenticated;
revoke all on function public.transfer_bank_balance(text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.adjust_bank_balance(text,text,text,bigint,text) to service_role;
grant execute on function public.transfer_bank_balance(text,text,text,bigint) to service_role;
