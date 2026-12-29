import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { createSampleStore } from '../server/sampleStore.js'
import { buildEscPosMonthlyPackage } from '../src/bluetoothPrint.js'
import {
  addDaysToIsoDate,
  buildPackageWhatsAppMessage,
  packageSummary,
  shopDate,
} from '../src/orderValues.js'

const owner = '00000000-0000-0000-0000-000000000001'
const counter = '00000000-0000-0000-0000-000000000002'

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

test('packageSummary and buildPackageWhatsAppMessage report remaining kg and days left', () => {
  const today = '2026-12-29'
  const pkg = {
    id: 'pkg-1',
    customer: 'Aarav',
    phone: '9876543210',
    planId: 'pkg-50kg',
    planName: '50 Kg Wash & Steam Iron',
    totalKg: 50,
    startDate: '2026-12-19',
    endDate: '2027-01-18',
    validityDays: 30,
    active: true,
  }
  const usages = [{ id: 'u-1', packageId: 'pkg-1', weightKg: 20 }]
  const summary = packageSummary(pkg, usages, today)

  assert.equal(summary.usedKg, 20)
  assert.equal(summary.remainingKg, 30)
  assert.equal(summary.daysLeft, 20)
  assert.equal(summary.expired, false)
  assert.equal(summary.exhausted, false)

  const message = buildPackageWhatsAppMessage({ pkg, summary, dropoffKg: 20 })
  assert.match(message, /Clothes given today: 20 kg/)
  assert.match(message, /30 kg left out of 50 kg/)
  assert.match(message, /20 days left \(expires 18\/01\/2027\)/)

  const slip = Buffer.from(buildEscPosMonthlyPackage(pkg, summary, { date: today, weightKg: 20, notes: '20 kg wash' })).toString('ascii')
  assert.match(slip, /MONTHLY PACKAGE SLIP/)
  assert.match(slip, /50 Kg Wash & Steam Iron/)
  assert.match(slip, /REMAINING WEIGHT/)
  assert.match(slip, /30 kg/)
  assert.match(slip, /20 days/)
})

test('sampleStore handles 20kg and 50kg packages, drop-offs, over-weight rejection, and renewal', () => {
  const store = createSampleStore()
  const today = shopDate()

  const created = store.run('createPackageMember', {
    operationId: randomUUID(),
    customer: 'Riya Sharma',
    phone: '9876543210',
    planId: 'pkg-20kg',
    startDate: today,
    validityDays: 20,
    method: 'UPI',
    shop: 'mussoorie-road',
  }, 'Demo Counter Staff')

  let snap = store.snapshot()
  assert.equal(snap.monthlyPackages.length, 1)
  assert.equal(snap.monthlyPackages[0].totalKg, 20)
  assert.equal(snap.monthlyPackages[0].amount, 130000)
  assert.equal(snap.monthlyPackages[0].endDate, addDaysToIsoDate(today, 20))

  store.run('addPackageUsage', {
    operationId: randomUUID(),
    packageId: created.id,
    weightKg: '5',
    date: today,
    shop: 'mussoorie-road',
    notes: 'First batch',
  }, 'Demo Counter Staff')

  snap = store.snapshot()
  const summary = packageSummary(snap.monthlyPackages[0], snap.monthlyPackageUsages, today)
  assert.equal(summary.remainingKg, 15)

  assert.throws(() => store.run('addPackageUsage', {
    operationId: randomUUID(),
    packageId: created.id,
    weightKg: '16',
    date: today,
    shop: 'mussoorie-road',
    notes: '',
  }, 'Demo Counter Staff'), /Only 15 kg remaining/)

  const renewed = store.run('renewPackageMember', {
    operationId: randomUUID(),
    packageId: created.id,
    planId: 'pkg-50kg',
    startDate: today,
    validityDays: 30,
    method: 'CASH',
    shop: 'canal-road',
  }, 'Demo Counter Staff')

  snap = store.snapshot()
  assert.equal(snap.monthlyPackages.length, 2)
  assert.equal(snap.monthlyPackages.find((p) => p.id === created.id).active, false)
  assert.equal(snap.monthlyPackages.find((p) => p.id === renewed.id).active, true)
  assert.equal(snap.monthlyPackages.find((p) => p.id === renewed.id).totalKg, 50)
})

test('Postgres migration 202612290001_monthly_packages enforces rules and returns snapshot', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
    `)
    const migrations = [
      '202612030001_counter.sql',
      '202612030002_intake.sql',
      '202612060001_shop_receipts.sql',
      '202612080001_skip_processing.sql',
      '202612100001_order_adjustments.sql',
      '202612150001_delete_orders.sql',
      '202612150002_monthly_billing.sql',
      '202612180002_delete_monthly_account.sql',
      '202612290001_monthly_packages.sql',
    ]
    for (const file of migrations) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'))
    }
    await db.query('insert into auth.users values ($1), ($2)', [owner, counter])
    await db.query(
      "insert into public.laundry_staff (id, name, can_cancel, can_manage_orders) values ($1, 'Owner', true, true), ($2, 'Counter', false, false)",
      [owner, counter],
    )

    await identity(db, 'authenticated', counter)
    const today = shopDate()
    const pkg = await write(db, 'createPackageMember', {
      customer: 'Vikram',
      phone: '9988776655',
      planId: 'pkg-20kg',
      startDate: today,
      validityDays: 30,
      method: 'UPI',
      shop: 'mussoorie-road',
    })
    assert.ok(pkg.id)

    const usage = await write(db, 'addPackageUsage', {
      packageId: pkg.id,
      weightKg: '5',
      date: today,
      shop: 'mussoorie-road',
      notes: 'Regular wash',
    })
    assert.ok(usage.id)

    await assert.rejects(write(db, 'addPackageUsage', {
      packageId: pkg.id,
      weightKg: '16',
      date: today,
      shop: 'mussoorie-road',
    }), /Only 15(\.000)? kg remaining/)

    await assert.rejects(write(db, 'deletePackageUsage', { usageId: usage.id }), { code: '42501' })

    const snap = await snapshot(db)
    assert.equal(snap.monthlyPackages.length, 1)
    assert.equal(snap.monthlyPackageUsages.length, 1)
    assert.equal(Number(snap.monthlyPackages[0].totalKg), 20)
    assert.equal(Number(snap.monthlyPackageUsages[0].weightKg), 5)

    await identity(db, 'authenticated', owner)
    await write(db, 'deletePackageUsage', { usageId: usage.id })
    await write(db, 'deletePackageMember', { packageId: pkg.id })
    const emptySnap = await snapshot(db)
    assert.equal(emptySnap.monthlyPackages.length, 0)
  } finally {
    await db.close()
  }
})
