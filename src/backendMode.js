export const backendUrl = import.meta.env.VITE_SUPABASE_URL
export const backendKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const liveMode = Boolean(backendUrl && backendKey)
export const sampleMode = import.meta.env.DEV && !backendUrl && !backendKey
export const turnstileKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
