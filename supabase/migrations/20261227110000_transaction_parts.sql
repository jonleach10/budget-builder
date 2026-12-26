-- Splits: one bank charge divided into parts, each with its own category. Adds
-- one more type for a row, one table, two functions and four triggers. The bank row keeps its
-- amount. No stored row changes, and the app that's live before this works with it.
--
-- Undo: a new migration with the lines below, once the app is back on a version
-- from before this one. Undo this before trips and reimbursements. Save a copy of
-- transaction_parts first, because nothing else holds the parts.
-- undo: begin;
-- undo: drop trigger new_split_adds_up on public.transactions;
-- undo: drop trigger changed_split_adds_up on public.transactions;
-- undo: drop function public.set_split(uuid, jsonb);
-- undo: drop table public.transaction_parts;
-- undo: drop function public.check_split_adds_up();
-- undo: update public.transactions set type = 'spending' where type = 'split';
-- undo: alter table public.transactions
-- undo:   drop constraint split_row_has_no_trip,
-- undo:   drop constraint transactions_type_check,
-- undo:   add constraint transactions_type_check check (
-- undo:     type in ('spending', 'income', 'transfer', 'saved', 'personal', 'reimbursement')
-- undo:   );
-- undo: commit;

alter table public.transactions
  drop constraint transactions_type_check,
  add constraint transactions_type_check check (
    type in ('spending', 'income', 'transfer', 'saved', 'personal', 'reimbursement', 'split')
  ),
  -- Its parts have trips instead, so no trip can count the charge twice.
  add constraint split_row_has_no_trip
    check (type is distinct from 'split' or trip_id is null);

create table public.transaction_parts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  transaction_id uuid not null,
  position integer not null check (position >= 0),
  -- Signed like the bank row, and in its currency.
  amount_minor public.minor_units not null check (amount_minor <> 0),
  currency public.currency_code not null,
  type text not null check (type in ('spending', 'personal')),
  category_id uuid,
  -- The owner's name for it, as a row's note is.
  note public.filled_text,
  -- Its own, so parts of one charge can belong to different trips.
  trip_id uuid,
  trip_category_id uuid,
  unique (user_id, transaction_id, position),
  constraint parts_transaction_fkey foreign key (user_id, transaction_id, currency)
    references public.transactions (user_id, id, currency) on delete cascade,
  constraint parts_category_fkey foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict,
  constraint parts_trip_fkey foreign key (user_id, trip_id)
    references public.trips (user_id, id) on delete set null (trip_id),
  constraint parts_trip_category_fkey foreign key (user_id, trip_id, trip_category_id)
    references public.trip_categories (user_id, trip_id, id) on delete set null (trip_category_id),
  constraint part_trip_category_needs_a_trip
    check (trip_category_id is null or trip_id is not null),
  constraint spending_parts_have_a_category
    check ((type = 'spending') = (category_id is not null))
);

create index transaction_parts_by_category
  on public.transaction_parts (user_id, category_id);

create index transaction_parts_by_trip on public.transaction_parts (user_id, trip_id)
  where trip_id is not null;

create trigger part_trip_category_follows_trip
  before update of trip_id on public.transaction_parts
  for each row
  when (new.trip_id is null)
  execute function public.clear_trip_category();

-- The same access as every other table, but only a part's trip can be changed in
-- place. Everything else is replaced whole.
revoke all on public.transaction_parts from anon, authenticated;
alter table public.transaction_parts enable row level security;

create policy owner_only on public.transaction_parts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy requires_mfa on public.transaction_parts
  as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');

grant select, insert, delete on public.transaction_parts to authenticated;
grant update (trip_id, trip_category_id) on public.transaction_parts to authenticated;

-- Runs as a save ends, whoever made it: a split row has two or more parts, all
-- with its sign, that add up to it, and any other row has none.
create function public.check_split_adds_up()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_row public.transactions%rowtype;
  v_parts bigint;
  v_sum numeric;
  v_same_sign boolean;
begin
  -- A restore sends rows and parts in separate requests, so its first ones can't
  -- add up yet. It checks the file before it writes anything.
  if current_user = 'service_role' then
    return null;
  end if;

  if tg_table_name = 'transactions' then
    v_id := new.id;
  elsif tg_op = 'DELETE' then
    v_id := old.transaction_id;
  else
    v_id := new.transaction_id;
  end if;

  select * into v_row from public.transactions where id = v_id;
  -- The row was deleted, and its parts with it.
  if not found then
    return null;
  end if;

  select count(*), coalesce(sum(part.amount_minor), 0),
    coalesce(bool_and((part.amount_minor < 0) = (v_row.amount_minor < 0)), true)
  into v_parts, v_sum, v_same_sign
  from public.transaction_parts as part
  where part.transaction_id = v_id;

  if v_row.type = 'split' then
    if v_parts < 2 or v_sum <> v_row.amount_minor or not v_same_sign then
      raise exception 'The parts don''t add up to the row.' using errcode = '23514';
    end if;
  elsif v_parts > 0 then
    raise exception 'Only a split row can have parts.' using errcode = '23514';
  end if;
  return null;
