import { randomBytes } from 'node:crypto'
import { createSampleStore, requireValue } from './sampleStore.js'

const staff = ['Demo Owner', 'Demo Counter Staff']
const sessionLifetime = 8 * 60 * 60 * 1000
const requestWindow = 15 * 60 * 1000
const writes = new Set([
  '/createOrder', '/editOrder', '/changeStatus', '/deleteOrder', '/recordPayment', '/recordExpense',
  '/createMonthlyAccount', '/addMonthlyEntry', '/editMonthlyEntry', '/deleteMonthlyEntry',
  '/recordMonthlyPayment', '/setMonthlyAccountActive',
  '/createPackageMember', '/addPackageUsage', '/deletePackageUsage',
  '/renewPackageMember', '/deletePackageMember',
])

async function readBody(request) {
  requireValue(request.headers['content-type'] === 'application/json', 'Expected JSON.')
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 64 * 1024) {
      requireValue(false, 'The submitted form is too large.')
    }
    chunks.push(chunk)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    requireValue(false, 'Invalid JSON.')
  }
  requireValue(body && typeof body === 'object' && !Array.isArray(body), 'Invalid form data.')
  return body
}

function respond(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

function sessionCookie(id, seconds) {
  return `laundry_demo=${id}; Path=/api/demo; Max-Age=${seconds}; HttpOnly; SameSite=Strict`
}

export function createDemoApi() {
  const store = createSampleStore()
  const sessions = new Map()
  const requestLimits = new Map()

  return async (request, response) => {
    const route = request.url.split('?')[0]
    const host = request.headers.host ?? ''
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
      return respond(response, 403, { error: 'Open the sample workflow on localhost.' })
    }
    const token = request.headers.cookie?.match(/(?:^|;\s*)laundry_demo=([a-f0-9]{64})(?:;|$)/)?.[1]
    const now = Date.now()
    for (const [id, session] of sessions) if (session.expires <= now) sessions.delete(id)
    const actor = sessions.get(token)?.actor

    try {
      if (request.method === 'GET' && route === '/session') {
        return respond(response, 200, { actor, staff, canManageOrders: actor === staff[0] })
      }
      if (request.method === 'GET' && route === '/snapshot') {
        return actor
          ? respond(response, 200, store.snapshot())
          : respond(response, 401, { error: 'Choose a demo staff profile.' })
      }
      if (request.method !== 'POST') return respond(response, 404, { error: 'Page unavailable.' })
      if (request.headers.origin !== `http://${host}`) {
        return respond(response, 403, { error: 'Open the sample workflow on localhost.' })
      }

      if (route === '/login') {
        const input = await readBody(request)
        requireValue(staff.includes(input.actor), 'Choose a demo staff profile.')
        sessions.delete(token)
        const id = randomBytes(32).toString('hex')
        sessions.set(id, { actor: input.actor, expires: now + sessionLifetime })
        response.setHeader('Set-Cookie', sessionCookie(id, sessionLifetime / 1000))
        return respond(response, 200, { actor: input.actor, canManageOrders: input.actor === staff[0] })
      }
      if (route === '/logout') {
        sessions.delete(token)
        response.setHeader('Set-Cookie', sessionCookie('', 0))
        return respond(response, 200, {})
      }
      if (route === '/createRequest') {
        for (const [key, limit] of requestLimits) if (limit.expires <= now) requestLimits.delete(key)
        const address = request.socket.remoteAddress
        const limit = requestLimits.get(address) ?? { count: 0, expires: now + requestWindow }
        if (limit.count >= 8) return respond(response, 429, { error: 'Too many sample requests. Try again shortly.' })
        limit.count++
        requestLimits.set(address, limit)
        return respond(response, 200, store.run('createRequest', await readBody(request), 'Website'))
      }
      if (!writes.has(route)) return respond(response, 404, { error: 'Page unavailable.' })
      if (!actor) return respond(response, 401, { error: 'Choose a demo staff profile.' })
      return respond(response, 200, store.run(route.slice(1), await readBody(request), actor))
    } catch (error) {
      return respond(response, error.status || 500, {
        error: error.status ? error.message : 'The sample server could not complete the operation. Try again.',
      })
    }
  }
}

export function demoApiPlugin() {
  return {
    name: 'laundry-sample-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/demo', createDemoApi())
    },
  }
}
