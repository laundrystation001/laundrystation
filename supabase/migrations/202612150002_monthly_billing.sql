create table if not exists public.laundry_monthly_accounts (
  id uuid primary key default gen_random_uuid(),
  customer text not null check (length(trim(customer)) between 1 and 100),
  phone text not null unique check (phone ~ '^[0-9]{10}$'),
  "returnLocation" text not null default '' check (length("returnLocation") <= 200),
  active boolean not null default true,
  "openingBalance" bigint not null default 0 check ("openingBalance" between 0 and 9007199254740991),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  history jsonb not null default '[]'
);

create table if not exists public.laundry_monthly_entries (
  id uuid primary key default gen_random_uuid(),
  "accountId" uuid not null references public.laundry_monthly_accounts(id) on delete cascade,
  date date not null,
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  category text not null check (length(trim(category)) between 1 and 80),
  service text not null check (length(trim(service)) between 1 and 120),
  quantity text not null check (length(quantity) between 1 and 15),
  unit text not null check (unit in ('item', 'kg')),
  amount bigint not null check (amount between 1 and 9007199254740991),
  status text not null default 'Received' check (status in ('Received', 'Ready', 'Collected', 'Cancelled')),
  dueDate date,
  notes text not null default '' check (length(notes) <= 500),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  at timestamptz not null default now(),
  version integer not null default 0
);

create table if not exists public.laundry_monthly_payments (
  id uuid primary key default gen_random_uuid(),
  "accountId" uuid not null references public.laundry_monthly_accounts(id) on delete cascade,
  amount bigint not null check (amount between 1 and 9007199254740991),
  date date not null,
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  method text not null check (length(trim(method)) between 1 and 60),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  at timestamptz not null default now()
);

alter table public.laundry_monthly_accounts enable row level security;
alter table public.laundry_monthly_entries enable row level security;
alter table public.laundry_monthly_payments enable row level security;

revoke all on public.laundry_monthly_accounts, public.laundry_monthly_entries,
  public.laundry_monthly_payments from public, anon, authenticated;

create index if not exists laundry_monthly_entries_account_date on public.laundry_monthly_entries ("accountId", date, at);
create index if not exists laundry_monthly_payments_account_date on public.laundry_monthly_payments ("accountId", date, at);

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
    'monthlyPayments', (select coalesce(jsonb_agg(to_jsonb(p) order by p.date, p.at, p.id), '[]') from public.laundry_monthly_payments p)
  );
end;
$$;

do $migration$
begin
  if to_regprocedure('public.laundry_write_before_monthly(text,uuid,jsonb)') is null then
    alter function public.laundry_write(text, uuid, jsonb)
      rename to laundry_write_before_monthly;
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
  entry public.laundry_monthly_entries;
  monthly_payment public.laundry_monthly_payments;
  monthly_amount bigint;
  paid bigint;
  charged bigint;
  balance bigint;
  received date;
  due date;
  monthly_quantity text;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  result jsonb;
