-- Split: two-roommate expense tracker
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Safe to run once on a fresh project.

-- ---------- Tables ----------
create table public.splits (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.split_members (
  split_id     uuid not null references public.splits(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  joined_at    timestamptz not null default now(),
  primary key (split_id, user_id)
);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  split_id     uuid not null references public.splits(id) on delete cascade,
  description  text not null check (char_length(description) between 1 and 120),
  amount_cents integer not null check (amount_cents > 0),
  -- what the person who did NOT pay owes the payer for this expense
  owed_cents   integer not null check (owed_cents >= 0 and owed_cents <= amount_cents),
  mode         text not null check (mode in ('equal', 'percent', 'exact')),
  paid_by      uuid not null references auth.users(id),
  spent_on     date not null default current_date,
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now()
);

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  split_id     uuid not null references public.splits(id) on delete cascade,
  from_user    uuid not null references auth.users(id),
  to_user      uuid not null references auth.users(id),
  amount_cents integer not null check (amount_cents > 0),
  method       text not null check (method in ('Venmo', 'Zelle', 'Cash', 'Check', 'Other')),
  note         text check (note is null or char_length(note) <= 200),
  paid_on      date not null default current_date,
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  check (from_user <> to_user)
);

create index on public.split_members (user_id);
create index on public.expenses (split_id);
create index on public.payments (split_id);

-- ---------- Membership helper (security definer avoids RLS recursion) ----------
create or replace function public.is_member(sid uuid, uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from split_members where split_id = sid and user_id = uid);
$$;

-- ---------- Row level security ----------
alter table public.splits        enable row level security;
alter table public.split_members enable row level security;
alter table public.expenses      enable row level security;
alter table public.payments      enable row level security;

create policy "members read split" on public.splits
  for select to authenticated using (public.is_member(id));

create policy "members read members" on public.split_members
  for select to authenticated using (public.is_member(split_id));
create policy "rename yourself" on public.split_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "members read expenses" on public.expenses
  for select to authenticated using (public.is_member(split_id));
create policy "members add expenses" on public.expenses
  for insert to authenticated with check (
    created_by = auth.uid()
    and public.is_member(split_id)
    and public.is_member(split_id, paid_by)
  );
create policy "creator deletes expense" on public.expenses
  for delete to authenticated using (created_by = auth.uid());

create policy "members read payments" on public.payments
  for select to authenticated using (public.is_member(split_id));
create policy "members add payments" on public.payments
  for insert to authenticated with check (
    created_by = auth.uid()
    and public.is_member(split_id)
    and public.is_member(split_id, from_user)
    and public.is_member(split_id, to_user)
  );
create policy "creator deletes payment" on public.payments
  for delete to authenticated using (created_by = auth.uid());

-- ---------- Create / join (the only way to add members) ----------
create or replace function public.create_split(p_name text, p_display_name text)
returns public.splits
language plpgsql security definer set search_path = public
as $$
declare
  s     splits;
  code  text;
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from splits where invite_code = code);
  end loop;
  insert into splits (name, invite_code, created_by)
    values (trim(p_name), code, auth.uid()) returning * into s;
  insert into split_members (split_id, user_id, display_name)
    values (s.id, auth.uid(), trim(p_display_name));
  return s;
end;
$$;

create or replace function public.join_split(p_code text, p_display_name text)
returns public.splits
language plpgsql security definer set search_path = public
as $$
declare
  s splits;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  select * into s from splits where invite_code = upper(trim(p_code)) for update;
  if not found then raise exception 'No split found with that code'; end if;
  if exists (select 1 from split_members where split_id = s.id and user_id = auth.uid()) then
    return s;  -- already in it
  end if;
  if (select count(*) from split_members where split_id = s.id) >= 2 then
    raise exception 'That split already has two people';
  end if;
  insert into split_members (split_id, user_id, display_name)
    values (s.id, auth.uid(), trim(p_display_name));
  return s;
end;
$$;

revoke execute on function public.create_split(text, text) from public, anon;
revoke execute on function public.join_split(text, text)   from public, anon;
grant  execute on function public.create_split(text, text) to authenticated;
grant  execute on function public.join_split(text, text)   to authenticated;

-- ---------- Live updates ----------
alter publication supabase_realtime add table public.expenses, public.payments, public.split_members;
-- Split: give logged-in users access (row level security still limits them to their own split).
grant usage on schema public to authenticated;
grant select on public.splits to authenticated;
grant select, update (display_name) on public.split_members to authenticated;
grant select, insert, delete on public.expenses to authenticated;
grant select, insert, delete on public.payments to authenticated;
grant execute on function public.is_member(uuid, uuid) to authenticated;
revoke all on public.splits, public.split_members, public.expenses, public.payments from anon;

-- ---------- Migration 002: categories ----------
alter table public.expenses add column if not exists category text not null default 'Misc';
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (category in (
  'Electric', 'Gas', 'Water', 'Internet', 'Rent',
  'Groceries', 'Household & Hardware', 'Yard', 'Misc'
));

-- ---------- Migration 003: editing (see 003_edit_expenses.sql) ----------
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

