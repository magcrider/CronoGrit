import { Link } from 'react-router-dom'
import { Award, Calendar, Lock, Shield, Trophy } from 'lucide-react'
import { roleLabel, sportLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'
import { useChampionship } from '../components/ChampionshipLayout'

export function PaddockSummary() {
  const { currentUser } = useSession()
  const { data, championship } = useChampionship()

  const accent = championship.accent_color || '#f59e0b'
  const myStanding = data.competitor_standings?.find((s: any) => s.user_id === currentUser?.id)
  const myTeamStanding = data.team_standings?.find((t: any) => t.team_id === currentUser?.team_id)

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-800 pb-4">
        <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: accent }}>
          Cumulative Championship Points
        </p>
        <h1 className="text-2xl font-bold tracking-tight mt-1">{championship.name} — Standings</h1>
      </div>

      {currentUser ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="text-xs text-zinc-400">Signed-In Profile</div>
            <div className="text-lg font-bold text-white mt-1">{currentUser.name}</div>
            <div className="text-xs uppercase font-semibold mt-0.5" style={{ color: accent }}>
              {roleLabel(currentUser.role)} {currentUser.team_name ? `• ${currentUser.team_name}` : ''}
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" style={{ color: accent }} />
              Your Championship Rank
            </div>
            <div className="text-2xl font-bold mono-time mt-1">
              {myStanding ? `#${myStanding.rank} (${myStanding.points} pts)` : 'Unranked'}
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">
              {myStanding ? `${myStanding.category_name} • ${myStanding.events_scored} rounds scored` : 'No scored finishes in this series yet'}
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" style={{ color: accent }} />
              Your Team Rank
            </div>
            <div className="text-2xl font-bold mono-time mt-1">
              {myTeamStanding ? `#${myTeamStanding.rank} (${myTeamStanding.points} pts)` : 'No Team Points'}
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">
              {myTeamStanding ? myTeamStanding.team_name : 'Join or register with a team to score squad points'}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-zinc-400 flex items-center gap-2">
            <Lock className="w-4 h-4 text-zinc-500 shrink-0" />
            <span>Sign in to track your personal championship ranking, team points, and registered rounds.</span>
          </div>
          <Link
            to={`/login?redirect=${encodeURIComponent(`/${championship.slug}/standings`)}`}
            className="px-3 py-1.5 rounded text-xs font-bold text-zinc-950 shrink-0"
            style={{ backgroundColor: accent }}
          >
            Sign In
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Award className="w-4 h-4" style={{ color: accent }} />
              Competitor Standings ({sportLabel(championship.sport_type)})
            </h2>
            <span className="text-xs text-zinc-500">All Scored Rounds</span>
          </div>
          {data.competitor_standings.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No completed official points rounds recorded in this championship yet.
            </div>
          ) : (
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
                  {data.competitor_standings.map((row: any) => (
                    <tr
                      key={row.user_id}
                      className={row.user_id === currentUser?.id ? 'bg-amber-500/10' : 'hover:bg-zinc-900'}
                    >
                      <td className="px-4 py-2.5 mono-time font-bold" style={{ color: accent }}>
                        #{row.rank}
                      </td>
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
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800">
              <h2 className="font-semibold text-sm">Team Championship</h2>
            </div>
            {data.team_standings.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">No team points scored yet.</div>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-zinc-950/60 text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="px-4 py-2">Pos</th>
                    <th className="px-4 py-2">Team</th>
                    <th className="px-4 py-2 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {data.team_standings.map((t: any) => (
                    <tr key={t.team_id} className={t.team_id === currentUser?.team_id ? 'bg-amber-500/10' : ''}>
                      <td className="px-4 py-2.5 mono-time font-bold" style={{ color: accent }}>
                        #{t.rank}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{t.team_name}</td>
                      <td className="px-4 py-2.5 text-right mono-time font-bold">{t.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-4 space-y-3">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Calendar className="w-4 h-4" style={{ color: accent }} />
              Championship Rounds
            </h2>
            <div className="space-y-2">
              {data.events.map((ev: any) => (
                <div key={ev.id} className="p-2.5 rounded bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{ev.name}</div>
                    <div className="text-[11px] text-zinc-500">
                      {ev.start_date} • {ev.status}
                    </div>
                  </div>
                  <Link
                    to={`/${championship.slug}/events/${ev.id}`}
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 shrink-0"
                    style={{ color: accent }}
                  >
                    Open
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
