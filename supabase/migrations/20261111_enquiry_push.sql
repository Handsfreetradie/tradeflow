-- Ping the owner's phone when a new enquiry arrives. Uses the same vault secret as the job push.
-- A failure here must never block the enquiry itself from being saved.
create or replace function public.notify_new_enquiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_trigger_secret';
    perform net.http_post(
      url := 'https://kzxjmptixbdsfugoilgv.supabase.co/functions/v1/send-enquiry-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      body := jsonb_build_object('enquiry_id', new.id)
    );
  exception when others then
    raise warning 'enquiry push failed: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists trg_notify_new_enquiry on public.enquiries;
create trigger trg_notify_new_enquiry
after insert on public.enquiries
for each row execute function public.notify_new_enquiry();
