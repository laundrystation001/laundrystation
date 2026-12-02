import { lazy, Suspense } from 'react'
import { Armchair, ArrowDown, ArrowRight, ArrowUpRight, Footprints, MapPin, MessageCircle, PackagePlus, Shirt, Truck, WashingMachine, Zap } from 'lucide-react'
import '@fontsource-variable/manrope'
import { sampleMode, turnstileKey } from './backendMode'
import { branchDetails, businessWhatsApp, deliveryDetails, pickupDetails, rates } from './businessDetails'
import { serviceCatalog } from './services'
import { shops } from './shops'
import './website.css'

const OrderRequest = ((import.meta.env.DEV && sampleMode) ||
  (import.meta.env.VITE_TURNSTILE_SITE_KEY && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY))
  ? lazy(() => import('./OrderRequest')) : null

const serviceIcons = {
  laundry: WashingMachine,
  'dry-cleaning': Shirt,
  ironing: SteamIron,
  footwear: Footprints,
  furnishings: Armchair,
  express: Zap,
}
const extras = serviceCatalog.find(({ id }) => id === 'extras')
const serviceCards = serviceCatalog.filter(({ id }) => id !== 'extras')

const steps = [
  ['Drop off', 'Bring your garments to either Laundry Station shop.'],
  ['Confirm your order', 'Choose a service and agree on the price and due date with the team.'],
  ['Collect', 'Return to the shop when your order is ready.'],
]

function SteamIron(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
      strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 18h18l-2-8a2 2 0 0 0-2-1.5H8M3 18l1-2a9 9 0 0 1 8-5h7M9 5h7" />
    </svg>
  )
}

function Brand() {
  return (
    <a className="website-brand" href="/" aria-label="Laundry Station home">
      <img className="brand-mark" src="/laundry-logo.webp" alt="" width="101" height="144" />
      <span>Laundry <strong>Station</strong></span>
    </a>
  )
}

function Branch({ shop }) {
  const details = branchDetails[shop.id] ?? {}
  const hasLinks = details.phone || details.whatsApp || details.directions || details.reviews

  return (
    <article className="website-branch">
      <span className="service-icon"><MapPin size={22} aria-hidden="true" /></span>
      <div>
        <h3>{shop.name}</h3>
        <address>{shop.address}</address>
        {details.hours && <p>{details.hours}</p>}
        {hasLinks && <div className="branch-links">
          {details.phone && <a href={`tel:${details.phone}`}>Call {shop.name}</a>}
          {details.whatsApp && <a href={`https://wa.me/${details.whatsApp}`}>WhatsApp</a>}
          {details.directions && <a href={details.directions}>Directions</a>}
          {details.reviews && <a href={details.reviews}>Reviews</a>}
        </div>}
      </div>
    </article>
  )
}

export default function Website() {
  const liveRequests = OrderRequest && !sampleMode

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
            <h2 id="services-title">Our services</h2>
            <div className="website-service-grid">
              {serviceCards.map(({ id, name, description }) => {
                const Icon = serviceIcons[id]
                return (
                  <article className="website-service-card" key={id}>
                    {Icon && <span className="service-icon"><Icon width={23} height={23} aria-hidden="true" /></span>}
                    <h3>{name}</h3>
                    <p>{description}</p>
                  </article>
                )
              })}
            </div>
            <div className="website-service-extra">
              <span className="service-icon"><PackagePlus size={22} aria-hidden="true" /></span>
              <div>
                <h3>{extras.name}</h3>
                <p>{extras.description}</p>
              </div>
            </div>
            {rates.length > 0 && <dl className="rate-list">
              {rates.map(({ service, price, unit }) => (
                <div key={`${service}-${unit}`}><dt>{service}</dt><dd>{price}{unit && ` / ${unit}`}</dd></div>
              ))}
            </dl>}
          </div>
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
              <summary>Where can I drop off my garments?</summary>
              <p>Visit either <a href="#locations">Laundry Station shop</a> in Dehradun.</p>
            </details>
            <details>
              <summary>When will I know the price and due date?</summary>
              <p>The shop confirms these details based on the service and garments.</p>
            </details>
            <details>
              <summary>Do you deliver?</summary>
              <p>{deliveryDetails} <a href={businessWhatsApp.url}>Message us on WhatsApp</a> to confirm service for your address.</p>
            </details>
            {pickupDetails && <details><summary>How does pickup work?</summary><p>{pickupDetails}</p></details>}
          </div>
        </section>
        {OrderRequest && (
          <Suspense fallback={null}><OrderRequest siteKey={sampleMode ? undefined : turnstileKey} /></Suspense>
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
          </nav>
        </div>
      </footer>
    </div>
  )
}
