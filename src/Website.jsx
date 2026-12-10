import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Calendar, CheckCircle2, Image as ImageIcon, Loader2, LocateFixed, MapPin, MessageCircle, Minus, Plus, Search, ShoppingBag, Trash2, Truck, X } from 'lucide-react'
import '@fontsource-variable/manrope'
import { sampleMode, turnstileKey } from './backendMode'
import { branchDetails, businessWhatsApp, deliveryDetails, pickupDetails } from './businessDetails'
import { serviceCategories, serviceItems } from './services'
import { shops } from './shops'
import './website.css'

const OrderRequest = ((import.meta.env.DEV && sampleMode) ||
  (import.meta.env.VITE_TURNSTILE_SITE_KEY && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY))
  ? lazy(() => import('./OrderRequest')) : null

const categoryLabels = Object.fromEntries(serviceCategories.map(({ id, label }) => [id, label]))

const steps = [
  ['Drop off', 'Bring your garments to either Laundry Station shop.'],
  ['Confirm your order', 'Choose a service and agree on the price and due date with the team.'],
  ['Collect', 'Return to the shop when your order is ready.'],
]

function Brand() {
  return (
    <a className="website-brand" href="/" aria-label="Laundry Station home">
      <img className="brand-mark" src="/laundry-emblem.png" alt="" width="938" height="1219" />
      <span>Laundry <strong>Station</strong></span>
    </a>
  )
}

function Branch({ shop }) {
  const details = branchDetails[shop.id] ?? {}
  const hasLinks = details.phone || details.whatsApp || details.directions || details.reviews

  return (
    <article className="website-branch">
      {details.directions ? (
        <a className="service-icon" href={details.directions} target="_blank" rel="noopener noreferrer" aria-label={`Open ${shop.name} in Google Maps`}>
          <MapPin size={22} aria-hidden="true" />
        </a>
      ) : (
        <span className="service-icon"><MapPin size={22} aria-hidden="true" /></span>
      )}
      <div>
        <h3>{shop.name}</h3>
        <address>
          {details.directions ? (
            <a className="branch-map-link" href={details.directions} target="_blank" rel="noopener noreferrer">{shop.address}</a>
          ) : shop.address}
        </address>
        {details.hours && <p>{details.hours}</p>}
        {hasLinks && <div className="branch-links">
          {details.phone && <a href={`tel:${details.phone}`}>Call {shop.name}</a>}
          {details.whatsApp && <a href={`https://wa.me/${details.whatsApp}`}>WhatsApp</a>}
          {details.directions && <a href={details.directions} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>}
          {details.reviews && <a href={details.reviews}>Reviews</a>}
        </div>}
      </div>
    </article>
  )
}

const cartStorageKey = 'laundry-station.web-cart'
const deliveryMinimum = 400

