import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { API } from '../services/api'

type AuthContextValue = {
  token: string | null
  loading: boolean
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>
  signup: (name: string, email: string, password: string, rememberMe?: boolean) => Promise<void>
  setSessionToken: (token: string, rememberMe?: boolean) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function isTokenValid(token: string | null): boolean {
  if (!token || token === 'undefined' || token === 'null') return false
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return false
    const base64Url = parts[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    const payload = JSON.parse(jsonPayload)
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      return false
    }
    return true
  } catch {
    return false
  }
}

function getStoredToken(): string | null {
  const token = sessionStorage.getItem('access_token') ?? sessionStorage.getItem('token') ??
    localStorage.getItem('access_token') ?? localStorage.getItem('token')
  if (!isTokenValid(token)) {
    sessionStorage.removeItem('access_token')
    sessionStorage.removeItem('token')
    localStorage.removeItem('access_token')
    localStorage.removeItem('token')
    return null
  }
  return token
}

function persistSessionToken(token: string, rememberMe = true) {
  const storage = rememberMe ? localStorage : sessionStorage
  const otherStorage = rememberMe ? sessionStorage : localStorage
  otherStorage.removeItem('access_token')
  otherStorage.removeItem('token')
  storage.setItem('access_token', token)
  storage.setItem('token', token)
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setToken(getStoredToken())
    setLoading(false)

    const handleAuthLogout = () => {
      sessionStorage.removeItem('access_token')
      sessionStorage.removeItem('token')
      localStorage.removeItem('access_token')
      localStorage.removeItem('token')
      setToken(null)
    }

    window.addEventListener('auth:logout', handleAuthLogout)
    return () => window.removeEventListener('auth:logout', handleAuthLogout)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      loading,
      setSessionToken(newToken: string, rememberMe = true) {
        persistSessionToken(newToken, rememberMe)
        setToken(newToken)
      },
      async signup(name, email, password, rememberMe = true) {
        const res = await API.post('/auth/signup', { name, email, password })

        if (res.data?.access_token) {
          persistSessionToken(res.data.access_token, rememberMe)
          setToken(res.data.access_token)
        } else {
          throw new Error('The server did not return a session token.')
        }
      },
      async login(email, password, rememberMe = true) {
        const res = await API.post('/auth/login', { email, password })

        if (res.data?.access_token) {
          persistSessionToken(res.data.access_token, rememberMe)
          setToken(res.data.access_token)
        } else {
          throw new Error('The server did not return a session token.')
        }
      },
      logout() {
        sessionStorage.removeItem('access_token')
        sessionStorage.removeItem('token')
        localStorage.removeItem('access_token')
        localStorage.removeItem('token')
        setToken(null)
      },
    }),
    [token, loading]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
