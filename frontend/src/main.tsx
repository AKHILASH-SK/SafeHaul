import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { warmServer } from './lib/api'
import './index.css'

// Free hosting sleeps when idle: start waking the API while the visitor reads the home page.
warmServer()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
