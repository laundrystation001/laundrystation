import { useState } from 'react'

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const formatMoney = (paise) => Number.isSafeInteger(paise) ? rupees.format(paise / 100) : '—'
const toPaise = (amount) => Math.round(Number(amount) * 100)

function lineTotal(line) {
  const quantityInThousandths = Math.round(Number(line.quantity) * 1000)
  const scaledTotal = quantityInThousandths * toPaise(line.price)
  return Number.isSafeInteger(scaledTotal) ? Math.round(scaledTotal / 1000) : NaN
}

function newLine(id) {
  return { id, description: '', unit: 'item', quantity: '1', price: '', notes: '' }
}

function OrderAmounts({ total, advance }) {
  return (
    <dl className="order-amounts">
      <div><dt>Order total</dt><dd>{formatMoney(total)}</dd></div>
      <div><dt>Advance</dt><dd>{formatMoney(advance)}</dd></div>
      <div><dt>Balance due</dt><dd>{advance <= total ? formatMoney(total - advance) : '—'}</dd></div>
    </dl>
  )
}

function DraftReceipt({ draft }) {
  return (
    <section className="card draft-receipt" aria-labelledby="draft-title">
      <h2 id="draft-title">Draft receipt</h2>
      <p role="status">Preview only. This order has not been saved.</p>
      <dl className="receipt-details">
        <div><dt>Receiving shop</dt><dd>{draft.shop}</dd></div>
        <div><dt>Source</dt><dd>{draft.source}</dd></div>
        <div><dt>Customer</dt><dd>{draft.customer} · {draft.phone}</dd></div>
        <div><dt>Due date</dt><dd><time dateTime={draft.dueDate}>{draft.dueDate}</time></dd></div>
        {draft.method && <div><dt>Advance method</dt><dd>{draft.method}</dd></div>}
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
      <OrderAmounts total={draft.total} advance={draft.advance} />
    </section>
  )
}

export default function WalkInOrder({ children, shop }) {
  const [lines, setLines] = useState([newLine(1)])
  const [nextLineId, setNextLineId] = useState(2)
  const [advanceInput, setAdvanceInput] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const total = lines.reduce((sum, line) => sum + lineTotal(line), 0)
  const advance = toPaise(advanceInput)

  function clearPreview() {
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
    const phone = fields.get('phone').trim().replace(/[\s()-]/g, '').replace(/^\+91/, '')
    const method = advance > 0 ? fields.get('method').trim() : ''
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
    if (advance > total) return setError('The advance cannot exceed the order total.')
    if (advance > 0 && !method) return setError('Enter a payment method for the advance.')

    setError('')
    setDraft({
      source: 'Walk-in',
      shop: shop.name,
      customer,
      phone,
      dueDate: fields.get('dueDate'),
      lines: draftLines,
      total,
      advance,
      method,
    })
  }

  return (
    <>
      <form className="order-form" onSubmit={previewOrder} onChange={clearPreview}>
        {children}
        <h2>New walk-in order</h2>
        <fieldset className="card order-group">
          <legend>Customer</legend>
          <div className="form-grid">
            <label>Name <input name="customer" required maxLength={100} /></label>
            <label>Phone <input name="phone" type="tel" required maxLength={25} placeholder="00000 00001" /></label>
          </div>
        </fieldset>

        <section className="order-items" aria-labelledby="items-title">
          <h3 id="items-title">Garments and services</h3>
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

        <fieldset className="card order-group">
          <legend>Due date and payment</legend>
          <div className="form-grid">
            <label>Due date <input name="dueDate" type="date" required /></label>
            <label>
              Advance (₹)
              <input type="number" inputMode="decimal" min="0" step="0.01" value={advanceInput}
                placeholder="0.00" onChange={(event) => setAdvanceInput(event.target.value)} />
            </label>
            {advance > 0 && <label>Advance method <input name="method" required maxLength={60} /></label>}
          </div>
          <OrderAmounts total={total} advance={advance} />
        </fieldset>
        {error && <p className="order-error" role="alert">{error}</p>}
        <button className="button" type="submit">Preview draft receipt</button>
      </form>
      {draft && <DraftReceipt draft={draft} />}
    </>
  )
}
