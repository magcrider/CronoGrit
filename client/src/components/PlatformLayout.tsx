import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogIn, LogOut, ShieldCheck, UserPlus } from 'lucide-react'
import { useSession } from '../context/SessionContext'
import { roleLabel } from '../lib/api'

export function PlatformLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, logout } = useSession()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-amber-500 text-zinc-950 flex items-center justify-center font-black tracking-tighter">
              CG
            </div>
            <div>
              <span className="font-bold tracking-tight text-lg text-white">CRONO</span>
              <span className="font-bold tracking-tight text-lg text-amber-400">GRIT</span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            {!currentUser ? (
              <>
                <span className="hidden sm:inline text-xs text-zinc-500 mr-1">Browsing as Visitor</span>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Super Admin
                  </Link>
                )}

                <div className="hidden sm:flex flex-col items-end px-2">
                  <span className="text-xs font-semibold text-white leading-tight">{currentUser.name}</span>
                  <span className="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">
                    {roleLabel(currentUser.role)}
                  </span>
                </div>

                <button
                  onClick={() => {
                    logout()
                    navigate('/')
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-8">{children}</main>

      <footer className="border-t border-zinc-900 py-4 px-4 text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>CronoGrit Multi-Sport Timing Platform</span>
          <span className="mono-time">PRECISION CHRONOMETRY // MULTI-CHAMPIONSHIP ENGINE</span>
        </div>
      </footer>
    </div>
  )
}
