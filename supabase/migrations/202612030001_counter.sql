create sequence public.laundry_receipt;

create table public.laundry_staff (
  id uuid primary key references auth.users(id),
  name text not null check (length(trim(name)) between 1 and 100),
  active boolean not null default true,
  can_cancel boolean not null default false
);

create table public.laundry_orders (
  id uuid primary key default gen_random_uuid(),
  receipt text unique not null default ('LS-' || nextval('public.laundry_receipt')),
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  customer text not null check (length(trim(customer)) between 1 and 100),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  source text not null check (source in ('Walk-in', 'Website', 'WhatsApp')),
  status text not null default 'Received' check (status in ('Received', 'Processing', 'Ready', 'Collected', 'Cancelled')),
  "dueDate" date not null,
  "returnLocation" text not null default '' check (length("returnLocation") <= 200),
  lines jsonb not null,
  total bigint not null check (total between 0 and 9007199254740991),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  at timestamptz not null default now(),
  date date not null default (now() at time zone 'Asia/Kolkata')::date,
  history jsonb not null
);

create table public.laundry_payments (
  id uuid primary key default gen_random_uuid(),
  "orderId" uuid not null references public.laundry_orders(id),
  receipt text not null,
  amount bigint not null check (amount between 1 and 9007199254740991),
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  method text not null check (length(trim(method)) between 1 and 60),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  at timestamptz not null default now(),
  date date not null default (now() at time zone 'Asia/Kolkata')::date
);

create table public.laundry_expenses (
  id uuid primary key default gen_random_uuid(),
  amount bigint not null check (amount between 1 and 9007199254740991),
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  method text not null check (length(trim(method)) between 1 and 60),
  category text not null check (category in ('Supplies', 'Rent', 'Electricity', 'Delivery', 'Repairs', 'Wages', 'Other')),
  date date not null,
  note text not null default '' check (length(note) <= 500),
  "actorId" uuid not null references public.laundry_staff(id),
  actor text not null,
  at timestamptz not null default now()
);

-- Written by a future public intake endpoint with server-side abuse controls.
create table public.laundry_requests (
  id uuid primary key default gen_random_uuid(),
  customer text not null check (length(trim(customer)) between 1 and 100),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  shop text not null check (shop in ('mussoorie-road', 'canal-road')),
  service text not null check (length(trim(service)) between 1 and 120),
  handoff text not null check (handoff in ('Drop-off', 'Pickup')),
  area text not null default '' check (length(area) <= 200),
  time text not null default '' check (length(time) <= 100),
  notes text not null default '' check (length(notes) <= 500),
  at timestamptz not null default now(),
  "orderId" uuid unique references public.laundry_orders(id)
);

create table public.laundry_operations (
  actor uuid not null references public.laundry_staff(id),
  operation uuid not null,
  action text not null,
  payload_hash bytea not null,
  result jsonb not null,
  primary key (actor, operation)
);

alter table public.laundry_staff enable row level security;
alter table public.laundry_orders enable row level security;
alter table public.laundry_payments enable row level security;
alter table public.laundry_expenses enable row level security;
alter table public.laundry_requests enable row level security;
alter table public.laundry_operations enable row level security;

revoke all on public.laundry_staff, public.laundry_orders, public.laundry_payments,
  public.laundry_expenses, public.laundry_requests, public.laundry_operations from public, anon, authenticated;
revoke all on sequence public.laundry_receipt from public, anon, authenticated;

create index laundry_orders_phone on public.laundry_orders (phone);
create index laundry_payments_order on public.laundry_payments ("orderId");

create function public.laundry_require_staff() returns public.laundry_staff
language plpgsql stable security definer set search_path = ''
as $$
declare
  member public.laundry_staff;
begin
  select * into member from public.laundry_staff where id = auth.uid() and active;
  if not found then raise exception 'Staff access required.' using errcode = '42501'; end if;
  return member;
end;
$$;
revoke all on function public.laundry_require_staff() from public, anon, authenticated;

