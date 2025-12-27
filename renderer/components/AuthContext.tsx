import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { useRouter } from 'next/router'
import { getToken, logout } from '../lib/api'
import { User } from '../lib/types'

import { Connector } from '../lib/erp-types'

type AuthContextType = {
  user: User | null
  loading: boolean
  refreshUser: () => Promise<void>
  config: any
  connector: Connector | null
  isConfigComplete: boolean
  refreshConfig: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || ''

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, '')
  const p = path.startsWith('/') ? path : `/${path}`
  return `${b}${p}`
}

async function fetchUser(): Promise<User | null> {
  const token = getToken()
  if (!token) {
    return null
  }

  if (!BASE_URL) {
    console.warn('NEXT_PUBLIC_BASE_URL non défini')
    return null
  }

  try {
    const meUrl = joinUrl(BASE_URL, '/customer-auth/me')
    const res = await fetch(meUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    })

    if (res.status === 401 || res.status === 403) {
      // Unauthorized - clear token and redirect
      logout()
      throw new Error('UNAUTHORIZED or FORBIDDEN')
    }

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '')
      let message = `Erreur lors de la récupération du profil (${res.status})`
      if (bodyText) {
        try {
          const err = JSON.parse(bodyText)
          message = err?.message || message
        } catch {
          message = bodyText || message
        }
      }
      throw new Error(message)
    }

    const user = await res.json()
    return user as User
  } catch (error: any) {
    if (error.message === 'UNAUTHORIZED') {
      throw error
    }
    console.error('Erreur lors de la récupération du profil:', error)
    return null
  }
}

type AuthProviderProps = {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null)
  const [config, setConfig] = useState<any>(null)
  const [connector, setConnector] = useState<Connector | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  const refreshConfig = async () => {
    try {
      const cfg = await (window as any).ipc.invoke('get-config')
      setConfig(cfg)

      if (cfg && cfg.connectorId) {
        try {
          const res = await (window as any).ipc.invoke('get-connector', cfg.connectorId)
          if (res && res.ok) {
            setConnector(res.data)
          } else {
            setConnector(null)
          }
        } catch (e) {
          console.error('Failed to load connector', e)
          setConnector(null)
        }
      } else {
        setConnector(null)
      }
    } catch (e) {
      console.error('Failed to load config', e)
    }
  }

  const refreshUser = async (skipLoading = false) => {
    const token = getToken()
    if (!token) {
      setUser(null)
      if (!skipLoading) setLoading(false)
      // Redirect to login if no token
      router.push('/login')
      return
    }

    try {
      if (!skipLoading) setLoading(true)
      const userData = await fetchUser()
      setUser(userData)
      
      // Update localStorage with new user data
      if (userData) {
        try {
          localStorage.setItem('auth_user', JSON.stringify(userData))
        } catch (e) {
          console.warn('Échec de sauvegarde user dans localStorage', e)
        }
      }
    } catch (error: any) {
      if (error.message === 'UNAUTHORIZED') {
        // Clear token and redirect to login on 401
        logout()
        setUser(null)
        router.push('/login')
      } else {
        setUser(null)
      }
    } finally {
      if (!skipLoading) setLoading(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      await Promise.all([
        refreshUser(true),
        refreshConfig()
      ])
      setLoading(false)
    }
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Re-verify user (and licence) on every page navigation
  useEffect(() => {
    const handleRouteChange = (url: string) => {
      // Don't check on login page
      if (url === '/login') return
      refreshUser(true)
    }

    router.events.on('routeChangeComplete', handleRouteChange)
    return () => {
      router.events.off('routeChangeComplete', handleRouteChange)
    }
  }, [router])

  const isConfigComplete = !!(
    config?.connectorId && 
    config?.apiKey && 
    config?.pointOfSale && 
    config?.establishment &&
    (
      connector 
        ? Object.entries(connector.connectionFields).every(([key, field]) => {
            if (!field.required) return true
            const val = config.connection?.[key]
            return val !== undefined && val !== null && String(val).trim() !== ''
          })
        : (
          (config?.connection && Object.values(config.connection).some((v: any) => !!v && String(v).trim() !== '')) || 
          (config?.host && config?.db)
        )
    )
  )

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      refreshUser, 
      config, 
      connector,
      isConfigComplete, 
      refreshConfig 
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