end
$$;

revoke execute on function public.check_split_adds_up()
  from public, anon, authenticated;

create constraint trigger parts_add_up
  after insert or update or delete on public.transaction_parts
  deferrable initially deferred
  for each row execute function public.check_split_adds_up();

-- Two triggers, because an insert has no old row. Neither runs for other rows.
create constraint trigger new_split_adds_up
  after insert on public.transactions
  deferrable initially deferred
  for each row when (new.type = 'split')
  execute function public.check_split_adds_up();

create constraint trigger changed_split_adds_up
  after update of type, amount_minor on public.transactions
  deferrable initially deferred
  for each row when (old.type = 'split' or new.type = 'split')
  execute function public.check_split_adds_up();

-- Replaces a row's parts, all or nothing. p_parts is a list, in order, of
-- { amount_minor, type, category_id, note, trip_id, trip_category_id }. A part has
-- both trip fields, null for none, or neither. With neither it gets the row's trip,
-- and is refused when the stored parts are in different ones. An empty list takes the
-- split away and leaves the row in review, as spending with no category.
create function public.set_split(p_transaction_id uuid, p_parts jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.transactions%rowtype;
begin
  -- Locked, so a reimbursement can't be linked to it meanwhile.
  select * into v_row
  from public.transactions
  where id = p_transaction_id
  for update;

  if not found then
    raise exception 'This session can''t use that row.' using errcode = '42501';
  end if;
  if v_row.hidden
    or v_row.transfer_pair_id is not null
    or (v_row.type is not null and v_row.type not in ('spending', 'personal', 'split'))
  then
    raise exception 'That row can''t be split.' using errcode = '23514';
  end if;
  -- An old tab can ask for this, and it would clear the row's category.
  if jsonb_array_length(p_parts) = 0 and v_row.type is distinct from 'split' then
    raise exception 'That row isn''t split.' using errcode = '23514';
  end if;
  -- One field without the other would clear the other without a word.
  if exists (
    select 1
    from jsonb_array_elements(p_parts) as element (part)
    where (element.part ? 'trip_id') <> (element.part ? 'trip_category_id')
  ) then
    raise exception 'A part has to name both its trip and its trip category, or neither.'
      using errcode = '23514';
  end if;
  if exists (
    select 1
    from public.reimbursement_links as link
    join public.transactions as money_in on money_in.id = link.reimbursement_id
    where link.payment_id = p_transaction_id
      and money_in.type = 'reimbursement'
  ) then
    raise exception 'That row has a reimbursement linked.' using errcode = '23514';
  end if;

  -- A split row's trip is the one all its parts share, or none. Without this, an
  -- edit that doesn't mention trips, or taking the split away, would leave the trip.
  if v_row.type = 'split' then
    select
      case when count(*) = count(trip_id) and count(distinct trip_id) = 1
        then (array_agg(trip_id))[1] end,
      case when count(*) = count(trip_category_id) and count(distinct trip_category_id) = 1
        then (array_agg(trip_category_id))[1] end
    into v_row.trip_id, v_row.trip_category_id
    from public.transaction_parts
    where transaction_id = p_transaction_id;

    -- When the parts differ there is no one trip to keep, so a part that mentions
    -- none would lose its own without a word.
    if exists (
      select 1
      from public.transaction_parts as part
      where part.transaction_id = p_transaction_id
        and (part.trip_id is distinct from v_row.trip_id
          or part.trip_category_id is distinct from v_row.trip_category_id)
    ) and exists (
      select 1
      from jsonb_array_elements(p_parts) as element (part)
      where not element.part ? 'trip_id'
    ) then
      raise exception 'The parts differ in trip or trip category, so each one has to name its own.'
        using errcode = '23514';
    end if;
  end if;

  delete from public.transaction_parts where transaction_id = p_transaction_id;

  insert into public.transaction_parts
    (transaction_id, position, amount_minor, currency, type, category_id, note,
     trip_id, trip_category_id)
  select p_transaction_id, element.position - 1,
    (element.part ->> 'amount_minor')::bigint, v_row.currency,
    element.part ->> 'type', (element.part ->> 'category_id')::uuid,
    element.part ->> 'note',
    case when element.part ? 'trip_id'
      then (element.part ->> 'trip_id')::uuid else v_row.trip_id end,
    case when element.part ? 'trip_id'
      then (element.part ->> 'trip_category_id')::uuid else v_row.trip_category_id end
  from jsonb_array_elements(p_parts) with ordinality as element (part, position);

  update public.transactions
  set type = case when jsonb_array_length(p_parts) = 0 then 'spending' else 'split' end,
      category_id = null,
      category_source = null,
      suggested_category_id = null,
      trip_id = case when jsonb_array_length(p_parts) = 0 then v_row.trip_id end,
      trip_category_id = case when jsonb_array_length(p_parts) = 0 then v_row.trip_category_id end
  where id = p_transaction_id;
end
$$;

-- Postgres gives every new function to public, and Supabase can add anon.
revoke execute on function public.set_split(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.set_split(uuid, jsonb) to authenticated;
