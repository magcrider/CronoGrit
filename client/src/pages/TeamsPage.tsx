import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Plus, Shield, Users } from 'lucide-react'
import { apiFetch } from '../lib/api'
import { useSession } from '../context/SessionContext'
import { useChampionship } from '../components/ChampionshipLayout'

export function TeamsPage() {
  const { currentUser } = useSession()
  const { championship } = useChampionship()
  const accent = championship?.accent_color || '#f59e0b'

  const [teams, setTeams] = useState<any[]>([])
  const [name, setName] = useState('')
  const [country, setCountry] = useState('')
  const [error, setError] = useState('')

  const loadTeams = () => {
    apiFetch('/teams').then(setTeams)
  }

  useEffect(() => {
    loadTeams()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await apiFetch('/teams', {
        method: 'POST',
        body: JSON.stringify({ name, country }),
      })
      setName('')
      setCountry('')
      loadTeams()
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: accent }}>
            Squads & Assistance Crew
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Teams Directory</h1>
        </div>

        {currentUser ? (
          <form onSubmit={handleCreate} className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              placeholder="New team name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1.5 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Country (e.g. CO)"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5 text-sm text-white w-36"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold text-zinc-950"
              style={{ backgroundColor: accent }}
            >
              <Plus className="w-3.5 h-3.5" />
              Register Team
            </button>
          </form>
        ) : (
          <Link
            to={`/login?redirect=${encodeURIComponent(`/${championship.slug}/teams`)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
          >
            <Lock className="w-3.5 h-3.5" />
            Sign In to Create a Team
          </Link>
        )}
      </div>

      {error && <div className="p-3 rounded bg-red-500/15 border border-red-500/30 text-xs text-red-300">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teams.map((team) => (
          <div key={team.id} className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5" style={{ color: accent }} />
                <div>
                  <h2 className="font-bold text-white">{team.name}</h2>
                  {team.country && <span className="text-xs text-zinc-400">Country: {team.country}</span>}
                </div>
              </div>
              <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 flex items-center gap-1">
                <Users className="w-3 h-3" />
                {team.members.length} members
              </span>
            </div>

            {team.members.length === 0 ? (
              <p className="text-xs text-zinc-500">No competitors or crew linked yet.</p>
            ) : (
              <div className="divide-y divide-zinc-800/80 border-t border-zinc-800 pt-2">
                {team.members.map((m: any) => (
                  <div key={m.user_id} className="py-2 flex items-center justify-between text-sm">
                    <span className="text-zinc-200 font-medium">{m.name}</span>
                    <span
                      className={`text-xs uppercase px-2 py-0.5 rounded ${
                        m.member_role === 'crew'
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {m.member_role}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
