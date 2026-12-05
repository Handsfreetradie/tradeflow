-- Website enquiries (e.g. from the DLEC site's Free Quote form).
-- Public site -> submit_website_enquiry(key, ...) -> row in enquiries. The key is a per-business secret that
-- lives only in the website's server env, so the public can't write to any other business or read anything back.
-- Run once in the Supabase SQL editor (project kzxjmptixbdsfugoilgv). Safe to re-run.

create table if not exists public.enquiries (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name        text not null,
  phone       text not null default '',
  email       text not null default '',
  suburb      text not null default '',
  service     text not null default '',
  message     text not null default '',
  source      text not null default 'website',
  status      text not null default 'new' check (status in ('new', 'contacted', 'converted', 'dismissed')),
  customer_id uuid references public.customers(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists enquiries_business_created_idx on public.enquiries (business_id, created_at desc);

create table if not exists public.enquiry_keys (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  key         text not null unique,
  created_at  timestamptz not null default now()
);

alter table public.enquiries enable row level security;
alter table public.enquiry_keys enable row level security;

-- Copy the access rules from the expenses table (owner-only, scoped to the owner's business) onto both tables.
do $$
declare
  t text;
  p record;
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expenses') then
    raise exception 'No policies found on public.expenses - stopping so the new tables are not left unprotected';
  end if;

  foreach t in array array['enquiries', 'enquiry_keys'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;

    for p in select * from pg_policies where schemaname = 'public' and tablename = 'expenses' loop
      execute format(
        'create policy %I on public.%I as %s for %s to %s%s%s',
        p.policyname, t, p.permissive, p.cmd,
        array_to_string(p.roles, ', '),
        case when p.qual is not null then format(' using (%s)', p.qual) else '' end,
        case when p.with_check is not null then format(' with check (%s)', p.with_check) else '' end
      );
    end loop;
  end loop;
end $$;

-- Public intake: the only thing anon can do. Validates the key, trims/limits every field, inserts one row.
create or replace function public.submit_website_enquiry(
  p_key     text,
  p_name    text,
  p_phone   text,
  p_email   text,
  p_suburb  text,
  p_service text,
  p_message text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business uuid;
  v_id uuid;
begin
  select business_id into v_business from public.enquiry_keys where key = p_key;
  if v_business is null then
    raise exception 'invalid key' using errcode = '28000';
  end if;

  if length(btrim(coalesce(p_name, ''))) = 0 or length(btrim(coalesce(p_message, ''))) = 0 then
    raise exception 'name and message are required' using errcode = '22023';
  end if;

  -- Soft flood guard: no more than 30 website enquiries per business per hour.
  if (select count(*) from public.enquiries
      where business_id = v_business and source = 'website' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many enquiries' using errcode = '54000';
  end if;

  insert into public.enquiries (business_id, name, phone, email, suburb, service, message, source)
  values (
    v_business,
    left(btrim(p_name), 100),
    left(btrim(coalesce(p_phone, '')), 30),
    left(btrim(coalesce(p_email, '')), 200),
    left(btrim(coalesce(p_suburb, '')), 100),
    left(btrim(coalesce(p_service, '')), 60),
    left(btrim(p_message), 2000),
    'website'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_website_enquiry(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_website_enquiry(text, text, text, text, text, text, text) to anon, authenticated;

-- Check: tables should list the same kind of rules as expenses.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename in ('expenses', 'enquiries', 'enquiry_keys')
order by tablename, policyname;
