import { useMemo, useState } from 'react'
import { sampleMode } from './backendMode'
import { dataApi } from './dataClient'
import { formatMoney, normalizePhone, paymentMethods, paymentMethodLabel, shopDate, toPaise } from './orderValues'
import { serviceCategories, serviceItems } from './services'
import { shopName, shops } from './shops'
import { printMonthlyStatementOverBluetooth, printMonthlyVisitOverBluetooth } from './bluetoothPrint'

function monthlyBalance(account, entries, payments) {
  const charged = entries
    .filter((entry) => entry.accountId === account.id && entry.status !== 'Cancelled')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const paid = payments
    .filter((payment) => payment.accountId === account.id)
    .reduce((sum, payment) => sum + payment.amount, 0)
  return (account.openingBalance ?? 0) + charged - paid
}

function downloadStatementPng({ account, from, to, entries, payments, billed, paid, balance }) {
  const width = 680
  const lineHeight = 26
  const rows = [
    `Account: ${account.customer} (${account.phone})`,
    `Statement: ${from || 'Opening'} to ${to || 'Today'}`,
    `Return location: ${account.returnLocation || '—'}`,
    '--------------------------------------------------',
    ...entries.map((entry) => (
      `${entry.date} | ${entry.category} | ${entry.service} | ${entry.quantity} ${entry.unit} | ${formatMoney(entry.amount)}`
    )),
    '--------------------------------------------------',
    `Total Billed: ${formatMoney(billed)}`,
    `Paid: ${formatMoney(paid)}`,
    `Balance Due: ${formatMoney(balance)}`,
  ]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = 110 + rows.length * lineHeight + 30
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#0092d7'
  ctx.fillRect(0, 0, canvas.width, 68)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 22px system-ui, sans-serif'
  ctx.fillText('LAUNDRY STATION — MONTHLY STATEMENT', 24, 42)
  ctx.fillStyle = '#101116'
  rows.forEach((text, index) => {
    ctx.font = text.startsWith('Balance Due:') ? 'bold 17px system-ui, sans-serif' : '15px system-ui, sans-serif'
    ctx.fillText(text, 24, 104 + index * lineHeight, canvas.width - 48)
  })
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `monthly-statement-${account.phone}-${from || 'opening'}-${to || 'today'}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'image/png')
}

/*
 * Legacy monthly billing implementation retained for reference.
 * The replacement component below intentionally leaves this old UI out of the rendered tab.
export default function LegacyMonthlyBilling({ snapshot, shopId, onChange, canManageOrders }) {
  const today = shopDate()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [from, setFrom] = useState(today.slice(0, 7) + '-01')
  const [to, setTo] = useState(today)
  const [category, setCategory] = useState(serviceCategories.find((item) => item.id !== 'all')?.id ?? '')
  const [serviceId, setServiceId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('UPI')
  const [paymentShop, setPaymentShop] = useState(shopId || shops[0]?.id || 'mussoorie-road')
  const [editingEntry, setEditingEntry] = useState(null)
  const [btBusy, setBtBusy] = useState(false)
  const [btMessage, setBtMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [btBusy, setBtBusy] = useState(false)
  const [btMessage, setBtMessage] = useState('')

  const accounts = snapshot.monthlyAccounts ?? []
  const allEntries = snapshot.monthlyEntries ?? []
  const allPayments = snapshot.monthlyPayments ?? []
  const queryText = query.trim().toLowerCase()
  const queryPhone = normalizePhone(query)
  const matchingAccounts = accounts
    .filter((account) => !queryText ||
      account.customer.toLowerCase().includes(queryText) ||
      (queryPhone && account.phone.includes(queryPhone)))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))

  const activeAccount = accounts.find((account) => account.id === selectedId) ?? matchingAccounts[0] ?? null
  const entries = activeAccount
    ? allEntries.filter((entry) => entry.accountId === activeAccount.id).sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)))
    : []
  const payments = activeAccount
    ? allPayments.filter((payment) => payment.accountId === activeAccount.id).sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)))
    : []
  const periodEntries = entries.filter((entry) => (!from || entry.date >= from) && (!to || entry.date <= to))
  const periodPayments = payments.filter((payment) => (!from || payment.date >= from) && (!to || payment.date <= to))
  const totalBilled = periodEntries.filter((entry) => entry.status !== 'Cancelled').reduce((sum, entry) => sum + entry.amount, 0)
  const totalPaid = periodPayments.reduce((sum, payment) => sum + payment.amount, 0)
  const accountBalance = activeAccount ? monthlyBalance(activeAccount, allEntries, allPayments) : 0
  const periodBalance = Math.max(0, totalBilled - totalPaid)
  const catalog = serviceItems.filter((item) => item.category === category)
  const chosenService = catalog.find((item) => item.id === serviceId) ?? null

  function chooseCategory(next) {
    setCategory(next)
    const first = serviceItems.find((item) => item.category === next)
    setServiceId(first?.id ?? '')
    setAmount(first ? (first.price / 1).toFixed(2) : '')
  }

  function chooseService(id) {
    setServiceId(id)
    const item = catalog.find((candidate) => candidate.id === id)
    setAmount(item ? item.price.toFixed(2) : '')
  }

  async function createAccount(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const phone = normalizePhone(form.get('phone'))
    const existing = accounts.find((account) => account.phone === phone)
    if (existing && !window.confirm(
      `${existing.customer} already uses ${existing.phone}. Open that account instead of creating another?`,
    )) {
      return
    }
    if (existing) {
      setSelectedId(existing.id)
      setCreating(false)
      setStatus('Existing monthly account selected.')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const result = await dataApi('createMonthlyAccount', {
        operationId: crypto.randomUUID(),
        customer: form.get('customer'),
        phone: normalizePhone(form.get('phone')),
        returnLocation: form.get('returnLocation'),
      })
      setCreating(false)
      setSelectedId(result.id)
      setStatus('Monthly account created.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function addEntry(event) {
    event.preventDefault()
    if (!activeAccount) return
    const item = chosenService
    if (!item) {
      setError('Choose a garment or service.')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('addMonthlyEntry', {
        operationId: crypto.randomUUID(),
        accountId: activeAccount.id,
        date: today,
        dueDate,
        shop: shopId || shops[0]?.id,
        category: serviceCategories.find((entry) => entry.id === category)?.label ?? category,
        service: item.name,
        quantity,
        unit: item.unit === 'Kg' ? 'kg' : 'item',
        amount,
        notes,
      })
      setNotes('')
      setStatus('Visit added to the monthly account.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function recordPayment(event) {
    event.preventDefault()
    if (!activeAccount) return
    const target = toPaise(paymentAmount)
    if (!Number.isSafeInteger(target) || target <= 0 || target > accountBalance) {
      setError(`Enter an amount between ₹0.01 and ${formatMoney(accountBalance)}.`)
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('recordMonthlyPayment', {
        operationId: crypto.randomUUID(),
        accountId: activeAccount.id,
        date: today,
        amount: (target / 100).toFixed(2),
        method: paymentMethod,
        shop: paymentShop,
      })
      setPaymentAmount('')
      setStatus('Monthly payment recorded.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function setAccountActive(active) {
    if (!activeAccount || !canManageOrders) return
    setBusy(true)
    setError('')
    try {
      await dataApi('setMonthlyAccountActive', {
        operationId: crypto.randomUUID(),
        accountId: activeAccount.id,
        active,
      })
      setStatus(active ? 'Monthly account continued.' : 'Monthly account archived.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function editEntry(event) {
    event.preventDefault()
    if (!editingEntry) return
    const form = new FormData(event.currentTarget)
    const quantityValue = String(form.get('quantity')).trim()
    const quantityPattern = editingEntry.unit === 'kg'
      ? /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/
      : /^\d+$/
    if (!quantityPattern.test(quantityValue) || Number(quantityValue) <= 0) {
      setError('Enter a valid quantity or weight.')
      return
    }
    if (form.get('dueDate') && form.get('dueDate') < editingEntry.date) {
      setError('The due date cannot be before the visit date.')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('editMonthlyEntry', {
        operationId: crypto.randomUUID(),
        entryId: editingEntry.id,
        expectedVersion: editingEntry.version ?? 0,
        category: form.get('category'),
        service: form.get('service'),
        quantity: form.get('quantity'),
        unit: editingEntry.unit,
        amount: form.get('amount'),
        dueDate: form.get('dueDate'),
        notes: form.get('notes'),
      })
      setEditingEntry(null)
      setStatus('Monthly visit corrected.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteEntry(entry) {
    if (!canManageOrders || !window.confirm(`Delete this ${formatMoney(entry.amount)} visit from ${entry.date}?`)) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('deleteMonthlyEntry', {
        operationId: crypto.randomUUID(),
        entryId: entry.id,
        expectedVersion: entry.version ?? 0,
      })
      setEditingEntry(null)
      setStatus('Monthly visit deleted.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const statementMessage = activeAccount
    ? [
        `Laundry Station ${sampleMode ? 'Sample ' : ''}Monthly Statement`,
        `Account: ${activeAccount.customer} (${activeAccount.phone})`,
        `Period: ${from || 'Opening'} to ${to || 'Today'}`,
        ...periodEntries.map((entry) => (
          `${entry.date} · ${entry.category} · ${entry.service} · ${entry.quantity} ${entry.unit} · ${formatMoney(entry.amount)}`
        )),
        `Total Billed: ${formatMoney(totalBilled)} | Paid: ${formatMoney(totalPaid)} | Balance Due: ${formatMoney(accountBalance)}`,
      ].join('\n')
    : ''

  async function printStatementBluetooth(forceSelect = false) {
    if (!activeAccount) return
    setBtBusy(true)
    setBtMessage('')
    try {
      await printMonthlyStatementOverBluetooth(
        activeAccount,
        periodEntries,
        periodPayments,
        from,
        to,
        totalPaid,
        accountBalance,
        { forceSelect },
      )
      setBtMessage('Sent monthly statement to COM15/Bluetooth printer.')
    } catch (failure) {
      if (failure?.name !== 'NotFoundError') setBtMessage(failure?.message || 'Bluetooth print failed.')
    } finally {
      setBtBusy(false)
    }
  }

  function printVisit(entry) {
    const printWindow = window.open('', '_blank', 'width=800,height=700')
    if (!printWindow) {
      setError('Allow popups to print the visit slip.')
      return
    }
    printWindow.document.write(`
      <html><head><title>Visit ${entry.date}</title>
      <style>body{font-family:Arial,sans-serif;padding:24px}h1{color:#0092d7}dl{display:grid;grid-template-columns:150px 1fr}.total{font-size:20px;font-weight:bold}</style>
      </head><body>
      <h1>LAUNDRY STATION - VISIT SLIP</h1>
      <p><strong>${activeAccount.customer}</strong> (${activeAccount.phone})</p>
      <p>Return location: ${activeAccount.returnLocation || '-'}</p>
      <dl><dt>Date</dt><dd>${entry.date}</dd><dt>Category</dt><dd>${entry.category}</dd>
      <dt>Garment / service</dt><dd>${entry.service}</dd><dt>Quantity</dt><dd>${entry.quantity} ${entry.unit}</dd>
      <dt>Due date</dt><dd>${entry.dueDate || '-'}</dd><dt>Notes</dt><dd>${entry.notes || '-'}</dd></dl>
      <p class="total">Visit amount: ${formatMoney(entry.amount)}</p>
      <p class="total">Current balance: ${formatMoney(accountBalance)}</p>
      </body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  return (
    <section className="counter-section">
      <h2>Monthly billing accounts</h2>
      <div className="counter-bar">
        <button type="button" className="secondary-button" onClick={() => setCreating(!creating)}>
          {creating ? 'Cancel new account' : 'New monthly account'}
        </button>
      </div>

      {creating && (
        <form className="card order-form detail-form" onSubmit={createAccount}>
          <h3>New monthly account</h3>
          <fieldset disabled={busy} className="entry-fields form-grid">
            <label>Name<input name="customer" required maxLength={100} /></label>
            <label>Phone number<input name="phone" inputMode="numeric" required pattern="[0-9]{10}" /></label>
            <label className="full-width">Return location<input name="returnLocation" maxLength={200} /></label>
          </fieldset>
          <button className="button" type="submit" disabled={busy}>Create account</button>
        </form>
      )}

      <div className="form-grid order-form">
        <label>
          Find monthly account
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search recent accounts by name or phone" />
        </label>
      </div>

      {matchingAccounts.length > 0 && (
        <div className="counter-bar" style={{ alignItems: 'stretch', flexWrap: 'wrap' }}>
          {matchingAccounts.slice(0, 8).map((account) => (
            <button type="button" key={account.id} className="secondary-button"
              aria-pressed={activeAccount?.id === account.id}
              onClick={() => { setSelectedId(account.id); setThankYouPayment(null); setStatus(''); setError('') }} >
              {account.customer} · {account.phone}
              {!account.active && ' · Archived'}
            </button>
          ))}
        </div>
      )}

      {!activeAccount && !creating && <p>No monthly account selected.</p>}

      {activeAccount && (
        <>
          <div className="card">
            <h3>{activeAccount.customer}</h3>
            <p>{activeAccount.phone} · Return location: {activeAccount.returnLocation || '—'} · {activeAccount.active ? 'Active' : 'Archived'}</p>
          </div>

          {activeAccount.active && (
            <form className="card order-form detail-form" onSubmit={addEntry}>
              <h3>Add repeat visit</h3>
              <fieldset disabled={busy} className="entry-fields form-grid">
                <label>Category
                  <select value={category} onChange={(event) => chooseCategory(event.target.value)}>
                    {serviceCategories.filter((item) => item.id !== 'all').map((item) => (
                      <option key={item.id} value={item.id}>{item.label}</option>
                    ))}
                  </select>
                </label>
                <label>Garment / service
                  <select value={serviceId} onChange={(event) => chooseService(event.target.value)} required>
                    <option value="">Choose service</option>
                    {catalog.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.priceLabel}</option>)}
                  </select>
                </label>
                <label>Quantity / weight
                  <input type="number" min={chosenService?.unit === 'Kg' ? '0.001' : '1'}
                    step={chosenService?.unit === 'Kg' ? '0.001' : '1'} value={quantity}
                    onChange={(event) => setQuantity(event.target.value)} required />
                </label>
                <label>Amount (₹)
                  <input type="number" min="0.01" step="0.01" value={amount}
                    onChange={(event) => setAmount(event.target.value)} required />
                </label>
                <label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
                <label className="full-width">Notes<input value={notes} maxLength={500}
                  onChange={(event) => setNotes(event.target.value)} /></label>
              </fieldset>
              <button className="button" type="submit" disabled={busy}>Save visit</button>
            </form>
          )}

          <div className="form-grid order-form">
            <label>Statement from<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
            <label>Statement to<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
          </div>

          <dl className="summary-grid">
            <div className="card"><dt>Visits in period</dt><dd>{periodEntries.length}</dd></div>
            <div className="card"><dt>Billed in period</dt><dd>{formatMoney(totalBilled)}</dd></div>
            <div className="card"><dt>Paid in period</dt><dd>{formatMoney(totalPaid)}</dd></div>
            <div className="card summary-card-highlight"><dt>Current account balance</dt><dd>{formatMoney(accountBalance)}</dd></div>
          </dl>

          <div className="counter-bar">
            <button type="button" className="secondary-button" onClick={() => downloadStatementPng({
              account: activeAccount, from, to, entries: periodEntries,
              payments: periodPayments, billed: totalBilled, paid: totalPaid, balance: accountBalance,
            })}>Download statement (PNG)</button>
            <button type="button" className="secondary-button" onClick={() => window.print()}>Print statement</button>
            <a className="secondary-button" target="_blank" rel="noreferrer"
              href={`https://wa.me/91${activeAccount.phone}?text=${encodeURIComponent(statementMessage)}`}>
              Open WhatsApp statement draft
            </a>
            <button type="button" className="secondary-button" disabled={btBusy}
              onClick={() => printStatementBluetooth(false)}>
              {btBusy ? 'Printing COM15…' : 'Bluetooth print statement (COM15)'}
            </button>
            <button type="button" className="secondary-button" disabled={btBusy}
              onClick={() => printStatementBluetooth(true)}>Select BT port</button>
          </div>
          {btMessage && <p role="status">{btMessage}</p>}

          <div className="card" style={{ marginBottom: '1rem' }}>
            <h3>Visit history</h3>
            {entries.length === 0 ? <p>No visits yet.</p> : (
              <ul className="repeat-list">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <span>{entry.date} · <strong>{entry.service}</strong> · {entry.category}</span>
                    <span>{entry.quantity} {entry.unit} · {formatMoney(entry.amount)} · {entry.status}{entry.dueDate ? ` · Due ${entry.dueDate}` : ''}</span>
                    {canManageOrders && (
                      <span className="counter-bar" style={{ margin: '0.25rem 0 0' }}>
                        <button type="button" className="secondary-button" disabled={busy}
                          onClick={() => setEditingEntry(entry)}>Edit visit</button>
                        <button type="button" className="secondary-button" disabled={busy}
                          onClick={() => deleteEntry(entry)}>Delete visit</button>
                      </span>
                    )}
                    <span className="counter-bar" style={{ margin: '0.25rem 0 0' }}>
                      <button type="button" className="secondary-button" onClick={() => printVisit(entry)}>Print visit slip</button>
                      <a className="secondary-button" target="_blank" rel="noreferrer"
                        href={`https://wa.me/91${activeAccount.phone}?text=${encodeURIComponent([
                          `Laundry Station visit slip`,
                          `Customer: ${activeAccount.customer} (${activeAccount.phone})`,
                          `Date: ${entry.date}`,
                          `Service: ${entry.category} / ${entry.service}`,
                          `Quantity: ${entry.quantity} ${entry.unit}`,
                          `Amount: ${formatMoney(entry.amount)}`,
                          `Due: ${entry.dueDate || '-'}`,
                          `Current balance: ${formatMoney(accountBalance)}`,
                        ].join('\n'))}`}>WhatsApp visit draft</a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {editingEntry && canManageOrders && (
            <form className="card order-form detail-form" onSubmit={editEntry}>
              <h3>Correct visit from {editingEntry.date}</h3>
              <fieldset disabled={busy} className="entry-fields form-grid">
                <label>Category<input name="category" defaultValue={editingEntry.category} required maxLength={80} /></label>
                <label>Garment / service<input name="service" defaultValue={editingEntry.service} required maxLength={120} /></label>
                <label>Quantity / weight<input name="quantity" defaultValue={editingEntry.quantity} required /></label>
                <label>Amount (₹)<input name="amount" type="number" min="0.01" step="0.01"
                  defaultValue={(editingEntry.amount / 100).toFixed(2)} required /></label>
                <label>Due date<input name="dueDate" type="date" defaultValue={editingEntry.dueDate ?? ''} /></label>
                <label className="full-width">Notes<input name="notes" defaultValue={editingEntry.notes ?? ''} maxLength={500} /></label>
              </fieldset>
              <div className="counter-bar">
                <button type="button" className="secondary-button" onClick={() => setEditingEntry(null)}>Cancel correction</button>
                <button type="submit" className="button" disabled={busy}>Save correction</button>
              </div>
            </form>
          )}

          <div className="card" style={{ marginBottom: '1rem' }}>
            <h3>Payment history</h3>
            {payments.length === 0 ? <p>No payments yet.</p> : (
              <ul className="repeat-list">
                {payments.map((payment) => (
                  <li key={payment.id}>
                    <span>{payment.date} · {payment.method} · {shopName(payment.shop)}</span>
                    <strong>{formatMoney(payment.amount)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {accountBalance > 0 && activeAccount.active && (
            <form className="card order-form detail-form" onSubmit={recordPayment}>
              <h3>Record payment</h3>
              <fieldset disabled={busy} className="entry-fields form-grid">
                <label>Amount received (₹)<input type="number" min="0.01" max={(accountBalance / 100).toFixed(2)}
                  step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required /></label>
                <label>Payment method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                  {paymentMethods.map((method) => <option key={method} value={method}>{paymentMethodLabel(method)}</option>)}
                </select></label>
                <label>Received at<select value={paymentShop} onChange={(event) => setPaymentShop(event.target.value)}>
                  {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
                </select></label>
              </fieldset>
              <div className="counter-bar">
                <button type="button" className="secondary-button" onClick={() => setPaymentAmount((accountBalance / 100).toFixed(2))}>
                  Fill full balance
                </button>
                <button type="submit" className="button" disabled={busy}>Record payment</button>
              </div>
            </form>
          )}

          {canManageOrders && (
            <div className="counter-bar">
              <button type="button" className="secondary-button" disabled={busy}
                onClick={() => setAccountActive(!activeAccount.active)}>
                {activeAccount.active ? 'Archive account for now' : 'Continue account next month'}
              </button>
            </div>
          )}
        </>
      )}

      {status && <p role="status" style={{ color: '#166534', fontWeight: 700 }}>{status}</p>}
      {error && <p className="order-error" role="alert">{error}</p>}
    </section>
  )
}

*/

function monthlyAccountBalance(account, entries, payments) {
  if (!account) return 0
  const charged = entries
    .filter((entry) => entry.accountId === account.id && entry.status !== 'Cancelled')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const paid = payments
    .filter((payment) => payment.accountId === account.id)
    .reduce((sum, payment) => sum + payment.amount, 0)
  return (account.openingBalance ?? 0) + charged - paid
}

export default function MonthlyBilling({ snapshot, shopId, onChange, canManageOrders }) {
  const today = shopDate()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [selectedShop, setSelectedShop] = useState(shopId || shops[0]?.id || 'mussoorie-road')
  const [quickCategory, setQuickCategory] = useState('all')
  const [quickItemId, setQuickItemId] = useState(serviceItems[0]?.id ?? '')
  const [draftLines, setDraftLines] = useState([])
  const [profileLines, setProfileLines] = useState([])
  const [partialPaymentAmount, setPartialPaymentAmount] = useState('')
  const [squareOffMethod, setSquareOffMethod] = useState('UPI')
  const [thankYouPayment, setThankYouPayment] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [btBusy, setBtBusy] = useState(false)
  const [btMessage, setBtMessage] = useState('')

  const accounts = snapshot.monthlyAccounts ?? []
  const entries = snapshot.monthlyEntries ?? []
  const payments = snapshot.monthlyPayments ?? []
  const queryTrimmed = query.trim().toLowerCase()
  const queryPhone = normalizePhone(query)
  const matchingAccounts = accounts
    .filter((account) => !queryTrimmed ||
      account.customer.toLowerCase().includes(queryTrimmed) ||
      (queryPhone && account.phone.includes(queryPhone)))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
  const activeAccount = accounts.find((account) => account.id === selectedId) ?? null
  const accountEntries = activeAccount
    ? entries.filter((entry) => entry.accountId === activeAccount.id).sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)))
    : []
  const accountPayments = activeAccount
    ? payments.filter((payment) => payment.accountId === activeAccount.id).sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)))
    : []
  const balance = monthlyAccountBalance(activeAccount, entries, payments)
  const filteredQuickItems = quickCategory === 'all'
    ? serviceItems
    : serviceItems.filter((item) => item.category === quickCategory)

  function selectQuickCategory(category) {
    setQuickCategory(category)
    const first = (category === 'all' ? serviceItems : serviceItems.filter((item) => item.category === category))[0]
    if (first) setQuickItemId(first.id)
  }

  function addDraftLine(target, setTarget) {
    const item = serviceItems.find((candidate) => candidate.id === quickItemId)
    if (!item) return
    setTarget([
      ...target,
      {
        key: crypto.randomUUID(),
        itemId: item.id,
        name: item.name,
        category: item.category,
        unit: item.unit === 'Kg' ? 'kg' : 'item',
        quantity: '1',
        unitPrice: item.price.toFixed(2),
        amount: item.price.toFixed(2),
        notes: '',
      },
    ])
  }

  async function createAccount(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const phone = normalizePhone(form.get('phone'))
    const existing = accounts.find((account) => account.phone === phone)
    if (existing) {
      setSelectedId(existing.id)
      setCreating(false)
      setStatus(`${existing.customer} already exists and was selected.`)
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const result = await dataApi('createMonthlyAccount', {
        operationId: crypto.randomUUID(),
        customer: form.get('customer'),
        phone,
        returnLocation: form.get('returnLocation'),
      })
      for (const line of draftLines) {
        const item = serviceItems.find((candidate) => candidate.id === line.itemId)
        if (!item) continue
        await dataApi('addMonthlyEntry', {
          operationId: crypto.randomUUID(),
          accountId: result.id,
          date: today,
          dueDate: '',
          shop: selectedShop,
          category: serviceCategories.find((entry) => entry.id === line.category)?.label ?? line.category,
          service: line.name,
          quantity: line.quantity,
          unit: line.unit,
          amount: line.amount,
          notes: line.notes,
        })
      }
      setCreating(false)
      setSelectedId(result.id)
      setDraftLines([])
      setStatus(draftLines.length ? 'Monthly customer and initial visit items added.' : 'Monthly customer added.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function addProfileVisit(event) {
    event.preventDefault()
    if (!activeAccount) return
    if (!profileLines.length) {
      setError('Add at least one garment or service.')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      for (const line of profileLines) {
        await dataApi('addMonthlyEntry', {
          operationId: crypto.randomUUID(),
          accountId: activeAccount.id,
          date: today,
          dueDate: '',
          shop: selectedShop,
          category: serviceCategories.find((entry) => entry.id === line.category)?.label ?? line.category,
          service: line.name,
          quantity: line.quantity,
          unit: line.unit,
          amount: line.amount,
          notes: line.notes,
        })
      }
      setProfileLines([])
      setStatus('Items added to the monthly customer.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function squareOff(partial = false) {
    if (!activeAccount || balance <= 0) return
    const target = partial ? toPaise(partialPaymentAmount) : balance
    if (!Number.isSafeInteger(target) || target <= 0 || target > balance) {
      setError(partial
        ? `Enter an amount between ₹0.01 and ${formatMoney(balance)}.`
        : 'The account balance could not be recorded.')
      return
    }
    if (!window.confirm(partial
      ? `Record ${formatMoney(target)} as paid for ${activeAccount.customer}?`
      : `Mark ${formatMoney(balance)} paid and square off ${activeAccount.customer}?`)) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('recordMonthlyPayment', {
        operationId: crypto.randomUUID(),
        accountId: activeAccount.id,
        date: today,
        amount: (target / 100).toFixed(2),
        method: squareOffMethod,
        shop: selectedShop,
      })
      setThankYouPayment({ amount: target, method: squareOffMethod })
      setPartialPaymentAmount('')
      setStatus(partial
        ? 'Partial payment recorded.'
        : 'Balance squared off. Later visits will start a fresh balance.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteCustomer() {
    if (!activeAccount || !canManageOrders) return
    if (!window.confirm(`Delete ${activeAccount.customer} and all of its monthly entries and payments? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('deleteMonthlyAccount', {
        operationId: crypto.randomUUID(),
        accountId: activeAccount.id,
      })
      setSelectedId('')
      setStatus('Monthly customer deleted.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  function updateLine(setTarget, target, key, field, value) {
    setTarget(target.map((line) => {
      if (line.key !== key) return line
      const next = { ...line, [field]: value }
      if (field === 'quantity' || field === 'unitPrice' || field === 'unit') {
        const quantity = Number(next.quantity)
        const unitPrice = Number(next.unitPrice)
        next.amount = Number.isFinite(quantity) && quantity > 0 && Number.isFinite(unitPrice)
          ? (quantity * unitPrice).toFixed(2)
          : next.amount
      }
      return next
    }))
  }

  function removeLine(setTarget, target, key) {
    setTarget(target.filter((line) => line.key !== key))
  }

  function renderLines(target, setTarget) {
    return target.map((line, index) => (
      <fieldset className="card order-group" key={line.key}>
        <legend>Line {index + 1}</legend>
        <div className="form-grid">
          <label>
            Garment or service
            <input value={line.name} required maxLength={120}
              onChange={(event) => updateLine(setTarget, target, line.key, 'name', event.target.value)} />
          </label>
          <label>
            Unit
            <select value={line.unit} onChange={(event) => updateLine(setTarget, target, line.key, 'unit', event.target.value)}>
              <option value="item">Per item</option>
              <option value="kg">Per kg</option>
            </select>
          </label>
          <label>
            {line.unit === 'kg' ? 'Weight (kg)' : 'Quantity'}
            <input type="number" inputMode="decimal" value={line.quantity} required
              min={line.unit === 'kg' ? '0.001' : '1'}
              step={line.unit === 'kg' ? '0.001' : '1'}
              onChange={(event) => updateLine(setTarget, target, line.key, 'quantity', event.target.value)} />
          </label>
          <label>
            Unit price (₹)
            <input type="number" inputMode="decimal" min="0" step="0.01" value={line.unitPrice} required
              onChange={(event) => updateLine(setTarget, target, line.key, 'unitPrice', event.target.value)} />
          </label>
          <label className="full-width">
            Notes (optional)
            <textarea rows={2} maxLength={500} value={line.notes}
              onChange={(event) => updateLine(setTarget, target, line.key, 'notes', event.target.value)} />
          </label>
        </div>
        <div className="line-actions">
          <strong>Line total {formatMoney(toPaise(line.amount))}</strong>
          <button type="button" className="secondary-button" onClick={() => removeLine(setTarget, target, line.key)}>Remove</button>
        </div>
      </fieldset>
    ))
  }

  function latestVisitEntries() {
    if (!accountEntries.length) return []
    const latestDate = accountEntries[0].date
    return accountEntries.filter((entry) => entry.date === latestDate)
  }

  function printLatestVisit() {
    const visitEntries = latestVisitEntries()
    if (!activeAccount || !visitEntries.length) return
    const printWindow = window.open('', '_blank', 'width=800,height=700')
    if (!printWindow) {
      setError('Allow popups to print the monthly visit slip.')
      return
    }
    const total = visitEntries.reduce((sum, entry) => sum + entry.amount, 0)
    printWindow.document.write(`
      <html><head><title>Monthly visit slip</title>
      <style>body{font-family:Arial,sans-serif;padding:24px}h1{color:#0092d7}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:8px;text-align:left}.total{font-size:20px;font-weight:bold}</style>
      </head><body>
      <h1>LAUNDRY STATION - MONTHLY VISIT SLIP</h1>
      <p><strong>${activeAccount.customer}</strong></p>
      <p>${activeAccount.phone} · ${activeAccount.returnLocation || '-'}</p>
      <p>Date: ${visitEntries[0].date}</p>
      <table><thead><tr><th>Service</th><th>Quantity</th><th>Amount</th></tr></thead><tbody>
      ${visitEntries.map((entry) => `<tr><td>${entry.service}</td><td>${entry.quantity} ${entry.unit}</td><td>${formatMoney(entry.amount)}</td></tr>`).join('')}
      </tbody></table>
      <p class="total">Visit total: ${formatMoney(total)}</p>
      <p>Current account balance: ${formatMoney(balance)}</p>
      </body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  async function printLatestVisitBluetooth(forceSelect = false) {
    const visitEntries = latestVisitEntries()
    if (!activeAccount || !visitEntries.length) return
    setBtBusy(true)
    setBtMessage('')
    try {
      await printMonthlyVisitOverBluetooth(activeAccount, visitEntries, balance, { forceSelect })
      setBtMessage('Monthly visit slip sent to the Bluetooth printer.')
    } catch (failure) {
      if (failure?.name !== 'NotFoundError') {
        setBtMessage(failure?.message || 'Bluetooth print failed.')
      }
    } finally {
      setBtBusy(false)
    }
  }

  function whatsappLatestVisit() {
    const visitEntries = latestVisitEntries()
    if (!activeAccount || !visitEntries.length) return
    const total = visitEntries.reduce((sum, entry) => sum + entry.amount, 0)
    const message = [
      'Laundry Station monthly visit slip',
      `Customer: ${activeAccount.customer}`,
      `Date: ${visitEntries[0].date}`,
      ...visitEntries.map((entry) => `${entry.service} - ${entry.quantity} ${entry.unit} - ${formatMoney(entry.amount)}`),
      `Visit total: ${formatMoney(total)}`,
      `Current balance: ${formatMoney(balance)}`,
    ].join('\n')
    window.open(`https://wa.me/91${activeAccount.phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
  }

  function whatsappThankYou() {
    if (!activeAccount) return
    const latestPayment = accountPayments.toReversed()[0]
    const payment = thankYouPayment ?? (latestPayment ? {
      amount: latestPayment.amount,
      method: latestPayment.method,
    } : null)
    if (!payment) return
    const recentItems = accountEntries
      .filter((entry) => entry.date === accountEntries[0]?.date)
      .map((entry) => `${entry.service} · ${entry.quantity} ${entry.unit}`)
    const message = [
      `Hi ${activeAccount.customer}, thank you for your payment of ${formatMoney(payment.amount)} via ${paymentMethodLabel(payment.method)}.`,
      ...(recentItems.length ? ['Items:', ...recentItems] : []),
      'Thank you for visiting Laundry Station!',
    ].join('\n')
    window.open(`https://wa.me/91${activeAccount.phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section className="counter-section">
      <div className="counter-bar" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Monthly billing</h2>
        <button type="button" className="button" onClick={() => { setCreating(!creating); setStatus(''); setError('') }}>
          {creating ? 'Cancel' : 'Add customer'}
        </button>
      </div>

      {creating && (
        <form className="card order-form detail-form" onSubmit={createAccount}>
          <h3>Add monthly customer</h3>
          <fieldset disabled={busy}>
            <legend>Choose the shop</legend>
            <div className="shop-grid">
              {shops.map((shop) => (
                <label className="shop-option" key={shop.id}>
                  <input type="radio" name="monthly-shop" value={shop.id} checked={selectedShop === shop.id}
                    onChange={() => setSelectedShop(shop.id)} />
                  {shop.name}
                </label>
              ))}
            </div>
            <p>Selected shop: {shopName(selectedShop)}</p>
          </fieldset>
          <fieldset disabled={busy} className="entry-fields form-grid">
            <label className="full-width">Company name<input name="customer" required maxLength={100} /></label>
            <label>Phone number<input name="phone" inputMode="numeric" required pattern="[0-9]{10}" /></label>
            <label>Location<input name="returnLocation" maxLength={200} /></label>
          </fieldset>

          <h3>Garments and services</h3>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <label>Rate card category
              <select value={quickCategory} onChange={(event) => selectQuickCategory(event.target.value)}>
                <option value="all">All categories</option>
                {serviceCategories.filter((item) => item.id !== 'all').map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <label>Quick-add item
              <select value={quickItemId} onChange={(event) => setQuickItemId(event.target.value)}>
                {filteredQuickItems.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.priceLabel})</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="secondary-button" style={{ width: '100%', marginTop: '0.75rem' }}
            onClick={() => addDraftLine(draftLines, setDraftLines)}>Add from rate card</button>
          <div style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
            {renderLines(draftLines, setDraftLines)}
          </div>
          <button className="button" type="submit" disabled={busy} style={{ marginTop: '1rem' }}>
            {draftLines.length ? 'Add customer and items' : 'Add customer'}
          </button>
        </form>
      )}

      <div className="form-grid order-form">
        <label>Search monthly customers
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Company name or phone" />
        </label>
      </div>

      {matchingAccounts.length === 0 ? (
        <p>No monthly customers match.</p>
      ) : (
        <>
          {!activeAccount && (
            <ul className="order-list" style={{ maxWidth: '36rem', marginTop: '1rem' }}>
              {matchingAccounts.map((account) => {
                const accountBalance = monthlyAccountBalance(account, entries, payments)
                return (
                  <li key={account.id}>
                    <button type="button" className="order-card-btn"
                      onClick={() => { setSelectedId(account.id); setThankYouPayment(null); setStatus(''); setError('') }}>
                      <strong>{account.customer}</strong>
                      <span className="order-card-meta">{account.phone} · {account.returnLocation || 'No location'}</span>
                      <span className="order-card-meta">Balance: {formatMoney(accountBalance)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {activeAccount && (
            <div className="orders-layout">
              <ul className="order-list">
                {matchingAccounts.map((account) => {
                  const accountBalance = monthlyAccountBalance(account, entries, payments)
                  return (
                    <li key={account.id}>
                      <button type="button" className="order-card-btn" aria-pressed={account.id === selectedId}
                        onClick={() => { setSelectedId(account.id); setThankYouPayment(null); setStatus(''); setError('') }}>
                        <strong>{account.customer}</strong>
                        <span className="order-card-meta">{account.phone} · {account.returnLocation || 'No location'}</span>
                        <span className="order-card-meta">Balance: {formatMoney(accountBalance)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div className="card">
                <h3>{activeAccount.customer}</h3>
                <p>{activeAccount.phone} · {activeAccount.returnLocation || 'No location'} · {activeAccount.active ? 'Active' : 'Archived'}</p>
                <h2 style={{ marginBottom: '0.25rem' }}>{formatMoney(balance)}</h2>
                <p style={{ marginTop: 0 }}>Current monthly balance</p>
                <label>Payment method
                  <select value={squareOffMethod} onChange={(event) => setSquareOffMethod(event.target.value)}>
                    {paymentMethods.map((method) => <option key={method} value={method}>{paymentMethodLabel(method)}</option>)}
                  </select>
                </label>
                <button type="button" className="button" disabled={busy || balance <= 0} onClick={() => squareOff(false)}>
                  Mark paid / Square off
                </button>
                <div className="counter-bar" style={{ marginTop: '0.75rem', alignItems: 'end' }}>
                  <label>Partial payment (₹)
                    <input type="number" min="0.01" max={(balance / 100).toFixed(2)} step="0.01"
                      value={partialPaymentAmount} onChange={(event) => setPartialPaymentAmount(event.target.value)} />
                  </label>
                  <button type="button" className="secondary-button" disabled={busy || balance <= 0 || !partialPaymentAmount}
                    onClick={() => squareOff(true)}>Record partial payment</button>
                </div>
                {(thankYouPayment || accountPayments.length > 0) && (
                  <button type="button" className="secondary-button" style={{ marginTop: '0.75rem' }}
                    onClick={whatsappThankYou}>Send payment thank-you on WhatsApp</button>
                )}
                {canManageOrders && (
                  <button type="button" className="secondary-button" disabled={busy}
                    style={{ marginTop: '0.75rem', color: '#b91c1c' }} onClick={deleteCustomer}>
                    Delete customer
                  </button>
                )}
              </div>

              {activeAccount.active && (
                <form className="card order-form detail-form" onSubmit={addProfileVisit}>
                  <h3>Add items for this visit</h3>
                  <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <label>Rate card category
                      <select value={quickCategory} onChange={(event) => selectQuickCategory(event.target.value)}>
                        <option value="all">All categories</option>
                        {serviceCategories.filter((item) => item.id !== 'all').map((item) => (
                          <option key={item.id} value={item.id}>{item.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>Quick-add item
                      <select value={quickItemId} onChange={(event) => setQuickItemId(event.target.value)}>
                        {filteredQuickItems.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.priceLabel})</option>)}
                      </select>
                    </label>
                  </div>
                  <button type="button" className="secondary-button" style={{ width: '100%', marginTop: '0.75rem' }}
                    onClick={() => addDraftLine(profileLines, setProfileLines)}>Add from rate card</button>
                  <div style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
                    {renderLines(profileLines, setProfileLines)}
                  </div>
                  <button type="submit" className="button" disabled={busy || !profileLines.length} style={{ marginTop: '1rem' }}>
                    Add items to account
                  </button>
                </form>
              )}

              <div className="card">
                <h3>Visit history</h3>
                {accountEntries.length === 0 ? <p>No items added yet.</p> : (
                  <>
                    <div className="counter-bar" style={{ marginBottom: '0.75rem' }}>
                      <button type="button" className="secondary-button" onClick={printLatestVisit}>Print latest visit slip</button>
                      <button type="button" className="secondary-button" onClick={whatsappLatestVisit}>WhatsApp latest visit</button>
                      <button type="button" className="secondary-button" disabled={btBusy} onClick={() => printLatestVisitBluetooth(false)}>
                        {btBusy ? 'Printing BT…' : 'Bluetooth print (COM15)'}
                      </button>
                      <button type="button" className="secondary-button" disabled={btBusy} onClick={() => printLatestVisitBluetooth(true)}>
                        Select BT port
                      </button>
                    </div>
                    {btMessage && <p className="status" role="status">{btMessage}</p>}
                    <ul className="repeat-list">
                      {accountEntries.map((entry) => (
                        <li key={entry.id}>
                          <span>{entry.date} · <strong>{entry.service}</strong></span>
                          <span>{entry.quantity} {entry.unit} · {formatMoney(entry.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div className="card">
                <h3>Payment history</h3>
                {accountPayments.length === 0 ? <p>No payments yet.</p> : (
                  <ul className="repeat-list">
                    {accountPayments.map((payment) => (
                      <li key={payment.id}>
                        <span>{payment.date} · {payment.method}</span>
                        <strong>{formatMoney(payment.amount)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            </div>
          )}
        </>
      )}

      {status && <p role="status" style={{ color: '#166534', fontWeight: 700 }}>{status}</p>}
      {error && <p className="order-error" role="alert">{error}</p>}
    </section>
  )
}
