import { shops } from './shops'

const services = [
  'Laundry by kg',
  'Dry cleaning',
  'Steam ironing',
  'Shoe laundry',
  'Upholstery and home furnishings',
  'Express laundry',
  'Add-ons and monthly packages',
]

export default function Website() {
  return (
    <>
      <header className="site-header wrap">
        <a href="/" className="wordmark">Laundry Station</a>
        <nav aria-label="Main navigation">
          <a href="#services">Services</a>
          <a href="#locations">Locations</a>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div className="wrap hero-content">
            <h1>Laundry and garment care in Dehradun</h1>
            <p>Visit Laundry Station on Mussoorie Road or Canal Road.</p>
            <a className="button" href="#locations">Find a shop</a>
          </div>
        </section>
        <section id="services" className="wrap section" aria-labelledby="services-title">
          <h2 id="services-title">Services</h2>
          <ul className="services">
            {services.map((service) => <li key={service}>{service}</li>)}
          </ul>
        </section>
        <section id="locations" className="wrap section" aria-labelledby="locations-title">
          <h2 id="locations-title">Our shops</h2>
          <div className="shop-grid">
            {shops.map((shop) => (
              <article className="card" key={shop.id}>
                <h3>{shop.name}</h3>
                <address>{shop.address}</address>
              </article>
            ))}
          </div>
        </section>
      </main>
    </>
  )
}
