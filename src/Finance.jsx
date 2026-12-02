import { useState } from 'react'
import { sampleMode } from './backendMode'
import { useDataWrite } from './dataClient'
import { amountPaid, expenseCategories, formatMoney, shopDate } from './orderValues'
import { shopName, shops } from './shops'

function csvCell(value) {
  if (typeof value === 'number') return value
  let text = String(value ?? '')
  if (/^(?:[\t\r\n]|\s*[=+@-])/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

function download(name, columns, records) {
  const rows = [columns.map(([header]) => header), ...records.map((record) => columns.map(([, value]) => value(record)))]
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `laundry-${sampleMode ? 'sample-' : ''}${name}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const orderColumns = [
  ['Receipt', (row) => row.receipt], ['Date', (row) => row.date], ['Receiving shop', (row) => shopName(row.shop)],
  ['Source', (row) => row.source], ['Status', (row) => row.status], ['Due date', (row) => row.dueDate],
  ['Total INR', (row) => row.total / 100], ['Staff', (row) => row.actor],
]
const moneyColumns = [
  ['Date', (row) => row.date], ['Shop', (row) => shopName(row.shop)], ['Amount INR', (row) => row.amount / 100],
  ['Method', (row) => row.method], ['Staff', (row) => row.actor],
]

function ExpenseForm({ shopId, today, onChange }) {
  const { write, busy, error } = useDataWrite()
  const [recorded, setRecorded] = useState(false)
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    write('recordExpense', Object.fromEntries(new FormData(form)), () => {
      form.reset()
      setRecorded(true)
      onChange()
    })
  }

  return (
    <form className="card order-form detail-form" onSubmit={submit} onChange={() => setRecorded(false)}>
      <h3>{sampleMode ? 'Record sample expense' : 'Record expense'}</h3>
      <fieldset disabled={busy} className="entry-fields form-grid">
        <label>Amount (₹) <input name="amount" type="number" min="0.01" step="0.01" required /></label>
        <label>Category
          <select name="category" defaultValue="" required>
            <option value="" disabled>Choose a category</option>
            {expenseCategories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label>Date paid <input name="date" type="date" defaultValue={today} max={today} required /></label>
        <label>Shop
          <select name="shop" defaultValue={shopId ?? ''} required>
            <option value="" disabled>Choose a shop</option>
            {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
          </select>
        </label>
        <label>Payment method <input name="method" maxLength={60} required /></label>
        <label>Note (optional) <input name="note" maxLength={500} /></label>
      </fieldset>
      <button type="submit" className="button" disabled={busy}>{busy ? 'Saving…' : 'Record expense'}</button>
      {recorded && !error && <p role="status">Expense recorded.</p>}
      {error && <p className="order-error" role="alert">{error} You can retry the same operation.</p>}
    </form>
  )
}

export default function Finance({ snapshot, shopId, onChange }) {
  const today = shopDate()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [shop, setShop] = useState('')
  const valid = from && to && from <= to
  const inPeriod = (row) => row.date >= from && row.date <= to && (!shop || row.shop === shop)
  const orders = snapshot.orders.filter(inPeriod)
  const payments = snapshot.payments.filter(inPeriod)
  const expenses = snapshot.expenses.filter(inPeriod)
  const activeOrders = orders.filter((order) => order.status !== 'Cancelled')
  const booked = activeOrders.reduce((sum, order) => sum + order.total, 0)
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0)
  const spent = expenses.reduce((sum, expense) => sum + expense.amount, 0)
  const paymentsThroughEnd = snapshot.payments.filter((payment) => payment.date <= to)
  const outstanding = activeOrders.reduce((sum, order) => sum + order.total - amountPaid(order, paymentsThroughEnd), 0)

  return (
    <section className="counter-section">
      <h2>Finance</h2>
      <div className="form-grid order-form">
        <label>From <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Through <input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        <label>Shop
          <select value={shop} onChange={(event) => setShop(event.target.value)}>
            <option value="">Both shops</option>
            {shops.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
          </select>
        </label>
      </div>
      {!valid && <p className="order-error" role="alert">Enter a valid date range.</p>}
      {valid && <>
        <dl className="summary-grid">
          {[
            ['Order value', booked], ['Payments collected', paid], ['Outstanding customer balance', outstanding],
            ['Expenses paid', spent], ['Net cash movement', paid - spent],
          ].map(([label, value]) => (
            <div className="card" key={label}><dt>{label}</dt><dd>{formatMoney(value)}</dd></div>
          ))}
        </dl>
        <p>Outstanding covers orders booked in this period, less their payments through the end date. Cash follows the shop that received or paid it.</p>
        <div className="counter-bar">
          <button type="button" className="secondary-button" onClick={() => download('orders', orderColumns, orders)}>Export orders CSV</button>
          <button type="button" className="secondary-button" onClick={() => download('payments', [['Receipt', (row) => row.receipt], ...moneyColumns], payments)}>Export payments CSV</button>
          <button type="button" className="secondary-button" onClick={() => download('expenses', [
            ['Category', (row) => row.category], ...moneyColumns, ['Note', (row) => row.note],
          ], expenses)}>Export expenses CSV</button>
        </div>
      </>}
      <ExpenseForm shopId={shopId} today={today} onChange={onChange} />
    </section>
  )
}
