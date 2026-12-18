-- Run manually in Supabase SQL Editor to clear monthly-billing data.
-- This preserves the monthly-billing tables and functions.

delete from public.laundry_monthly_payments;
delete from public.laundry_monthly_entries;
delete from public.laundry_monthly_accounts;

delete from public.laundry_operations
where action in (
  'createMonthlyAccount',
  'addMonthlyEntry',
  'editMonthlyEntry',
  'deleteMonthlyEntry',
  'recordMonthlyPayment',
  'setMonthlyAccountActive',
  'deleteMonthlyAccount'
);
