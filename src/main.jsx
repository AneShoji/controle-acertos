import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { iniciarLogin } from './auth.js'
import './styles.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
}

iniciarLogin()
  .catch((e) => console.error(e))
  .finally(() => createRoot(document.getElementById('root')).render(<App />))
