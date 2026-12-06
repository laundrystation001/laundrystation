create sequence if not exists public.laundry_receipt_mussoorie;
create sequence if not exists public.laundry_receipt_canal;

select setval(
  'public.laundry_receipt_mussoorie',
  coalesce((
    select max(substring(receipt from '[0-9]+$')::bigint)
    from public.laundry_orders
    where shop = 'mussoorie-road' and receipt ~ '^M-[0-9]+$'
  ), 0) + 1,
  false
);

select setval(
  'public.laundry_receipt_canal',
  coalesce((
    select max(substring(receipt from '[0-9]+$')::bigint)
    from public.laundry_orders
    where shop = 'canal-road' and receipt ~ '^C-[0-9]+$'
  ), 0) + 1,
  false
);

create or replace function public.set_laundry_shop_receipt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.receipt is null or new.receipt = '' or new.receipt ~ '^LS-[0-9]+$' then
    if new.shop = 'mussoorie-road' then
      new.receipt := 'M-' || lpad(nextval('public.laundry_receipt_mussoorie')::text, 3, '0');
    elsif new.shop = 'canal-road' then
      new.receipt := 'C-' || lpad(nextval('public.laundry_receipt_canal')::text, 3, '0');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists laundry_orders_shop_receipt on public.laundry_orders;
create trigger laundry_orders_shop_receipt
before insert on public.laundry_orders
for each row execute function public.set_laundry_shop_receipt();
