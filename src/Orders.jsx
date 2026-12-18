import { useEffect, useState } from 'react'
import { sampleMode } from './backendMode'
import { useDataWrite } from './dataClient'
import { amountPaid, formatMoney, formatSlipDate, isEditableOrder, lineRate, lineTotal, matchesOrderFilter, nextOrderStatus, normalizePhone, paymentMethods, paymentMethodLabel, pricingRows, shopDate, toPaise } from './orderValues'
import { branchDetails, businessGstin, businessWhatsApp } from './businessDetails'
import { shopName, shops } from './shops'
import { printReceiptOverBluetooth } from './bluetoothPrint'
import WalkInOrder from './WalkInOrder'

function shopPhoneLabel(shopId) {
  const raw = branchDetails[shopId]?.phone
  if (!raw) return businessWhatsApp.phone
  const digits = raw.replace(/^\+91/, '')
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
}

const open = (order) => !['Cancelled', 'Collected'].includes(order.status)
const filters = ['All orders', 'Today orders', 'Reminder', 'Due today', 'Overdue', 'Ready for pickup', 'Unpaid']

function matchesFilter(order, payments, filter, today) {
  return matchesOrderFilter(order, payments, filter, today)
}

function CustomerSlip({ order, paid }) {
  const balance = order.status === 'Cancelled' ? '—' : formatMoney(order.total - paid)
  const shopInfo = shops.find((s) => s.id === order.shop)
  const compactClass = order.lines.length > 6 ? ' slip-compact' : ''
  return (
    <section className={`customer-slip${compactClass}`} aria-label="Customer slip">
      <header className="slip-header">
        <img className="slip-logo" src="/laundry-emblem.png" alt="" width="40" height="52" />
        <img className="slip-print-logo" src="/laundry-emblem-print.png" alt="" width="240" height="312" />
        <div>
          <h3>LAUNDRY STATION</h3>
          <p className="slip-sub">{shopName(order.shop)} · {shopPhoneLabel(order.shop)}</p>
          <p className="slip-sub">GSTIN: {businessGstin}</p>
          {shopInfo?.address && <p className="slip-addr">{shopInfo.address}</p>}
        </div>
        <div className="slip-no">
          <span>Slip No.</span>
          <strong>{order.receipt}</strong>
        </div>
      </header>

      <dl className="slip-meta">
        <div><dt>Customer</dt><dd>{order.customer} ({order.phone})</dd></div>
        <div><dt>Status</dt><dd>{order.status}</dd></div>
        <div><dt>Order Date</dt><dd><time dateTime={order.date}>{formatSlipDate(order.date)}</time></dd></div>
        <div><dt>Due Date</dt><dd><strong><time dateTime={order.dueDate}>{formatSlipDate(order.dueDate)}</time></strong></dd></div>
        {order.returnLocation && <div className="full-width"><dt>Return Location</dt><dd>{order.returnLocation}</dd></div>}
      </dl>

      <table className="slip-table">
        <thead>
          <tr>
            <th>Garment / Service</th>
            <th>Qty</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.id}>
              <td><strong>{line.description}</strong></td>
              <td><strong>{line.quantity} {line.unit}</strong></td>
              <td>{formatMoney(lineRate(line))}</td>
              <td><strong>{formatMoney(lineTotal(line))}</strong></td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="slip-totals">
        {pricingRows(order).map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{formatMoney(amount)}</dd></div>)}
        <div><dt>Order Total</dt><dd>{formatMoney(order.total)}</dd></div>
        <div><dt>Paid</dt><dd>{formatMoney(paid)}</dd></div>
        <div className="slip-balance"><dt>Balance Due</dt><dd>{balance}</dd></div>
      </dl>
      {sampleMode && <p className="slip-sample">Sample receipt</p>}
    </section>
  )
}

