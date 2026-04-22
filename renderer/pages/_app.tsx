import React from 'react'
import type { AppProps } from 'next/app'
import { ThemeProvider, CssBaseline } from '@mui/material'
import { Toaster } from 'sonner'
import { useRouter } from 'next/router'

import theme from '../lib/theme'
import { ToastProvider } from '../components/ToastContext'
import Layout from '../components/Layout'
import '../styles/globals.css'
import { NetworkProvider } from '../hooks/useNetwork'

function MyApp({ Component, pageProps }: AppProps) {
  const router = useRouter()
  const isAuthPage = router.pathname === '/login'

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <NetworkProvider>
      <ToastProvider>
        {isAuthPage ? (
          <Component {...pageProps} />
        ) : (
          <Layout>
            <Component {...pageProps} />
          </Layout>
        )}
      </ToastProvider>
      </NetworkProvider>
      <Toaster position="top-right" richColors closeButton />
    </ThemeProvider>
  )
}

export default MyApp
