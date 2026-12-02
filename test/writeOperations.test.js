import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWriteTracker, normalizeWrite } from '../src/writeOperations.js'

test('a lost acknowledgement keeps the operation ID across a remount, then permits a new payment', async () => {
  const entries = new Map()
  const storage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  }
  const payment = { orderId: 'sample-order', amount: '50.00', method: 'Sample cash', shop: 'canal-road' }
  const first = createWriteTracker(() => storage)
  const attempt = await first.claim('recordPayment', normalizeWrite('recordPayment', payment))
  const remounted = createWriteTracker(() => storage)
  const retry = await remounted.claim('recordPayment', normalizeWrite('recordPayment', { ...payment, amount: '50' }))
  assert.deepEqual(retry, attempt)
  assert.equal(entries.size, 1)
  assert.doesNotMatch(JSON.stringify([...entries]), /canal-road|Sample cash|sample-order/)
  remounted.acknowledge(retry)
  assert.equal(entries.size, 0)
  const anotherPayment = await remounted.claim('recordPayment', normalizeWrite('recordPayment', payment))
  assert.notEqual(anotherPayment.id, attempt.id)
})

test('equivalent order forms retry the same operation when browser storage is unavailable', async () => {
  const tracker = createWriteTracker(() => undefined)
  const fields = { customer: 'Fictional customer', advance: '', lines: [{ id: 2, price: '19.90', quantity: '1.200' }] }
  const request = await tracker.claim('createOrder', normalizeWrite('createOrder', fields))
  const retry = await tracker.claim('createOrder', normalizeWrite('createOrder', {
    ...fields, advance: '0.00', lines: [{ id: 4, price: '19.9', quantity: '1.2' }],
  }))
  assert.deepEqual(retry, request)
  const edited = await tracker.claim('createOrder', normalizeWrite('createOrder', { ...fields, advance: '1' }))
  assert.notEqual(edited.id, request.id)
})
