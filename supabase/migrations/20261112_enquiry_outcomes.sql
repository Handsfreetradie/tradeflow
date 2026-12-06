-- Enquiry outcomes: "dismissed" becomes "unsuccessful", plus a reason and a first-contact time for reporting.
-- Run once in the Supabase SQL editor (project kzxjmptixbdsfugoilgv). Safe to re-run.

alter table public.enquiries add column if not exists lost_reason text;
alter table public.enquiries add column if not exists contacted_at timestamptz;

-- Swap the old status rule (new/contacted/converted/dismissed) for the new one.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.enquiries'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.enquiries drop constraint %I', c.conname);
  end loop;
end $$;

update public.enquiries set status = 'unsuccessful' where status = 'dismissed';

alter table public.enquiries
  add constraint enquiries_status_check check (status in ('new', 'contacted', 'converted', 'unsuccessful'));

-- Check: every enquiry should now be one of the four statuses.
select status, count(*) from public.enquiries group by status order by status;

-- Check: the owner must be allowed to delete. Expect a policy whose cmd is ALL or DELETE.
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'enquiries';
