-- Reimbursements: money another person pays back, linked to the payments it
-- covers. Adds one more type for a row, one table, two functions and a trigger. No stored
-- row changes, and the app that's live before this works with it.
--
-- Undo: a new migration with the lines below, once the app is back on a version
-- from before this one, and after undoing anything that builds on it. Save a copy
-- of reimbursement_links first, because nothing else holds which row paid back which.
-- undo: begin;
-- undo: drop function public.set_reimbursement(uuid, jsonb);
-- undo: drop trigger links_go_through_set_reimbursement on public.transactions;
-- undo: drop table public.reimbursement_links;
-- undo: drop function public.refuse_reimbursement_with_old_links();
-- undo: update public.transactions set type = null where type = 'reimbursement';
-- undo: alter table public.transactions
-- undo:   drop constraint reimbursement_is_money_in,
-- undo:   drop constraint transactions_user_id_id_currency_key,
-- undo:   drop constraint transactions_type_check,
-- undo:   add constraint transactions_type_check
-- undo:     check (type in ('spending', 'income', 'transfer', 'saved', 'personal'));
-- undo: commit;


alter table public.transactions
  drop constraint transactions_type_check,
  add constraint transactions_type_check check (
    type in ('spending', 'income', 'transfer', 'saved', 'personal', 'reimbursement')
  ),
  add constraint reimbursement_is_money_in
    check (type is distinct from 'reimbursement' or amount_minor > 0),
  -- Lets a link name the user and the currency too, so it can't point at another
  -- user's row or hold an amount in a currency the row isn't in.
  add constraint transactions_user_id_id_currency_key unique (user_id, id, currency);

create table public.reimbursement_links (
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  reimbursement_id uuid not null,
  payment_id uuid not null,
  -- The part of the reimbursement used here, in its currency.
  amount_minor public.minor_units not null check (amount_minor > 0),
  currency public.currency_code not null,
  -- What comes off the payment, in the payment's currency.
  counted_minor public.minor_units not null check (counted_minor > 0),
  counted_currency public.currency_code not null,
  primary key (user_id, reimbursement_id, payment_id),
  constraint links_reimbursement_fkey foreign key (user_id, reimbursement_id, currency)
    references public.transactions (user_id, id, currency) on delete cascade,
  constraint links_payment_fkey foreign key (user_id, payment_id, counted_currency)
    references public.transactions (user_id, id, currency) on delete cascade,
  constraint link_joins_two_rows check (reimbursement_id <> payment_id),
  constraint one_currency_counts_one_to_one
    check (currency <> counted_currency or amount_minor = counted_minor)
);

create index reimbursement_links_by_payment
  on public.reimbursement_links (user_id, payment_id);

-- The same access as every other table, but no update: a row's links are replaced whole.
revoke all on public.reimbursement_links from anon, authenticated;
alter table public.reimbursement_links enable row level security;

create policy owner_only on public.reimbursement_links
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy requires_mfa on public.reimbursement_links
  as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');

grant select, insert, delete on public.reimbursement_links to authenticated;

-- While a row isn't a reimbursement, its links hold nothing, and other ones can
-- fill the same payment. A plain edit of its type would bring the old links back
-- past what's left. set_reimbursement clears them first, so it gets through.
create function public.refuse_reimbursement_with_old_links()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.reimbursement_links
    where reimbursement_id = new.id
  ) then
    raise exception 'That row has old links. Choose its payments again.'
      using errcode = '23514';
  end if;
  return new;
end
$$;

revoke execute on function public.refuse_reimbursement_with_old_links()
  from public, anon, authenticated;

create trigger links_go_through_set_reimbursement
  before update of type on public.transactions
  for each row
  when (new.type = 'reimbursement' and old.type is distinct from 'reimbursement')
  execute function public.refuse_reimbursement_with_old_links();

