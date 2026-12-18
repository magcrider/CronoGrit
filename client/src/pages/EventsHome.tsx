import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Calendar, Layers, MapPin, UserPlus, Users } from 'lucide-react'
import { apiFetch, sportLabel } from '../lib/api'

export function EventsHome() {
  const [events, setEvents] = useState<any[]>([])
  const [sportFilter, setSportFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch('/events')
      .then(setEvents)
      .finally(() => setLoading(false))
  }, [])

  const sports = Array.from(new Set(events.map((e) => e.sport_type)))
  const visible = sportFilter === 'all' ? events : events.filter((e) => e.sport_type === sportFilter)

  const statusBadge = (status: string) => {
    if (status === 'in_progress') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
    if (status === 'open') return 'bg-amber-500/15 text-amber-400 border-amber-500/30'
    if (status === 'completed') return 'bg-zinc-800 text-zinc-300 border-zinc-700'
    return 'bg-zinc-900 text-zinc-400 border-zinc-800'
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-amber-400 font-semibold">Live Timing & Event Hub</p>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Race Calendar & Standings</h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setSportFilter('all')}
            className={`px-3 py-1.5 rounded text-xs font-medium border ${
              sportFilter === 'all'
                ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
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
        <div className="text-sm text-zinc-400 py-12 text-center">Loading events...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visible.map((ev) => (
            <div
              key={ev.id}
              className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-5 flex flex-col justify-between gap-5 hover:border-zinc-700 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">
                      {sportLabel(ev.sport_type)}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {ev.championship_name || 'Standalone Event'}
                    </span>
                  </div>
                  <span className={`text-xs uppercase font-semibold px-2.5 py-0.5 rounded border ${statusBadge(ev.status)}`}>
                    {ev.status.replace('_', ' ')}
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-bold text-white">{ev.name}</h2>
                  {ev.subtitle && <p className="text-sm text-amber-400/90 mt-0.5">{ev.subtitle}</p>}
                </div>

                {ev.description && <p className="text-sm text-zinc-400 line-clamp-2">{ev.description}</p>}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs text-zinc-300">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span className="truncate">{ev.location}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mono-time">
                    <Calendar className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span>{ev.start_date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span>{ev.stage_count} Stages</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <Users className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{ev.approved_registrations} Approved Entries</span>
                  {ev.pending_registrations > 0 && (
                    <span className="text-amber-400 ml-1">({ev.pending_registrations} pending)</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {ev.status !== 'completed' && (
                    <Link
                      to={`/events/${ev.id}/register`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-100 transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Register
                    </Link>
                  )}
                  <Link
                    to={`/events/${ev.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors"
                  >
                    Race Center
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
