create table if not exists public.laundry_monthly_packages (
  id uuid primary key default gen_random_uuid(),
  customer text not null check (length(trim(customer)) between 1 and 100),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  "planId" text not null check ("planId" in ('pkg-10kg', 'pkg-20kg', 'pkg-50kg')),
  "planName" text not null check (length(trim("planName")) between 1 and 120),
  "totalKg" numeric(8,3) not null check ("totalKg" > 0),
  amount bigint not null check (amount between 1 and 9007199254740991),
  method text not null check (length(trim(method)) between 1 and 60),
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  "startDate" date not null,
  "endDate" date not null,
  "validityDays" integer not null check ("validityDays" between 1 and 365),
  active boolean not null default true,
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  check ("endDate" >= "startDate")
);

create table if not exists public.laundry_package_usages (
  id uuid primary key default gen_random_uuid(),
  "packageId" uuid not null references public.laundry_monthly_packages(id) on delete cascade,
  date date not null,
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  "weightKg" numeric(8,3) not null check ("weightKg" > 0),
  notes text not null default '' check (length(notes) <= 500),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  at timestamptz not null default now()
);

alter table public.laundry_monthly_packages enable row level security;
alter table public.laundry_package_usages enable row level security;

revoke all on public.laundry_monthly_packages, public.laundry_package_usages from public, anon, authenticated;

create index if not exists laundry_monthly_packages_phone_idx on public.laundry_monthly_packages (phone, active, "updatedAt");
create index if not exists laundry_package_usages_pkg_date_idx on public.laundry_package_usages ("packageId", date, at);

create or replace function public.laundry_snapshot() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.laundry_require_staff();
  return jsonb_build_object(
    'orders', (select coalesce(jsonb_agg(to_jsonb(o) order by o.at, o.id), '[]') from public.laundry_orders o),
    'payments', (select coalesce(jsonb_agg(to_jsonb(p) order by p.at, p.id), '[]') from public.laundry_payments p),
    'expenses', (select coalesce(jsonb_agg(to_jsonb(e) order by e.at, e.id), '[]') from public.laundry_expenses e),
    'requests', (select coalesce(jsonb_agg(to_jsonb(r) order by r.at, r.id), '[]') from public.laundry_requests r),
    'customers', (
      select coalesce(jsonb_agg(jsonb_build_object('phone', c.phone, 'name', c.customer)), '[]')
      from (select distinct on (phone) phone, customer from public.laundry_orders order by phone, at desc, id desc) c
    ),
    'monthlyAccounts', (select coalesce(jsonb_agg(to_jsonb(a) order by a."updatedAt" desc, a."createdAt" desc), '[]') from public.laundry_monthly_accounts a),
    'monthlyEntries', (select coalesce(jsonb_agg(to_jsonb(e) order by e.date, e.at, e.id), '[]') from public.laundry_monthly_entries e),
    'monthlyPayments', (select coalesce(jsonb_agg(to_jsonb(p) order by p.date, p.at, p.id), '[]') from public.laundry_monthly_payments p),
    'monthlyPackages', (select coalesce(jsonb_agg(to_jsonb(mp) order by mp."updatedAt" desc, mp."createdAt" desc), '[]') from public.laundry_monthly_packages mp),
    'monthlyPackageUsages', (select coalesce(jsonb_agg(to_jsonb(pu) order by pu.date, pu.at, pu.id), '[]') from public.laundry_package_usages pu)
  );
end;
$$;

do $migration$
begin
  if to_regprocedure('public.laundry_write_before_monthly_packages(text,uuid,jsonb)') is null then
    alter function public.laundry_write(text, uuid, jsonb)
      rename to laundry_write_before_monthly_packages;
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
  pkg public.laundry_monthly_packages;
  usage public.laundry_package_usages;
  plan_id text;
  plan_name text;
  plan_kg numeric(8,3);
  plan_amount bigint;
  start_dt date;
  end_dt date;
  validity_days integer;
  visit_dt date;
  weight_val numeric(8,3);
  used_kg numeric(8,3);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  result jsonb;
