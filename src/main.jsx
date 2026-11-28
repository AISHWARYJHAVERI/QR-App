import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import axios from 'axios'
import axiosRetry from 'axios-retry'
import './index.css'
import App from './App.jsx'

axios.defaults.baseURL = 'https://qr-app-api.vercel.app'
axios.defaults.timeout = 10000

axiosRetry(axios, {
  retries: 1,
  retryDelay: () => 250,
  retryCondition: (error) => axiosRetry.isNetworkOrIdempotentRequestError(error)
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
