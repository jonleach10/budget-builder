-- Adds the sixteen default categories to a new, empty project.
--
-- When it's needed: once, for a project with no categories. Delete All Data
-- keeps categories, so don't run it after that. A restore brings categories
-- back from the backup, so don't run it before or after one.
--
-- How to run it:
--   1. Run every migration, and create your login.
--   2. In the Supabase dashboard, open the SQL Editor and start a new query.
--   3. Paste this whole file and click Run.
--   4. Delete the query if the dashboard saved it.
--
-- There's nothing to fill in, so no private copy to make or delete: a new
-- project has exactly one login, and this finds it. It stops with an error, and
-- adds nothing, if there isn't exactly one login or if it has categories already.
--
-- The app adds the rest: it asks for your countries when you first log in, and
-- you add your accounts there.
--
-- This file isn't a migration. Keep it out of the migrations folder, which runs
-- before any login exists. The names match DEFAULT_CATEGORIES in
-- features/budget/budget.ts, and supabase/tests/setupTemplate.test.ts checks that.

do $$
declare
  v_logins bigint;
  v_owner uuid;
begin
  select count(*) into v_logins from auth.users;
  if v_logins <> 1 then
    raise exception 'Nothing was added. This needs exactly one login, found %.', v_logins;
  end if;

  select id into strict v_owner from auth.users;
  if exists (select 1 from public.categories where user_id = v_owner) then
    raise exception 'Nothing was added. This login already has categories.';
  end if;

  insert into public.categories (user_id, name, position)
  select v_owner, category.name, category.place - 1
  from unnest(array[
    'Housing',
    'Utilities & phone',
    'Groceries',
    'Dining',
    'Transport',
    'Travel',
    'Health',
    'Insurance',
    'Shopping',
    'Leisure & fitness',
    'Education',
    'Loans',
    'Taxes',
    'Fees',
    'Cash',
    'Personal allowance'
  ]) with ordinality as category (name, place);
end
$$;