begin
  if action not in ('createPackageMember', 'addPackageUsage', 'deletePackageUsage',
                    'renewPackageMember', 'deletePackageMember') then
    return public.laundry_write_before_monthly_packages(action, operation_id, payload);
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

  case action
    when 'createPackageMember' then
      if length(trim(payload->>'customer')) not between 1 and 100
        or payload->>'phone' !~ '^[0-9]{10}$' then
        raise exception 'Enter a name and 10-digit phone number.';
      end if;
      plan_id := payload->>'planId';
      if plan_id = 'pkg-10kg' then
        plan_name := '10 Kg Wash & Steam Iron'; plan_kg := 10; plan_amount := 70000;
      elsif plan_id = 'pkg-20kg' then
        plan_name := '20 Kg Wash & Steam Iron'; plan_kg := 20; plan_amount := 130000;
      elsif plan_id = 'pkg-50kg' then
        plan_name := '50 Kg Wash & Steam Iron'; plan_kg := 50; plan_amount := 300000;
      else
        raise exception 'Choose a valid monthly package.';
      end if;
      if coalesce(payload->>'shop', '') not in ('mussoorie-road', 'canal-road') then
        raise exception 'Choose a shop.';
      end if;
      if length(trim(coalesce(payload->>'method', ''))) not between 1 and 60 then
        raise exception 'Choose a payment method.';
      end if;
      start_dt := coalesce(nullif(payload->>'startDate', '')::date, today);
      if start_dt > today then
        raise exception 'Start date cannot be in the future.';
      end if;
      validity_days := coalesce(nullif(payload->>'validityDays', '')::integer, 30);
      if validity_days < 1 or validity_days > 365 then
        raise exception 'Validity days must be between 1 and 365.';
      end if;
      end_dt := start_dt + validity_days;
      select * into pkg from public.laundry_monthly_packages
      where phone = payload->>'phone' and active = true;
      if found then
        raise exception 'This phone already has an active monthly package.';
      end if;
      insert into public.laundry_monthly_packages
        (customer, phone, "planId", "planName", "totalKg", amount, method, shop, "startDate", "endDate", "validityDays", "actorId", actor)
      values (
        trim(payload->>'customer'), payload->>'phone', plan_id, plan_name, plan_kg, plan_amount,
        trim(payload->>'method'), payload->>'shop', start_dt, end_dt, validity_days, member.id, member.name
      ) returning * into pkg;
      result := jsonb_build_object('id', pkg.id);

    when 'addPackageUsage' then
      select * into pkg from public.laundry_monthly_packages
      where id = (payload->>'packageId')::uuid and active = true;
      if not found then
        raise exception 'Choose an active monthly package.';
      end if;
      visit_dt := coalesce(nullif(payload->>'date', '')::date, today);
      if visit_dt > today or visit_dt < pkg."startDate" then
        raise exception 'Check the drop-off date.';
      end if;
      if visit_dt > pkg."endDate" or today > pkg."endDate" then
        raise exception 'This monthly package has expired. Renew the package to continue.';
      end if;
      if coalesce(payload->>'shop', '') not in ('mussoorie-road', 'canal-road') then
        raise exception 'Choose a shop.';
      end if;
      if coalesce(payload->>'weightKg', '') !~ '^([0-9]+(\.[0-9]{1,3})?|\.[0-9]{1,3})$' then
        raise exception 'Enter a valid weight in kg.';
      end if;
      weight_val := (payload->>'weightKg')::numeric(8,3);
      if weight_val <= 0 then
        raise exception 'Enter a weight greater than 0 kg.';
      end if;
      select coalesce(sum("weightKg"), 0) into used_kg
      from public.laundry_package_usages where "packageId" = pkg.id;
      if used_kg + weight_val > pkg."totalKg" then
        raise exception 'Only % kg remaining in this package.', (pkg."totalKg" - used_kg);
      end if;
      if length(coalesce(payload->>'notes', '')) > 500 then
        raise exception 'Notes are too long.';
      end if;
      insert into public.laundry_package_usages
        ("packageId", date, shop, "weightKg", notes, "actorId", actor)
      values (
        pkg.id, visit_dt, payload->>'shop', weight_val, coalesce(trim(payload->>'notes'), ''), member.id, member.name
      ) returning * into usage;
      update public.laundry_monthly_packages set "updatedAt" = now() where id = pkg.id;
      result := jsonb_build_object('id', usage.id);

    when 'deletePackageUsage' then
      if not member.can_manage_orders then
        raise exception 'Only the owner can delete package entries.' using errcode = '42501';
      end if;
      select * into usage from public.laundry_package_usages where id = (payload->>'usageId')::uuid;
      if not found then
        raise exception 'Package drop-off entry not found.';
      end if;
      delete from public.laundry_package_usages where id = usage.id;
      update public.laundry_monthly_packages set "updatedAt" = now() where id = usage."packageId";
      result := jsonb_build_object('id', usage.id);

    when 'renewPackageMember' then
      select * into pkg from public.laundry_monthly_packages where id = (payload->>'packageId')::uuid;
      if not found then
        raise exception 'Package member not found.';
      end if;
      plan_id := payload->>'planId';
      if plan_id = 'pkg-10kg' then
        plan_name := '10 Kg Wash & Steam Iron'; plan_kg := 10; plan_amount := 70000;
      elsif plan_id = 'pkg-20kg' then
        plan_name := '20 Kg Wash & Steam Iron'; plan_kg := 20; plan_amount := 130000;
      elsif plan_id = 'pkg-50kg' then
        plan_name := '50 Kg Wash & Steam Iron'; plan_kg := 50; plan_amount := 300000;
      else
        raise exception 'Choose a valid monthly package.';
      end if;
      if coalesce(payload->>'shop', '') not in ('mussoorie-road', 'canal-road') then
        raise exception 'Choose a shop.';
      end if;
      if length(trim(coalesce(payload->>'method', ''))) not between 1 and 60 then
        raise exception 'Choose a payment method.';
      end if;
      start_dt := coalesce(nullif(payload->>'startDate', '')::date, today);
      if start_dt > today then
        raise exception 'Start date cannot be in the future.';
      end if;
      validity_days := coalesce(nullif(payload->>'validityDays', '')::integer, 30);
      if validity_days < 1 or validity_days > 365 then
        raise exception 'Validity days must be between 1 and 365.';
      end if;
      end_dt := start_dt + validity_days;
      update public.laundry_monthly_packages set active = false, "updatedAt" = now()
      where phone = pkg.phone and active = true;
      insert into public.laundry_monthly_packages
        (customer, phone, "planId", "planName", "totalKg", amount, method, shop, "startDate", "endDate", "validityDays", "actorId", actor)
      values (
        pkg.customer, pkg.phone, plan_id, plan_name, plan_kg, plan_amount,
        trim(payload->>'method'), payload->>'shop', start_dt, end_dt, validity_days, member.id, member.name
      ) returning * into pkg;
      result := jsonb_build_object('id', pkg.id);

    when 'deletePackageMember' then
      if not member.can_manage_orders then
        raise exception 'Only the owner can delete package members.' using errcode = '42501';
      end if;
      select * into pkg from public.laundry_monthly_packages where id = (payload->>'packageId')::uuid;
      if not found then
        raise exception 'Package member not found.';
      end if;
      delete from public.laundry_monthly_packages where id = pkg.id;
      result := jsonb_build_object('id', pkg.id);
  end case;

  insert into public.laundry_operations (actor, operation, action, payload_hash, result)
  values (member.id, operation_id, action, fingerprint, result);
  return result;
end;
$$;

revoke all on function public.laundry_write(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.laundry_write(text, uuid, jsonb) to authenticated;
