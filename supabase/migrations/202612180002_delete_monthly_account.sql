do $migration$
begin
  if to_regprocedure('public.laundry_write_before_monthly_delete(text,uuid,jsonb)') is null then
    alter function public.laundry_write(text, uuid, jsonb)
      rename to laundry_write_before_monthly_delete;
  end if;
end;
$migration$;

create or replace function public.laundry_write(action text, operation_id uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  member public.laundry_staff;
  fingerprint bytea;
  prior public.laundry_operations;
  account public.laundry_monthly_accounts;
  result jsonb;
begin
  if action <> 'deleteMonthlyAccount' then
    return public.laundry_write_before_monthly_delete(action, operation_id, payload);
  end if;

  member := public.laundry_require_staff();
  if not member.can_manage_orders then
    raise exception 'Only the owner can delete monthly customers.' using errcode = '42501';
  end if;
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

  select * into account
  from public.laundry_monthly_accounts
  where id = (payload->>'accountId')::uuid;
  if not found then raise exception 'Monthly customer not found.'; end if;

  delete from public.laundry_monthly_accounts where id = account.id;
  result := jsonb_build_object('id', account.id);

  insert into public.laundry_operations (actor, operation, action, payload_hash, result)
  values (member.id, operation_id, action, fingerprint, result);
  return result;
end;
$$;

revoke all on function public.laundry_write(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.laundry_write(text, uuid, jsonb) to authenticated;
