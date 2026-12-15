alter function public.laundry_write(text, uuid, jsonb) rename to laundry_write_legacy;

create or replace function public.laundry_write(action text, operation_id uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  member public.laundry_staff;
  fingerprint bytea;
  prior public.laundry_operations;
  booking public.laundry_orders;
  result jsonb;
begin
  if action <> 'deleteOrder' then
    return public.laundry_write_legacy(action, operation_id, payload);
  end if;

  member := public.laundry_require_staff();
  if operation_id is null or payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'Invalid operation.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(1929107837);
  fingerprint := sha256(convert_to(payload::text, 'UTF8'));
  select * into prior from public.laundry_operations where actor = member.id and operation = operation_id;
  if found then
    if prior.action <> action or prior.payload_hash <> fingerprint then
      raise exception 'This operation has already been used.' using errcode = '22023';
    end if;
    return prior.result;
  end if;

  if not member.can_manage_orders then
    raise exception 'Only the owner can delete orders.' using errcode = '42501';
  end if;

  select * into booking from public.laundry_orders where id = (payload->>'orderId')::uuid;
  if not found or booking.status is distinct from payload->>'expectedStatus'
    or booking.version is distinct from (payload->>'expectedVersion')::integer then
    raise exception 'The order has changed. Refresh and try again.';
  end if;

  update public.laundry_requests set "orderId" = null where "orderId" = booking.id;
  delete from public.laundry_payments where "orderId" = booking.id;
  delete from public.laundry_orders where id = booking.id;

  result := jsonb_build_object('id', booking.id, 'receipt', booking.receipt);
  insert into public.laundry_operations (actor, operation, action, payload_hash, result)
  values (member.id, operation_id, action, fingerprint, result);
  return result;
end;
$$;

revoke all on function public.laundry_write(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.laundry_write(text, uuid, jsonb) to authenticated;
