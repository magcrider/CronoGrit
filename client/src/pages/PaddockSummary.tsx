import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Award, Calendar, Shield, Trophy } from 'lucide-react'
import { apiFetch, sportLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'

export function PaddockSummary() {
  const { currentUser } = useSession()
  const [championships, setChampionships] = useState<any[]>([])
  const [selectedChampId, setSelectedChampId] = useState<number | null>(null)
  const [summary, setSummary] = useState<any>(null)

  useEffect(() => {
    apiFetch<any[]>('/championships').then((rows) => {
      setChampionships(rows)
      if (rows.length > 0) setSelectedChampId(rows[0].id)
    })
  }, [])

  useEffect(() => {
    if (!selectedChampId) return
    apiFetch(`/championships/${selectedChampId}/summary`).then(setSummary)
  }, [selectedChampId])

  const myStanding = summary?.competitor_standings?.find((s: any) => s.user_id === currentUser?.id)
  const myTeamStanding = summary?.team_standings?.find((t: any) => t.team_id === currentUser?.team_id)

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-amber-400 font-semibold">Season Bivouac / Paddock</p>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Championship Summary</h1>
        </div>

        {championships.length > 0 && (
          <select
            value={selectedChampId || ''}
            onChange={(e) => setSelectedChampId(Number(e.target.value))}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-2 text-sm text-zinc-100"
          >
            {championships.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.season_year})
              </option>
            ))}
          </select>
        )}
      </div>

      {currentUser && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="text-xs text-zinc-400">Active Profile</div>
            <div className="text-lg font-bold text-white mt-1">{currentUser.name}</div>
            <div className="text-xs text-amber-400 uppercase font-semibold mt-0.5">
              {currentUser.role} {currentUser.team_name ? `• ${currentUser.team_name}` : ''}
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Individual Championship Rank
            </div>
            <div className="text-2xl font-bold mono-time mt-1">
              {myStanding ? `#${myStanding.rank} (${myStanding.points} pts)` : 'Not Ranked'}
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">
              {myStanding ? `${myStanding.category_name} • ${myStanding.events_scored} rounds scored` : 'Switch session to a ranked competitor to preview'}
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              Team Championship Rank
            </div>
            <div className="text-2xl font-bold mono-time mt-1">
              {myTeamStanding ? `#${myTeamStanding.rank} (${myTeamStanding.points} pts)` : 'No Team Points'}
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">
              {myTeamStanding ? myTeamStanding.team_name : 'Assign a scored team to track team points'}
            </div>
          </div>
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
                <h2 className="font-semibold text-sm flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-400" />
                  Competitor Standings ({sportLabel(summary.championship.sport_type)})
                </h2>
                <span className="text-xs text-zinc-500">Category Points Table</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-zinc-950/60 text-zinc-400 border-b border-zinc-800">
                    <tr>
                      <th className="px-4 py-2.5">Pos</th>
                      <th className="px-4 py-2.5">Competitor</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Team</th>
                      <th className="px-4 py-2.5 text-right">Rounds</th>
                      <th className="px-4 py-2.5 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {summary.competitor_standings.map((row: any) => (
                      <tr
                        key={row.user_id}
                        className={row.user_id === currentUser?.id ? 'bg-amber-500/10' : 'hover:bg-zinc-900'}
                      >
                        <td className="px-4 py-2.5 mono-time font-bold text-amber-400">#{row.rank}</td>
                        <td className="px-4 py-2.5 font-medium text-white">{row.competitor_name}</td>
                        <td className="px-4 py-2.5 text-zinc-300 text-xs">{row.category_name}</td>
                        <td className="px-4 py-2.5 text-zinc-400 text-xs">{row.team_name || 'Privateer'}</td>
                        <td className="px-4 py-2.5 text-right mono-time text-zinc-400">{row.events_scored}</td>
                        <td className="px-4 py-2.5 text-right mono-time font-bold text-white">{row.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-800">
                  <h2 className="font-semibold text-sm">Team Championship</h2>
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-zinc-950/60 text-zinc-400 border-b border-zinc-800">
                    <tr>
                      <th className="px-4 py-2">Pos</th>
                      <th className="px-4 py-2">Team</th>
                      <th className="px-4 py-2 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {summary.team_standings.map((t: any) => (
                      <tr key={t.team_id} className={t.team_id === currentUser?.team_id ? 'bg-amber-500/10' : ''}>
                        <td className="px-4 py-2.5 mono-time font-bold text-amber-400">#{t.rank}</td>
                        <td className="px-4 py-2.5 font-medium">{t.team_name}</td>
                        <td className="px-4 py-2.5 text-right mono-time font-bold">{t.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-4 space-y-3">
                <h2 className="font-semibold text-sm flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  Season Rounds
                </h2>
                <div className="space-y-2.5">
                  {summary.events.map((ev: any) => (
                    <div key={ev.id} className="p-3 rounded bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-white">{ev.name}</div>
                        <div className="text-xs text-zinc-400">{ev.location} • {ev.start_date}</div>
                      </div>
                      <Link
                        to={`/events/${ev.id}`}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-amber-400 shrink-0"
                      >
                        Open
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
