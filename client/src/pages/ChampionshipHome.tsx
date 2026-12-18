import { Link } from 'react-router-dom'
import { ArrowRight, Calendar, CheckCircle2, History, Layers, Lock, MapPin, Trophy, UserPlus, Users } from 'lucide-react'
import { useChampionship } from '../components/ChampionshipLayout'
import { useSession } from '../context/SessionContext'
import { sportLabel } from '../lib/api'

export function ChampionshipHome() {
  const { data, championship } = useChampionship()
  const { currentUser, canManageChampionship } = useSession()

  const accent = championship.accent_color || '#f59e0b'
  const upcoming = data.upcoming_events || []
  const historical = data.historical_events || []
  const leader = data.competitor_standings?.[0]
  const leadingTeam = data.team_standings?.[0]
  const isManager = canManageChampionship(championship.id)

  const renderEventCard = (ev: any, isHistory: boolean) => (
    <div
      key={ev.id}
      className="bg-zinc-900/75 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-zinc-700 transition-colors"
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="mono-time text-xs text-zinc-400 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-zinc-500" />
            {ev.start_date} {ev.end_date !== ev.start_date ? `→ ${ev.end_date}` : ''}
          </span>
          <span
            className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${
              isHistory
                ? 'bg-zinc-800/80 text-zinc-300 border-zinc-700'
                : 'border-current'
            }`}
            style={!isHistory ? { color: accent, backgroundColor: `${accent}18` } : {}}
          >
            {isHistory ? 'Completed' : ev.status.replace('_', ' ')}
          </span>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white">{ev.name}</h3>
          {ev.subtitle && (
            <p className="text-xs font-medium mt-0.5" style={{ color: accent }}>
              {ev.subtitle}
            </p>
          )}
        </div>

        {ev.description && <p className="text-xs text-zinc-400 line-clamp-2">{ev.description}</p>}

        <div className="flex items-center gap-4 flex-wrap pt-1 text-xs text-zinc-300">
          <span className="flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-zinc-500" />
            {ev.location}
          </span>
          <span className="flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-zinc-500" />
            {ev.stage_count} {ev.stage_count === 1 ? 'Stage' : 'Stages'}
          </span>
          <span className="flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-zinc-500" />
            {ev.approved_registrations} Entries
          </span>
        </div>
      </div>

      <div className="pt-3.5 border-t border-zinc-800/80 flex items-center justify-between gap-2 flex-wrap">
        <span className="mono-time text-xs text-zinc-400">
          {isHistory ? 'Official Results Published' : `Entry: ${ev.currency} ${ev.full_price}`}
        </span>

        <div className="flex items-center gap-2">
          {!isHistory && (
            currentUser ? (
              <Link
                to={`/${championship.slug}/events/${ev.id}/register`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-100"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register
              </Link>
            ) : (
              <Link
                to={`/login?redirect=${encodeURIComponent(`/${championship.slug}/events/${ev.id}/register`)}`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
              >
                <Lock className="w-3 h-3 text-zinc-400" />
                Sign In to Register
              </Link>
            )
          )}

          <Link
            to={`/${championship.slug}/events/${ev.id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-bold text-zinc-950"
            style={{ backgroundColor: accent }}
          >
            {isHistory ? 'Results Archive' : 'Race Center'}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-8">
      <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="text-xs font-bold px-2.5 py-0.5 rounded"
                style={{ backgroundColor: `${accent}22`, color: accent }}
              >
                {sportLabel(championship.sport_type)}
              </span>
              {championship.organizer_name && (
                <span className="text-xs text-zinc-400">Organized by {championship.organizer_name}</span>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white">{championship.name}</h1>
            {championship.description && <p className="text-sm text-zinc-400">{championship.description}</p>}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              to={`/${championship.slug}/standings`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-white"
            >
              <Trophy className="w-3.5 h-3.5" style={{ color: accent }} />
              Full Championship Standings
            </Link>
            {isManager && (
              <Link
                to={`/${championship.slug}/control`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold text-zinc-950"
                style={{ backgroundColor: accent }}
              >
                Manage Championship
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-zinc-800/80">
          <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-lg p-3">
            <div className="text-[11px] text-zinc-500">Upcoming / Active Rounds</div>
            <div className="text-lg font-bold mono-time text-white mt-0.5">{upcoming.length}</div>
          </div>
          <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-lg p-3">
            <div className="text-[11px] text-zinc-500">Completed Historical Rounds</div>
            <div className="text-lg font-bold mono-time text-white mt-0.5">{historical.length}</div>
          </div>
          <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-lg p-3">
            <div className="text-[11px] text-zinc-500">Series Points Leader</div>
            <div className="text-sm font-bold text-white truncate mt-1">
              {leader ? `${leader.competitor_name} (${leader.points} pts)` : 'Season Pending'}
            </div>
          </div>
          <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-lg p-3">
            <div className="text-[11px] text-zinc-500">Leading Team</div>
            <div className="text-sm font-bold text-white truncate mt-1">
              {leadingTeam ? `${leadingTeam.team_name} (${leadingTeam.points} pts)` : 'Season Pending'}
            </div>
          </div>
        </div>
      </div>

      {!currentUser && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-zinc-300">
            <strong className="text-white">Visitor Mode:</strong> You can explore historical results, schedules, and future rounds freely. Create an account or sign in to enter events and join teams.
          </div>
          <Link
            to={`/register?redirect=${encodeURIComponent(`/${championship.slug}`)}`}
            className="px-3.5 py-1.5 rounded text-xs font-bold text-zinc-950 shrink-0 text-center"
            style={{ backgroundColor: accent }}
          >
            Create Participant Account
          </Link>
        </div>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Calendar className="w-5 h-5" style={{ color: accent }} />
            Upcoming & Open Events ({upcoming.length})
          </h2>
        </div>

        {upcoming.length === 0 ? (
          <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-6 text-xs text-zinc-500">
            No upcoming events published yet for this championship.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {upcoming.map((ev: any) => renderEventCard(ev, false))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <History className="w-5 h-5 text-zinc-400" />
            Historical Events & Past Editions ({historical.length})
          </h2>
        </div>

        {historical.length === 0 ? (
          <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-6 text-xs text-zinc-500">
            No completed historical events archived in this championship yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {historical.map((ev: any) => (
              <div key={ev.id} className="relative">
                {renderEventCard(ev, true)}
                <div className="hidden">
                  <CheckCircle2 />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
