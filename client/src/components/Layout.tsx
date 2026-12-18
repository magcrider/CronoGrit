import React from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Flag, Gauge, ShieldAlert, Trophy, Users } from 'lucide-react'
import { useSession } from '../context/SessionContext'

export function Layout({ children }: { children: React.ReactNode }) {
  const { users, currentUser, setCurrentUserId } = useSession()

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
      isActive
        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
    }`

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800 bg-zinc-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded bg-amber-500 text-zinc-950 flex items-center justify-center font-black tracking-tighter">
                CG
              </div>
              <div>
                <span className="font-bold tracking-tight text-lg text-white">CRONO</span>
                <span className="font-bold tracking-tight text-lg text-amber-400">GRIT</span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1.5">
              <NavLink to="/" end className={navClass}>
                <Flag className="w-4 h-4" />
                Events
              </NavLink>
              <NavLink to="/paddock" className={navClass}>
                <Trophy className="w-4 h-4" />
                Paddock Summary
              </NavLink>
              <NavLink to="/teams" className={navClass}>
                <Users className="w-4 h-4" />
                Teams
              </NavLink>
              <NavLink to="/control" className={navClass}>
                <Gauge className="w-4 h-4" />
                Race Control
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-xs text-zinc-400 hidden sm:inline">Session:</span>
              <select
                value={currentUser?.id || ''}
                onChange={(e) => setCurrentUserId(Number(e.target.value))}
                className="bg-transparent text-xs font-medium text-zinc-100 focus:outline-none cursor-pointer"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id} className="bg-zinc-900 text-zinc-100">
                    {u.name} ({u.role.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="md:hidden border-t border-zinc-900 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          <NavLink to="/" end className={navClass}>
            Events
          </NavLink>
          <NavLink to="/paddock" className={navClass}>
            Paddock
          </NavLink>
          <NavLink to="/teams" className={navClass}>
            Teams
          </NavLink>
          <NavLink to="/control" className={navClass}>
            Race Control
          </NavLink>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">{children}</main>

      <footer className="border-t border-zinc-900 py-4 px-4 text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>CronoGrit Multi-Sport Timing & Race Control</span>
          <span className="mono-time">PRECISION CHRONOMETRY // ENDURANCE & OFF-ROAD</span>
        </div>
      </footer>
    </div>
  )
}
