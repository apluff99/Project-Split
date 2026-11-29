-- Split migration 003: let either roommate edit expenses (safe to run more than once)
alter table public.expenses add column if not exists updated_at timestamptz;
alter table public.expenses add column if not exists updated_by uuid references auth.users(id);

-- Stamp who edited and when (set by the database, can't be faked by the app)
create or replace function public.stamp_expense_edit()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
drop trigger if exists expenses_stamp_edit on public.expenses;
create trigger expenses_stamp_edit before update on public.expenses
  for each row execute function public.stamp_expense_edit();

-- Only these columns can be changed; split, creator and timestamps stay fixed
revoke update on public.expenses from authenticated, anon;
grant update (description, amount_cents, owed_cents, mode, category, paid_by, spent_on)
  on public.expenses to authenticated;

drop policy if exists "members edit expenses" on public.expenses;
create policy "members edit expenses" on public.expenses
  for update to authenticated
  using (public.is_member(split_id))
  with check (public.is_member(split_id) and public.is_member(split_id, paid_by));

select 'ok' as migration_003;
