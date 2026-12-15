-- Which countries an owner budgets in: the US alone, or the US and Germany.
-- Null means the owner hasn't chosen yet, and the app asks on first sign-in.
-- The settings table already has row-level security and grants from the first
-- schema, and they cover a new column.
alter table public.settings
  add column countries text
    constraint countries_is_known check (countries in ('us-only', 'us-and-germany'));

-- An owner who already has a German account keeps both countries and is never
-- asked. Nothing else changes for them.
insert into public.settings (user_id, countries)
select distinct user_id, 'us-and-germany'
from public.accounts
where country = 'DE'
on conflict (user_id) do update
  set countries = excluded.countries
  where public.settings.countries is null;
