import { useMemo, useState } from 'react'
import { printMonthlyPackageOverBluetooth } from './bluetoothPrint'
import { dataApi } from './dataClient'
import {
  buildPackageWhatsAppMessage,
  formatKg,
  formatMoney,
  formatSlipDate,
  normalizePhone,
  packageSummary,
  paymentMethodLabel,
  paymentMethods,
  shopDate,
} from './orderValues'
import { monthlyPackagePlans } from './services'
import { shopName, shops } from './shops'

const FILTERS = ['Active', 'Expiring soon', 'Expired / Exhausted', 'All']

function openWhatsApp(phone, message) {
  window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
}

export default function MonthlyPackages({ snapshot, shopId, onChange, canManageOrders }) {
  const today = shopDate()
  const defaultShop = shopId || shops[0]?.id || 'mussoorie-road'

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Active')
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [renewing, setRenewing] = useState(false)

  // Add member form state
  const [planId, setPlanId] = useState(monthlyPackagePlans[1].id)
  const [startDate, setStartDate] = useState(today)
  const [validityDays, setValidityDays] = useState('30')
  const [method, setMethod] = useState('UPI')
  const [memberShop, setMemberShop] = useState(defaultShop)

  // Drop-off form state
  const [weightKg, setWeightKg] = useState('')
  const [visitDate, setVisitDate] = useState(today)
  const [visitShop, setVisitShop] = useState(defaultShop)
  const [visitNotes, setVisitNotes] = useState('')

  // Feedback & last logged dropoff for quick WhatsApp
  const [lastDropoff, setLastDropoff] = useState(null)
  const [btBusy, setBtBusy] = useState(false)
  const [btMessage, setBtMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const packages = snapshot.monthlyPackages ?? []
  const usages = snapshot.monthlyPackageUsages ?? []

  const enrichedPackages = useMemo(() => {
    return packages
      .map((pkg) => ({ pkg, summary: packageSummary(pkg, usages, today) }))
      .sort((a, b) => String(b.pkg.updatedAt).localeCompare(String(a.pkg.updatedAt)))
  }, [packages, usages, today])

  const queryTrimmed = query.trim().toLowerCase()
  const queryPhone = normalizePhone(query)

  const matchingPackages = enrichedPackages.filter(({ pkg, summary }) => {
    const matchesQuery = !queryTrimmed ||
      pkg.customer.toLowerCase().includes(queryTrimmed) ||
      (queryPhone && pkg.phone.includes(queryPhone))
    if (!matchesQuery) return false
    if (filter === 'Active') return pkg.active && !summary.expired && !summary.exhausted
    if (filter === 'Expiring soon') return pkg.active && !summary.expired && summary.daysLeft <= 5
    if (filter === 'Expired / Exhausted') return !pkg.active || summary.expired || summary.exhausted
    return true
  })

  const activeEntry = enrichedPackages.find(({ pkg }) => pkg.id === selectedId) ?? null
  const activePkg = activeEntry?.pkg ?? null
  const activeSummary = activeEntry?.summary ?? null
  const activeUsages = activePkg
    ? usages
        .filter((u) => u.packageId === activePkg.id)
        .sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)))
    : []

  async function createMember(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const phone = normalizePhone(fields.get('phone'))
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const result = await dataApi('createPackageMember', {
        operationId: crypto.randomUUID(),
        customer: String(fields.get('customer') ?? '').trim(),
        phone,
        planId,
        startDate,
        validityDays: Number(validityDays) || 30,
        method,
        shop: memberShop,
      })
      setCreating(false)
      setSelectedId(result.id)
      setLastDropoff(null)
      setStatus('Monthly package member added.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function logDropoff(event) {
    event.preventDefault()
    if (!activePkg) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('addPackageUsage', {
        operationId: crypto.randomUUID(),
        packageId: activePkg.id,
        weightKg: String(weightKg).trim(),
        date: visitDate,
        shop: visitShop,
        notes: visitNotes.trim(),
      })
      setLastDropoff({ packageId: activePkg.id, weightKg: Number(weightKg) })
      setWeightKg('')
      setVisitNotes('')
      setStatus('Cloth weight deducted from package.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteUsage(usageId) {
    if (!window.confirm('Remove this weight entry from the package history?')) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('deletePackageUsage', {
        operationId: crypto.randomUUID(),
        usageId,
      })
      setStatus('Weight entry removed.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function renewPackage(event) {
    event.preventDefault()
    if (!activePkg) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const result = await dataApi('renewPackageMember', {
        operationId: crypto.randomUUID(),
        packageId: activePkg.id,
        planId,
        startDate,
        validityDays: Number(validityDays) || 30,
        method,
        shop: memberShop,
      })
      setRenewing(false)
      setSelectedId(result.id)
      setLastDropoff(null)
      setStatus('Monthly package renewed.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteMember() {
    if (!activePkg) return
    if (!window.confirm(`Delete ${activePkg.customer}'s package record and all its drop-off history?`)) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await dataApi('deletePackageMember', {
        operationId: crypto.randomUUID(),
        packageId: activePkg.id,
      })
      setSelectedId('')
      setLastDropoff(null)
      setStatus('Package member deleted.')
      await onChange()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  function sendPackageWhatsApp(dropoffOverride = null) {
    if (!activePkg || !activeSummary) return
    const dropoffKg = dropoffOverride ?? (lastDropoff?.packageId === activePkg.id ? lastDropoff.weightKg : null)
    const msg = buildPackageWhatsAppMessage({ pkg: activePkg, summary: activeSummary, dropoffKg })
    openWhatsApp(activePkg.phone, msg)
  }

  async function printPackageBluetooth(forceSelect = false) {
    if (!activePkg || !activeSummary) return
    setBtBusy(true)
    setBtMessage('')
    try {
      const latestUsage = activeUsages[0] ?? null
      await printMonthlyPackageOverBluetooth(activePkg, activeSummary, latestUsage, { forceSelect })
      setBtMessage('Monthly package slip sent to the Bluetooth printer.')
    } catch (failure) {
      if (failure?.name !== 'NotFoundError') {
        setBtMessage(failure?.message || 'Bluetooth print failed.')
      }
    } finally {
      setBtBusy(false)
    }
  }

  return (
    <section className="counter-section">
      <div className="counter-bar" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Monthly package</h2>
        <button
          type="button"
          className="button"
          onClick={() => {
            setCreating(!creating)
            setRenewing(false)
            setStatus('')
            setError('')
          }}
        >
          {creating ? 'Cancel' : 'Add package member'}
        </button>
      </div>

      {creating && (
        <form className="card order-form detail-form" onSubmit={createMember} style={{ marginBottom: '1rem' }}>
          <h3>Add monthly package member</h3>
          <fieldset disabled={busy} className="entry-fields form-grid">
            <label>Customer name<input name="customer" required maxLength={100} placeholder="Full name" /></label>
            <label>Phone (10 digits)<input name="phone" type="tel" required placeholder="9876543210" /></label>
            <label>
              Package plan
              <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                {monthlyPackagePlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} — ₹{plan.priceRupees}
                  </option>
                ))}
              </select>
            </label>
            <label>Start date<input type="date" value={startDate} max={today} onChange={(e) => setStartDate(e.target.value)} required /></label>
            <label>Validity (days)<input type="number" min="1" max="365" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} required /></label>
            <label>
              Payment method
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                {paymentMethods.map((m) => (
                  <option key={m} value={m}>{paymentMethodLabel(m)}</option>
                ))}
              </select>
            </label>
            <label>
              Received at
              <select value={memberShop} onChange={(e) => setMemberShop(e.target.value)}>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
          </fieldset>
          <div className="counter-bar">
            <button type="submit" className="button" disabled={busy}>
              {busy ? 'Saving…' : 'Start package'}
            </button>
          </div>
        </form>
      )}

      <div className="form-grid order-form" style={{ marginTop: '0.75rem' }}>
        <label>
          Search package members
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Customer name or phone"
          />
        </label>
        <div className="counter-bar" style={{ gap: '0.4rem', flexWrap: 'wrap', alignSelf: 'end' }}>
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className={filter === item ? 'button' : 'secondary-button'}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {status && <p role="status" style={{ color: '#166534', fontWeight: 700 }}>{status}</p>}
      {error && <p className="order-error" role="alert">{error}</p>}

      {matchingPackages.length === 0 ? (
        <p>No monthly package members match this filter.</p>
      ) : (
        <>
          {!activePkg && (
            <ul className="order-list" style={{ maxWidth: '36rem', marginTop: '1rem' }}>
              {matchingPackages.map(({ pkg, summary }) => {
                const statusLabel = !pkg.active
                  ? 'Replaced'
                  : summary.expired
                    ? `Expired (${formatSlipDate(pkg.endDate)})`
                    : summary.exhausted
                      ? '0 kg left'
                      : `${summary.daysLeft} ${summary.daysLeft === 1 ? 'day' : 'days'} left`
                return (
                  <li key={pkg.id}>
                    <button
                      type="button"
                      className="order-card-btn"
                      onClick={() => {
                        setSelectedId(pkg.id)
                        setRenewing(false)
                        setStatus('')
                        setError('')
                      }}
                    >
                      <strong>{pkg.customer}</strong>
                      <span className="order-card-meta">{pkg.phone} · {pkg.planName}</span>
                      <span className="order-card-meta">
                        {formatKg(summary.remainingKg)} / {formatKg(summary.totalKg)} kg left · {statusLabel}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {activePkg && activeSummary && (
            <div className="orders-layout" style={{ marginTop: '1rem' }}>
              <ul className="order-list">
                {matchingPackages.map(({ pkg, summary }) => {
                  const statusLabel = !pkg.active
                    ? 'Replaced'
                    : summary.expired
                      ? `Expired (${formatSlipDate(pkg.endDate)})`
                      : summary.exhausted
                        ? '0 kg left'
                        : `${summary.daysLeft} ${summary.daysLeft === 1 ? 'day' : 'days'} left`
                  return (
                    <li key={pkg.id}>
                      <button
                        type="button"
                        className="order-card-btn"
                        aria-current={pkg.id === activePkg.id ? 'true' : undefined}
                        onClick={() => {
                          setSelectedId(pkg.id)
                          setRenewing(false)
                          setStatus('')
                          setError('')
                        }}
                      >
                        <strong>{pkg.customer}</strong>
                        <span className="order-card-meta">{pkg.phone} · {pkg.planName}</span>
                        <span className="order-card-meta">
                          {formatKg(summary.remainingKg)} / {formatKg(summary.totalKg)} kg left · {statusLabel}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>

              <div className="order-detail">
                <div className="card" style={{ marginBottom: '1rem' }}>
                  <div className="counter-bar" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div>
                      <h3 style={{ margin: 0 }}>{activePkg.customer} · {activePkg.phone}</h3>
                      <p style={{ margin: '0.25rem 0 0' }}>
                        {activePkg.planName} ({formatMoney(activePkg.amount)} via {paymentMethodLabel(activePkg.method)} · {shopName(activePkg.shop)})
                      </p>
                    </div>
                    <div className="counter-bar" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="button"
                        onClick={() => sendPackageWhatsApp()}
                      >
                        Send WhatsApp update
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={btBusy}
                        onClick={() => printPackageBluetooth(false)}
                      >
                        {btBusy ? 'Printing BT…' : 'Bluetooth print (COM15)'}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={btBusy}
                        onClick={() => printPackageBluetooth(true)}
                      >
                        Select BT port
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setRenewing(!renewing)
                          setPlanId(activePkg.planId)
                          setStartDate(today)
                          setValidityDays(String(activePkg.validityDays || 30))
                        }}
                      >
                        {renewing ? 'Cancel renewal' : 'Renew / new plan'}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setSelectedId('')
                          setRenewing(false)
                        }}
                      >
                        All members
                      </button>
                      {canManageOrders && (
                        <button type="button" className="secondary-button" disabled={busy} onClick={deleteMember}>
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  {btMessage && <p className="status" role="status">{btMessage}</p>}

                  <div className="shop-grid" style={{ marginTop: '1rem' }}>
                    <div className="card">
                      <small>Remaining weight</small>
                      <p style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0.25rem 0 0', color: activeSummary.exhausted ? '#b91c1c' : '#0369a1' }}>
                        {formatKg(activeSummary.remainingKg)} kg left
                      </p>
                      <small>{formatKg(activeSummary.usedKg)} kg used of {formatKg(activeSummary.totalKg)} kg</small>
                    </div>
                    <div className="card">
                      <small>Package validity</small>
                      <p style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0.25rem 0 0', color: activeSummary.expired ? '#b91c1c' : '#166534' }}>
                        {activeSummary.expired ? 'Expired' : `${activeSummary.daysLeft} ${activeSummary.daysLeft === 1 ? 'day' : 'days'} left`}
                      </p>
                      <small>{formatSlipDate(activePkg.startDate)} → {formatSlipDate(activePkg.endDate)} ({activePkg.validityDays} days)</small>
                    </div>
                  </div>
                </div>

                {renewing && (
                  <form className="card order-form detail-form" onSubmit={renewPackage} style={{ marginBottom: '1rem' }}>
                    <h3>Renew package for {activePkg.customer}</h3>
                    <fieldset disabled={busy} className="entry-fields form-grid">
                      <label>
                        Package plan
                        <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                          {monthlyPackagePlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name} — ₹{plan.priceRupees}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>Start date<input type="date" value={startDate} max={today} onChange={(e) => setStartDate(e.target.value)} required /></label>
                      <label>Validity (days)<input type="number" min="1" max="365" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} required /></label>
                      <label>
                        Payment method
                        <select value={method} onChange={(e) => setMethod(e.target.value)}>
                          {paymentMethods.map((m) => (
                            <option key={m} value={m}>{paymentMethodLabel(m)}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Received at
                        <select value={memberShop} onChange={(e) => setMemberShop(e.target.value)}>
                          {shops.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                      </label>
                    </fieldset>
                    <div className="counter-bar">
                      <button type="submit" className="button" disabled={busy}>
                        {busy ? 'Renewing…' : 'Confirm renewal'}
                      </button>
                    </div>
                  </form>
                )}

                {activePkg.active && !activeSummary.expired && !activeSummary.exhausted && (
                  <form className="card order-form detail-form" onSubmit={logDropoff} style={{ marginBottom: '1rem' }}>
                    <h3>Record cloth drop-off</h3>
                    <fieldset disabled={busy} className="entry-fields form-grid">
                      <label>
                        Weight given (kg)
                        <input
                          type="number"
                          min="0.001"
                          max={activeSummary.remainingKg}
                          step="0.001"
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                          placeholder={`Max ${formatKg(activeSummary.remainingKg)} kg`}
                          required
                        />
                      </label>
                      <label>
                        Date
                        <input
                          type="date"
                          value={visitDate}
                          min={activePkg.startDate}
                          max={today < activePkg.endDate ? today : activePkg.endDate}
                          onChange={(e) => setVisitDate(e.target.value)}
                          required
                        />
                      </label>
                      <label>
                        Shop
                        <select value={visitShop} onChange={(e) => setVisitShop(e.target.value)}>
                          {shops.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="full-width">
                        Notes (optional)
                        <input
                          value={visitNotes}
                          onChange={(e) => setVisitNotes(e.target.value)}
                          maxLength={500}
                          placeholder="e.g. 12 shirts, 4 jeans"
                        />
                      </label>
                    </fieldset>
                    <div className="counter-bar">
                      <button type="submit" className="button" disabled={busy}>
                        {busy ? 'Saving…' : 'Save drop-off'}
                      </button>
                      {lastDropoff?.packageId === activePkg.id && (
                        <button type="button" className="secondary-button" onClick={() => sendPackageWhatsApp()}>
                          Send WhatsApp ({formatKg(activeSummary.remainingKg)} kg left)
                        </button>
                      )}
                    </div>
                  </form>
                )}

                <div className="card">
                  <h3>Cloth drop-off history</h3>
                  {activeUsages.length === 0 ? (
                    <p>No clothes dropped off under this package yet.</p>
                  ) : (
                    <ul className="repeat-list">
                      {activeUsages.map((usage) => (
                        <li key={usage.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                          <span>
                            <strong>{formatKg(usage.weightKg)} kg</strong> · {formatSlipDate(usage.date)} · {shopName(usage.shop)}
                            {usage.notes ? ` · ${usage.notes}` : ''} · <em>{usage.actor}</em>
                          </span>
                          {canManageOrders && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() => deleteUsage(usage.id)}
                            >
                              Remove
                            </button>
                          )}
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
    </section>
  )
}
