import { useRef, useState } from 'react'
import { liveMode } from './backendMode'
import { createWriteTracker, normalizeWrite } from './writeOperations'

const operations = createWriteTracker()

export async function dataApi(path, payload) {
  if (liveMode && path !== 'createRequest') {
    const { sharedApi } = await import('./supabaseClient')
    return sharedApi(path, payload)
  }
  const response = await fetch(liveMode ? '/api/order-request' : `/api/demo/${path}`, payload === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(liveMode ? 'Online requests are temporarily unavailable.' : 'The sample server is unavailable. Run npm run dev and try again.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

export function useDataWrite() {
  const writing = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function write(action, payload, onSuccess) {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setError('')
    try {
      const { captchaToken, ...fields } = payload
      const operation = normalizeWrite(action, fields)
      const pending = await operations.claim(action, operation)
      const result = await dataApi(action, { ...operation, captchaToken, operationId: pending.id })
      operations.acknowledge(pending)
      onSuccess(result)
    } catch (failure) {
      setError(failure.message)
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  return { write, busy, error }
}
