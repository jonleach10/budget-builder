-- A stored account can be renamed, and nothing else about it can change. An
-- import finds an account by its format, currency and last four digits, so a
-- changed one would orphan its rows. Until now only the app held this.
--
-- Undo: grant update on public.accounts to authenticated;
revoke update on public.accounts from authenticated;
grant update (name) on public.accounts to authenticated;
