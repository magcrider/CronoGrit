import React, { createContext, useContext, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

export interface UserProfile {
  id: number
  name: string
  email: string
  phone: string
  role: 'admin' | 'competitor' | 'crew' | 'spectator'
  team_id?: number | null
  team_name?: string | null
}

interface SessionContextValue {
  users: UserProfile[]
  currentUser: UserProfile | null
  setCurrentUserId: (id: number) => void
  refreshUsers: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue>({
  users: [],
  currentUser: null,
  setCurrentUserId: () => {},
  refreshUsers: async () => {},
})

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const saved = localStorage.getItem('cronogrit_user_id')
    return saved ? Number(saved) : null
  })

  const refreshUsers = async () => {
    const list = await apiFetch<UserProfile[]>('/users')
    setUsers(list)
    if (list.length > 0) {
      const exists = list.some((u) => u.id === selectedId)
      if (!exists) {
        const defaultAdmin = list.find((u) => u.role === 'admin') || list[0]
        setSelectedId(defaultAdmin.id)
        localStorage.setItem('cronogrit_user_id', String(defaultAdmin.id))
      }
    }
  }

  useEffect(() => {
    refreshUsers().catch(console.error)
  }, [])

  const setCurrentUserId = (id: number) => {
    setSelectedId(id)
    localStorage.setItem('cronogrit_user_id', String(id))
  }

  const currentUser = users.find((u) => u.id === selectedId) || null

  return (
    <SessionContext.Provider value={{ users, currentUser, setCurrentUserId, refreshUsers }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  return useContext(SessionContext)
}
