import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { shopDate } from '../src/orderValues.js'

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
    const session = (await snapshot(db))
    assert.equal(session.orders.length, 3)
    assert.equal(session.orders[0].total, 12248)
    assert.equal(session.orders[0].actorId, counter)
    assert.equal(session.payments.length, 3)
    assert.equal(session.payments[0].shop, 'canal-road')

    await assert.rejects(write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Received', status: 'Processing' }), /unavailable/)
    await assert.rejects(write(db, 'changeStatus', { orderId: order.id, expectedStatus: 'Received', status: 'Cancelled' }), { code: '42501' })
    await identity(db, 'authenticated', owner)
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
    const confirmed = await write(db, 'createOrder', { ...sampleOrder, source: 'Website', requestId: requests[0].id })
    assert.notEqual(confirmed.receipt, order.receipt)
    await assert.rejects(write(db, 'createOrder', { ...sampleOrder, source: 'Website', requestId: requests[0].id }), /no longer awaiting/)
    const before = await snapshot(db)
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
