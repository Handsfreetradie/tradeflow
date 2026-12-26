-- Stops employees being able to read a job stage's claim amount (a price).
-- Run once in the Supabase SQL editor (project kzxjmptixbdsfugoilgv), AFTER the matching app update is live.
-- Safe to re-run. If any check fails, nothing is changed.

begin;

-- 1. What employees get instead: stages of jobs they're on, without the claim amount or invoice link.
--    Deliberately runs with the view owner's rights (like the other *_field_view views); jobs_field_view
--    does the "is this person on this job" check.
create or replace view public.job_stages_field_view with (security_invoker = off) as
select s.id, s.job_id, s.name, s.target_date, s.notes, s.status, s.completed_at, s.sort_order
from public.job_stages s
where s.job_id in (select v.id from public.jobs_field_view v);

revoke all on public.job_stages_field_view from public, anon, authenticated;
grant select on public.job_stages_field_view to authenticated;

-- 2. The full table is only readable by someone who can read the job itself (the owner).
--    Restrictive = applies on top of whatever rules already exist.
drop policy if exists "Stage prices are owner only" on public.job_stages;
create policy "Stage prices are owner only" on public.job_stages
  as restrictive for select to authenticated
  using (exists (select 1 from public.jobs j where j.id = job_stages.job_id));

-- 3. Ticking off a stage used to send the whole row back, price included. Keep the original function
--    but only let it be called through a wrapper that returns nothing.
do $$
begin
  if to_regprocedure('public.employee_update_stage_internal(uuid, boolean, text)') is null then
    if to_regprocedure('public.employee_update_stage(uuid, boolean, text)') is null then
      raise exception 'employee_update_stage(uuid, boolean, text) not found - nothing was changed';
    end if;
    if not (select prosecdef from pg_proc where oid = to_regprocedure('public.employee_update_stage(uuid, boolean, text)')) then
      raise exception 'employee_update_stage does not do its own access check - nothing was changed';
    end if;
    alter function public.employee_update_stage(uuid, boolean, text) rename to employee_update_stage_internal;
  end if;
end $$;

revoke all on function public.employee_update_stage_internal(uuid, boolean, text) from public, anon, authenticated;

create or replace function public.employee_update_stage(p_stage_id uuid, p_complete boolean default null, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.employee_update_stage_internal(p_stage_id => p_stage_id, p_complete => p_complete, p_notes => p_notes);
end $$;

revoke all on function public.employee_update_stage(uuid, boolean, text) from public, anon;
grant execute on function public.employee_update_stage(uuid, boolean, text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- Check: should list "Stage prices are owner only" as RESTRICTIVE.
select policyname, permissive, cmd from pg_policies where schemaname = 'public' and tablename = 'job_stages';
