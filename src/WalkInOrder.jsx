import { useState } from 'react'

import { sampleMode } from './backendMode'
import { useDataWrite } from './dataClient'
import { addDaysToShopDate, formatMoney, lineTotal, normalizePhone, orderPricing, paymentMethods, paymentMethodLabel, pricingRows, shopDate, toPaise } from './orderValues'
import { serviceCategories, serviceItems } from './services'
import { shopName, shops } from './shops'

const quickPickCategories = serviceCategories.filter(({ id }) => id !== 'all')

function newLine(id) {
  return { id, description: '', unit: 'item', quantity: '1', price: '', notes: '' }
}

function summarizeLines(lines) {
  const pieces = lines
    .filter((line) => line.unit !== 'kg')
    .reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)
  const kg = lines
    .filter((line) => line.unit === 'kg')
    .reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)
  const parts = []
  if (pieces > 0) parts.push(`${pieces} ${pieces === 1 ? 'item' : 'items'}`)
  if (kg > 0) parts.push(`${Number(kg.toFixed(3))} kg`)
  return parts.join(' · ') || '—'
}

function OrderAmounts({ pricing, advance, summary, editing }) {
  const { total } = pricing
  return (
    <dl className="order-amounts">
      {summary && <div><dt>Quantity / weight</dt><dd>{summary}</dd></div>}
      {pricingRows(pricing).map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{formatMoney(amount)}</dd></div>)}
      <div><dt>Order total</dt><dd>{formatMoney(total)}</dd></div>
      <div><dt>{editing ? 'Paid' : 'Advance'}</dt><dd>{formatMoney(advance)}</dd></div>
      <div><dt>Balance due</dt><dd>{advance <= total ? formatMoney(total - advance) : '—'}</dd></div>
    </dl>
  )
}

function DraftReceipt({ draft, editing }) {
  return (
    <section className="card draft-receipt" aria-labelledby="draft-title">
      <h2 id="draft-title">Draft receipt</h2>
      <p role="status">{editing ? 'Preview only. Changes have not been saved.' : 'Preview only. This order has not been saved.'}</p>
      <dl className="receipt-details">
        <div><dt>Receiving shop</dt><dd>{draft.shop}</dd></div>
        {draft.returnLocation && <div><dt>Return location</dt><dd>{draft.returnLocation}</dd></div>}
        <div><dt>Source</dt><dd>{draft.source}</dd></div>
        <div><dt>Customer</dt><dd>{draft.customer} · {draft.phone}</dd></div>
        <div><dt>Due date</dt><dd><time dateTime={draft.dueDate}>{draft.dueDate}</time></dd></div>
        {draft.method && <div><dt>Advance payment</dt><dd>{draft.method} · {shopName(draft.paymentShop)}</dd></div>}
      </dl>
      <ul className="receipt-items">
        {draft.lines.map((line) => (
          <li key={line.id}>
            <strong>{line.description}</strong>
            <span>
              {line.quantity}{line.unit === 'kg' && ' kg'} × {formatMoney(toPaise(line.price))}
              {' = '}{formatMoney(lineTotal(line))}
            </span>
            {line.notes && <small>{line.notes}</small>}
          </li>
        ))}
      </ul>
      <OrderAmounts pricing={draft.pricing} advance={draft.advance} summary={summarizeLines(draft.lines)} editing={editing} />
    </section>
  )
}

