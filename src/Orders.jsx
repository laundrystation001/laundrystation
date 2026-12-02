import { useState } from 'react'
import { sampleMode } from './backendMode'
import { useDataWrite } from './dataClient'
import { amountPaid, formatMoney, lineTotal, normalizePhone, orderStatuses, shopDate, toPaise } from './orderValues'
import { shopName, shops } from './shops'

const filters = ['All orders', 'Due today', 'Overdue', 'Ready for pickup', 'Unpaid']
const open = (order) => !['Cancelled', 'Collected'].includes(order.status)

function matchesFilter(order, payments, filter, today) {
  if (filter === 'Due today') return open(order) && order.dueDate === today
  if (filter === 'Overdue') return open(order) && order.dueDate < today
  if (filter === 'Ready for pickup') return order.status === 'Ready'
  if (filter === 'Unpaid') return order.status !== 'Cancelled' && amountPaid(order, payments) < order.total
  return true
}

function CustomerSlip({ order, paid }) {
  const balance = order.status === 'Cancelled' ? '—' : formatMoney(order.total - paid)
  return (
    <section className="customer-slip" aria-label="Customer slip">
      <h3>Laundry Station · {order.receipt}</h3>
      <p>{shopName(order.shop)} · {order.status}</p>
      <p>{order.customer} · {order.phone}</p>
      <p>Due <time dateTime={order.dueDate}>{order.dueDate}</time>{order.returnLocation && ` · Return at ${order.returnLocation}`}</p>
      <ul>
        {order.lines.map((line) => (
          <li key={line.id}>
            {line.description} · {line.quantity} {line.unit} × {formatMoney(toPaise(line.price))} · {formatMoney(lineTotal(line))}
          </li>
        ))}
      </ul>
      <p>Order total {formatMoney(order.total)} · Paid {formatMoney(paid)} · Balance {balance}</p>
      {sampleMode && <p>Sample receipt</p>}
    </section>
  )
}

function OrderDetails({ order, payments, canCancel, onChange }) {
  const { write, busy, error } = useDataWrite()
  const [cancelling, setCancelling] = useState(false)
  const paid = amountPaid(order, payments)
  const next = orderStatuses[orderStatuses.indexOf(order.status) + 1]
  const canAdvance = open(order) && next

  function status(status, note) {
    write('changeStatus', { orderId: order.id, expectedStatus: order.status, status, note }, () => {
      setCancelling(false)
      onChange()
    })
  }

  function recordPayment(event) {
    event.preventDefault()
    const form = event.currentTarget
    write('recordPayment', { ...Object.fromEntries(new FormData(form)), orderId: order.id }, () => {
      form.reset()
      onChange()
    })
  }

  const message = [
    `Laundry Station ${sampleMode ? 'sample ' : ''}receipt ${order.receipt}`,
    shopName(order.shop),
    ...order.lines.map((line) => `${line.description} · ${line.quantity} ${line.unit} · ${formatMoney(lineTotal(line))}`),
    `Due ${order.dueDate}. Total ${formatMoney(order.total)}. Paid ${formatMoney(paid)}. Balance ${formatMoney(order.total - paid)}.`,
  ].join('\n')

  return (
    <article className="card order-details">
      <CustomerSlip order={order} paid={paid} />
      <div className="counter-bar">
        <button type="button" className="secondary-button" onClick={() => window.print()}>{sampleMode ? 'Print sample slip' : 'Print slip'}</button>
        {order.status !== 'Cancelled' && (
          <a className="secondary-button" href={`https://wa.me/91${order.phone}?text=${encodeURIComponent(message)}`}
            target="_blank" rel="noreferrer">Open WhatsApp draft</a>
        )}
      </div>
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
      <h4>Payments</h4>
      <ul>
        {payments.filter((payment) => payment.orderId === order.id).map((payment) => (
          <li key={payment.id}>{payment.date} · {formatMoney(payment.amount)} · {payment.method} · {shopName(payment.shop)} · {payment.actor}</li>
        ))}
      </ul>
      {order.status !== 'Cancelled' && paid < order.total && (
        <form className="form-grid detail-form" onSubmit={recordPayment}>
          <label>Payment amount (₹)
            <input name="amount" type="number" min="0.01" max={(order.total - paid) / 100} step="0.01" required />
          </label>
          <label>Payment method <input name="method" required maxLength={60} /></label>
          <label>Payment received at
            <select name="shop" defaultValue={order.shop}>
              {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
            </select>
          </label>
          <button type="submit" className="secondary-button" disabled={busy}>Record payment</button>
        </form>
      )}
      {busy && <p role="status">Saving change…</p>}
      {error && <p className="order-error" role="alert">{error} You can retry the same operation.</p>}
      <h4>Order history</h4>
      <ol>
        {order.history.map((entry) => (
          <li key={entry.action}>
            <time dateTime={entry.at}>{new Date(entry.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</time>
            {' · '}{entry.action} · {entry.actor}{entry.note && ` · ${entry.note}`}
          </li>
        ))}
      </ol>
    </article>
  )
}

export default function Orders({ snapshot, selectedId, setSelectedId, canCancel, onChange }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All orders')
  const { orders, payments } = snapshot
  const today = shopDate()
  const phone = normalizePhone(query)
  const matching = orders.filter((order) => matchesFilter(order, payments, filter, today) &&
    (!query.trim() || order.receipt.includes(query.trim().toUpperCase()) || (phone && order.phone.includes(phone))))
  const selected = matching.find((order) => order.id === selectedId)

  return (
    <section className="counter-section">
      <h2>Orders</h2>
      <div className="counter-bar">
        {filters.slice(1).map((key) => (
          <button type="button" key={key} className="secondary-button" aria-pressed={filter === key}
            onClick={() => setFilter(filter === key ? 'All orders' : key)}>
            {key} ({orders.filter((order) => matchesFilter(order, payments, key, today)).length})
          </button>
        ))}
      </div>
      <div className="form-grid detail-form order-form">
        <label>Search both shops
          <input type="search" value={query} placeholder="Receipt number or phone"
            onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {matching.length === 0 && <p>No orders match.</p>}
      <ul className="order-list">
        {matching.toReversed().map((order) => (
          <li key={order.id}>
            <button type="button" className="secondary-button" aria-pressed={order.id === selectedId}
              onClick={() => setSelectedId(order.id)}>
              {order.receipt} · {order.customer} · {shopName(order.shop)} · {order.status}
            </button>
          </li>
        ))}
      </ul>
      {selected && <OrderDetails key={selected.id} order={selected} payments={payments} canCancel={canCancel} onChange={onChange} />}
    </section>
  )
}
