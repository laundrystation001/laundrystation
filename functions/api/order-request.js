import { normalizePhone } from '../../src/orderValues.js'
import { services } from '../../src/services.js'
import { shops } from '../../src/shops.js'

const validationUrl = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const shopIds = new Set(shops.map((shop) => shop.id))
const encoder = new TextEncoder()

function json(body, status) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function safeJson(request) {
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Missing form data.')
  let size = 0
  let text = ''
  const decoder = new TextDecoder()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return JSON.parse(text + decoder.decode())
    size += value.byteLength
    if (size > 8192) {
      await reader.cancel()
      throw new Error('Form data is too large.')
    }
    text += decoder.decode(value, { stream: true })
  }
}

async function addressHash(secret, address) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(address))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function onRequestPost({ request, env }) {
  const site = new URL(request.url)
  if (request.headers.get('Origin') !== site.origin || request.headers.get('Content-Type') !== 'application/json') {
    return json({ error: 'Open the form from the Laundry Station website.' }, 403)
  }
  const { TURNSTILE_SECRET_KEY, SUPABASE_URL, SUPABASE_SECRET_KEY } = env
  const address = request.headers.get('CF-Connecting-IP')
  if (!TURNSTILE_SECRET_KEY || !SUPABASE_URL || !SUPABASE_SECRET_KEY || !address) {
    return json({ error: 'Online requests are temporarily unavailable.' }, 503)
  }

  let input
  try {
    input = await safeJson(request)
  } catch {
    return json({ error: 'Check the form and try again.' }, 400)
  }
  if (!input || typeof input !== 'object' || Array.isArray(input) || input.website) {
    return json({ error: 'Unable to accept the request.' }, 400)
  }

  const customer = typeof input.customer === 'string' ? input.customer.trim() : ''
  const phone = normalizePhone(input.phone)
  const { shop, service, handoff, operationId, captchaToken } = input
  const area = handoff === 'Pickup' ? input.area ?? '' : ''
  const time = handoff === 'Pickup' ? input.time ?? '' : ''
  const notes = input.notes ?? ''
  const validOperation = typeof operationId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(operationId)
  if (!customer || customer.length > 100 || typeof input.phone !== 'string' || input.phone.length > 25
    || !/^[6-9]\d{9}$/.test(phone) || !shopIds.has(shop) || !services.includes(service)
    || !['Drop-off', 'Pickup'].includes(handoff) || typeof area !== 'string' || area.length > 200
    || (handoff === 'Pickup' && !area.trim()) || typeof time !== 'string' || time.length > 100
    || typeof notes !== 'string' || notes.length > 500 || !validOperation) {
    return json({ error: 'Check your name, Indian mobile number, shop, service and pickup details.' }, 400)
  }
  if (typeof captchaToken !== 'string' || !captchaToken || captchaToken.length > 2048) {
    return json({ error: 'Complete the security check and try again.' }, 400)
  }

  try {
    const verification = await fetch(validationUrl, {
      method: 'POST',
      body: new URLSearchParams({ secret: TURNSTILE_SECRET_KEY, response: captchaToken, remoteip: address }),
    })
    const challenge = await verification.json()
    if (!verification.ok || !challenge.success || challenge.hostname !== site.hostname || challenge.action !== 'order_request') {
      return json({ error: 'Complete the security check again.' }, 400)
    }

    const digest = await addressHash(TURNSTILE_SECRET_KEY, address)
    const response = await fetch(new URL('/rest/v1/rpc/laundry_submit_request', SUPABASE_URL), {
      method: 'POST',
      headers: { apikey: SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operation_id: operationId,
        address_hash: digest,
        payload: { customer, phone, shop, service, handoff, area: area.trim(), time: time.trim(), notes: notes.trim() },
      }),
    })
    if (response.ok) return json({ received: true }, 200)
    const result = await response.json()
    if (result.code === 'PGR01') return json({ error: 'Too many requests. Try again in 15 minutes.' }, 429)
  } catch {
    return json({ error: 'Could not submit your request. Please try again.' }, 503)
  }
  return json({ error: 'Could not submit your request. Please try again.' }, 503)
}
