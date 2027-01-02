-- A new transaction has to name an account its session can see, whichever way it's
-- added. import_transactions already checks the same for an import. No stored row
-- changes, and the app works the same before and after.
--
-- Undo: a new migration with the line below.
-- undo: drop policy account_is_visible on public.transactions;

-- The list of accounts is read once for each statement, not once for each row.
-- It goes through the rules on accounts, so it holds only the session's own.
create policy account_is_visible on public.transactions
  as restrictive
  for insert to authenticated
  with check (account_id in (select id from public.accounts));
