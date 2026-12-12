import assert from 'node:assert/strict'
import test from 'node:test'
import { addDaysToIsoDate, matchesOrderFilter } from '../src/orderValues.js'

const today = '2026-12-12'
const tomorrow = '2026-12-13'
const payments = []

test('matches Today orders by received date', () => {
  const order = { date: today, dueDate: tomorrow, status: 'Received' }
  assert.equal(matchesOrderFilter(order, payments, 'Today orders', today), true)
  assert.equal(matchesOrderFilter({ ...order, date: '2026-12-11' }, payments, 'Today orders', today), false)
})

test('matches Reminder only for open orders due exactly tomorrow', () => {
  assert.equal(addDaysToIsoDate(today, 1), tomorrow)
  const openOrder = { date: '2026-12-09', dueDate: tomorrow, status: 'Received' }
  assert.equal(matchesOrderFilter(openOrder, payments, 'Reminder', today), true)
  assert.equal(matchesOrderFilter({ ...openOrder, dueDate: '2026-12-14' }, payments, 'Reminder', today), false)
  assert.equal(matchesOrderFilter({ ...openOrder, status: 'Cancelled' }, payments, 'Reminder', today), false)
  assert.equal(matchesOrderFilter({ ...openOrder, status: 'Collected' }, payments, 'Reminder', today), false)
})

test('preserves existing Due today, Overdue, Ready and Unpaid matching', () => {
  const dueToday = { date: today, dueDate: today, status: 'Processing', total: 10000 }
  assert.equal(matchesOrderFilter(dueToday, payments, 'Due today', today), true)
  assert.equal(matchesOrderFilter({ ...dueToday, status: 'Collected' }, payments, 'Due today', today), false)
  assert.equal(matchesOrderFilter({ ...dueToday, dueDate: '2026-12-11' }, payments, 'Overdue', today), true)
  assert.equal(matchesOrderFilter({ ...dueToday, status: 'Ready' }, payments, 'Ready for pickup', today), true)
  assert.equal(matchesOrderFilter(dueToday, payments, 'Unpaid', today), true)
  assert.equal(matchesOrderFilter(dueToday, [{ orderId: 'unknown', amount: 10000 }], 'Unpaid', today), true)
})