function readSavedCart() {
  try {
    const raw = localStorage.getItem(cartStorageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function normalizePhone(phone) {
  return String(phone ?? '').trim().replace(/[\s()-]/g, '').replace(/^\+91/, '')
}

export default function Website() {
  const liveRequests = OrderRequest && !sampleMode
  const [activeCategory, setActiveCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [cart, setCart] = useState(readSavedCart)
  const [requestNotes, setRequestNotes] = useState('')
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [selectedShop, setSelectedShop] = useState(shops[0]?.name ?? 'Mussoorie Road')
  const [handoff, setHandoff] = useState('Pickup')
  const [addressNote, setAddressNote] = useState('')
  const [locationCoords, setLocationCoords] = useState(null)
  const [locationStatus, setLocationStatus] = useState('idle') // idle | loading | ready | error
  const [checkoutError, setCheckoutError] = useState('')
  const [orderDate, setOrderDate] = useState('')
  const [whatsappFallbackUrl, setWhatsappFallbackUrl] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cart))
    } catch {
      // Ignore storage failures in private browsing
    }
  }, [cart])

  useEffect(() => {
    if (!checkoutOpen) return
    function handleKeyDown(event) {
      if (event.key === 'Escape') setCheckoutOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [checkoutOpen])

  const categoryCounts = useMemo(() => {
    const counts = { all: serviceItems.length }
    for (const item of serviceItems) {
      counts[item.category] = (counts[item.category] ?? 0) + 1
    }
    return counts
  }, [])

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return serviceItems.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        categoryLabels[item.category].toLowerCase().includes(q) ||
        (item.note && item.note.toLowerCase().includes(q))
      )
    })
  }, [activeCategory, searchQuery])

  const cartItems = useMemo(
    () => serviceItems.filter((item) => (cart[item.id] ?? 0) > 0).map((item) => ({ ...item, qty: cart[item.id] })),
    [cart],
  )

  const totalCount = useMemo(() => cartItems.reduce((sum, item) => sum + item.qty, 0), [cartItems])
  const estimatedTotal = useMemo(() => cartItems.reduce((sum, item) => sum + item.price * item.qty, 0), [cartItems])

  function updateQty(id, delta) {
    setCart((current) => {
      const next = Math.max(0, (current[id] ?? 0) + delta)
      if (next === 0) {
        const { [id]: _, ...rest } = current
        return rest
      }
      return { ...current, [id]: next }
    })
  }

  function formatCartSummary() {
    const lines = cartItems.map((item) => `- ${item.name} (${categoryLabels[item.category]}) x${item.qty} (${item.priceLabel}/${item.unit})`)
    return `Selected items:\n${lines.join('\n')}\nEstimated total: ₹${estimatedTotal} (final price confirmed by shop)`
  }

  function formatCurrentDateTime() {
    return new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocationStatus('error')
      return
    }
    setLocationStatus('loading')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationCoords({
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        })
        setLocationStatus('ready')
      },
      () => {
        setLocationStatus('error')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  function openCheckout() {
    setOrderDate(formatCurrentDateTime())
    setCheckoutError('')
    setWhatsappFallbackUrl('')
    setCheckoutOpen(true)
    if (locationStatus === 'idle') {
      detectLocation()
    }
  }

  function buildCheckoutWhatsAppUrl() {
    const currentDate = orderDate || formatCurrentDateTime()
    const cleanPhone = normalizePhone(customerPhone)
    const mapLink = locationCoords
      ? `https://maps.google.com/?q=${locationCoords.lat},${locationCoords.lng}`
      : null
    const locationLines = [
      mapLink ? `Map Pin: ${mapLink}` : null,
      addressNote.trim() ? `Address/Landmark: ${addressNote.trim()}` : null,
    ].filter(Boolean)

    const itemsText = cartItems
      .map((item, idx) => `${idx + 1}. ${item.name} (${categoryLabels[item.category]}) × ${item.qty} = ₹${item.price * item.qty} (${item.priceLabel}/${item.unit})`)
      .join('\n')

    const message = [
      '*New Laundry Station Order*',
      `Date: ${currentDate}`,
      `Name: ${customerName.trim()}`,
      `Phone: ${cleanPhone}`,
      `Shop: ${selectedShop}`,
      `Handoff: ${handoff}`,
      locationLines.length > 0 ? `Location:\n${locationLines.join('\n')}` : 'Location: Not shared',
      '',
      '*Items:*',
      itemsText,
      '',
      `*Estimated Total:* ₹${estimatedTotal}`,
      '_(Final price & pickup/drop-off confirmed by shop)_',
    ].join('\n')

    const shopObj = shops.find((s) => s.name === selectedShop)
    const targetWa = (shopObj && branchDetails[shopObj.id]?.whatsApp) || '916398229832'
    return `https://wa.me/${targetWa}?text=${encodeURIComponent(message)}`
  }

  function submitCheckoutWhatsApp(event) {
    event.preventDefault()
    if (!customerName.trim()) {
      setCheckoutError('Please enter your name.')
      return
    }
    const cleanPhone = normalizePhone(customerPhone)
    if (!/^\d{10}$/.test(cleanPhone)) {
      setCheckoutError('Please enter a valid 10-digit Indian phone number.')
      return
    }
    if (handoff === 'Pickup' && !locationCoords && !addressNote.trim()) {
      setCheckoutError('For Pickup, please allow GPS location or enter your address/landmark.')
      return
    }
    if (cartItems.length === 0) {
      setCheckoutError('Your cart is empty.')
      return
    }
    setCheckoutError('')
    const url = buildCheckoutWhatsAppUrl()
    const opened = window.open(url, '_blank', 'noopener,noreferrer')
    if (!opened) {
      setWhatsappFallbackUrl(url)
    }
  }

  function sendCartToRequestForm() {
    setRequestNotes(formatCartSummary())
    setCheckoutOpen(false)
    document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="website">
      <header className="website-header">
        <div className="website-wrap website-header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#services">Services</a>
            <a href="#how-it-works">How it works</a>
            <a href="#locations">Locations</a>
          </nav>
          <a className="website-button website-button-outline" href={businessWhatsApp.url}>
            WhatsApp <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        </div>
      </header>

      <main>
        <section className="website-wrap website-hero" aria-labelledby="hero-title">
          <div className="website-hero-copy">
            <p className="website-locality"><MapPin size={17} aria-hidden="true" /> Dehradun, Uttarakhand</p>
            <h1 id="hero-title">Fresh laundry.<br /><em>Expert care.</em></h1>
            <p className="website-tagline">We wash with love and care</p>
            <p className="website-intro">Laundry, dry cleaning and garment care at our Mussoorie Road and Canal Road shops.</p>
            <div className="website-actions">
              <a className="website-button website-button-primary" href={businessWhatsApp.url}>
                <MessageCircle size={18} aria-hidden="true" /> Chat on WhatsApp
              </a>
              <a className="website-text-link" href={liveRequests ? '#request' : '#services'}>
                {liveRequests ? 'Request an order' : 'Explore services'}
                {liveRequests ? <ArrowRight size={16} aria-hidden="true" /> : <ArrowDown size={16} aria-hidden="true" />}
              </a>
            </div>
            <p className="website-delivery">
              <Truck size={19} aria-hidden="true" />
              <span>{deliveryDetails}</span>
            </p>
          </div>
          <div className="website-hero-image">
            <img src="/laundry-hero.webp" alt="Freshly folded white towels on a cobalt blue washing machine"
              width="1200" height="900" fetchPriority="high"
              srcSet="/laundry-hero-mobile.webp 640w, /laundry-hero.webp 1200w"
              sizes="(max-width: 46rem) calc(100vw - 2rem), (max-width: 79rem) 45vw, 575px" />
          </div>
        </section>

        <section id="services" className="website-section website-services" aria-labelledby="services-title">
          <div className="website-wrap">
            <div className="services-header">
              <div>
                <h2 id="services-title">Our services &amp; rate card</h2>
                <p className="services-subtitle">Select items and quantities below to build your order estimate.</p>
              </div>
              {totalCount > 0 && (
                <div className="cart-pill" role="status">
                  <ShoppingBag size={18} aria-hidden="true" />
                  <span>{totalCount} {totalCount === 1 ? 'item' : 'items'} · Est. ₹{estimatedTotal}</span>
                </div>
              )}
            </div>

            <div className="catalog-toolbar">
              <label className="catalog-search">
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search garments or services (e.g. saree, blazer, sofa)…"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  aria-label="Search garments or services"
                />
                {searchQuery && (
                  <button type="button" className="search-clear" aria-label="Clear search" onClick={() => setSearchQuery('')}>
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </label>
            </div>

            <div className="category-tabs" role="tablist" aria-label="Service categories">
              {serviceCategories.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === id}
                  className={activeCategory === id ? 'category-tab active' : 'category-tab'}
                  onClick={() => setActiveCategory(id)}
                >
                  {label} ({categoryCounts[id] ?? 0})
                </button>
              ))}
            </div>

            {visibleItems.length === 0 ? (
              <div className="catalog-empty">
                <p>No matching services found for “{searchQuery}”.</p>
                <div className="catalog-empty-actions">
                  <button type="button" className="website-button website-button-outline" onClick={() => { setSearchQuery(''); setActiveCategory('all') }}>
                    Show all services
                  </button>
                  <a className="website-button website-button-primary" href={businessWhatsApp.url}>
                    <MessageCircle size={16} aria-hidden="true" /> Ask on WhatsApp
                  </a>
                </div>
              </div>
            ) : (
            <div className="catalog-grid">
              {visibleItems.map((item) => {
                const qty = cart[item.id] ?? 0
                return (
                  <article className="catalog-card" key={item.id}>
                    <div className={item.image ? 'catalog-media has-image' : 'catalog-media'} aria-label={item.image ? undefined : `${item.name} image placeholder`}>
                      {item.image ? (
                        <img src={item.image} alt={item.name} loading="lazy" decoding="async" />
                      ) : (
                        <>
                          <ImageIcon size={24} aria-hidden="true" />
                          <span>Photo slot · 16:10 (800×500)</span>
                          <small>{item.imageKey}</small>
                        </>
                      )}
                    </div>
                    <div className="catalog-body">
                      <span className="catalog-category">{categoryLabels[item.category]}</span>
                      <h3>{item.name}</h3>
                      {item.note && <p className="catalog-note">{item.note}</p>}
                      <div className="catalog-footer">
                        <div className="catalog-price">
                          <strong>{item.priceLabel}</strong>
                          <span>/ {item.unit}</span>
                        </div>
                        {qty === 0 ? (
                          <button
                            type="button"
                            className="cart-add-btn"
                            onClick={() => updateQty(item.id, 1)}
                          >
                            <Plus size={16} aria-hidden="true" /> Add
                          </button>
                        ) : (
                          <div className="qty-stepper" aria-label={`Quantity for ${item.name}`}>
                            <button
                              type="button"
                              aria-label={`Decrease ${item.name} quantity`}
                              onClick={() => updateQty(item.id, -1)}
                            >
                              <Minus size={15} aria-hidden="true" />
                            </button>
                            <span className="qty-value">{qty}</span>
                            <button
                              type="button"
                              aria-label={`Increase ${item.name} quantity`}
                              onClick={() => updateQty(item.id, 1)}
                            >
                              <Plus size={15} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
            )}

            {cartItems.length > 0 && (
              <aside className="cart-summary" aria-label="Selected items cart">
                <div className="cart-summary-info">
                  <strong><ShoppingBag size={18} aria-hidden="true" /> {totalCount} {totalCount === 1 ? 'item' : 'items'} in cart · Estimated ₹{estimatedTotal}</strong>
                  <p className={estimatedTotal >= deliveryMinimum ? 'delivery-eligible' : undefined}>
                    {estimatedTotal >= deliveryMinimum
                      ? `Qualifies for delivery (₹${deliveryMinimum}+ under 10 km) ✓`
                      : `Add ₹${deliveryMinimum - estimatedTotal} more to qualify for delivery (₹${deliveryMinimum}+ under 10 km).`}
                  </p>
                </div>
                <div className="cart-summary-actions">
                  <button type="button" className="website-button website-button-outline" onClick={() => setCart({})}>
                    <Trash2 size={16} aria-hidden="true" /> Clear
                  </button>
                  <button type="button" className="website-button website-button-primary" onClick={openCheckout}>
                    Checkout ({totalCount}) <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </aside>
            )}

            {checkoutOpen && (
              <div className="checkout-backdrop" role="dialog" aria-modal="true" aria-labelledby="checkout-title"
                onClick={(event) => { if (event.target === event.currentTarget) setCheckoutOpen(false) }}>
                <div className="checkout-modal">
                  <div className="checkout-header">
                    <div>
                      <h3 id="checkout-title">Checkout &amp; Send on WhatsApp</h3>
                      <p className="checkout-date">
                        <Calendar size={14} aria-hidden="true" />
                        <span>Date: {orderDate}</span>
                      </p>
                    </div>
                    <button type="button" className="checkout-close" aria-label="Close checkout" onClick={() => setCheckoutOpen(false)}>
                      <X size={20} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="checkout-items">
                    {cartItems.map((item) => (
                      <div className="checkout-item-row" key={item.id}>
                        <div>
                          <strong>{item.name}</strong>
                          <small>{categoryLabels[item.category]} · {item.priceLabel}/{item.unit}</small>
                        </div>
                        <div className="checkout-item-controls">
                          <div className="qty-stepper" aria-label={`Quantity for ${item.name}`}>
                            <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQty(item.id, -1)}>
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <span className="qty-value">{item.qty}</span>
                            <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => updateQty(item.id, 1)}>
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                          <span className="checkout-line-total">₹{item.price * item.qty}</span>
                        </div>
                      </div>
                    ))}
                    <div className="checkout-total-row">
                      <span>Estimated Total</span>
                      <strong>₹{estimatedTotal}</strong>
                    </div>
                  </div>

                  <form className="checkout-form" onSubmit={submitCheckoutWhatsApp}>
                    <label>
                      Your Name *
                      <input
                        type="text"
                        required
                        maxLength={100}
                        placeholder="Enter your name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </label>
                    <label>
                      Phone Number *
                      <input
                        type="tel"
                        required
                        maxLength={25}
                        placeholder="e.g. 98765 43210"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                      />
                    </label>
                    <label>
                      Preferred Shop
                      <select value={selectedShop} onChange={(e) => setSelectedShop(e.target.value)}>
                        {shops.map((shop) => <option key={shop.id} value={shop.name}>{shop.name}</option>)}
                      </select>
                    </label>
                    <label>
                      Handoff
                      <select value={handoff} onChange={(e) => setHandoff(e.target.value)}>
                        <option value="Pickup">Pickup (rider collects from me)</option>
                        <option value="Drop-off">Drop-off (I will visit shop)</option>
                      </select>
                    </label>
                    <div className="checkout-location-box">
                      <div className="checkout-location-header">
                        <span>Location {handoff === 'Pickup' ? '(Required for pickup)' : '(Optional)'}</span>
                        <button type="button" className="location-btn" onClick={detectLocation} disabled={locationStatus === 'loading'}>
                          {locationStatus === 'loading' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <LocateFixed size={14} aria-hidden="true" />}
                          {locationStatus === 'loading' ? 'Detecting…' : locationStatus === 'ready' ? 'Refresh Pin' : 'Detect Location'}
                        </button>
                      </div>
                      {locationStatus === 'ready' && locationCoords && (
                        <p className="location-ok">
                          <CheckCircle2 size={15} aria-hidden="true" />
                          <span>GPS pin attached ({locationCoords.lat}, {locationCoords.lng})</span>
                        </p>
                      )}
                      {locationStatus === 'error' && (
                        <p className="location-warn">Could not auto-detect GPS. Please enter your address/landmark below.</p>
                      )}
                      <input
                        type="text"
                        maxLength={200}
                        placeholder={handoff === 'Pickup' ? 'House no., street, or landmark (required if no GPS)' : 'House no., street, or landmark (optional)'}
                        value={addressNote}
                        onChange={(e) => setAddressNote(e.target.value)}
                      />
                    </div>
                    {checkoutError && <p role="alert" className="checkout-error">{checkoutError}</p>}
                    {whatsappFallbackUrl && (
                      <p className="location-warn">
                        Popup blocked by browser. <a href={whatsappFallbackUrl} target="_blank" rel="noopener noreferrer">Tap here to open WhatsApp</a>.
                      </p>
                    )}
                    <div className="checkout-actions">
                      {OrderRequest && (
                        <button type="button" className="website-button website-button-outline" onClick={sendCartToRequestForm}>
                          Use in Request Form
                        </button>
                      )}
                      <button type="submit" className="website-button website-button-primary">
                        <MessageCircle size={18} aria-hidden="true" /> Send Order on WhatsApp
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        </section>

        <section id="why-choose-us" className="website-wrap website-section" aria-labelledby="care-title">
          <h2 id="care-title">Why choose us?</h2>
          <ul className="website-care-list">
            <li>Professional laundry equipment</li>
            <li>Hygienic cleaning at affordable prices</li>
            <li>Trained and experienced staff</li>
            <li>Specialist stain removal</li>
          </ul>
        </section>

        <section id="how-it-works" className="website-wrap website-section" aria-labelledby="process-title">
          <h2 id="process-title">How it works</h2>
          <ol className="website-steps">
            {steps.map(([title, description]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="locations" className="website-section website-locations" aria-labelledby="locations-title">
          <div className="website-wrap">
            <h2 id="locations-title">Find your Laundry Station</h2>
            <div className="website-branch-grid">
              {shops.map((shop) => <Branch key={shop.id} shop={shop} />)}
            </div>
          </div>
        </section>

        <section id="contact" className="website-wrap website-section website-questions" aria-labelledby="contact-title">
          <h2 id="contact-title">Questions?</h2>
          <div>
            <details>
              <summary>Where are Laundry Station shops located in Dehradun?</summary>
              <p>Visit either <a href="#locations">Laundry Station shop</a> in Dehradun: Mussoorie Road (near DIT University, Salan Gaon, Bhagwant Pur) or Canal Road (Kishanpur).</p>
            </details>
            <details>
              <summary>What are the laundry by kg and dry cleaning prices?</summary>
              <p>Wash &amp; Fold is ₹60/kg, Wash &amp; Steam Iron is ₹80/kg, Woolen Wash is ₹100/kg, and Express Wash is ₹150/kg. Monthly packages start at ₹700 for 10 kg. See the full <a href="#services">rate card</a> above; the shop confirms final pricing for variable/quoted items.</p>
            </details>
            <details>
              <summary>Do you offer pickup and delivery in Dehradun?</summary>
              <p>{deliveryDetails} Select your items above and tap Checkout to send your order and location pin directly on WhatsApp, or <a href={businessWhatsApp.url}>message us on WhatsApp</a>.</p>
            </details>
            <details>
              <summary>Do you offer monthly laundry billing for PGs, hostels, and hotels?</summary>
              <p>Yes—PGs, hostels, and hotels can drop off or schedule regular pickups every 2–3 days with consolidated monthly statements.</p>
            </details>
            {pickupDetails && <details><summary>How does pickup work?</summary><p>{pickupDetails}</p></details>}
          </div>
        </section>
        {OrderRequest && (
          <Suspense fallback={null}><OrderRequest siteKey={sampleMode ? undefined : turnstileKey} prefillNotes={requestNotes} /></Suspense>
        )}
      </main>

      <footer className="website-footer">
        <div className="website-wrap website-footer-inner">
          <Brand />
          <nav aria-label="Footer navigation">
            <a href="#services">Services</a>
            <a href="#locations">Locations</a>
            <a href="#contact">Questions</a>
            <a href={businessWhatsApp.url}>WhatsApp {businessWhatsApp.phone}</a>
            {OrderRequest && <a href="#request">{sampleMode ? 'Sample request' : 'Request an order'}</a>}
            <a href="/dashboard">Staff portal</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
