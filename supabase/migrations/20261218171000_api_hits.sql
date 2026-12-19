-- Rate limit for the AI functions that survives restarts and scaling (the in-memory one is per instance).
-- Called only by the Edge Functions with the service role key.
create or replace function public.api_hit(p_ip text, p_kind text, p_max10 int, p_maxday int) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_10 int; v_day int;
begin
  select count(*) filter (where at > now() - interval '10 minutes'), count(*) into v_10, v_day
    from write_log where ip is not distinct from p_ip and kind = p_kind and at > now() - interval '1 day';
  if v_10 >= p_max10 or v_day >= p_maxday then return false; end if;
  insert into write_log (ip, kind) values (p_ip, p_kind);
  if random() < 0.01 then delete from write_log where at < now() - interval '2 days'; end if;
  return true;
end $$;
revoke execute on function public.api_hit(text, text, int, int) from public, anon, authenticated;
grant execute on function public.api_hit(text, text, int, int) to service_role;
grant all on public.write_log, public.security_events to service_role;
grant usage on all sequences in schema public to service_role;
notify pgrst, 'reload schema';
