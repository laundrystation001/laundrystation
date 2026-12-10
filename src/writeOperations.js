const prefix = 'laundry.pending-write.'

function decimal(value) {
  if (typeof value !== 'string' || !/^\d*(?:\.\d+)?$/.test(value) || !value) return value
  const [whole, fractional = ''] = value.split('.')
  const integer = whole.replace(/^0+(?=\d)/, '') || '0'
  const fraction = fractional.replace(/0+$/, '')
  return fraction ? `${integer}.${fraction}` : integer
}

export function normalizeWrite(action, payload) {
  if (action === 'recordPayment' || action === 'recordExpense') {
    return { ...payload, amount: decimal(payload.amount), method: payload.method.trim() }
  }
  if (action === 'createOrder' || action === 'editOrder') {
    return {
      ...payload,
      ...(action === 'createOrder' ? { advance: decimal(payload.advance || '0') } : {}),
      lines: payload.lines.map(({ id, quantity, price, ...line }) => ({
        ...line, quantity: decimal(quantity), price: decimal(price),
      })),
    }
  }
  return payload
}

function browserStorage() {
  try {
    return globalThis.sessionStorage
  } catch {
    return undefined
  }
}

// Only operation IDs and payload digests live in session storage. Staff fields
// stay in form memory. The backup map covers browsers with storage disabled.
export function createWriteTracker(getStorage = browserStorage) {
  const memory = new Map()

  return {
    async claim(action, payload) {
      const serialized = JSON.stringify([action, payload], (_, value) => {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)))
        }
        return value
      })
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))
      const key = prefix + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
      const storage = getStorage()
      try {
        const existing = storage?.getItem(key)
        if (existing) {
          memory.set(key, existing)
          return { key, id: existing }
        }
      } catch {
        // Continue with the in-memory key when storage is unavailable.
      }
      const id = memory.get(key) ?? crypto.randomUUID()
      memory.set(key, id)
      try {
        storage?.setItem(key, id)
      } catch {
        // The retry remains available while this page stays open.
      }
      return { key, id }
    },

    acknowledge({ key }) {
      memory.delete(key)
      try {
        getStorage()?.removeItem(key)
      } catch {
        // Storage can be disabled after a write has started.
      }
    },
  }
}