function downloadSlipPng(order, paid) {
  const width = 640
  const lineHeight = 28
  const headingFont = 'bold 24px system-ui, sans-serif'
  const rows = [
    `Shop: ${shopName(order.shop)} (${shopPhoneLabel(order.shop)}) · GSTIN: ${businessGstin} · Status: ${order.status}`,
    `Customer: ${order.customer} (${order.phone})`,
    `Order Date: ${formatSlipDate(order.date)} · Due Date: ${formatSlipDate(order.dueDate)}`,
    order.returnLocation ? `Return Location: ${order.returnLocation}` : null,
    '----------------------------------------',
    ...order.lines.map((line) => `${line.description} · ${line.quantity} ${line.unit} × ${formatMoney(lineRate(line))} = ${formatMoney(lineTotal(line))}`),
    '----------------------------------------',
    ...pricingRows(order).map(([label, amount]) => `${label}: ${formatMoney(amount)}`),
    `Order Total: ${formatMoney(order.total)}`,
    `Paid: ${formatMoney(paid)}`,
    `Balance Due: ${order.status === 'Cancelled' ? '—' : formatMoney(order.total - paid)}`,
  ].filter(Boolean)

  const height = 110 + (rows.length + 1) * lineHeight + 30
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
  ctx.font = headingFont
  ctx.fillText('LAUNDRY STATION', 28, 42)
  ctx.font = '14px system-ui, sans-serif'
  ctx.fillText(sampleMode ? 'Sample Receipt' : 'Customer Slip', width - 135, 40)

  ctx.fillStyle = '#101116'
  ctx.font = headingFont
  ctx.fillText(`Receipt: ${order.receipt}`, 28, 105, width - 56)
  rows.forEach((text, idx) => {
    const y = 105 + (idx + 1) * lineHeight
    if (text.startsWith('Order Total:') || text.startsWith('Balance Due:')) {
      ctx.font = 'bold 17px system-ui, sans-serif'
    } else {
      ctx.font = '15px system-ui, sans-serif'
    }
    ctx.fillText(text, 28, y, width - 56)
  })

  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${order.receipt}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'image/png')
}