create function public.laundry_session() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare member public.laundry_staff;
begin
  member := public.laundry_require_staff();
  return jsonb_build_object('actor', member.name, 'canCancel', member.can_cancel);
end;
$$;

create function public.laundry_snapshot() returns jsonb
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
    )
  );
end;
$$;

create function public.laundry_paise(value text) returns bigint
language plpgsql immutable set search_path = ''
as $$
begin
  if value is null or length(value) > 18 or value !~ '^([0-9]+(\.[0-9]{1,2})?|\.[0-9]{1,2})$' then
    raise exception 'Enter a valid amount.' using errcode = '22023';
  end if;
  return (value::numeric * 100)::bigint;
end;
$$;
revoke all on function public.laundry_paise(text) from public, anon, authenticated;

create function public.laundry_write(action text, operation_id uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  member public.laundry_staff;
  fingerprint bytea;
  prior public.laundry_operations;
  booking public.laundry_orders;
  payment public.laundry_payments;
  expense public.laundry_expenses;
  pending public.laundry_requests;
  item jsonb;
  items jsonb := '[]';
  quantity text;
  price bigint;
  total numeric := 0;
  advance bigint;
  amount bigint;
  paid numeric;
  due date;
  received date;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  next_status text;
  note text;
  result jsonb;
begin
  member := public.laundry_require_staff();
  if operation_id is null or payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'Invalid operation.' using errcode = '22023';
  end if;

  -- Both update ordering and money transitions are serialized for this two-shop workload.
  fingerprint := sha256(convert_to(payload::text, 'UTF8'));
  perform pg_advisory_xact_lock(1929107837);
  select * into prior from public.laundry_operations where actor = member.id and operation = operation_id;
  if found then
    if prior.action <> action or prior.payload_hash <> fingerprint then
      raise exception 'This operation has already been used.' using errcode = '22023';
    end if;
    return prior.result;
  end if;

  case action
    when 'createOrder' then
      if payload->>'requestId' is not null then
        select * into pending from public.laundry_requests where id = (payload->>'requestId')::uuid and "orderId" is null;
        if not found then raise exception 'This request is no longer awaiting confirmation.'; end if;
        if payload->>'source' is distinct from 'Website' then raise exception 'Choose the Website order source.'; end if;
      elsif coalesce(payload->>'source', '') not in ('Walk-in', 'WhatsApp') then
        raise exception 'Choose a valid order source.';
      end if;
      due := (payload->>'dueDate')::date;
      if due is null or due < today then raise exception 'Choose today or a later due date.'; end if;
      if coalesce(jsonb_typeof(payload->'lines'), '') <> 'array' then raise exception 'Enter order lines.'; end if;
      if jsonb_array_length(payload->'lines') not between 1 and 100 then raise exception 'Enter between 1 and 100 lines.'; end if;

      for item in select value from jsonb_array_elements(payload->'lines') loop
        quantity := item->>'quantity';
        if coalesce(item->>'unit', '') not in ('item', 'kg') or quantity is null or length(quantity) > 15
          or quantity !~ '^([0-9]+(\.[0-9]{1,3})?|\.[0-9]{1,3})$'
          or (item->>'unit' = 'item' and quantity !~ '^[0-9]+$') then
          raise exception 'Enter a valid quantity or weight.';
        end if;
        if quantity::numeric <= 0 or length(trim(coalesce(item->>'description', ''))) not between 1 and 120
          or length(coalesce(item->>'notes', '')) > 500 then raise exception 'Check the order lines.'; end if;
        price := public.laundry_paise(item->>'price');
        if quantity::numeric * price * 1000 > 9007199254740991 then
          raise exception 'Enter smaller quantities or amounts.';
        end if;
        total := total + round(quantity::numeric * price);
        items := items || jsonb_build_array(jsonb_build_object(
          'id', gen_random_uuid(), 'description', trim(item->>'description'), 'quantity', quantity,
          'unit', item->>'unit', 'price', item->>'price', 'notes', coalesce(item->>'notes', '')
        ));
      end loop;

      advance := public.laundry_paise(coalesce(nullif(payload->>'advance', ''), '0'));
      if total > 9007199254740991 or advance > total then raise exception 'Check the advance and order total.'; end if;
      insert into public.laundry_orders
        (shop, customer, phone, source, "dueDate", "returnLocation", lines, total, "actorId", actor, history)
      values (
        payload->>'shop', trim(payload->>'customer'), payload->>'phone', payload->>'source', due,
        coalesce(trim(payload->>'returnLocation'), ''), items, total::bigint, member.id, member.name,
        jsonb_build_array(jsonb_build_object('action', 'Received', 'actor', member.name, 'actorId', member.id, 'at', now()))
      ) returning * into booking;
      if advance > 0 then
        insert into public.laundry_payments ("orderId", receipt, amount, shop, method, "actorId", actor)
        values (booking.id, booking.receipt, advance, payload->>'paymentShop', trim(payload->>'method'), member.id, member.name);
      end if;
      if pending.id is not null then
        update public.laundry_requests set "orderId" = booking.id where id = pending.id;
      end if;
      result := jsonb_build_object('id', booking.id, 'receipt', booking.receipt);

    when 'changeStatus' then
      select * into booking from public.laundry_orders where id = (payload->>'orderId')::uuid;
      if not found or booking.status is distinct from payload->>'expectedStatus' then
        raise exception 'The order has changed. Refresh and try again.';
      end if;
      next_status := case booking.status when 'Received' then 'Processing' when 'Processing' then 'Ready' when 'Ready' then 'Collected' end;
      if next_status is null or coalesce(payload->>'status', '') not in (next_status, 'Cancelled') then
        raise exception 'This status change is unavailable.';
      end if;
      if payload->>'status' = 'Cancelled' then
        if not member.can_cancel then raise exception 'This staff account cannot cancel orders.' using errcode = '42501'; end if;
        note := trim(coalesce(payload->>'note', ''));
        if length(note) not between 1 and 500 then raise exception 'Enter a cancellation reason.'; end if;
      end if;
      update public.laundry_orders set status = payload->>'status', history = history || jsonb_build_array(
        jsonb_build_object('action', payload->>'status', 'actor', member.name, 'actorId', member.id, 'at', now(), 'note', note)
      ) where id = booking.id returning * into booking;
      result := jsonb_build_object('id', booking.id, 'receipt', booking.receipt);

    when 'recordPayment' then
      select * into booking from public.laundry_orders where id = (payload->>'orderId')::uuid;
      if not found or booking.status = 'Cancelled' then raise exception 'This order cannot accept a payment.'; end if;
      amount := public.laundry_paise(payload->>'amount');
      select coalesce(sum(p.amount), 0) into paid from public.laundry_payments p where p."orderId" = booking.id;
      if amount <= 0 or amount > booking.total - paid then raise exception 'Check the amount against the outstanding balance.'; end if;
      insert into public.laundry_payments ("orderId", receipt, amount, shop, method, "actorId", actor)
      values (booking.id, booking.receipt, amount, payload->>'shop', trim(payload->>'method'), member.id, member.name)
      returning * into payment;
      result := jsonb_build_object('id', payment.id);

    when 'recordExpense' then
      received := (payload->>'date')::date;
      if received is null or received > today then raise exception 'Enter a valid date paid.'; end if;
      amount := public.laundry_paise(payload->>'amount');
      insert into public.laundry_expenses (amount, date, shop, method, category, note, "actorId", actor)
      values (amount, received, payload->>'shop', trim(payload->>'method'), payload->>'category',
        coalesce(trim(payload->>'note'), ''), member.id, member.name)
      returning * into expense;
      result := jsonb_build_object('id', expense.id);

    else raise exception 'Unknown operation.' using errcode = '22023';
  end case;

  insert into public.laundry_operations (actor, operation, action, payload_hash, result)
  values (member.id, operation_id, action, fingerprint, result);
  return result;
end;
$$;

revoke all on function public.laundry_session(), public.laundry_snapshot(), public.laundry_write(text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.laundry_session(), public.laundry_snapshot(), public.laundry_write(text, uuid, jsonb)
  to authenticated;
