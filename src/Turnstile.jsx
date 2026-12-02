import { useEffect, useRef, useState } from 'react'

let scriptPromise

function loadTurnstile() {
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = () => resolve(window.turnstile)
      script.onerror = () => reject(new Error('The security check could not load. Refresh and try again.'))
      document.head.append(script)
    })
  }
  return scriptPromise
}

export default function Turnstile({ siteKey, onToken }) {
  const anchor = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let removed = false
    let widget
    let api
    loadTurnstile().then((turnstile) => {
      if (removed) return
      api = turnstile
      widget = api.render(anchor.current, {
        sitekey: siteKey,
        action: 'order_request',
        size: 'flexible',
        'response-field': false,
        callback: onToken,
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      })
    }).catch((failure) => {
      if (!removed) setError(failure.message)
    })
    return () => {
      removed = true
      if (widget !== undefined) api.remove(widget)
    }
  }, [siteKey, onToken])

  return <><div ref={anchor} />{error && <p role="alert" className="order-error">{error}</p>}</>
}
