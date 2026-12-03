import { useEffect, useState } from 'react'
import { useDataWrite } from './dataClient'
import { services } from './services'
import { shops } from './shops'
import Turnstile from './Turnstile'

export default function OrderRequest({ siteKey, prefillNotes = '' }) {
  const [handoff, setHandoff] = useState('Drop-off')
  const [notes, setNotes] = useState(prefillNotes)
  const [submitted, setSubmitted] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [challenge, setChallenge] = useState(0)
  const { write, busy, error } = useDataWrite()

  useEffect(() => {
    if (prefillNotes) setNotes(prefillNotes)
  }, [prefillNotes])

  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    write('createRequest', { ...Object.fromEntries(new FormData(form)), captchaToken }, () => {
      form.reset()
      setHandoff('Drop-off')
      setNotes('')
      setSubmitted(true)
    }).then(() => {
      if (siteKey) {
        setCaptchaToken('')
        setChallenge((current) => current + 1)
      }
    })
  }

  return (
    <section className="wrap section" id="request" aria-labelledby="request-title">
      <h2 id="request-title">{siteKey ? 'Request an order' : 'Sample order request'}</h2>
      <p>{!siteKey && 'Use fictional details. '}The shop uses these details to respond. It will confirm the price, pickup and order with you.</p>
      <form className="card order-form" onSubmit={submit} onChange={() => setSubmitted(false)}>
        <fieldset disabled={busy} className="entry-fields form-grid">
          <label>Name <input name="customer" required maxLength={100} /></label>
          <label>Phone <input name="phone" type="tel" required maxLength={25} placeholder="00000 00001" /></label>
          <label>Preferred shop
            <select name="shop" required defaultValue="">
              <option value="" disabled>Choose a shop</option>
              {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
            </select>
          </label>
          <label>Service
            <select name="service" required defaultValue="">
              <option value="" disabled>Choose a service</option>
              {services.map((service) => <option key={service}>{service}</option>)}
            </select>
          </label>
          <label>Handoff
            <select name="handoff" value={handoff} onChange={(event) => setHandoff(event.target.value)}>
              <option>Drop-off</option><option>Pickup</option>
            </select>
          </label>
          {handoff === 'Pickup' && <label>Pickup address or area <input name="area" required maxLength={200} /></label>}
          {handoff === 'Pickup' && <label>Preferred pickup time (optional) <input name="time" maxLength={100} /></label>}
          <label className="full-width">Notes (optional) <textarea name="notes" maxLength={500} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          <div className="form-trap" aria-hidden="true"><label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        </fieldset>
        {siteKey && <Turnstile key={challenge} siteKey={siteKey} onToken={setCaptchaToken} />}
        <button type="submit" className="button" disabled={busy || (siteKey && !captchaToken)}>
          {busy ? 'Sending…' : siteKey ? 'Send request' : 'Send sample request'}
        </button>
        {error && <p role="alert" className="order-error">{error}</p>}
        {submitted && <p role="status">{siteKey ? 'Request' : 'Sample request'} received and awaiting shop confirmation.</p>}
      </form>
    </section>
  )
}
