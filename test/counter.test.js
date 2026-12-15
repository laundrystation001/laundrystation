import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { orderPricing, shopDate } from '../src/orderValues.js'

const owner = '00000000-0000-0000-0000-000000000001'
const counter = '00000000-0000-0000-0000-000000000002'
const nonStaff = '00000000-0000-0000-0000-000000000003'
const sampleOrder = {
  shop: 'mussoorie-road', customer: 'Sample Customer', phone: '0000000001',
  source: 'Walk-in', dueDate: shopDate(), returnLocation: 'Sample return desk',
  lines: [
    { description: 'Ironing', unit: 'item', quantity: '3', price: '19.99' },
    { description: 'Laundry', unit: 'kg', quantity: '1.25', price: '50.01' },
  ],
  total: 0, // The database must compute the actual total.
  advance: '22.48', method: 'Sample cash', paymentShop: 'canal-road',
}

async function identity(db, role, user = '') {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user])
  await db.exec(`set role ${role}`)
}

async function write(db, action, payload, id = randomUUID()) {
  const { rows: [row] } = await db.query('select public.laundry_write($1, $2, $3) as data', [action, id, JSON.stringify(payload)])
  return row.data
}

async function snapshot(db) {
  const { rows: [row] } = await db.query('select public.laundry_snapshot() as data')
  return row.data
}

