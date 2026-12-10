alter table public.laundry_staff add column can_manage_orders boolean not null default false;

alter table public.laundry_orders
  add column subtotal bigint,
  add column "discountBps" integer not null default 0 check ("discountBps" between 0 and 10000),
  add column discount bigint not null default 0,
  add column "roundToRupee" boolean not null default false,
  add column "roundOff" bigint not null default 0,
  add column version integer not null default 0;

update public.laundry_orders set subtotal = total;
alter table public.laundry_orders alter column subtotal set not null;

create or replace function public.laundry_session() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare member public.laundry_staff;
begin
  member := public.laundry_require_staff();
  return jsonb_build_object('actor', member.name, 'canCancel', member.can_cancel, 'canManageOrders', member.can_manage_orders);
end;
$$;

create or replace function public.laundry_write(action text, operation_id uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
<<write_order>>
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
  subtotal numeric := 0;
  total numeric;
  discount_bps integer;
  discount_amount bigint;
  round_to_rupee boolean;
  round_off bigint;
  old_details jsonb;
  new_details jsonb;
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
    when 'createOrder', 'editOrder' then
      if action = 'editOrder' then
        if not member.can_manage_orders then
          raise exception 'Only the owner can edit orders.' using errcode = '42501';
        end if;
        select * into booking from public.laundry_orders where id = (payload->>'orderId')::uuid;
        if not found or booking.status is distinct from payload->>'expectedStatus'
          or booking.version is distinct from (payload->>'expectedVersion')::integer then
          raise exception 'The order has changed. Refresh and try again.';
        end if;
        if booking.status not in ('Received', 'Processing', 'Ready') then
          raise exception 'This order can no longer be edited.';
        end if;
      elsif payload->>'requestId' is not null then
        select * into pending from public.laundry_requests where id = (payload->>'requestId')::uuid and "orderId" is null;
        if not found then raise exception 'This request is no longer awaiting confirmation.'; end if;
        if payload->>'source' is distinct from 'Website' then raise exception 'Choose the Website order source.'; end if;
      elsif coalesce(payload->>'source', '') not in ('Walk-in', 'WhatsApp') then
        raise exception 'Choose a valid order source.';
      end if;
      due := (payload->>'dueDate')::date;
      if action = 'editOrder' then
        if due is null or due < booking.date then raise exception 'The due date cannot be before the order date.'; end if;
      elsif due is null or due < today then raise exception 'Choose today or a later due date.';
      end if;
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
        subtotal := subtotal + round(quantity::numeric * price);
        items := items || jsonb_build_array(jsonb_build_object(
          'id', gen_random_uuid(), 'description', trim(item->>'description'), 'quantity', quantity,
          'unit', item->>'unit', 'price', item->>'price', 'notes', coalesce(item->>'notes', '')
        ));
      end loop;

      if (payload ? 'discountBps' and (
          jsonb_typeof(payload->'discountBps') <> 'number' or payload->>'discountBps' !~ '^[0-9]{1,5}$'))
        or (payload ? 'roundToRupee' and jsonb_typeof(payload->'roundToRupee') <> 'boolean') then
        raise exception 'Check the discount and round-off options.';
      end if;
      discount_bps := coalesce((payload->>'discountBps')::integer, 0);
      round_to_rupee := coalesce((payload->>'roundToRupee')::boolean, false);
      if discount_bps > 10000 or subtotal > 9007199254740991 then
        raise exception 'Check the discount and order subtotal.';
      end if;
      if (discount_bps <> 0 or round_to_rupee) and not member.can_manage_orders then
        raise exception 'Only the owner can adjust order pricing.' using errcode = '42501';
      end if;
      discount_amount := round(subtotal * discount_bps / 10000);
      total := subtotal - discount_amount;
      round_off := case when round_to_rupee then round(total / 100) * 100 - total else 0 end;
      total := total + round_off;
      if total > 9007199254740991 then raise exception 'Enter a smaller order total.'; end if;

      if action = 'editOrder' then
        select coalesce(sum(p.amount), 0) into paid from public.laundry_payments p where p."orderId" = booking.id;
        if total < paid then raise exception 'The total cannot be below the amount already paid.'; end if;
        new_details := jsonb_build_object(
          'customer', trim(payload->>'customer'), 'phone', payload->>'phone', 'dueDate', due,
          'returnLocation', coalesce(trim(payload->>'returnLocation'), ''), 'lines', items,
          'subtotal', subtotal, 'discountBps', discount_bps, 'discount', discount_amount,
          'roundToRupee', round_to_rupee, 'roundOff', round_off, 'total', total
        );
        select jsonb_object_agg(key, to_jsonb(booking)->key) into old_details
        from jsonb_object_keys(new_details) as fields(key);

        update public.laundry_orders set
          customer = new_details->>'customer', phone = new_details->>'phone', "dueDate" = due,
          "returnLocation" = new_details->>'returnLocation', lines = items,
          subtotal = write_order.subtotal::bigint, "discountBps" = discount_bps, discount = discount_amount,
          "roundToRupee" = round_to_rupee, "roundOff" = round_off, total = write_order.total::bigint,
          version = booking.version + 1, history = history || jsonb_build_array(
            jsonb_build_object('action', 'Edited', 'actor', member.name, 'actorId', member.id, 'at', now(),
              'before', old_details, 'after', new_details)
          )
        where id = booking.id returning * into booking;
      else
        advance := public.laundry_paise(coalesce(nullif(payload->>'advance', ''), '0'));
        if total > 9007199254740991 or advance > total then raise exception 'Check the advance and order total.'; end if;
        insert into public.laundry_orders
          (shop, customer, phone, source, "dueDate", "returnLocation", lines, subtotal, "discountBps", discount, "roundToRupee", "roundOff", total, "actorId", actor, history)
        values (
          payload->>'shop', trim(payload->>'customer'), payload->>'phone', payload->>'source', due,
          coalesce(trim(payload->>'returnLocation'), ''), items, subtotal::bigint, discount_bps, discount_amount, round_to_rupee, round_off, total::bigint, member.id, member.name,
          jsonb_build_array(jsonb_build_object('action', 'Received', 'actor', member.name, 'actorId', member.id, 'at', now()))
        ) returning * into booking;
        if advance > 0 then
          insert into public.laundry_payments ("orderId", receipt, amount, shop, method, "actorId", actor)
          values (booking.id, booking.receipt, advance, payload->>'paymentShop', trim(payload->>'method'), member.id, member.name);
        end if;
        if pending.id is not null then
          update public.laundry_requests set "orderId" = booking.id where id = pending.id;
        end if;
      end if;
      result := jsonb_build_object('id', booking.id, 'receipt', booking.receipt);

    when 'changeStatus' then
      select * into booking from public.laundry_orders where id = (payload->>'orderId')::uuid;
      if not found or booking.status is distinct from payload->>'expectedStatus' then
        raise exception 'The order has changed. Refresh and try again.';
      end if;
      next_status := case booking.status when 'Received' then 'Ready' when 'Processing' then 'Ready' when 'Ready' then 'Collected' end;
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
