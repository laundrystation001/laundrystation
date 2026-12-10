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
  ['Subtotal INR', (row) => (row.subtotal ?? row.total) / 100],
  ['Discount INR', (row) => (row.discount ?? 0) / 100],
  ['Round-off INR', (row) => (row.roundOff ?? 0) / 100],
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

const customerColumns = [
  ['Customer', (row) => row.name],
  ['Phone', (row) => row.phone],
  ['Orders', (row) => row.orders],
  ['Total INR', (row) => row.total / 100],
]

function buildCustomerStats(orders) {
  const byPhone = new Map()
  for (const order of orders) {
    if (order.status === 'Cancelled') continue
    const current = byPhone.get(order.phone) ?? { phone: order.phone, name: order.customer, orders: 0, total: 0 }
    current.name = order.customer
    current.orders += 1
    current.total += order.total
    byPhone.set(order.phone, current)
  }
  const all = Array.from(byPhone.values())
  const repeat = all.filter((c) => c.orders >= 2).sort((a, b) => b.orders - a.orders || b.total - a.total)
  return { totalCustomers: all.length, repeatCount: repeat.length, newCount: all.length - repeat.length, topRepeat: repeat.slice(0, 5), all }
}

function DailyCashChart({ payments, expenses }) {
  const days = new Map()
  for (const p of payments) {
    const entry = days.get(p.date) ?? { date: p.date, in: 0, out: 0 }
    entry.in += p.amount
    days.set(p.date, entry)
  }
  for (const e of expenses) {
    const entry = days.get(e.date) ?? { date: e.date, in: 0, out: 0 }
    entry.out += e.amount
    days.set(e.date, entry)
  }
  const series = Array.from(days.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-10)
  if (series.length === 0) return null
  const maxVal = Math.max(1, ...series.flatMap((d) => [d.in, d.out]))

  return (
    <div className="card">
      <div className="chart-header">
        <h3>Cash In vs. Expenses Out</h3>
        <div className="chart-legend">
          <span className="legend-in">Collected</span>
          <span className="legend-out">Expenses</span>
        </div>
      </div>
      <div className="bar-chart" role="img" aria-label="Daily payments collected versus expenses paid">
        {series.map((d) => (
          <div className="bar-group" key={d.date}>
            <div className="bar-pair">
              <div className="bar-in" style={{ height: `${Math.max(4, Math.round((d.in / maxVal) * 100))}%` }} title={`Collected: ${formatMoney(d.in)}`} />
              <div className="bar-out" style={{ height: `${Math.max(4, Math.round((d.out / maxVal) * 100))}%` }} title={`Expenses: ${formatMoney(d.out)}`} />
            </div>
            <span className="bar-label">{d.date.slice(5)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function groupBySum(records, getKey) {
  const totals = new Map()
  for (const record of records) {
    const key = String(getKey(record) ?? '').trim() || 'Unspecified'
    totals.set(key, (totals.get(key) ?? 0) + record.amount)
  }
  return Array.from(totals.entries())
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
  const paymentsByMethod = groupBySum(payments, (payment) => payment.method)
  const expensesByMethod = groupBySum(expenses, (expense) => expense.method)
  const expensesByCategory = groupBySum(expenses, (expense) => expense.category)
  const netByMethod = (() => {
    const totals = new Map()
    for (const [method, amount] of paymentsByMethod) totals.set(method, (totals.get(method) ?? 0) + amount)
    for (const [method, amount] of expensesByMethod) totals.set(method, (totals.get(method) ?? 0) - amount)
    return Array.from(totals.entries())
  })()
  const customerStats = buildCustomerStats(
    snapshot.orders.filter((order) => !shop || order.shop === shop),
  )
  const collectionPct = booked > 0 ? Math.min(100, Math.round((paid / booked) * 100)) : 0
  const maxExpenseCat = Math.max(1, ...expensesByCategory.map(([, amount]) => amount))

  function downloadFullBackup() {
    const stamp = today
    download(`orders-${stamp}`, orderColumns, snapshot.orders)
    setTimeout(() => download(`payments-${stamp}`, [['Receipt', (row) => row.receipt], ...moneyColumns], snapshot.payments), 200)
    setTimeout(() => download(`expenses-${stamp}`, [['Category', (row) => row.category], ...moneyColumns, ['Note', (row) => row.note]], snapshot.expenses), 400)
    setTimeout(() => download(`customers-${stamp}`, customerColumns, customerStats.all), 600)
  }

  function downloadJsonBackup() {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      orders: snapshot.orders,
      payments: snapshot.payments,
      expenses: snapshot.expenses,
      requests: snapshot.requests,
      customers: snapshot.customers,
    }, null, 2)
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `laundry-${sampleMode ? 'sample-' : ''}backup-${today}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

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
            ['Order value', booked, false],
            ['Payments collected', paid, false],
            ['Outstanding customer balance', outstanding, false],
            ['Expenses paid', spent, false],
            ['Net cash movement', paid - spent, true],
          ].map(([label, value, highlight]) => (
            <div className={highlight ? 'card summary-card-highlight' : 'card'} key={label}>
              <dt>{label}</dt>
              <dd>{formatMoney(value)}</dd>
            </div>
          ))}
        </dl>
        <p>Outstanding covers orders booked in this period, less their payments through the end date. Cash follows the shop that received or paid it.</p>
        {(paymentsByMethod.length > 0 || expensesByMethod.length > 0 || expensesByCategory.length > 0) && (
          <div className="finance-breakdowns">
            {paymentsByMethod.length > 0 && (
              <div className="card">
                <h3>Payments collected by method</h3>
                <dl className="order-amounts">
                  {paymentsByMethod.map(([method, amount]) => (
                    <div key={method}><dt>{method}</dt><dd>{formatMoney(amount)}</dd></div>
                  ))}
                </dl>
              </div>
            )}
            {expensesByMethod.length > 0 && (
              <div className="card">
                <h3>Expenses paid by method</h3>
                <dl className="order-amounts">
                  {expensesByMethod.map(([method, amount]) => (
                    <div key={method}><dt>{method}</dt><dd>{formatMoney(amount)}</dd></div>
                  ))}
                </dl>
              </div>
            )}
            {netByMethod.length > 0 && (
              <div className="card">
                <h3>Net cash movement by method</h3>
                <dl className="order-amounts">
                  {netByMethod.map(([method, amount]) => (
                    <div key={method}><dt>{method}</dt><dd>{formatMoney(amount)}</dd></div>
                  ))}
                </dl>
              </div>
            )}
            {expensesByCategory.length > 0 && (
              <div className="card">
                <h3>Expenses by category</h3>
                <div className="cat-bars">
                  {expensesByCategory.map(([category, amount]) => (
                    <div className="cat-bar-row" key={category}>
                      <div className="cat-bar-meta">
                        <span>{category}</span>
                        <strong>{formatMoney(amount)}</strong>
                      </div>
                      <div className="cat-bar-track">
                        <div className="cat-bar-fill" style={{ width: `${Math.max(4, Math.round((amount / maxExpenseCat) * 100))}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="finance-breakdowns">
          <DailyCashChart payments={payments} expenses={expenses} />
          <div className="card">
            <h3>Repeat customers &amp; collection</h3>
            <dl className="order-amounts">
              <div><dt>Total unique customers</dt><dd>{customerStats.totalCustomers}</dd></div>
              <div><dt>Repeat customers (2+ orders)</dt><dd>{customerStats.repeatCount}</dd></div>
              <div><dt>One-time customers</dt><dd>{customerStats.newCount}</dd></div>
              <div><dt>Booked collected ratio</dt><dd>{collectionPct}%</dd></div>
            </dl>
            {customerStats.topRepeat.length > 0 && (
              <>
                <h4 style={{ marginTop: '0.85rem', marginBottom: '0.4rem' }}>Top repeat customers</h4>
                <ul className="repeat-list">
                  {customerStats.topRepeat.map((c) => (
                    <li key={c.phone}>
                      <span>{c.name} ({c.phone})</span>
                      <strong>{c.orders} orders · {formatMoney(c.total)}</strong>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        <div className="counter-bar">
          <button type="button" className="secondary-button" onClick={() => download('orders', orderColumns, orders)}>Export orders CSV</button>
          <button type="button" className="secondary-button" onClick={() => download('payments', [['Receipt', (row) => row.receipt], ...moneyColumns], payments)}>Export payments CSV</button>
          <button type="button" className="secondary-button" onClick={() => download('expenses', [
            ['Category', (row) => row.category], ...moneyColumns, ['Note', (row) => row.note],
          ], expenses)}>Export expenses CSV</button>
          <button type="button" className="button" onClick={downloadFullBackup}>Download Full Backup (Sheets/CSV)</button>
          <button type="button" className="secondary-button" onClick={downloadJsonBackup}>Download JSON Snapshot</button>
        </div>
      </>}
      <ExpenseForm shopId={shopId} today={today} onChange={onChange} />
    </section>
  )
}
