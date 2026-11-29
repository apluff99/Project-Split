-- Split migration 002: expense categories (safe to run more than once)
alter table public.expenses
  add column if not exists category text not null default 'Misc';

alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (category in (
  'Electric', 'Gas', 'Water', 'Internet', 'Rent',
  'Groceries', 'Household & Hardware', 'Yard', 'Misc'
));

-- File existing bills under the right category
update public.expenses set category = case
  when description ilike '%atmos%'                                   then 'Gas'
  when description ilike '%spectrum%'                                then 'Internet'
  when description ilike '%atlantic%' or description ilike '%ogre%'  then 'Electric'
  when description ilike '%water%'                                   then 'Water'
  else category
end
where category = 'Misc';

-- Check
select category, count(*) as bills, sum(amount_cents) / 100.0 as total
from public.expenses group by category order by category;
