import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { setupUpdates } from './lib/pwa.ts'
import { ProgressDemo } from './dev/ProgressDemo.tsx'

setupUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      fallback={(retry, error) => (
        <div className="crash" role="alert">
          <h1>Something went wrong</h1>
          <p className="muted">Your library is safe on this device.</p>
          <p className="muted small">{error.message}</p>
          <div className="row-start">
            <button className="btn" onClick={retry}>Try again</button>
            <button className="btn primary" onClick={() => window.location.reload()}>Reload Cue</button>
          </div>
        </div>
      )}
    >
      {import.meta.env.DEV && window.location.hash === '#ai-progress-demo' ? <ProgressDemo /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
