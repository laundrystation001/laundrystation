import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { sampleMode } from './backendMode'
import Website from './Website'
import './styles.css'

const Dashboard = ((import.meta.env.DEV && sampleMode) ||
  (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)) ? lazy(() => import('./Dashboard')) : null
const path = window.location.pathname.replace(/\/+$/, '') || '/'

function App() {
  if (path === '/') return <Website />

  if (path === '/dashboard' && Dashboard) {
    return (
      <Suspense fallback={<p className="wrap section" role="status">Loading dashboard…</p>}>
        <Dashboard />
      </Suspense>
    )
  }

  return (
    <main className="wrap section">
      <h1>Page unavailable</h1>
      <a href="/">Return to Laundry Station</a>
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
