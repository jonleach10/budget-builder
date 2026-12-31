-- Trips: rows grouped across months, with categories of the trip's own. Adds two
-- tables, two empty columns on transactions the owner can set, and one trigger. No
-- stored value changes, and the app that's live before this works with it, but for
-- its backup: that refuses to make a file while the database has columns it doesn't know.
--
-- Undo: a new migration with the lines below, once the app is back on a version
-- from before this one, and after undoing splits. Save a copy of both tables and of
-- each row's two columns first, because nothing else holds them.
-- undo: begin;
-- undo: drop trigger trip_category_follows_trip on public.transactions;
-- undo: drop function public.clear_trip_category();
-- undo: alter table public.transactions
-- undo:   drop column trip_category_id,
-- undo:   drop column trip_id;
-- undo: drop table public.trip_categories;
-- undo: drop table public.trips;
-- undo: commit;

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  name public.filled_text not null,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, name)
);

create table public.trip_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  trip_id uuid not null,
  name public.filled_text not null,
  position integer not null default 0,
  -- Null is no plan, which isn't the same as a plan of zero.
  planned_minor public.minor_units check (planned_minor >= 0),
  -- Only USD for now, because it's the one currency every row has an amount in.
  currency public.currency_code not null default 'USD' check (currency = 'USD'),
  unique (user_id, trip_id, id),
  unique (user_id, trip_id, name),
  foreign key (user_id, trip_id)
    references public.trips (user_id, id) on delete cascade
);

alter table public.transactions
  add column trip_id uuid,
  add column trip_category_id uuid,
  add constraint transactions_trip_fkey foreign key (user_id, trip_id)
    references public.trips (user_id, id) on delete set null (trip_id),
  -- Names the trip too, so a row can't hold another trip's category.
  add constraint transactions_trip_category_fkey
    foreign key (user_id, trip_id, trip_category_id)
    references public.trip_categories (user_id, trip_id, id)
    on delete set null (trip_category_id),
  add constraint trip_category_needs_a_trip
    check (trip_category_id is null or trip_id is not null);

create index transactions_by_trip on public.transactions (user_id, trip_id)
  where trip_id is not null;

-- Deleting a trip clears trip_id alone, which trip_category_needs_a_trip would
-- refuse. The same fix as category_source_follows_category.
create function public.clear_trip_category()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.trip_category_id := null;
  return new;
end
$$;

revoke execute on function public.clear_trip_category()
  from public, anon, authenticated;

create trigger trip_category_follows_trip
  before update of trip_id on public.transactions
  for each row
  when (new.trip_id is null)
  execute function public.clear_trip_category();

-- The same access as every other table.
revoke all on public.trips, public.trip_categories from anon, authenticated;
alter table public.trips enable row level security;
alter table public.trip_categories enable row level security;

create policy owner_only on public.trips
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy requires_mfa on public.trips
  as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');

create policy owner_only on public.trip_categories
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy requires_mfa on public.trip_categories
  as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');

grant select, insert, update, delete on public.trips, public.trip_categories
  to authenticated;
grant update (trip_id, trip_category_id) on public.transactions to authenticated;
