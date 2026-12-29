import { useEffect, useState } from 'react'
import '@fontsource-variable/manrope'
import { dataApi } from './dataClient'
import { liveMode, sampleMode } from './backendMode'
import Finance from './Finance'
import MonthlyBilling from './MonthlyBilling'
import MonthlyPackages from './MonthlyPackages'
import Orders from './Orders'
import { shops } from './shops'
import WalkInOrder from './WalkInOrder'

const shopPreferenceKey = 'laundry-station.selected-shop'

function readShopPreference() {
  try {
    return localStorage.getItem(shopPreferenceKey)
  } catch {
    return null
  }
}

const tabs = { orders: 'Orders', entry: 'New order', monthly: 'Monthly billing', packages: 'Monthly package', requests: 'Website requests', finance: 'Finance' }

function Counter({ actor, canCancel, canManageOrders, signOut, online }) {
  const [tab, setTab] = useState('entry')
  const [shopId, setShopId] = useState(readShopPreference)
  const [preferenceUnavailable, setPreferenceUnavailable] = useState(false)
  const [snapshot, setSnapshot] = useState(null)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [sampleRequest, setSampleRequest] = useState(null)
  const [repeatCustomer, setRepeatCustomer] = useState(null)
  const [entryVersion, setEntryVersion] = useState(0)
  const [draftDirty, setDraftDirty] = useState(false)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [lastSync, setLastSync] = useState(null)
  const selectedShop = shops.find((shop) => shop.id === shopId)

  async function refresh() {
    setRefreshing(true)
    try {
      const data = await dataApi('snapshot')
      setSnapshot(data)
      setLastSync(new Date())
      setError('')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => { refresh() }, [])

  useEffect(() => {
    if (!draftDirty) return
    function warnBeforeLeaving(event) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [draftDirty])

  function selectShop(id) {
    setShopId(id)
    try {
      localStorage.setItem(shopPreferenceKey, id)
      setPreferenceUnavailable(false)
    } catch {
      setPreferenceUnavailable(true)
    }
  }

  function openTab(next) {
    setTab(next)
    refresh()
  }

  function saveOrder(order) {
    setDraftDirty(false)
    setEntryVersion((version) => version + 1)
    setSampleRequest(null)
    setRepeatCustomer(null)
    setSelectedOrder(order.id)
    openTab('orders')
  }

  function reviewRequest(request) {
    if (sampleRequest?.id !== request.id) {
      if (draftDirty && !window.confirm('Discard the unfinished order and review this request instead?')) return
      setDraftDirty(false)
      setEntryVersion((version) => version + 1)
      selectShop(request.shop)
      setRepeatCustomer(null)
      setSampleRequest(request)
    }
    setTab('entry')
  }

  function startRepeatOrder(order) {
    if (draftDirty && !window.confirm('Discard the unfinished order and start a new order for this customer?')) return
    setDraftDirty(false)
    setSampleRequest(null)
    setRepeatCustomer({
      customer: order.customer,
      phone: order.phone,
      returnLocation: order.returnLocation ?? '',
    })
    setEntryVersion((version) => version + 1)
    setTab('entry')
  }

  function leaveCounter() {
    if (!draftDirty || window.confirm('Sign out and discard the unfinished order?')) signOut()
  }

  const pendingRequestsCount = snapshot?.requests.filter((req) => !req.orderId).length ?? 0
  const openOrdersCount = snapshot?.orders.filter((order) => !['Cancelled', 'Collected'].includes(order.status)).length ?? 0
  const tabBadges = {
    orders: openOrdersCount,
    requests: pendingRequestsCount,
  }

  return (
    <>
      <div className="counter-bar" style={{ justifyContent: 'space-between' }}>
        <div className="dash-meta">
          {selectedShop && <span className="dash-shop-pill">Shop: {selectedShop.name}</span>}
          <p className="dash-actor">Staff: <strong>{actor}</strong></p>
          {lastSync && <p className="dash-actor">Synced: {lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
          {!online && <p className="order-error" style={{ margin: 0 }}>Offline — writes may fail until connection returns.</p>}
        </div>
        <button className="secondary-button" type="button" onClick={leaveCounter}>Sign out</button>
      </div>
      <nav className="counter-nav" aria-label="Counter navigation">
        {Object.entries(tabs).map(([id, label]) => (
          <button className="secondary-button" type="button" key={id}
            aria-current={tab === id ? 'page' : undefined} onClick={() => openTab(id)}>
            <span>{label}</span>
            {snapshot && tabBadges[id] > 0 && <span className="nav-badge">{tabBadges[id]}</span>}
          </button>
        ))}
        <button className="secondary-button" type="button" onClick={refresh} disabled={refreshing} style={{ marginLeft: 'auto' }}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </nav>
      {error && <p className="order-error" role="alert">{error} Use Refresh to retry.</p>}
      {!snapshot && !error && <p role="status">Loading records…</p>}
      {snapshot && (
        <div hidden={tab !== 'entry'}>
          <WalkInOrder key={entryVersion} shop={selectedShop} sampleRequest={sampleRequest} repeatCustomer={repeatCustomer} canManageOrders={canManageOrders}
            customers={snapshot.customers} orders={snapshot.orders} onSaved={saveOrder}
            onEdit={() => setDraftDirty(true)}>
            <fieldset>
              <legend>Choose the shop receiving the order</legend>
              <div className="shop-grid">
                {shops.map((shop) => (
                  <label className="shop-option" key={shop.id}>
                    <input type="radio" required name="shop" value={shop.id}
                      checked={shop.id === shopId} onChange={() => selectShop(shop.id)} />
                    {shop.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <p role="status">
              {selectedShop ? `Selected shop: ${selectedShop.name}` : 'Select a shop to begin.'}
              {preferenceUnavailable && ' This browser could not remember your selection.'}
            </p>
          </WalkInOrder>
        </div>
      )}
      {snapshot && tab === 'orders' && (
        <Orders snapshot={snapshot} selectedId={selectedOrder} setSelectedId={setSelectedOrder} canCancel={canCancel}
          canManageOrders={canManageOrders} onChange={refresh} onRepeatOrder={startRepeatOrder} />
      )}
      {snapshot && tab === 'monthly' && <MonthlyBilling snapshot={snapshot} shopId={shopId} onChange={refresh} canManageOrders={canManageOrders} />}
      {snapshot && tab === 'packages' && <MonthlyPackages snapshot={snapshot} shopId={shopId} onChange={refresh} canManageOrders={canManageOrders} />}
      {snapshot && tab === 'finance' && <Finance snapshot={snapshot} shopId={shopId} onChange={refresh} />}
      {snapshot && tab === 'requests' && (
        <section className="counter-section">
          <h2>Website requests</h2>
          {snapshot.requests.length === 0 && <p>No website requests.</p>}
          <div className="shop-grid">
            {snapshot.requests.map((request) => (
              <article className="card" key={request.id}>
                <h3>{request.service}</h3>
                <p>{request.customer} · {request.phone}</p>
                <p>{shops.find((shop) => shop.id === request.shop)?.name} · {request.handoff}</p>
                {request.area && <p>{request.area} {request.time}</p>}
                {request.notes && <p>{request.notes}</p>}
                {request.orderId ? (
                  <>
                    <p>Confirmed</p>
                    <button type="button" className="secondary-button" onClick={() => {
                      setSelectedOrder(request.orderId)
                      openTab('orders')
                    }}>Open confirmed order</button>
                  </>
                ) : (
                  <>
                    <p>Awaiting shop confirmation</p>
                    <button type="button" className="secondary-button" onClick={() => reviewRequest(request)}>
                      Review request
                    </button>
                  </>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export default function Dashboard() {
  const [session, setSession] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true))

  useEffect(() => {
    function updateOnline() {
      setOnline(navigator.onLine)
    }
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [])

  async function loadSession() {
    try {
      setSession(await dataApi('session'))
      setError('')
    } catch (failure) {
      setError(failure.message)
    }
  }

  useEffect(() => {
    if (liveMode || sampleMode) loadSession()
  }, [])

  async function switchSession(input) {
    setBusy(true)
    try {
      const next = await dataApi(input ? 'login' : 'logout', input ?? {})
      setError('')
      setSession(sampleMode && !input ? await dataApi('session') : next)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="wrap dashboard">
      <img className="dash-watermark" src="/laundry-emblem.png" alt="" aria-hidden="true" />
      <header className="dash-header">
        <div className="dash-brand">
          <a href="/" className="wordmark dash-wordmark">
            <img className="dash-logo" src="/laundry-emblem.png" alt="" width="938" height="1219" />
            <span>Laundry <strong>Station</strong></span>
          </a>
          <span className="dash-brand-badge">{liveMode ? 'Live Counter' : sampleMode ? 'Demo Counter' : 'Setup Required'}</span>
        </div>
        <h1>Counter dashboard</h1>
      </header>
      {!online && (
        <p className="order-error" role="alert" style={{ marginTop: '1rem' }}>
          You are offline. Check your internet connection before saving or refreshing orders.
        </p>
      )}
      {!liveMode && !sampleMode ? (
        <section className="card order-form" role="status" style={{ marginTop: '1.25rem' }}>
          <h2>Supabase authentication is not configured</h2>
          <p>Configure <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in <code>.env.local</code> to sign in.</p>
        </section>
      ) : (
        <>
          {error && <p className="order-error" role="alert">{error}</p>}
          {!session && !error && <p role="status">Checking sign-in…</p>}
          {!session && error && <button className="secondary-button" onClick={loadSession}>Retry</button>}
          {session?.actor ? <Counter actor={session.actor} canCancel={session.canCancel}
            canManageOrders={session.canManageOrders} signOut={() => switchSession()} online={online} /> : session && (sampleMode ? (
            <section className="card order-form">
              <h2>Choose a demo staff profile</h2>
              <div className="counter-bar">
                {session.staff?.map((actor) => <button key={actor} type="button" className="secondary-button"
                  disabled={busy} onClick={() => switchSession({ actor })}>{actor}</button>)}
              </div>
            </section>
          ) : (
            <form className="card order-form" style={{ marginTop: '1.25rem' }} onSubmit={(event) => {
              event.preventDefault()
              const fields = new FormData(event.currentTarget)
              switchSession({ email: fields.get('email'), password: fields.get('password'), remember: fields.has('remember') })
            }}>
              <h2>Staff sign-in</h2>
              <fieldset className="entry-fields form-grid" disabled={busy}>
                <label>Email <input name="email" type="email" autoComplete="username" required /></label>
                <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
                <label className="shop-option full-width"><input name="remember" type="checkbox" defaultChecked /> Remember this trusted device</label>
                <button type="submit" className="button">{busy ? 'Signing in…' : 'Sign in'}</button>
              </fieldset>
            </form>
          ))}
        </>
      )}
    </main>
  )
}
