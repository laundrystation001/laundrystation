import { createClient } from '@supabase/supabase-js'
import { backendKey, backendUrl } from './backendMode'

let rememberLogin = false
const storage = {
  getItem(key) {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key)
  },
  setItem(key, value) {
    const remembered = rememberLogin || localStorage.getItem(key) !== null
    const primary = remembered ? localStorage : sessionStorage
    const other = remembered ? sessionStorage : localStorage
    primary.setItem(key, value)
    other.removeItem(key)
  },
  removeItem(key) {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

const client = createClient(backendUrl, backendKey, { auth: { storage, detectSessionInUrl: false } })

async function rpc(name, args) {
  const { data, error } = await client.rpc(name, args)
  if (error?.code === '42501') {
    throw Object.assign(new Error('This staff account does not have access to that operation.'), { denied: true })
  }
  if (error?.code === 'P0001' || error?.code === '22023') throw new Error(error.message)
  if (error?.code?.startsWith('22') || error?.code?.startsWith('23')) {
    throw new Error('Check the required fields and amounts and try again.')
  }
  if (error?.message === 'Unknown operation.') {
    throw new Error('This database needs the order-deletion migration. Apply supabase/migrations/202612150001_delete_orders.sql in Supabase SQL Editor.')
  }
  if (error) throw new Error('The shared database could not complete the operation. Try again.')
  return data
}

export async function sharedApi(path, input) {
  if (path === 'session') {
    const { data, error } = await client.auth.getSession()
    if (error) {
      await client.auth.signOut({ scope: 'local' })
      return {}
    }
    if (!data.session) return {}
    try {
      return await rpc('laundry_session')
    } catch (failure) {
      if (!failure.denied) throw failure
      await client.auth.signOut({ scope: 'local' })
      return {}
    }
  }
  if (path === 'login') {
    rememberLogin = input.remember
    const { error } = await client.auth.signInWithPassword({ email: input.email, password: input.password })
    if (error) {
      if (error.message?.toLowerCase().includes('invalid login credentials')) {
        throw new Error('Sign-in failed. Check your email and password.')
      }
      if (error.message?.toLowerCase().includes('fetch')) {
        throw new Error('Could not reach the sign-in service. Check your internet connection and try again.')
      }
      throw new Error(error.message || 'Sign-in failed. Try again.')
    }
    try {
      return await rpc('laundry_session')
    } catch (failure) {
      await client.auth.signOut({ scope: 'local' })
      throw failure
    }
  }
  if (path === 'logout') {
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) throw new Error('Could not sign out. Try again.')
    return {}
  }
  if (path === 'snapshot') return rpc('laundry_snapshot')

  const { operationId, ...payload } = input
  return rpc('laundry_write', { action: path, operation_id: operationId, payload })
}
