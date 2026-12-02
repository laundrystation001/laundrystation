alter table public.laundry_requests add column intake_operation uuid unique;

create table public.laundry_intake_limits (
  key text primary key,
  started_at timestamptz not null,
  count integer not null
);
alter table public.laundry_intake_limits enable row level security;
revoke all on public.laundry_intake_limits from public, anon, authenticated;

create function public.laundry_submit_request(operation_id uuid, address_hash text, payload jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  bucket text;
  hits integer;
begin
  if operation_id is null or address_hash is null or address_hash !~ '^[a-f0-9]{64}$'
    or payload->>'phone' is null or (payload->>'phone') !~ '^[6-9][0-9]{9}$'
    or (payload->>'handoff' = 'Pickup' and length(trim(coalesce(payload->>'area', ''))) = 0) then
    raise exception 'Invalid request.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(1929107838);
  if exists (select 1 from public.laundry_requests where intake_operation = operation_id) then return true; end if;

  delete from public.laundry_intake_limits where started_at < now() - interval '15 minutes';
  foreach bucket in array array['ip:' || address_hash, 'phone:' || (payload->>'phone')] loop
    insert into public.laundry_intake_limits as limits values (bucket, now(), 1)
    on conflict (key) do update set count = limits.count + 1
    returning count into hits;
    if hits > 6 then raise exception 'Too many requests.' using errcode = 'PGR01'; end if;
  end loop;
  insert into public.laundry_requests (intake_operation, customer, phone, shop, service, handoff, area, time, notes)
  values (operation_id, trim(payload->>'customer'), payload->>'phone', payload->>'shop', payload->>'service',
    payload->>'handoff', coalesce(payload->>'area', ''), coalesce(payload->>'time', ''), coalesce(payload->>'notes', ''));
  return true;
end;
$$;
revoke all on function public.laundry_submit_request(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.laundry_submit_request(uuid, text, jsonb) to service_role;
