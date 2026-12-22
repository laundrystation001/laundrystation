import test from 'node:test'
import assert from 'node:assert/strict'
import { buildEscPosMonthlyVisit, buildEscPosReceipt } from '../src/bluetoothPrint.js'
import { lineRate, lineTotal, orderPricing } from '../src/orderValues.js'

test('receipt line rate supports current price and older unitPrice shapes', () => {
  assert.equal(lineRate({ price: '60', quantity: 1, unit: 'kg' }), 6000)
  assert.equal(lineRate({ unitPrice: 6000, quantity: 1, unit: 'kg' }), 6000)
  assert.equal(lineTotal({ price: '60', quantity: '1', unit: 'kg' }), 6000)
  assert.equal(lineTotal({ unitPrice: 6000, quantity: '1', unit: 'kg' }), 6000)
})

test('monthly visit Bluetooth payload contains the latest visit and balance', () => {
  const account = { customer: 'Monthly Customer', phone: '9876543210', shop: 'mussoorie-road' }
  const entries = [
    { date: '2026-12-21', service: 'Wash & Steam Iron', quantity: 2, unit: 'kg', amount: 16000 },
  ]
  const text = Buffer.from(buildEscPosMonthlyVisit(account, entries, 24000)).toString('latin1')

  assert.match(text, /MONTHLY VISIT SLIP/)
  assert.match(text, /Monthly Customer/)
  assert.match(text, /Wash & Steam Iron/)
  assert.match(text, /VISIT TOTAL/)
  assert.match(text, /CURRENT BALANCE/)
})

test('buildEscPosReceipt formats compact 80mm ESC/POS payload with GSTIN and date', () => {
  const order = {
    receipt: 'M-001',
    status: 'Received',
    shop: 'mussoorie-road',
    date: '2026-12-06',
    dueDate: '2026-12-09',
    customer: 'ayush',
    phone: '9798291191',
    total: 6000,
    lines: [{ id: '1', description: 'Wash & Fold', quantity: 1, unit: 'kg', unitPrice: 6000 }],
  }

  const bytes = buildEscPosReceipt(order, 0, '+91 63966 62622')
  assert.ok(bytes instanceof Uint8Array)
  assert.equal(bytes[0], 0x1b)
  assert.equal(bytes[1], 0x40)

  const text = Buffer.from(bytes).toString('latin1')
  assert.match(text, /\x1d\x21\x11LAUNDRY STATION\nSlip: M-001\n\x1d\x21\x00/)
  assert.match(text, /GSTIN: 05AAHFF7140B2ZW/)
  assert.match(text, /Date: 06\/12\/2026 +Due: 09\/12\/2026/)
  assert.doesNotMatch(text, /undefined/)
  assert.match(text, /ayush \(9798291191\)/)
  assert.match(text, /Wash & Fold \(1 kg\)/)
  assert.match(text, /Rs\.60\.00/)
  assert.doesNotMatch(text, /₹/)
  assert.match(text, /\x1b\x45\x01\x1b\x47\x01\x1d\x21\x01Status: Received/)
  assert.match(text, /\x1d\x21\x00\x1b\x45\x00\x1b\x47\x00\x1b\x61\x00.*?\x1b\x61\x01Thank you! Visit again/s)
})

test('buildEscPosReceipt keeps bold readable Font A when order has more than 6 items', () => {
  const lines = Array.from({ length: 8 }, (_, idx) => ({
    id: String(idx + 1),
    description: `Garment ${idx + 1}`,
    quantity: 1,
    unit: 'item',
    unitPrice: 5000,
  }))
  const order = {
    receipt: 'C-004',
    status: 'Received',
    shop: 'canal-road',
    date: '2026-12-06',
    dueDate: '2026-12-09',
    customer: 'test',
    phone: '9999999999',
    total: 40000,
    lines,
  }

  const bytes = buildEscPosReceipt(order, 0)
  let hasFontA = false
  let hasFontB = false
  let hasBold = false
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0x1b && bytes[i + 1] === 0x4d && bytes[i + 2] === 0x00) {
      hasFontA = true
    }
    if (bytes[i] === 0x1b && bytes[i + 1] === 0x4d && bytes[i + 2] === 0x01) {
      hasFontB = true
    }
    if (bytes[i] === 0x1b && bytes[i + 1] === 0x45 && bytes[i + 2] === 0x01) {
      hasBold = true
    }
  }
  assert.equal(hasFontA, true)
  assert.equal(hasFontB, false)
  assert.equal(hasBold, true)
})

test('Bluetooth receipt itemizes the discount and signed round-off', () => {
  const lines = [{ description: 'Wash', quantity: '1', unit: 'item', price: '504' }]
  const order = {
    receipt: 'M-002', status: 'Received', shop: 'mussoorie-road',
    date: '2026-12-06', dueDate: '2026-12-09', customer: 'Demo Customer', phone: '0000000001',
    lines, ...orderPricing(lines, 1000, true),
  }
  const text = Buffer.from(buildEscPosReceipt(order, 10000)).toString('latin1')
  assert.match(text, /Subtotal +Rs\.504\.00/)
  assert.match(text, /Discount \(10%\) +-Rs\.50\.40/)
  assert.match(text, /Round-off +Rs\.0\.40/)
  assert.match(text, /\x1b\x61\x02TOTAL  Rs\.454\.00\n/)
  assert.match(text, /TOTAL  Rs\.454\.00\nPAID  Rs\.100\.00\nBALANCE DUE  Rs\.354\.00\n/)
  assert.equal(orderPricing([{ ...lines[0], price: '504.40' }], 0, true).roundOff, -40)
  assert.equal(orderPricing([{ ...lines[0], price: '504.50' }], 0, true).roundOff, 50)
})
