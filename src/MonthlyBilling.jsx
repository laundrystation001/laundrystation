import { useMemo, useState } from 'react'
import { sampleMode } from './backendMode'
import { dataApi } from './dataClient'
import { amountPaid, formatMoney, paymentMethods, shopDate, toPaise } from './orderValues'
import { shopName, shops } from './shops'

function downloadStatementPng({ customerName, phone, periodLabel, orders, payments, totalBilled, totalPaid, totalDue }) {
  const width = 680
  const lineHeight = 26
  const rows = [
    `Account: ${customerName} (${phone})`,
    `Statement Period: ${periodLabel}`,
    '--------------------------------------------------',
    ...orders.map((order) => {
      const paid = amountPaid(order, payments)
      const due = order.total - paid
      return `${order.date} | ${order.receipt} | ${formatMoney(order.total)} | Due ${formatMoney(due)}`
    }),
    '--------------------------------------------------',
    `Total Billed: ${formatMoney(totalBilled)}`,
    `Paid So Far: ${formatMoney(totalPaid)}`,
    `Total Balance Due: ${formatMoney(totalDue)}`,
  ]

  const height = 115 + rows.length * lineHeight + 30
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#0092d7'
  ctx.fillRect(0, 0, width, 68)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 22px system-ui, sans-serif'
  ctx.fillText('LAUNDRY STATION — MONTHLY STATEMENT', 24, 42)

  ctx.fillStyle = '#101116'
  rows.forEach((text, idx) => {
    const y = 104 + idx * lineHeight
    ctx.font = text.startsWith('Total Balance Due:') ? 'bold 17px system-ui, sans-serif' : '15px system-ui, sans-serif'
    ctx.fillText(text, 24, y, width - 48)
  })

  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `statement-${phone}-${periodLabel}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'image/png')
}

export default function MonthlyBilling({ snapshot, shopId, onChange }) {
  const today = shopDate()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [selectedPhone, setSelectedPhone] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [method, setMethod] = useState('UPI')
  const [payShop, setPayShop] = useState(shopId || shops[0]?.id || 'mussoorie-road')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const accounts = useMemo(() => {
    const byPhone = new Map()
    for (const order of snapshot.orders) {
      if (order.status === 'Cancelled') continue
      const paid = amountPaid(order, snapshot.payments)
      const due = Math.max(0, order.total - paid)
      const current = byPhone.get(order.phone) ?? {
        phone: order.phone,
        name: order.customer,
        orders: 0,
        due: 0,
      }
      current.name = order.customer
      current.orders += 1
      current.due += due
      byPhone.set(order.phone, current)
    }
    return Array.from(byPhone.values()).sort((a, b) => b.due - a.due || b.orders - a.orders)
  }, [snapshot.orders, snapshot.payments])

  const activePhone = selectedPhone || accounts[0]?.phone || ''
  const activeAccount = accounts.find((a) => a.phone === activePhone) ?? null

  const statementOrders = useMemo(() => {
    if (!activePhone) return []
    return snapshot.orders
      .filter((order) => order.status !== 'Cancelled' && order.phone === activePhone && (!month || order.date.startsWith(month)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
  }, [snapshot.orders, activePhone, month])

  const totalBilled = statementOrders.reduce((sum, o) => sum + o.total, 0)
  const totalPaid = statementOrders.reduce((sum, o) => sum + amountPaid(o, snapshot.payments), 0)
  const totalDue = Math.max(0, totalBilled - totalPaid)

  const unpaidOrders = useMemo(
    () => statementOrders.filter((o) => o.total - amountPaid(o, snapshot.payments) > 0),
    [statementOrders, snapshot.payments],
  )

  const periodLabel = month || 'All-Months'
  const statementMessage = activeAccount
    ? [
        `Laundry Station ${sampleMode ? 'Sample ' : ''}Monthly Statement (${periodLabel})`,
        `Account: ${activeAccount.name}`,
        ...statementOrders.map((o) => {
          const due = o.total - amountPaid(o, snapshot.payments)
          return `${o.date} · ${o.receipt} · ${formatMoney(o.total)} (Due ${formatMoney(due)})`
        }),
        `Total Billed: ${formatMoney(totalBilled)} | Paid: ${formatMoney(totalPaid)} | Balance Due: ${formatMoney(totalDue)}`,
      ].join('\n')
    : ''

  async function settleAccount(event) {
    event.preventDefault()
    if (!activeAccount || unpaidOrders.length === 0) return
    const targetPaise = toPaise(amountInput)
    if (!Number.isSafeInteger(targetPaise) || targetPaise <= 0 || targetPaise > totalDue) {
      setError(`Enter an amount between ₹0.01 and ${formatMoney(totalDue)}.`)
      return
    }
    if (!method.trim()) {
      setError('Enter a payment method.')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    let remaining = targetPaise
    let settledCount = 0

    try {
      for (const order of unpaidOrders) {
        if (remaining <= 0) break
        const orderDue = order.total - amountPaid(order, snapshot.payments)
        if (orderDue <= 0) continue
        const payPaise = Math.min(remaining, orderDue)
        await dataApi('recordPayment', {
          operationId: crypto.randomUUID(),
          orderId: order.id,
          amount: (payPaise / 100).toFixed(2),
          method: method.trim(),
          shop: payShop,
        })
        remaining -= payPaise
        settledCount += 1
      }
      setAmountInput('')
      setStatus(`Settled ${formatMoney(targetPaise)} across ${settledCount} ${settledCount === 1 ? 'order' : 'orders'}.`)
      onChange()
    } catch (failure) {
      setError(failure.message)
      onChange()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="counter-section">
      <h2>Monthly billing (PG, Hostel &amp; Hotel accounts)</h2>
      {accounts.length === 0 ? (
        <p>No customer orders yet. Create an order first to view monthly statements.</p>
      ) : (
        <>
          <div className="form-grid order-form">
            <label>
              Account / Customer
              <select value={activePhone} onChange={(e) => { setSelectedPhone(e.target.value); setStatus(''); setError('') }}>
                {accounts.map((acc) => (
                  <option key={acc.phone} value={acc.phone}>
                    {acc.name} ({acc.phone}) · {acc.orders} orders · Due {formatMoney(acc.due)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Month (leave blank for all months)
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
          </div>

          <dl className="summary-grid">
            <div className="card"><dt>Orders in period</dt><dd>{statementOrders.length}</dd></div>
            <div className="card"><dt>Total billed</dt><dd>{formatMoney(totalBilled)}</dd></div>
            <div className="card"><dt>Already paid</dt><dd>{formatMoney(totalPaid)}</dd></div>
            <div className="card summary-card-highlight"><dt>Monthly balance due</dt><dd>{formatMoney(totalDue)}</dd></div>
          </dl>

          {statementOrders.length > 0 && activeAccount && (
            <>
              <div className="counter-bar">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => downloadStatementPng({
                    customerName: activeAccount.name,
                    phone: activeAccount.phone,
                    periodLabel,
                    orders: statementOrders,
                    payments: snapshot.payments,
                    totalBilled,
                    totalPaid,
                    totalDue,
                  })}
                >
                  Download statement (PNG)
                </button>
                <a
                  className="secondary-button"
                  href={`https://wa.me/91${activeAccount.phone}?text=${encodeURIComponent(statementMessage)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open WhatsApp statement draft
                </a>
              </div>

              <div className="card" style={{ marginBottom: '1rem' }}>
                <h3>Statement orders</h3>
                <ul className="repeat-list">
                  {statementOrders.map((order) => {
                    const paid = amountPaid(order, snapshot.payments)
                    const due = order.total - paid
                    return (
                      <li key={order.id}>
                        <span>{order.date} · <strong>{order.receipt}</strong> · {shopName(order.shop)} · {order.status}</span>
                        <span>Total {formatMoney(order.total)} · Due <strong>{formatMoney(due)}</strong></span>
                      </li>
                    )
                  })}
                </ul>
              </div>

              {totalDue > 0 && (
                <form className="card order-form detail-form" onSubmit={settleAccount}>
                  <h3>Record monthly lump-sum settlement</h3>
                  <fieldset disabled={busy} className="entry-fields form-grid">
                    <label>
                      Amount received (₹)
                      <input
                        type="number"
                        min="0.01"
                        max={(totalDue / 100).toFixed(2)}
                        step="0.01"
                        placeholder={(totalDue / 100).toFixed(2)}
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Payment method
                      <select value={method} onChange={(e) => setMethod(e.target.value)} required>
                        {paymentMethods.map((option) => <option key={option}>{option}</option>)}
                      </select>
                    </label>
                    <label>
                      Received at shop
                      <select value={payShop} onChange={(e) => setPayShop(e.target.value)}>
                        {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </label>
                  </fieldset>
                  <div className="counter-bar" style={{ marginBottom: 0 }}>
                    <button type="button" className="secondary-button" disabled={busy} onClick={() => setAmountInput((totalDue / 100).toFixed(2))}>
                      Fill full due ({formatMoney(totalDue)})
                    </button>
                    <button type="submit" className="button" disabled={busy}>
                      {busy ? 'Settling…' : 'Settle unpaid orders'}
                    </button>
                  </div>
                  {status && <p role="status" style={{ marginTop: '0.75rem', fontWeight: 700, color: '#166534' }}>{status}</p>}
                  {error && <p className="order-error" role="alert">{error}</p>}
                </form>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
