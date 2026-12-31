-- Savings balances the owner enters, because Commerzbank's files carry none. Adds
-- one table, and a key on accounts for it to name. No stored row changes, and the
-- app that's live before this works with it.
--
-- Undo: a new migration with the lines below, once the app is back on a version
-- from before this one. Save a copy of savings_balances first, because nothing
-- else holds what the owner entered.
-- undo: begin;
-- undo: drop table public.savings_balances;
-- undo: alter table public.accounts drop constraint accounts_user_id_id_currency_key;
-- undo: commit;

alter table public.accounts
  -- Lets a balance name the currency too, so it can't be in one the account isn't in.
  add constraint accounts_user_id_id_currency_key unique (user_id, id, currency);

create table public.savings_balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  account_id uuid not null,
  -- The balance is the one at the end of this day. The app refuses a day to come:
  -- a check here would refuse it by the database's clock, which is on another day
  -- than the owner's for an hour or two each night.
  balance_on date not null,
  -- Any sign, because an account can be overdrawn.
  amount_minor public.minor_units not null,
  currency public.currency_code not null,
  constraint one_balance_a_day unique (user_id, account_id, balance_on),
  constraint savings_balances_account_fkey foreign key (user_id, account_id, currency)
    references public.accounts (user_id, id, currency) on delete restrict
);

-- The same access as every other table.
revoke all on public.savings_balances from anon, authenticated;
alter table public.savings_balances enable row level security;

create policy owner_only on public.savings_balances
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy requires_mfa on public.savings_balances
  as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');

grant select, insert, update, delete on public.savings_balances to authenticated;