begin
  if action not in ('createMonthlyAccount', 'addMonthlyEntry', 'editMonthlyEntry', 'deleteMonthlyEntry',
                    'recordMonthlyPayment', 'setMonthlyAccountActive') then
    return public.laundry_write_before_monthly(action, operation_id, payload);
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
    when 'createMonthlyAccount' then
      if length(trim(payload->>'customer')) not between 1 and 100
        or payload->>'phone' !~ '^[0-9]{10}$' then
        raise exception 'Enter a name and 10-digit phone number.';
      end if;
      select * into account from public.laundry_monthly_accounts where phone = payload->>'phone';
      if found then raise exception 'This phone already has a monthly account.';
      end if;
      if length(coalesce(payload->>'returnLocation', '')) > 200 then
        raise exception 'The return location is too long.';
      end if;
      insert into public.laundry_monthly_accounts
        (customer, phone, "returnLocation", "openingBalance", "actorId", actor)
      values (
        trim(payload->>'customer'), payload->>'phone', coalesce(trim(payload->>'returnLocation'), ''),
        0, member.id, member.name
      ) returning * into account;
      result := jsonb_build_object('id', account.id);

    when 'addMonthlyEntry' then
      select * into account from public.laundry_monthly_accounts
      where id = (payload->>'accountId')::uuid and active;
      if not found then raise exception 'Choose an active monthly account.'; end if;
      received := (payload->>'date')::date;
      due := nullif(payload->>'dueDate', '')::date;
      monthly_quantity := payload->>'quantity';
      if received is null or received > today or length(trim(payload->>'category')) not between 1 and 80
        or length(trim(payload->>'service')) not between 1 and 120
        or coalesce(payload->>'unit', '') not in ('item', 'kg')         or monthly_quantity is null
        or monthly_quantity !~ '^([0-9]+(\.[0-9]{1,3})?|\.[0-9]{1,3})$'
        or monthly_quantity::numeric <= 0 then
        raise exception 'Check the visit category, service, quantity, and date.';
      end if;
      monthly_amount := public.laundry_paise(payload->>'amount');
      if monthly_amount <= 0 then raise exception 'Enter a valid visit amount.'; end if;
      if due is not null and due < received then raise exception 'The due date cannot be before the visit date.'; end if;
      insert into public.laundry_monthly_entries
        ("accountId", date, shop, category, service, quantity, unit, amount, dueDate, notes, "actorId", actor)
      values (
        account.id, received, payload->>'shop', trim(payload->>'category'), trim(payload->>'service'),
        monthly_quantity, payload->>'unit', monthly_amount, due, coalesce(trim(payload->>'notes'), ''), member.id, member.name
      ) returning * into entry;
      result := jsonb_build_object('id', entry.id);

    when 'editMonthlyEntry' then
      if not member.can_manage_orders then raise exception 'Only the owner can edit monthly entries.' using errcode = '42501'; end if;
      select * into entry from public.laundry_monthly_entries
      where id = (payload->>'entryId')::uuid;
      if not found or entry.version is distinct from coalesce((payload->>'expectedVersion')::integer, 0) then
        raise exception 'The entry has changed. Refresh and try again.';
      end if;
      if length(trim(payload->>'category')) not between 1 and 80
        or length(trim(payload->>'service')) not between 1 and 120 then
        raise exception 'Check the category and service.';
      end if;
      monthly_quantity := payload->>'quantity';
      if coalesce(payload->>'unit', '') not in ('item', 'kg') or monthly_quantity is null
        or monthly_quantity !~ '^([0-9]+(\.[0-9]{1,3})?|\.[0-9]{1,3})$'
        or monthly_quantity::numeric <= 0
        or (payload->>'unit' = 'item' and monthly_quantity !~ '^[0-9]+$') then
        raise exception 'Enter a valid quantity or weight.';
      end if;
      due := nullif(payload->>'dueDate', '')::date;
      if due is not null and due < entry.date then
        raise exception 'The due date cannot be before the visit date.';
      end if;
      monthly_amount := public.laundry_paise(payload->>'amount');
      if monthly_amount <= 0 then raise exception 'Enter a valid visit amount.'; end if;
      update public.laundry_monthly_entries set
        category = trim(payload->>'category'), service = trim(payload->>'service'),
        quantity = monthly_quantity, unit = payload->>'unit', amount = monthly_amount,
        dueDate = due, notes = coalesce(trim(payload->>'notes'), ''),
        version = entry.version + 1
      where id = entry.id returning * into entry;
      result := jsonb_build_object('id', entry.id);

    when 'deleteMonthlyEntry' then
      if not member.can_manage_orders then raise exception 'Only the owner can delete monthly entries.' using errcode = '42501'; end if;
      select * into entry from public.laundry_monthly_entries
      where id = (payload->>'entryId')::uuid;
      if not found or entry.version is distinct from coalesce((payload->>'expectedVersion')::integer, 0) then
        raise exception 'The entry has changed. Refresh and try again.';
      end if;
      delete from public.laundry_monthly_entries where id = entry.id;
      result := jsonb_build_object('id', entry.id);

    when 'recordMonthlyPayment' then
      select * into account from public.laundry_monthly_accounts
      where id = (payload->>'accountId')::uuid and active;
      if not found then raise exception 'Choose an active monthly account.'; end if;
      received := (payload->>'date')::date;
      monthly_amount := public.laundry_paise(payload->>'amount');
      select coalesce(sum(e.amount), 0) into charged from public.laundry_monthly_entries e
      where e."accountId" = account.id and e.status <> 'Cancelled';
      select coalesce(sum(p.amount), 0) into paid from public.laundry_monthly_payments p
      where p."accountId" = account.id;
      balance := account."openingBalance" + charged - paid;
      if received is null or received > today or monthly_amount <= 0 or monthly_amount > balance then
        raise exception 'Check the payment amount against the account balance.';
      end if;
      insert into public.laundry_monthly_payments
        ("accountId", amount, date, shop, method, "actorId", actor)
      values (account.id, monthly_amount, received, payload->>'shop', trim(payload->>'method'), member.id, member.name)
      returning * into monthly_payment;
      result := jsonb_build_object('id', monthly_payment.id);

    when 'setMonthlyAccountActive' then
      if not member.can_manage_orders then raise exception 'Only the owner can archive monthly accounts.' using errcode = '42501'; end if;
      if jsonb_typeof(payload->'active') <> 'boolean' then raise exception 'Choose active or archived.'; end if;
      update public.laundry_monthly_accounts set
        active = (payload->>'active')::boolean, "updatedAt" = now()
      where id = (payload->>'accountId')::uuid returning * into account;
      if not found then raise exception 'Monthly account not found.'; end if;
      result := jsonb_build_object('id', account.id);
  end case;

  insert into public.laundry_operations (actor, operation, action, payload_hash, result)
  values (member.id, operation_id, action, fingerprint, result);
  return result;
end;
$$;

revoke all on function public.laundry_write(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.laundry_write(text, uuid, jsonb) to authenticated;