test('database access, order lifecycle, request confirmation and sample recovery', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
    `)
    for (const file of ['202612030001_counter.sql', '202612030002_intake.sql', '202612060001_shop_receipts.sql', '202612080001_skip_processing.sql']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'))
    }
    await db.query('insert into auth.users values ($1), ($2), ($3)', [owner, counter, nonStaff])
    await db.query("insert into public.laundry_staff (id, name, can_cancel) values ($1, 'Sample Owner', true), ($2, 'Sample Counter', false)", [owner, counter])

    await identity(db, 'anon')
    await assert.rejects(snapshot(db), { code: '42501' })
    await identity(db, 'authenticated', nonStaff)
    await assert.rejects(snapshot(db), { code: '42501' })
    await assert.rejects(write(db, 'createOrder', sampleOrder), { code: '42501' })
    await identity(db, 'authenticated', counter)
    await assert.rejects(db.query('select * from public.laundry_orders'), { code: '42501' })
    await assert.rejects(db.query('select public.laundry_submit_request($1, $2, $3)', [randomUUID(), 'a'.repeat(64), '{}']), { code: '42501' })

    const operation = randomUUID()
    const order = await write(db, 'createOrder', sampleOrder, operation)
    assert.equal(order.receipt, 'M-001')
    const canalOrder = await write(db, 'createOrder', { ...sampleOrder, shop: 'canal-road' })
    assert.equal(canalOrder.receipt, 'C-001')
    const secondMussoorie = await write(db, 'createOrder', sampleOrder)
    assert.equal(secondMussoorie.receipt, 'M-002')
    assert.deepEqual(await write(db, 'createOrder', sampleOrder, operation), order)
    await assert.rejects(write(db, 'createOrder', { ...sampleOrder, advance: '10' }, operation), /already been used/)

    await db.exec('reset role')
    await db.exec(await readFile(new URL('../supabase/migrations/202612100001_order_adjustments.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/202612150001_delete_orders.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/202612150002_monthly_billing.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/202612150002_monthly_billing.sql', import.meta.url), 'utf8'))
    await db.query('update public.laundry_staff set can_manage_orders = true where id = $1', [owner])
    await identity(db, 'authenticated', counter)
    await assert.rejects(write(db, 'deleteOrder', { orderId: order.id, expectedStatus: order.status, expectedVersion: 0 }), { code: '42501' })

    const session = (await snapshot(db))
    assert.equal(session.orders.length, 3)
    assert.equal(session.orders[0].total, 12248)
    assert.equal(session.orders[0].subtotal, 12248)
    assert.equal(session.orders[0].actorId, counter)
    assert.equal(session.payments.length, 3)
    assert.equal(session.payments[0].shop, 'canal-road')

    await assert.rejects(write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Received', status: 'Processing' }), /unavailable/)
    await assert.rejects(write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Received', status: 'Cancelled' }), { code: '42501' })
    const correction = { ...sampleOrder, orderId: canalOrder.id, expectedStatus: 'Received', expectedVersion: 0,
      customer: 'Corrected Sample Customer', discountBps: 1000, roundToRupee: true }
    await assert.rejects(write(db, 'editOrder', correction), { code: '42501' })
    await assert.rejects(write(db, 'createOrder', { ...sampleOrder, discountBps: 1000 }), { code: '42501' })
    await identity(db, 'authenticated', owner)
    const monthlyAccount = await write(db, 'createMonthlyAccount', {
      customer: 'Monthly Guest', phone: '7000000001', returnLocation: 'Hostel Reception',
    })
    await write(db, 'addMonthlyEntry', {
      accountId: monthlyAccount.id, date: shopDate(), dueDate: shopDate(),
      shop: 'mussoorie-road', category: 'Steam Iron', service: 'Shirt (Steam Iron)',
      quantity: '3', unit: 'item', amount: '45.00', notes: 'Blue shirts',
    })
    await write(db, 'addMonthlyEntry', {
      accountId: monthlyAccount.id, date: shopDate(), dueDate: shopDate(),
      shop: 'mussoorie-road', category: 'Laundry by Kg', service: 'Wash & Fold',
      quantity: '2.500', unit: 'kg', amount: '150.00', notes: 'Hostel laundry',
    })
    await write(db, 'recordMonthlyPayment', {
      accountId: monthlyAccount.id, date: shopDate(), amount: '75.00',
      method: 'UPI', shop: 'mussoorie-road',
    })
    const monthlyState = await snapshot(db)
    const monthlyEntries = monthlyState.monthlyEntries.filter((entry) => entry.accountId === monthlyAccount.id)
    assert.equal(monthlyEntries.length, 2)
    assert.equal(monthlyEntries.reduce((sum, entry) => sum + entry.amount, 0), 19500)
    assert.equal(monthlyState.monthlyPayments.find((payment) => payment.accountId === monthlyAccount.id).amount, 7500)
    await write(db, 'editMonthlyEntry', {
      entryId: monthlyEntries[0].id, expectedVersion: 0,
      category: 'Corrected Iron', service: 'Corrected Shirt',
      quantity: '4', unit: 'item', amount: '60.00', dueDate: shopDate(), notes: 'Corrected note',
    })
    await write(db, 'deleteMonthlyEntry', { entryId: monthlyEntries[1].id, expectedVersion: 0 })
    const correctedState = await snapshot(db)
    assert.equal(correctedState.monthlyEntries.filter((entry) => entry.accountId === monthlyAccount.id).length, 1)
    assert.equal(correctedState.monthlyEntries.find((entry) => entry.accountId === monthlyAccount.id).amount, 6000)
    await assert.rejects(write(db, 'recordMonthlyPayment', {
      accountId: monthlyAccount.id, date: shopDate(), amount: '120.01',
      method: 'UPI', shop: 'mussoorie-road',
    }), /payment amount/)
    await write(db, 'setMonthlyAccountActive', { accountId: monthlyAccount.id, active: false })
    await assert.rejects(write(db, 'addMonthlyEntry', {
      accountId: monthlyAccount.id, date: shopDate(),
      shop: 'mussoorie-road', category: 'Steam Iron', service: 'Shirt',
      quantity: '1', unit: 'item', amount: '15.00',
    }), /active monthly account/)
    await write(db, 'setMonthlyAccountActive', { accountId: monthlyAccount.id, active: true })
    const editId = randomUUID()
    await write(db, 'editOrder', correction, editId)
    await write(db, 'editOrder', correction, editId)
    await assert.rejects(write(db, 'editOrder', correction), /order has changed/)
    const editedState = await snapshot(db)
    const edited = editedState.orders.find((row) => row.id === canalOrder.id)
    const pricing = orderPricing(sampleOrder.lines, 1000, true)
    assert.equal(pricing.total, 11000)
    for (const [name, value] of Object.entries(pricing)) assert.equal(edited[name], value, name)
    assert.equal(edited.customer, correction.customer)
    assert.equal(edited.shop, 'canal-road')
    assert.equal(edited.receipt, canalOrder.receipt)
    assert.equal(edited.history.at(-1).before.total, 12248)
    assert.equal(edited.history.at(-1).after.total, 11000)
    assert.equal(edited.history.at(-1).actorId, owner)
    assert.deepEqual(editedState.payments, session.payments)
    await assert.rejects(write(db, 'editOrder', { ...correction, expectedVersion: 1, discountBps: 10000 }), /already paid/)
    await write(db, 'changeStatus', { orderId: canalOrder.id, expectedStatus: 'Received', status: 'Ready' })
    await assert.rejects(write(db, 'editOrder', { ...correction, expectedVersion: 1 }), /order has changed/)
    await write(db, 'changeStatus', { orderId: canalOrder.id, expectedStatus: 'Ready', status: 'Collected' })
    await assert.rejects(write(db, 'editOrder', { ...correction, expectedStatus: 'Collected', expectedVersion: 1 }), /no longer be edited/)
    await write(db, 'deleteOrder', { orderId: canalOrder.id, expectedStatus: 'Collected', expectedVersion: 1 })
    const deletedState = await snapshot(db)
    assert.equal(deletedState.orders.some((row) => row.id === canalOrder.id), false)
    assert.equal(deletedState.payments.some((row) => row.orderId === canalOrder.id), false)
    const payment = await write(db, 'recordPayment', { orderId: order.id, amount: '50', method: 'Sample UPI', shop: 'mussoorie-road' })
    assert.equal((await snapshot(db)).payments.find((row) => row.id === payment.id).actorId, owner)
    await assert.rejects(write(db, 'recordPayment', { orderId: order.id, amount: '50.01', method: 'Sample UPI', shop: 'mussoorie-road' }), /outstanding/)
    await write(db, 'recordPayment', { orderId: order.id, amount: '50', method: 'CASH', shop: 'canal-road' })
    await assert.rejects(write(db, 'recordPayment', { orderId: order.id, amount: '0.01', method: 'CASH', shop: 'canal-road' }), /outstanding/)
    await write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Received', status: 'Ready' })
    await assert.rejects(write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Received', status: 'Cancelled' }), /changed/)
    await write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Ready', status: 'Cancelled', note: 'Sample reason' })
    await write(db, 'recordExpense', { amount: '10', method: 'Sample cash', shop: 'canal-road', category: 'Supplies', date: shopDate() })

    const submit = (id, phone = '6000000001') => db.query('select public.laundry_submit_request($1, $2, $3)', [
      id, 'a'.repeat(64), JSON.stringify({ customer: 'Fictional request', phone, shop: 'canal-road', service: 'Dry cleaning', handoff: 'Drop-off' }),
    ])
    await identity(db, 'service_role')
    const firstIntake = randomUUID()
    await submit(firstIntake)
    await submit(firstIntake)
    for (let index = 0; index < 5; index++) await submit(randomUUID())
    await assert.rejects(submit(randomUUID(), '6000000002'), { code: 'PGR01' })
    await identity(db, 'authenticated', owner)
    const { requests } = await snapshot(db)
    assert.equal(requests.length, 6)
    const confirmed = await write(db, 'createOrder', { ...sampleOrder, source: 'Website', requestId: requests[0].id,
      discountBps: 1000, roundToRupee: true })
    assert.notEqual(confirmed.receipt, order.receipt)
    await assert.rejects(write(db, 'createOrder', { ...sampleOrder, source: 'Website', requestId: requests[0].id }), /no longer awaiting/)
    const before = await snapshot(db)
    assert.equal(before.orders.find((row) => row.id === confirmed.id).total, 11000)
    assert.equal(before.orders[0].status, 'Cancelled')
    assert.equal(before.orders[0].history.at(-1).note, 'Sample reason')
    assert.equal(before.requests[0].orderId, confirmed.id)

    await db.exec('reset role')
    const restored = new PGlite({ loadDataDir: await db.dumpDataDir() })
    try {
      await identity(restored, 'authenticated', owner)
      assert.deepEqual(await snapshot(restored), before)
      const next = await write(restored, 'createOrder', sampleOrder)
      assert.ok(!before.orders.some((existing) => existing.receipt === next.receipt))
    } finally {
      await restored.close()
    }
  } finally {
    await db.close()
  }
})