-- Makes a row a reimbursement and replaces its links, all or nothing. p_links is
-- a list of { payment_id, amount_minor, counted_minor }. An empty list leaves
-- the reimbursement waiting for its payment, and the app counts it as income
-- until then. Nothing else removes a link but deleting a row: changing a row's
-- type or hiding it keeps them, and the app ignores them meanwhile.
create function public.set_reimbursement(p_reimbursement_id uuid, p_links jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_money_in public.transactions%rowtype;
  v_stored integer;
begin
  -- Locked in ID order, so two calls can't both use up one payment, or deadlock.
  perform 1
  from public.transactions
  where id = p_reimbursement_id
    or id in (
      select part.payment_id
      from jsonb_to_recordset(p_links) as part (payment_id uuid)
    )
  order by id
  for update;

  select * into v_money_in
  from public.transactions
  where id = p_reimbursement_id;

  if not found then
    raise exception 'This session can''t use that row.' using errcode = '42501';
  end if;
  if v_money_in.amount_minor <= 0
    or v_money_in.hidden
    or v_money_in.transfer_pair_id is not null
  then
    raise exception 'That row can''t be a reimbursement.' using errcode = '23514';
  end if;

  delete from public.reimbursement_links
  where reimbursement_id = p_reimbursement_id;

  update public.transactions
  set type = 'reimbursement',
      category_id = null,
      category_source = null,
      suggested_category_id = null
  where id = p_reimbursement_id;

  insert into public.reimbursement_links
    (reimbursement_id, payment_id, amount_minor, currency, counted_minor, counted_currency)
  select p_reimbursement_id, payment.id, part.amount_minor, v_money_in.currency,
    part.counted_minor, payment.currency
  from jsonb_to_recordset(p_links)
    as part (payment_id uuid, amount_minor bigint, counted_minor bigint)
  join public.transactions as payment on payment.id = part.payment_id;
  get diagnostics v_stored = row_count;

  -- Everything from here is checked after writing. Raising undoes it all.
  -- A payment this session can't see drops out of the join above.
  if v_stored is distinct from jsonb_array_length(p_links) then
    raise exception 'This session can''t use a payment on the list.' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.reimbursement_links as link
    join public.transactions as payment on payment.id = link.payment_id
    where link.reimbursement_id = p_reimbursement_id
      and (
        payment.type is distinct from 'spending'
        or payment.hidden
        or payment.amount_minor >= 0
      )
  ) then
    raise exception 'A link names a row that isn''t a payment it can cover.'
      using errcode = '23514';
  end if;

  -- Both amounts have to be worth the same at the rates locked on their rows, but
  -- for the rounding of one cent. So two swapped or mistyped amounts are refused.
  if exists (
    select 1
    from public.reimbursement_links as link
    join public.transactions as payment on payment.id = link.payment_id
    where link.reimbursement_id = p_reimbursement_id
      and link.currency <> link.counted_currency
      and abs(
        link.amount_minor * v_money_in.base_rate::numeric
        - link.counted_minor * payment.base_rate::numeric
      ) > greatest(v_money_in.base_rate::numeric, payment.base_rate::numeric)
  ) then
    raise exception 'The two amounts of a link aren''t worth the same.'
      using errcode = '23514';
  end if;

  if (
    select coalesce(sum(link.amount_minor), 0)
    from public.reimbursement_links as link
    where link.reimbursement_id = p_reimbursement_id
  ) > v_money_in.amount_minor then
    raise exception 'The parts add up to more than the reimbursement.'
      using errcode = '23514';
  end if;

  -- A hidden reimbursement still holds its part, so unhiding it can't take a
  -- payment below zero. A link kept on a row that's no longer a reimbursement
  -- holds nothing: that row can only come back through this function, as the
  -- trigger above makes sure.
  if exists (
    select 1
    from public.reimbursement_links as link
    join public.transactions as payment on payment.id = link.payment_id
    join public.transactions as money_in on money_in.id = link.reimbursement_id
    where money_in.type = 'reimbursement'
      and link.payment_id in (
        select mine.payment_id
        from public.reimbursement_links as mine
        where mine.reimbursement_id = p_reimbursement_id
      )
    group by payment.id, payment.amount_minor
    having sum(link.counted_minor) > -payment.amount_minor
  ) then
    raise exception 'The parts add up to more than a payment.'
      using errcode = '23514';
  end if;
end
$$;

-- Postgres gives every new function to public, and Supabase can add anon.
revoke execute on function public.set_reimbursement(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.set_reimbursement(uuid, jsonb) to authenticated;
