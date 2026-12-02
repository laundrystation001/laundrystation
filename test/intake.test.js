import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { onRequestPost } from '../functions/api/order-request.js'

const origin = 'https://laundry.example'
const env = {
  SUPABASE_URL: 'https://database.example', SUPABASE_SECRET_KEY: 'mock-key', TURNSTILE_SECRET_KEY: 'mock-secret',
}
const payload = {
  customer: 'Fictional request', phone: '+91 60000 00001', shop: 'canal-road', service: 'Laundry by kg',
  handoff: 'Pickup', area: 'Sample area', captchaToken: 'mock-token', operationId: randomUUID(),
}

function submit(body, from = origin) {
  return onRequestPost({
    request: new Request(origin + '/api/order-request', {
      method: 'POST', headers: { Origin: from, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
      body: JSON.stringify(body),
    }),
    env,
  })
}

test('intake validates origin, request fields and challenge before its private database write', async (context) => {
  const upstream = context.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected upstream request')
  })
  assert.equal((await submit(payload, 'https://other.example')).status, 403)
  assert.equal((await submit({ ...payload, area: '' })).status, 400)
  assert.equal((await submit({ ...payload, website: 'bot' })).status, 400)
  assert.equal(upstream.mock.callCount(), 0)

  upstream.mock.mockImplementation(async () => Response.json({ success: true, hostname: 'other.example', action: 'order_request' }))
  assert.equal((await submit(payload)).status, 400)
  assert.equal(upstream.mock.callCount(), 1)

  upstream.mock.mockImplementation(async (url, options) => {
    if (String(url).startsWith('https://challenges.cloudflare.com/')) {
      assert.equal(options.body.get('response'), 'mock-token')
      return Response.json({ success: true, hostname: 'laundry.example', action: 'order_request' })
    }
    assert.equal(String(url), env.SUPABASE_URL + '/rest/v1/rpc/laundry_submit_request')
    assert.equal(options.headers.apikey, env.SUPABASE_SECRET_KEY)
    const input = JSON.parse(options.body)
    assert.equal(input.payload.phone, '6000000001')
    assert.equal(input.operation_id, payload.operationId)
    assert.match(input.address_hash, /^[0-9a-f]{64}$/)
    assert.ok(!JSON.stringify(input).includes('192.0.2.1'))
    return Response.json(true)
  })
  const response = await submit(payload)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { received: true })
  assert.equal(upstream.mock.callCount(), 3)
})
