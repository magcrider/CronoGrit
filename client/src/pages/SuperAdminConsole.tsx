import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Plus, ShieldCheck, Trophy, Users } from 'lucide-react'
import { apiFetch, roleLabel, sportLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'

const ACCENT_PRESETS = [
  { label: 'Rally Amber', hex: '#f59e0b' },
  { label: 'Gravel Emerald', hex: '#10b981' },
  { label: 'Alpine Sky', hex: '#38bdf8' },
  { label: 'Stage Crimson', hex: '#ef4444' },
  { label: 'Enduro Violet', hex: '#a855f7' },
]

export function SuperAdminConsole() {
  const { currentUser } = useSession()
  const [tab, setTab] = useState<'championships' | 'users'>('championships')

  const [championships, setChampionships] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [teams, setTeams] = useState<any[]>([])
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const [champName, setChampName] = useState('')
  const [champSlug, setChampSlug] = useState('')
  const [champOrg, setChampOrg] = useState('')
  const [champDesc, setChampDesc] = useState('')
  const [champSport, setChampSport] = useState('rally_raid')
  const [champYear, setChampYear] = useState('2026')
  const [champColor, setChampColor] = useState('#f59e0b')
  const [champAdminIds, setChampAdminIds] = useState<number[]>([])

  const [uName, setUName] = useState('')
  const [uEmail, setUEmail] = useState('')
  const [uPassword, setUPassword] = useState('crono123')
  const [uPhone, setUPhone] = useState('')
  const [uRole, setURole] = useState('championship_admin')
  const [uChampIds, setUChampIds] = useState<number[]>([])
  const [uTeamId, setUTeamId] = useState('')

  const loadAll = async () => {
    const [cList, uList, tList] = await Promise.all([
      apiFetch<any[]>('/championships'),
      apiFetch<any[]>('/admin/users'),
      apiFetch<any[]>('/teams'),
    ])
    setChampionships(cList)
    setUsers(uList)
    setTeams(tList)
  }

  useEffect(() => {
    if (currentUser?.role === 'super_admin') {
      loadAll().catch((err) => setError(err.message))
    }
  }, [currentUser])

  if (!currentUser || currentUser.role !== 'super_admin') {
    return (
      <div className="max-w-lg mx-auto bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-amber-400 mx-auto" />
        <h2 className="text-lg font-bold">Super Administrator Access Only</h2>
        <p className="text-xs text-zinc-400">
          Creating championships and managing platform-wide user roles is restricted to the CronoGrit Super Administrator profile.
        </p>
        <Link
          to="/login?redirect=/admin"
          className="inline-block px-4 py-2 rounded text-xs font-bold bg-amber-500 text-zinc-950"
        >
          Sign In as Super Admin
        </Link>
      </div>
    )
  }

  const autoSlug = (val: string) =>
    val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')

  const handleCreateChampionship = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setFeedback('')
    try {
      const created = await apiFetch('/championships', {
        method: 'POST',
        body: JSON.stringify({
          name: champName,
          slug: champSlug || autoSlug(champName),
          organizer_name: champOrg,
          description: champDesc,
          sport_type: champSport,
          season_year: Number(champYear),
          accent_color: champColor,
          admin_user_ids: champAdminIds,
        }),
      })
      setChampName('')
      setChampSlug('')
      setChampOrg('')
      setChampDesc('')
      setChampAdminIds([])
      setFeedback(`Championship "${created.name}" created at /${created.slug}`)
      loadAll()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setFeedback('')
    try {
      const created = await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: uName,
          email: uEmail,
          password: uPassword,
          phone: uPhone,
          role: uRole,
          championship_ids: uRole === 'championship_admin' ? uChampIds : [],
          team_id: uTeamId ? Number(uTeamId) : null,
        }),
      })
      setUName('')
      setUEmail('')
      setUPhone('')
      setUChampIds([])
      setFeedback(`User "${created.name}" (${roleLabel(created.role)}) created`)
      loadAll()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const handleChangeUserRole = async (user: any, nextRole: string) => {
    await apiFetch(`/admin/users/${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        role: nextRole,
        championship_ids: nextRole === 'championship_admin' ? user.managed_championship_ids : [],
      }),
    })
    loadAll()
  }

  const handleToggleUserChamp = async (user: any, champId: number) => {
    const current = user.managed_championship_ids || []
    const next = current.includes(champId)
      ? current.filter((id: number) => id !== champId)
      : [...current, champId]

    await apiFetch(`/admin/users/${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        role: 'championship_admin',
        championship_ids: next,
      }),
    })
    loadAll()
  }

  const eligibleAdmins = users.filter((u) => u.role === 'championship_admin')

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-amber-400 font-semibold">Platform Governance</p>
          <h1 className="text-2xl font-bold text-white mt-0.5">Super Administrator Console</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('championships')}
            className={`px-3.5 py-2 rounded text-xs font-bold flex items-center gap-1.5 ${
              tab === 'championships'
                ? 'bg-amber-500 text-zinc-950'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Championships ({championships.length})
          </button>
          <button
            onClick={() => setTab('users')}
            className={`px-3.5 py-2 rounded text-xs font-bold flex items-center gap-1.5 ${
              tab === 'users' ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Users & Roles ({users.length})
          </button>
        </div>
      </div>

      {error && <div className="p-3 rounded bg-red-500/15 border border-red-500/30 text-xs text-red-300">{error}</div>}
      {feedback && (
        <div className="p-3 rounded bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">
          {feedback}
        </div>
      )}

      {tab === 'championships' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          <form
            onSubmit={handleCreateChampionship}
            className="lg:col-span-2 bg-zinc-900/80 border border-zinc-800 rounded-xl p-5 space-y-4 text-xs"
          >
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              Create New Championship
            </h2>

            <div>
              <label className="block text-zinc-400 mb-1">Championship Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Rally Vultur National Raid"
                value={champName}
                onChange={(e) => {
                  setChampName(e.target.value)
                  if (!champSlug) setChampSlug(autoSlug(e.target.value))
                }}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-zinc-400 mb-1">Unique URL Slug</label>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded px-2.5 py-2">
                  <span className="text-zinc-500 mono-time">/</span>
                  <input
                    type="text"
                    required
                    value={champSlug}
                    onChange={(e) => setChampSlug(autoSlug(e.target.value))}
                    className="w-full bg-transparent mono-time text-amber-400 focus:outline-none ml-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Discipline</label>
                <select
                  value={champSport}
                  onChange={(e) => setChampSport(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                >
                  <option value="rally_raid">Rally Raid</option>
                  <option value="mtb_gravel">MTB / Gravel</option>
                  <option value="trail_run">Trail Running</option>
                  <option value="enduro">Enduro</option>
                  <option value="road_cycling">Road Cycling</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-zinc-400 mb-1">Organizer / Federation Name</label>
                <input
                  type="text"
                  placeholder="e.g. Vultur Rally Organization"
                  value={champOrg}
                  onChange={(e) => setChampOrg(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Active Year</label>
                <input
                  type="number"
                  value={champYear}
                  onChange={(e) => setChampYear(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1.5">Organizer Brand Accent Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setChampColor(preset.hex)}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      champColor === preset.hex ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                    title={preset.label}
                  />
                ))}
                <input
                  type="color"
                  value={champColor}
                  onChange={(e) => setChampColor(e.target.value)}
                  className="w-8 h-7 bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">Description</label>
              <textarea
                rows={2}
                value={champDesc}
                onChange={(e) => setChampDesc(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
              />
            </div>

            {eligibleAdmins.length > 0 && (
              <div>
                <label className="block text-zinc-400 mb-1.5">Assign Championship Administrators</label>
                <div className="space-y-1.5 max-h-32 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded p-2">
                  {eligibleAdmins.map((adm) => (
                    <label key={adm.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={champAdminIds.includes(adm.id)}
                        onChange={() =>
                          setChampAdminIds((prev) =>
                            prev.includes(adm.id) ? prev.filter((i) => i !== adm.id) : [...prev, adm.id]
                          )
                        }
                        className="accent-amber-500"
                      />
                      <span className="text-zinc-200">{adm.name}</span>
                      <span className="text-zinc-500">({adm.email})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              Create Championship
            </button>
          </form>

          <div className="lg:col-span-3 space-y-3">
            {championships.map((c) => (
              <div
                key={c.id}
                className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full inline-block"
                      style={{ backgroundColor: c.accent_color }}
                    />
                    <span className="text-xs font-semibold text-zinc-300">{sportLabel(c.sport_type)}</span>
                    <span className="mono-time text-xs text-amber-400">/{c.slug}</span>
                  </div>
                  <h3 className="font-bold text-base text-white">{c.name}</h3>
                  <div className="text-xs text-zinc-400">
                    {c.organizer_name || 'No organizer set'} • {c.upcoming_count} upcoming / {c.historical_count} historical events
                  </div>
                  <div className="text-xs text-zinc-500">
                    Assigned Admins:{' '}
                    {c.admins?.length > 0
                      ? c.admins.map((a: any) => a.name).join(', ')
                      : 'None (Super Admin only)'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/${c.slug}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-100"
                  >
                    Public Hub
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                  <Link
                    to={`/${c.slug}/control`}
                    className="px-3 py-1.5 rounded text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
                  >
                    Control Desk
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <form
            onSubmit={handleCreateUser}
            className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-5 space-y-3.5 text-xs"
          >
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              Create User Profile
            </h2>

            <div>
              <label className="block text-zinc-400 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-zinc-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Password</label>
                <input
                  type="text"
                  required
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 mono-time text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-zinc-400 mb-1">System Role</label>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                >
                  <option value="super_admin">Super Administrator</option>
                  <option value="championship_admin">Championship Administrator</option>
                  <option value="competitor">Competitor (Pilot / Rider)</option>
                  <option value="crew">Team Member (Crew)</option>
                  <option value="spectator">Spectator</option>
                </select>
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Phone</label>
                <input
                  type="text"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
              </div>
            </div>

            {uRole === 'championship_admin' && (
              <div>
                <label className="block text-zinc-400 mb-1.5">Assigned Championships</label>
                <div className="space-y-1.5 bg-zinc-950 border border-zinc-800 rounded p-2.5">
                  {championships.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={uChampIds.includes(c.id)}
                        onChange={() =>
                          setUChampIds((prev) =>
                            prev.includes(c.id) ? prev.filter((i) => i !== c.id) : [...prev, c.id]
                          )
                        }
                        className="accent-amber-500"
                      />
                      <span className="text-zinc-200">{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {(uRole === 'competitor' || uRole === 'crew') && (
              <div>
                <label className="block text-zinc-400 mb-1">Assign Team (Optional)</label>
                <select
                  value={uTeamId}
                  onChange={(e) => setUTeamId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                >
                  <option value="">Independent / No Team</option>
                  {teams.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              Create User
            </button>
          </form>

          <div className="lg:col-span-2 bg-zinc-900/70 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="px-3 py-2.5">User</th>
                    <th className="px-3 py-2.5">Role</th>
                    <th className="px-3 py-2.5">Assigned Championships / Team</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{u.name}</div>
                        <div className="text-zinc-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={u.role}
                          disabled={u.id === currentUser.id}
                          onChange={(e) => handleChangeUserRole(u, e.target.value)}
                          className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-zinc-200 disabled:opacity-50"
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="championship_admin">Championship Admin</option>
                          <option value="competitor">Competitor</option>
                          <option value="crew">Team Crew</option>
                          <option value="spectator">Spectator</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        {u.role === 'championship_admin' ? (
                          <div className="flex flex-wrap gap-1.5">
                            {championships.map((c) => {
                              const active = u.managed_championship_ids?.includes(c.id)
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => handleToggleUserChamp(u, c.id)}
                                  className={`px-2 py-0.5 rounded border text-[11px] transition-colors ${
                                    active
                                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 font-semibold'
                                      : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:text-zinc-300'
                                  }`}
                                >
                                  {active ? '✓ ' : '+ '}
                                  {c.slug}
                                </button>
                              )
                            })}
                          </div>
                        ) : u.team_name ? (
                          <span className="text-zinc-400">Team: {u.team_name}</span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