export default function WalkInOrder({ children, shop, sampleRequest, repeatCustomer, customers = [], orders = [], onSaved, onEdit, canManageOrders, editOrder, paid = 0 }) {
  const { write, busy, error: saveError } = useDataWrite()
  const [phoneInput, setPhoneInput] = useState(editOrder?.phone ?? sampleRequest?.phone ?? repeatCustomer?.phone ?? '')
  const [customerInput, setCustomerInput] = useState(editOrder?.customer ?? sampleRequest?.customer ?? repeatCustomer?.customer ?? '')
  const [customerQuery, setCustomerQuery] = useState('')
  const phone = normalizePhone(phoneInput)
  const existingCustomer = customers.find((customer) => customer.phone === phone)
  const queryTrimmed = customerQuery.trim().toLowerCase()
  const queryDigits = normalizePhone(customerQuery)
  const matchingCustomers = queryTrimmed
    ? customers.filter((customer) => (
      customer.name.toLowerCase().includes(queryTrimmed) ||
      (queryDigits && customer.phone.includes(queryDigits))
    )).slice(0, 5)
    : []
  const recent = Date.now() - 7 * 24 * 60 * 60 * 1000
  const similar = orders.find((order) => order.phone === phone &&
    !['Cancelled', 'Collected'].includes(order.status) && Date.parse(order.at) >= recent)
  const [lines, setLines] = useState(editOrder?.lines ?? [{ ...newLine(1), description: sampleRequest?.service ?? '' }])
  const [nextLineId, setNextLineId] = useState(2)
  const [quickCategory, setQuickCategory] = useState('all')
  const [quickItemId, setQuickItemId] = useState(serviceItems[0]?.id ?? '')
  const today = shopDate()
  const [turnaround, setTurnaround] = useState(editOrder ? 'custom' : 'normal')
  const [dueDate, setDueDate] = useState(() => editOrder?.dueDate ?? addDaysToShopDate(3))
  const [advanceInput, setAdvanceInput] = useState('')
  const [discountInput, setDiscountInput] = useState(() => editOrder?.discountBps ? String(editOrder.discountBps / 100) : '')
  const [roundToRupee, setRoundToRupee] = useState(editOrder?.roundToRupee ?? false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const pricing = orderPricing(lines, toPaise(discountInput), roundToRupee)
  const { total } = pricing
  const advance = editOrder ? paid : toPaise(advanceInput)
  const filteredCatalog = quickCategory === 'all'
    ? serviceItems
    : serviceItems.filter((item) => item.category === quickCategory)

  function selectQuickCategory(category) {
    setQuickCategory(category)
    const first = (category === 'all' ? serviceItems : serviceItems.filter((item) => item.category === category))[0]
    if (first) setQuickItemId(first.id)
  }

  function addFromRateCard() {
    const picked = serviceItems.find((item) => item.id === quickItemId)
    if (!picked) return
    const unit = picked.unit === 'Kg' ? 'kg' : 'item'
    const noteText = picked.note ? `Verify rate (${picked.note}: ${picked.priceLabel})` : ''
    const isFirstEmpty = lines.length === 1 && !lines[0].description.trim() && !lines[0].price
    if (isFirstEmpty) {
      setLines([{
        ...lines[0],
        description: picked.name,
        unit,
        quantity: '1',
        price: String(picked.price),
        notes: noteText,
      }])
    } else {
      setLines([
        ...lines,
        {
          id: nextLineId,
          description: picked.name,
          unit,
          quantity: '1',
          price: String(picked.price),
          notes: noteText,
        },
      ])
      setNextLineId(nextLineId + 1)
    }
    clearPreview()
  }

  function applyTurnaround(mode) {
    setTurnaround(mode)
    if (mode === 'normal') setDueDate(addDaysToShopDate(3))
    if (mode === 'next-day') setDueDate(addDaysToShopDate(1))
    clearPreview()
  }

  function clearPreview(event) {
    if (event?.target.name !== 'shop') onEdit?.()
    setDraft(null)
    setError('')
  }

  function updateLine(id, field, value) {
    setLines((current) => current.map((line) => (
      line.id === id ? { ...line, [field]: value } : line
    )))
  }

  function addLine() {
    setLines([...lines, newLine(nextLineId)])
    setNextLineId(nextLineId + 1)
    clearPreview()
  }

  function removeLine(id) {
    setLines(lines.filter((line) => line.id !== id))
    clearPreview()
  }

  function previewOrder(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const customer = fields.get('customer').trim()
    const method = advance > 0 && !editOrder ? fields.get('method').trim() : ''
    const draftLines = lines.map((line) => ({
      ...line,
      description: line.description.trim(),
      notes: line.notes.trim(),
    }))

    if (!shop) return setError('Choose the shop receiving the order.')
    if (!customer) return setError('Enter a customer name.')
    if (!/^\d{10}$/.test(phone)) return setError('Enter a 10-digit phone number, optionally with +91.')
    if (draftLines.some((line) => !line.description)) return setError('Enter a garment or service on each line.')
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(advance)) {
      return setError('Enter smaller quantities or amounts.')
    }
    if (advance > total) return setError(editOrder ? 'The total cannot be below the amount already paid.' : 'The advance cannot exceed the order total.')
    if (!editOrder && advance > 0 && !method) return setError('Enter a payment method for the advance.')

    setError('')
    setDraft({
      source: editOrder?.source ?? (sampleRequest ? 'Website' : fields.get('source')),
      requestId: sampleRequest?.id,
      shop: shop.name,
      shopId: shop.id,
      paymentShop: fields.get('paymentShop'),
      returnLocation: fields.get('returnLocation').trim(),
      advanceInput,
      customer,
      phone,
      dueDate: fields.get('dueDate'),
      lines: draftLines,
      pricing,
      advance,
      method,
    })
  }

  function saveDraft() {
    const details = {
      customer: draft.customer, phone: draft.phone, dueDate: draft.dueDate,
      returnLocation: draft.returnLocation, lines: draft.lines,
      discountBps: draft.pricing.discountBps, roundToRupee: draft.pricing.roundToRupee,
    }
    if (editOrder) {
      write('editOrder', { ...details, orderId: editOrder.id, expectedStatus: editOrder.status, expectedVersion: editOrder.version ?? 0 }, onSaved)
    } else {
      write('createOrder', {
        ...details, source: draft.source, requestId: draft.requestId, shop: draft.shopId,
        advance: draft.advanceInput, method: draft.method, paymentShop: draft.paymentShop,
      }, onSaved)
    }
  }

  return (
    <form className={editOrder ? 'order-form order-edit-form' : 'order-form'} onSubmit={previewOrder} onChange={clearPreview}>
      <fieldset className="entry-fields" disabled={busy}>
        <h2>{editOrder ? `Edit ${editOrder.receipt}` : sampleRequest ? 'Confirm website request' : 'New counter order'}</h2>
        <div className="pos-grid">
          <div className="pos-main">
            {children}
            <fieldset className="card order-group">
            <legend>Customer</legend>
            <div className="form-grid" style={{ marginBottom: '0.75rem' }}>
              <label className="full-width">
                Find repeat customer (by name or phone)
                <input
                  type="search"
                  placeholder="Type customer name or digits to auto-fill…"
                  value={customerQuery}
                  onChange={(event) => setCustomerQuery(event.target.value)}
                />
              </label>
            </div>
            {matchingCustomers.length > 0 && (
              <div className="counter-bar" style={{ marginTop: 0 }}>
                {matchingCustomers.map((customer) => {
                  const lastOrder = orders.findLast((order) => order.phone === customer.phone)
                  return (
                    <button
                      key={customer.phone}
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setCustomerInput(customer.name)
                        setPhoneInput(customer.phone)
                        setCustomerQuery('')
                        clearPreview()
                      }}
                    >
                      {customer.name} · {customer.phone}
                      {lastOrder ? ` (${shopName(lastOrder.shop)}, ${lastOrder.date})` : ''}
                    </button>
                  )
                })}
              </div>
            )}
            <div className="form-grid">
              <label>
                Phone
                <input name="phone" type="tel" required maxLength={25} placeholder={sampleMode ? '00000 00001' : undefined}
                  value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} />
              </label>
              <label>
                Name
                <input name="customer" required maxLength={100}
                  value={customerInput} onChange={(event) => setCustomerInput(event.target.value)} />
              </label>
              {!sampleRequest && !editOrder && <label>Order source
                <select name="source"><option>Walk-in</option><option>WhatsApp</option></select>
              </label>}
              <label>Return location (optional)
                <input name="returnLocation" maxLength={200} defaultValue={editOrder?.returnLocation ?? repeatCustomer?.returnLocation ?? ''} />
              </label>
            </div>
            {existingCustomer && (
              <button type="button" className="secondary-button" onClick={() => {
                setCustomerInput(existingCustomer.name)
                clearPreview()
              }}>Use {existingCustomer.name}</button>
            )}
            {similar && <p role="status">Recent open order {similar.receipt} for this phone. Check it before continuing.</p>}
          </fieldset>

          <section className="order-items" aria-labelledby="items-title">
            <h3 id="items-title">Garments and services</h3>
            <div className="card order-group quick-pick-bar">
              <div className="form-grid">
                <label>
                  Rate card category
                  <select value={quickCategory} onChange={(event) => selectQuickCategory(event.target.value)}>
                    <option value="all">All categories</option>
                    {quickPickCategories.map(({ id, label }) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Quick-add item
                  <select value={quickItemId} onChange={(event) => setQuickItemId(event.target.value)}>
                    {filteredCatalog.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.priceLabel}/{item.unit})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button type="button" className="secondary-button" onClick={addFromRateCard}>
                Add from rate card
              </button>
            </div>
            {lines.map((line, index) => (
              <fieldset className="card order-group" key={line.id}>
                <legend>Line {index + 1}</legend>
                <div className="form-grid">
                  <label>
                    Garment or service
                    <input value={line.description} required maxLength={120}
                      onChange={(event) => updateLine(line.id, 'description', event.target.value)} />
                  </label>
                  <label>
                    Unit
                    <select value={line.unit} onChange={(event) => updateLine(line.id, 'unit', event.target.value)}>
                      <option value="item">Per item</option>
                      <option value="kg">Per kg</option>
                    </select>
                  </label>
                  <label>
                    {line.unit === 'kg' ? 'Weight (kg)' : 'Quantity'}
                    <input type="number" inputMode="decimal" value={line.quantity} required
                      min={line.unit === 'kg' ? '0.001' : '1'}
                      step={line.unit === 'kg' ? '0.001' : '1'}
                      onChange={(event) => updateLine(line.id, 'quantity', event.target.value)} />
                  </label>
                  <label>
                    Unit price (₹)
                    <input type="number" inputMode="decimal" min="0" step="0.01" value={line.price} required
                      onChange={(event) => updateLine(line.id, 'price', event.target.value)} />
                  </label>
                  <label className="full-width">
                    Notes (optional)
                    <textarea rows={2} maxLength={500} value={line.notes}
                      onChange={(event) => updateLine(line.id, 'notes', event.target.value)} />
                  </label>
                </div>
                <div className="line-actions">
                  <strong>Line total {formatMoney(lineTotal(line))}</strong>
                  {lines.length > 1 && (
                    <button type="button" className="secondary-button" onClick={() => removeLine(line.id)}
                      aria-label={`Remove line ${index + 1}`}>Remove</button>
                  )}
                </div>
              </fieldset>
            ))}
            <button type="button" className="secondary-button" onClick={addLine}>Add line</button>
          </section>
          </div>

          <aside className="pos-sidebar">
            <fieldset className="card order-group">
            <legend>Due date and payment</legend>
            <p className="order-date-note">Order date: <strong><time dateTime={editOrder?.date ?? today}>{editOrder?.date ?? today}</time></strong></p>
            {!editOrder && <div className="turnaround-bar" role="group" aria-label="Turnaround preset">
              <button
                type="button"
                className={turnaround === 'normal' ? 'button turnaround-active' : 'secondary-button'}
                onClick={() => applyTurnaround('normal')}
              >
                Normal (3 days)
              </button>
              <button
                type="button"
                className={turnaround === 'next-day' ? 'button turnaround-active' : 'secondary-button'}
                onClick={() => applyTurnaround('next-day')}
              >
                Next-day (+1 day)
              </button>
            </div>}
            <div className="form-grid">
              <label>
                Due date
                <input
                  name="dueDate"
                  type="date"
                  min={editOrder?.date ?? today}
                  value={dueDate}
                  onChange={(event) => {
                    setDueDate(event.target.value)
                    setTurnaround('custom')
                  }}
                  required
                />
              </label>
              {!editOrder && <label>
                Advance (₹)
                <input type="number" inputMode="decimal" min="0" step="0.01" value={advanceInput}
                  placeholder="0.00" onChange={(event) => setAdvanceInput(event.target.value)} />
              </label>}
              {!editOrder && advance > 0 && <>
                <label>Advance method
                  <select name="method" required defaultValue="">
                    <option value="" disabled>Choose payment method</option>
                    {paymentMethods.map((method) => <option key={method} value={method}>{paymentMethodLabel(method)}</option>)}
                  </select>
                </label>
                <label>Advance received at
                  <select key={shop?.id} name="paymentShop" required defaultValue={shop?.id ?? ''}>
                    <option value="" disabled>Choose a shop</option>
                    {shops.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}
                  </select>
                </label>
              </>}
              {canManageOrders && <>
                <label>Discount (%)
                  <input type="number" inputMode="decimal" min="0" max="100" step="0.01"
                    value={discountInput} onChange={(event) => setDiscountInput(event.target.value)} />
                </label>
                <label className="round-off-option">
                  <input type="checkbox" checked={roundToRupee} onChange={(event) => setRoundToRupee(event.target.checked)} />
                  Round to nearest rupee
                </label>
              </>}
            </div>
            <OrderAmounts pricing={pricing} advance={advance} summary={summarizeLines(lines)} editing={Boolean(editOrder)} />
            {error && <p className="order-error" role="alert">{error}</p>}
            <p style={{ margin: '0.85rem 0 0' }}>
              <button className="button" type="submit" style={{ width: '100%' }}>Preview draft receipt</button>
            </p>
          </fieldset>
          {draft && <>
            <DraftReceipt draft={draft} editing={Boolean(editOrder)} />
            <button type="button" className="button" style={{ width: '100%' }} disabled={busy} onClick={saveDraft}>
              {busy ? 'Saving…' : saveError ? 'Retry save' : editOrder ? 'Save changes' : sampleMode ? 'Save sample order' : 'Save order'}
            </button>
            {saveError && <p className="order-error" role="alert">{saveError} {editOrder
              ? 'Retry this save in the same tab, or refresh the order before making further changes.'
              : 'Retry this save in the same browser tab. If you closed it, search for the order before entering it again.'}</p>}
          </>}
          </aside>
        </div>
      </fieldset>
    </form>
  )
}
