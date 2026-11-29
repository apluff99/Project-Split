-- Split: give logged-in users access (row level security still limits them to their own split).
grant usage on schema public to authenticated;
grant select on public.splits to authenticated;
grant select, update (display_name) on public.split_members to authenticated;
grant select, insert, delete on public.expenses to authenticated;
grant select, insert, delete on public.payments to authenticated;
grant execute on function public.is_member(uuid, uuid) to authenticated;
revoke all on public.splits, public.split_members, public.expenses, public.payments from anon;
