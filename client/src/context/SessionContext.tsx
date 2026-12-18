import React, { createContext, useContext, useEffect, useState } from 'react'
import { apiFetch, getStoredUserId, setStoredUserId } from '../lib/api'

export type UserRole = 'super_admin' | 'championship_admin' | 'competitor' | 'crew' | 'spectator'

export interface UserProfile {
  id: number
  name: string
  email: string
  phone: string
  role: UserRole
  team_id?: number | null
  team_name?: string | null
  managed_championship_ids: number[]
  managed_championships: { id: number; slug: string; name: string }[]
}

interface SessionContextValue {
  currentUser: UserProfile | null
  authReady: boolean
  login: (email: string, password?: string) => Promise<UserProfile>
  registerAccount: (payload: {
    name: string
    email: string
    password: string
    phone?: string
    role?: string
  }) => Promise<UserProfile>
  logout: () => void
  refreshSession: () => Promise<void>
  canManageChampionship: (championshipId?: number | null) => boolean
}

const SessionContext = createContext<SessionContextValue>({
  currentUser: null,
  authReady: false,
  login: async () => {
    throw new Error('Not initialized')
  },
  registerAccount: async () => {
    throw new Error('Not initialized')
  },
  logout: () => {},
  refreshSession: async () => {},
  canManageChampionship: () => false,
})

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null)
  const [authReady, setAuthReady] = useState(false)

  const refreshSession = async () => {
    if (!getStoredUserId()) {
      setCurrentUser(null)
      setAuthReady(true)
      return
    }
    try {
      const data = await apiFetch<{ user: UserProfile | null }>('/auth/me')
      if (!data.user) {
        setStoredUserId(null)
      }
      setCurrentUser(data.user)
    } catch {
      setStoredUserId(null)
      setCurrentUser(null)
    } finally {
      setAuthReady(true)
    }
  }

  useEffect(() => {
    refreshSession()
  }, [])

  const login = async (email: string, password?: string) => {
    const res = await apiFetch<{ user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setStoredUserId(res.user.id)
    setCurrentUser(res.user)
    return res.user
  }

  const registerAccount = async (payload: {
    name: string
    email: string
    password: string
    phone?: string
    role?: string
  }) => {
    const res = await apiFetch<{ user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setStoredUserId(res.user.id)
    setCurrentUser(res.user)
    return res.user
  }

  const logout = () => {
    setStoredUserId(null)
    setCurrentUser(null)
  }

  const canManageChampionship = (championshipId?: number | null) => {
    if (!currentUser || !championshipId) return false
    if (currentUser.role === 'super_admin') return true
    if (currentUser.role === 'championship_admin') {
      return currentUser.managed_championship_ids?.includes(Number(championshipId))
    }
    return false
  }

  return (
    <SessionContext.Provider
      value={{
        currentUser,
        authReady,
        login,
        registerAccount,
        logout,
        refreshSession,
        canManageChampionship,
      }}
    >
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  return useContext(SessionContext)
}
