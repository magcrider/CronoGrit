import React, { createContext, useContext, useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarRange, Gauge, LogIn, LogOut, ShieldCheck, Trophy, UserPlus, Users } from 'lucide-react'
import { apiFetch, roleLabel, sportLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'

interface ChampionshipContextValue {
  data: any
  championship: any
  reloadChampionship: () => Promise<void>
}

const ChampionshipContext = createContext<ChampionshipContextValue>({
  data: null,
  championship: null,
  reloadChampionship: async () => {},
})

export function useChampionship() {
  return useContext(ChampionshipContext)
}

export function ChampionshipLayout({ children }: { children: React.ReactNode }) {
  const { slug } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { currentUser, logout, canManageChampionship } = useSession()

  const [data, setData] = useState<any>(null)
  const [notFound, setNotFound] = useState(false)

  const reloadChampionship = async () => {
    if (!slug) return
    try {
      setNotFound(false)
      const payload = await apiFetch(`/championships/slug/${slug}`)
      setData(payload)
    } catch {
      setNotFound(true)
    }
  }

  useEffect(() => {
    reloadChampionship()
  }, [slug])

  if (notFound) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold">Championship Not Found</h1>
          <p className="text-xs text-zinc-400">
            No championship exists at <code className="text-amber-400">/{slug}</code>.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold bg-amber-500 text-zinc-950"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to CronoGrit Home
          </Link>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
        Loading championship...
      </div>
    )
  }

  const champ = data.championship
  const accent = champ.accent_color || '#f59e0b'
  const isManager = canManageChampionship(champ.id)
  const redirectParam = encodeURIComponent(location.pathname)

  const navStyle = (isActive: boolean): React.CSSProperties =>
    isActive
      ? {
          backgroundColor: `${accent}22`,
          color: accent,
          borderColor: `${accent}55`,
        }
      : {}

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition-colors whitespace-nowrap ${
      isActive ? '' : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
    }`

  return (
    <ChampionshipContext.Provider value={{ data, championship: champ, reloadChampionship }}>
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
        <div className="h-1 w-full" style={{ backgroundColor: accent }} />
        <header className="border-b border-zinc-800 bg-zinc-950/95 backdrop-blur sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-400 hover:text-white shrink-0"
                title="Back to CronoGrit All Championships"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="font-bold text-white">CG</span>
              </Link>

              <Link to={`/${champ.slug}`} className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm sm:text-base text-white truncate">{champ.name}</span>
                  <span
                    className="hidden sm:inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0"
                    style={{ backgroundColor: `${accent}22`, color: accent }}
                  >
                    {sportLabel(champ.sport_type)}
                  </span>
                </div>
                {champ.organizer_name && (
                  <div className="text-[11px] text-zinc-500 truncate hidden sm:block">{champ.organizer_name}</div>
                )}
              </Link>

              <nav className="hidden lg:flex items-center gap-1 ml-3">
                <NavLink to={`/${champ.slug}`} end className={navClass} style={({ isActive }) => navStyle(isActive)}>
                  <CalendarRange className="w-3.5 h-3.5" />
                  Events & History
                </NavLink>
                <NavLink
                  to={`/${champ.slug}/standings`}
                  className={navClass}
                  style={({ isActive }) => navStyle(isActive)}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Championship Standings
                </NavLink>
                <NavLink
                  to={`/${champ.slug}/teams`}
                  className={navClass}
                  style={({ isActive }) => navStyle(isActive)}
                >
                  <Users className="w-3.5 h-3.5" />
                  Teams
                </NavLink>
                {isManager && (
                  <NavLink
                    to={`/${champ.slug}/control`}
                    className={navClass}
                    style={({ isActive }) => navStyle(isActive)}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    Race Control
                  </NavLink>
                )}
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!currentUser ? (
                <>
                  <Link
                    to={`/login?redirect=${redirectParam}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </Link>
                  <Link
                    to={`/register?redirect=${redirectParam}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold text-zinc-950"
                    style={{ backgroundColor: accent }}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register
                  </Link>
                </>
              ) : (
                <>
                  {currentUser.role === 'super_admin' && (
                    <Link
                      to="/admin"
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-zinc-900 border border-zinc-800 text-amber-400 hover:bg-zinc-800"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Platform
                    </Link>
                  )}
                  <div className="hidden md:flex flex-col items-end px-1.5">
                    <span className="text-xs font-semibold text-white leading-tight">{currentUser.name}</span>
                    <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: accent }}>
                      {roleLabel(currentUser.role)}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      logout()
                      navigate(`/${champ.slug}`)
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:hidden border-t border-zinc-900 px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
            <NavLink to={`/${champ.slug}`} end className={navClass} style={({ isActive }) => navStyle(isActive)}>
              Events & History
            </NavLink>
            <NavLink to={`/${champ.slug}/standings`} className={navClass} style={({ isActive }) => navStyle(isActive)}>
              Standings
            </NavLink>
            <NavLink to={`/${champ.slug}/teams`} className={navClass} style={({ isActive }) => navStyle(isActive)}>
              Teams
            </NavLink>
            {isManager && (
              <NavLink to={`/${champ.slug}/control`} className={navClass} style={({ isActive }) => navStyle(isActive)}>
                Race Control
              </NavLink>
            )}
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">{children}</main>

        <footer className="border-t border-zinc-900 py-4 px-4 text-xs text-zinc-500">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              {champ.name} • Powered by <Link to="/" className="text-zinc-300 hover:underline">CronoGrit</Link>
            </span>
            <span className="mono-time">/{champ.slug}</span>
          </div>
        </footer>
      </div>
    </ChampionshipContext.Provider>
  )
}
