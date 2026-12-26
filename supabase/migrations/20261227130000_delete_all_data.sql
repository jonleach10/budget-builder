-- For the Data section in Settings: one function that deletes the owner's data, and
-- when a backup was last tried and last worked. Running this deletes nothing, and
-- nothing in the app calls the function yet. No stored value changes. The app that's
-- live before this works with it, but its backup refuses to make a file.
--
-- Undo: a new migration with the lines below, once the app is back on a version
-- from before this one.
-- undo: begin;
-- undo: drop function public.delete_all_data();
-- undo: alter table public.settings
-- undo:   drop column backup_succeeded_at,
-- undo:   drop column backup_attempted_at;
-- undo: commit;

-- Empty until a backup has been tried, and until one has worked.
alter table public.settings
  add column backup_attempted_at timestamptz,
  add column backup_succeeded_at timestamptz;

-- Deletes everything imported or entered, all of it or none of it, and only the
-- caller's own. Accounts, categories, settings and the login stay, so the owner can
-- import again. It can't be undone. The bank's rows can be imported again, but the
-- owner's own work, such as each row's category, the rules and trips, is only in a backup.
create function public.delete_all_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
begin
  -- Without a code, row-level security would hide every row, and this would delete
  -- nothing and report success. A secret key has no user, so it stops here too.
  if v_owner is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'This session can''t delete the data.' using errcode = '42501';
  end if;

  -- Reimbursement links and split parts go with their rows, trip categories with their trip.
  delete from public.transactions where user_id = v_owner;
  delete from public.trips where user_id = v_owner;
  delete from public.savings_balances where user_id = v_owner;
  delete from public.rules where user_id = v_owner;
  delete from public.budget_amounts where user_id = v_owner;
  delete from public.fx_rates where user_id = v_owner;
end
$$;

-- Postgres gives every new function to public, and Supabase can add anon.
revoke execute on function public.delete_all_data()
  from public, anon, authenticated;
grant execute on function public.delete_all_data() to authenticated;