function OrderDetails({ order, payments, canCancel, canManageOrders, onChange, onRepeatOrder, onDeleted }) {
  const { write, busy, error } = useDataWrite()
  const [cancelling, setCancelling] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(null)
  const [payingBalance, setPayingBalance] = useState(false)
  const [thankYouPayment, setThankYouPayment] = useState(null)
  const [btBusy, setBtBusy] = useState(false)
  const [btMessage, setBtMessage] = useState('')
  const paid = amountPaid(order, payments)
  const next = nextOrderStatus[order.status]
  const canAdvance = open(order) && next
  const balance = order.total - paid
  const canPay = order.status !== 'Cancelled' && balance > 0
  const orderPayments = payments.filter((payment) => payment.orderId === order.id)
  const latestPayment = orderPayments.toReversed()[0]
  const canRemind = order.status === 'Ready' ||
    (order.dueDate <= shopDate() && (open(order) || canPay))

  function status(status, note) {
    write('changeStatus', { orderId: order.id, expectedStatus: order.status, status, note }, () => {
      setCancelling(false)
      onChange()
    })
  }

  function recordPayment(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    write('recordPayment', { ...fields, orderId: order.id }, () => {
      setThankYouPayment({ amount: toPaise(fields.amount), method: fields.method })
      form.reset()
      setPayingBalance(false)
      onChange()
    })
  }

  const message = [
    `Laundry Station ${sampleMode ? 'sample ' : ''}receipt ${order.receipt}`,
    `${shopName(order.shop)} (${shopPhoneLabel(order.shop)})`,
    ...order.lines.map((line) => `${line.description} · ${line.quantity} ${line.unit} · ${formatMoney(lineRate(line))}/${line.unit} · ${formatMoney(lineTotal(line))}`),
    ...pricingRows(order).map(([label, amount]) => `${label}: ${formatMoney(amount)}`),
    `Due ${formatSlipDate(order.dueDate)}. Total ${formatMoney(order.total)}. Paid ${formatMoney(paid)}. Balance ${formatMoney(order.total - paid)}.`,
  ].join('\n')

  const reminderMessage = [
    `Hi ${order.customer}, this is a reminder from Laundry Station about ${sampleMode ? 'sample ' : ''}order ${order.receipt}.`,
    order.status === 'Ready'
      ? `Your clothes are ready for pickup at ${order.returnLocation || shopName(order.shop)}.`
      : order.status === 'Collected' ? '' : `Your scheduled return date is ${formatSlipDate(order.dueDate)}. Please contact us to confirm pickup or delivery.`,
    balance > 0 ? `Balance due: ${formatMoney(balance)}.` : 'Paid in full.',
  ].join(' ')

  const paymentForThankYou = thankYouPayment ?? (latestPayment ? {
    amount: latestPayment.amount,
    method: latestPayment.method,
  } : null)
  const thankYouMessage = paymentForThankYou ? [
    `Hi ${order.customer}, thank you for your payment of ${formatMoney(paymentForThankYou.amount)} via ${paymentMethodLabel(paymentForThankYou.method)}.`,
    ...order.lines.map((line) => `${line.description} · ${line.quantity} ${line.unit}`),
    `Order ${order.receipt}. Thank you for visiting Laundry Station!`,
  ].join('\n') : ''

  async function handleBluetoothPrint(forceSelect = false) {
    setBtBusy(true)
    setBtMessage('')
    try {
      await printReceiptOverBluetooth(order, paid, shopPhoneLabel(order.shop), { forceSelect })
      setBtMessage(`Sent ${order.receipt} to Bluetooth printer.`)
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        setBtMessage(err?.message || 'Bluetooth print failed.')
      }
    } finally {
      setBtBusy(false)
    }
  }

  if (editing && canManageOrders) {
    return (
      <article className="card order-details">
        <button type="button" className="secondary-button" onClick={() => setEditing(null)}>Back to order</button>
        <WalkInOrder shop={shops.find((shop) => shop.id === editing.shop)} editOrder={editing}
          canManageOrders={canManageOrders} paid={paid} onSaved={() => { setEditing(null); onChange() }} />
      </article>
    )
  }

  return (
    <article className="card order-details">
      <CustomerSlip order={order} paid={paid} />
      <div className="counter-bar">
        {canManageOrders && isEditableOrder(order) && (
          <button type="button" className="secondary-button" disabled={busy || btBusy} onClick={() => setEditing(order)}>Edit order</button>
        )}
        {canManageOrders && (
          <button type="button" className="secondary-button" disabled={busy || btBusy}
            onClick={() => setDeleting(!deleting)}>{deleting ? 'Keep order' : 'Delete order'}</button>
        )}
        <button type="button" className="secondary-button" onClick={() => window.print()}>{sampleMode ? 'Print sample slip' : 'Print slip'}</button>
        <button type="button" className="secondary-button" disabled={btBusy} onClick={() => handleBluetoothPrint(false)}>
          {btBusy ? 'Printing BT…' : 'Bluetooth print (COM15)'}
        </button>
        <button type="button" className="secondary-button" disabled={btBusy} onClick={() => handleBluetoothPrint(true)}>
          Select BT port
        </button>
        <button type="button" className="secondary-button" onClick={() => downloadSlipPng(order, paid)}>Download slip (PNG)</button>
        {order.status !== 'Cancelled' && (
          <a className="secondary-button" href={`https://wa.me/91${order.phone}?text=${encodeURIComponent(message)}`}
            target="_blank" rel="noreferrer">Open WhatsApp draft</a>
        )}
        {canRemind && (
          <a className="secondary-button" href={`https://wa.me/91${order.phone}?text=${encodeURIComponent(reminderMessage)}`}
            target="_blank" rel="noreferrer">WhatsApp reminder</a>
        )}
        {onRepeatOrder && (
          <button type="button" className="secondary-button" onClick={() => onRepeatOrder(order)}>
            New order for {order.customer}
          </button>
        )}
      </div>
      {btMessage && <p role="status">{btMessage}</p>}
      <p>Source {order.source} · Entered by {order.actor}</p>
      {order.lines.some((line) => line.notes) && <>
        <h4>Line notes</h4>
        <ul>{order.lines.filter((line) => line.notes).map((line) => (
          <li key={line.id}>{line.description} · {line.notes}</li>
        ))}</ul>
      </>}
      {canAdvance && (
        <div className="counter-bar">
          <button className="secondary-button" type="button" disabled={busy} onClick={() => status(next)}>Mark {next}</button>
          {canCancel && <button className="secondary-button" type="button" disabled={busy} onClick={() => setCancelling(!cancelling)}>
            {cancelling ? 'Keep order' : 'Cancel order'}
          </button>}
        </div>
      )}
      {canAdvance && canCancel && cancelling && (
        <form className="form-grid detail-form" onSubmit={(event) => {
          event.preventDefault()
          status('Cancelled', new FormData(event.currentTarget).get('note'))
        }}>
          <label>Cancellation reason <input name="note" required maxLength={500} /></label>
          <button type="submit" className="secondary-button" disabled={busy}>Confirm cancellation</button>
        </form>
      )}
      {canManageOrders && deleting && (
        <form className="form-grid detail-form" onSubmit={(event) => {
          event.preventDefault()
          write('deleteOrder', { orderId: order.id, expectedStatus: order.status, expectedVersion: order.version ?? 0 }, () => {
            setDeleting(false)
            onDeleted()
            onChange()
          })
        }}>
          <p>Delete {order.receipt} permanently? This also removes its payments and cannot be undone.</p>
          <button type="submit" className="secondary-button" disabled={busy}>Confirm delete</button>
        </form>
      )}
      <div className="payments-heading">
        <h4>Payments</h4>
        {canPay && <button type="button" className="secondary-button" disabled={busy} aria-pressed={payingBalance}
          onClick={() => setPayingBalance(!payingBalance)}>{payingBalance ? 'Enter partial payment' : 'Payment done'}</button>}
        {order.status !== 'Cancelled' && balance === 0 && <span className="status-pill" data-status="Paid">Paid</span>}
      </div>
      <ul>
        {payments.filter((payment) => payment.orderId === order.id).map((payment) => (
          <li key={payment.id}>{payment.date} · {formatMoney(payment.amount)} · {payment.method} · {shopName(payment.shop)} · {payment.actor}</li>
        ))}
      </ul>
      {canPay && (
        <form className="form-grid detail-form" onSubmit={recordPayment}>
          <label>Payment amount (₹)
            {payingBalance
              ? <input key="balance" name="amount" type="number" value={(balance / 100).toFixed(2)} readOnly />
              : <input key="partial" name="amount" type="number" min="0.01" max={balance / 100} step="0.01" required />}
          </label>
          <label>Payment method
            <select name="method" required defaultValue="">
              <option value="" disabled>Choose payment method</option>
              {paymentMethods.map((method) => <option key={method} value={method}>{paymentMethodLabel(method)}</option>)}
            </select>
          </label>
          <label>Payment received at
            <select name="shop" defaultValue={order.shop}>
              {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
            </select>
          </label>
          <button type="submit" className="secondary-button" disabled={busy}>{payingBalance ? 'Confirm full payment' : 'Record payment'}</button>
        </form>
      )}
      {paymentForThankYou && (
        <a className="secondary-button" target="_blank" rel="noreferrer"
          href={`https://wa.me/91${order.phone}?text=${encodeURIComponent(thankYouMessage)}`}>
          Send payment thank-you on WhatsApp
        </a>
      )}
      {busy && <p role="status">Saving change…</p>}
      {error && <p className="order-error" role="alert">{error} You can retry the same operation.</p>}
      <h4>Order history</h4>
      <ol>
        {order.history.map((entry, index) => (
          <li key={index}>
            <time dateTime={entry.at}>{new Date(entry.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</time>
            {' · '}{entry.action} · {entry.actor}{entry.note && ` · ${entry.note}`}
            {entry.action === 'Edited' && entry.before.total !== entry.after.total && (
              <> · Total {formatMoney(entry.before.total)} → {formatMoney(entry.after.total)}</>
            )}
          </li>
        ))}
      </ol>
    </article>
  )
}

export default function Orders({ snapshot, selectedId, setSelectedId, canCancel, canManageOrders, onChange, onRepeatOrder }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All orders')
  const { orders, payments } = snapshot
  const today = shopDate()
  const phone = normalizePhone(query)
  const textQuery = query.trim().toLowerCase()
  const matching = orders.filter((order) => matchesFilter(order, payments, filter, today) &&
    (!textQuery || order.receipt.includes(query.trim().toUpperCase()) || (phone && order.phone.includes(phone)) || order.customer.toLowerCase().includes(textQuery)))
  const selected = matching.find((order) => order.id === selectedId)
  const matchingIds = matching.map((order) => order.id).join('|')

  useEffect(() => {
    if (!matchingIds) {
      if (selectedId && orders.some((order) => order.id === selectedId)) setSelectedId(null)
      return
    }
    if (!matching.some((order) => order.id === selectedId)) {
      const selectedExistsInSnapshot = selectedId && orders.some((order) => order.id === selectedId)
      if (selectedExistsInSnapshot) setSelectedId(matching[0].id)
    }
  }, [matchingIds, selectedId, setSelectedId, orders])

  return (
    <section className="counter-section">
      <h2>Orders</h2>
      <div className="counter-bar">
        {filters.map((key) => (
          <button type="button" key={key} className="secondary-button" aria-pressed={filter === key}
            onClick={() => setFilter(key)}>
            {key} ({orders.filter((order) => matchesFilter(order, payments, key, today)).length})
          </button>
        ))}
      </div>
      <div className="form-grid detail-form order-form">
        <label>Search both shops
          <input type="search" value={query} placeholder="Receipt number, phone, or name"
            onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {matching.length === 0 && <p>No orders match.</p>}
      {matching.length > 0 && (
        <div className="orders-layout">
          <ul className="order-list">
            {matching.toReversed().map((order) => (
              <li key={order.id}>
                <button type="button" className="order-card-btn" aria-pressed={order.id === selectedId}
                  onClick={() => setSelectedId(order.id)}>
                  <span className="order-card-top">
                    <span className="order-card-receipt">{order.receipt}</span>
                    <span className="order-card-statuses">
                      <span className="status-pill" data-status={order.status}>{order.status}</span>
                      {order.status !== 'Cancelled' && amountPaid(order, payments) === order.total && (
                        <span className="status-pill" data-status="Paid">Paid</span>
                      )}
                    </span>
                  </span>
                  <span className="order-card-meta">{order.customer} · {shopName(order.shop)} · Due {order.dueDate}</span>
                </button>
              </li>
            ))}
          </ul>
          {selected ? (
            <OrderDetails key={selected.id} order={selected} payments={payments} canCancel={canCancel}
              canManageOrders={canManageOrders} onChange={onChange} onRepeatOrder={onRepeatOrder}
              onDeleted={() => setSelectedId(matching.find((order) => order.id !== selected.id)?.id ?? null)} />
          ) : (
            <div className="card">
              <p style={{ margin: 0, color: 'var(--dash-muted)' }}>Select an order from the list to view its slip, payments, and history.</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
