import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Calendar, History, Plus, ShieldCheck, Trophy } from 'lucide-react'
import { apiFetch, sportLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'

export function PlatformHome() {
  const { currentUser } = useSession()
  const [championships, setChampionships] = useState<any[]>([])
  const [sportFilter, setSportFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<any[]>('/championships')
      .then(setChampionships)
      .finally(() => setLoading(false))
  }, [])

  const sports = Array.from(new Set(championships.map((c) => c.sport_type)))
  const visible = sportFilter === 'all' ? championships : championships.filter((c) => c.sport_type === sportFilter)

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-zinc-800 pb-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-amber-400 font-semibold">
            Multi-Sport Chronometry & Official Standings
          </p>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-white">
            Active Championships & Race Series
          </h1>
          <p className="text-sm text-zinc-400">
            Explore official championships hosted on CronoGrit. Enter any series to review its full historical archive, upcoming race calendar, start lists, and stage-by-stage timing.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {currentUser?.role === 'super_admin' && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950 mr-2"
            >
              <Plus className="w-3.5 h-3.5" />
              New Championship
            </Link>
          )}

          <button
            onClick={() => setSportFilter('all')}
            className={`px-3 py-1.5 rounded text-xs font-medium border ${
              sportFilter === 'all'
                ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
            }`}
          >
            All Disciplines
          </button>
          {sports.map((sp) => (
            <button
              key={sp}
              onClick={() => setSportFilter(sp)}
              className={`px-3 py-1.5 rounded text-xs font-medium border ${
                sportFilter === sp
                  ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
              }`}
            >
              {sportLabel(sp)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-zinc-400 py-16 text-center">Loading championships...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible.map((champ) => {
            const isAssignedAdmin =
              currentUser?.role === 'super_admin' ||
              currentUser?.managed_championship_ids?.includes(champ.id)

            return (
              <div
                key={champ.id}
                className="bg-zinc-900/75 border border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between hover:border-zinc-700 transition-colors"
              >
                <div>
                  <div className="h-1.5 w-full" style={{ backgroundColor: champ.accent_color || '#f59e0b' }} />
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-bold px-2.5 py-0.5 rounded"
                        style={{
                          backgroundColor: `${champ.accent_color || '#f59e0b'}22`,
                          color: champ.accent_color || '#f59e0b',
                        }}
                      >
                        {sportLabel(champ.sport_type)}
                      </span>
                      <span className="mono-time text-[11px] text-zinc-500">/{champ.slug}</span>
                    </div>

                    <div>
                      {champ.organizer_name && (
                        <div className="text-xs text-zinc-400 font-medium">{champ.organizer_name}</div>
                      )}
                      <h2 className="text-xl font-bold text-white mt-0.5">{champ.name}</h2>
                    </div>

                    {champ.description && (
                      <p className="text-sm text-zinc-400 line-clamp-3">{champ.description}</p>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 pt-2">
                      <div className="bg-zinc-950/70 border border-zinc-800/80 rounded p-2.5">
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          Upcoming / Open
                        </div>
                        <div className="text-base font-bold mono-time text-white mt-0.5">
                          {champ.upcoming_count} {champ.upcoming_count === 1 ? 'Event' : 'Events'}
                        </div>
                      </div>

                      <div className="bg-zinc-950/70 border border-zinc-800/80 rounded p-2.5">
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                          <History className="w-3 h-3" />
                          Historical Archive
                        </div>
                        <div className="text-base font-bold mono-time text-zinc-300 mt-0.5">
                          {champ.historical_count} {champ.historical_count === 1 ? 'Event' : 'Events'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-zinc-950/50 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                  <div className="text-xs text-zinc-400 flex items-center gap-1.5">
                    {isAssignedAdmin ? (
                      <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Admin Access
                      </span>
                    ) : champ.next_event_date ? (
                      <span className="mono-time">Next: {champ.next_event_date}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5 text-zinc-500" />
                        {champ.event_count} Total Rounds
                      </span>
                    )}
                  </div>

                  <Link
                    to={`/${champ.slug}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-bold text-zinc-950 transition-opacity hover:opacity-90"
                    style={{ backgroundColor: champ.accent_color || '#f59e0b' }}
                  >
                    Open Hub
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
