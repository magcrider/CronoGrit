import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyRound, UserCheck, UserPlus } from 'lucide-react'
import { apiFetch, roleLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'

export function AuthPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { login, registerAccount } = useSession()

  const initialMode = location.pathname === '/register' ? 'register' : 'login'
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [demoAccounts, setDemoAccounts] = useState<any[]>([])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('crono123')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('competitor')
  const [error, setError] = useState('')

  const redirectTo = searchParams.get('redirect') || '/'

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login')
  }, [location.pathname])

  useEffect(() => {
    apiFetch<any[]>('/auth/demo-accounts').then(setDemoAccounts).catch(() => {})
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const user = await login(email, password)
      if (redirectTo === '/' && user.role === 'super_admin') {
        navigate('/admin')
      } else if (redirectTo === '/' && user.role === 'championship_admin' && user.managed_championships?.[0]) {
        navigate(`/${user.managed_championships[0].slug}`)
      } else {
        navigate(redirectTo)
      }
    } catch (err: any) {
      setError(err.message)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await registerAccount({ name, email, password, phone, role })
      navigate(redirectTo)
    } catch (err: any) {
      setError(err.message)
    }
  }

  const handleQuickDemo = async (acc: any) => {
    setError('')
    try {
      const user = await login(acc.email, 'crono123')
      if (redirectTo !== '/') {
        navigate(redirectTo)
      } else if (user.role === 'super_admin') {
        navigate('/admin')
      } else if (user.role === 'championship_admin' && user.managed_championships?.[0]) {
        navigate(`/${user.managed_championships[0].slug}`)
      } else {
        navigate('/')
      }
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
      <div className="lg:col-span-3 bg-zinc-900/80 border border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
          <button
            onClick={() => setMode('login')}
            className={`px-3.5 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
              mode === 'login' ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-950 text-zinc-400'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Sign In
          </button>
          <button
            onClick={() => setMode('register')}
            className={`px-3.5 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
              mode === 'register' ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-950 text-zinc-400'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Create Account
          </button>
        </div>

        {error && (
          <div className="p-3 rounded bg-red-500/15 border border-red-500/30 text-xs text-red-300">{error}</div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold text-white">Sign in to CronoGrit</h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                Access event registrations, team rosters, or your assigned championship control console.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">Email Address</label>
              <input
                type="email"
                required
                placeholder="name@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold text-white">Create Participant Account</h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                Visitors must register an account before signing up for events or joining race teams.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Account Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                >
                  <option value="competitor">Competitor (Pilot / Rider / Runner)</option>
                  <option value="crew">Team Member (Assistance / Crew)</option>
                  <option value="spectator">Spectator</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              Register & Continue
            </button>
          </form>
        )}
      </div>

      <div className="lg:col-span-2 bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
          <UserCheck className="w-4 h-4" />
          Mocked Local Accounts (1-Click Sign In)
        </div>
        <p className="text-xs text-zinc-400">
          Test role permissions across Super Admin, scoped Championship Admins, Competitors, Crew, and Spectators (default password: <code className="text-zinc-200">crono123</code>):
        </p>

        <div className="space-y-2">
          {demoAccounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => handleQuickDemo(acc)}
              className="w-full text-left p-2.5 rounded bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-colors flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{acc.name}</div>
                <div className="text-[11px] text-zinc-500 truncate">{acc.email}</div>
                {acc.managed_championships?.length > 0 && (
                  <div className="text-[10px] text-emerald-400 truncate mt-0.5">
                    Manages: {acc.managed_championships.map((c: any) => c.name).join(', ')}
                  </div>
                )}
              </div>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-zinc-800 text-amber-400 shrink-0">
                {roleLabel(acc.role)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
