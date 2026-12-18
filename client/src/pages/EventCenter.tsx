import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Calendar, Download, ExternalLink, Lock, MapPin, Search, UserPlus } from 'lucide-react'
import {
  apiFetch,
  competitorTerm,
  exportRowsToCsv,
  formatGap,
  formatMs,
  formatNonZeroMs,
  sportLabel,
} from '../lib/api'
import { useChampionship } from '../components/ChampionshipLayout'
import { useSession } from '../context/SessionContext'

type TabKey = 'standings' | 'stage_results' | 'cronograma' | 'entries'

export function EventCenter() {
  const { eventId: rawEventId } = useParams()
  const eventId = Number(rawEventId)
  const { championship } = useChampionship()
  const { currentUser } = useSession()

  const accent = championship?.accent_color || '#f59e0b'

  const [event, setEvent] = useState<any>(null)
  const [tab, setTab] = useState<TabKey>('standings')
  const [selectedStageId, setSelectedStageId] = useState<number | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [search, setSearch] = useState('')

  const [standingsData, setStandingsData] = useState<any>(null)
  const [stageResults, setStageResults] = useState<any[]>([])
  const [departures, setDepartures] = useState<any[]>([])
  const [registrations, setRegistrations] = useState<any[]>([])

  useEffect(() => {
    apiFetch(`/events/${eventId}`).then((ev) => {
      setEvent(ev)
      if (ev.stages?.length > 0) {
        setSelectedStageId(ev.stages[0].id)
      }
    })
    apiFetch(`/events/${eventId}/standings`).then(setStandingsData)
    apiFetch(`/events/${eventId}/registrations`).then(setRegistrations)
  }, [eventId, currentUser?.id])

  useEffect(() => {
    if (!selectedStageId) return
    apiFetch(`/stages/${selectedStageId}/results`).then((d) => setStageResults(d.results || []))
    apiFetch(`/stages/${selectedStageId}/departures`).then((d) => setDepartures(d.departures || []))
  }, [selectedStageId])

  if (!event) {
    return <div className="text-sm text-zinc-400 py-12 text-center">Loading Race Center...</div>
  }

  const term = competitorTerm(event.sport_type)
  const q = search.trim().toLowerCase()

  const matchesFilter = (row: any) => {
    if (categoryFilter !== 'all' && String(row.category_id) !== categoryFilter) {
      return false
    }
    if (!q) return true
    const hay = `${row.competitor_name || ''} ${row.race_number || ''} ${row.team_name || ''} ${row.vehicle_brand || ''} ${row.vehicle_model || ''}`.toLowerCase()
    return hay.includes(q)
  }

  const filteredStandings = (standingsData?.standings || []).filter(matchesFilter)
  const filteredStageResults = stageResults.filter(matchesFilter)
  const filteredDepartures = departures.filter(matchesFilter)
  const filteredRegs = registrations.filter(matchesFilter)

  const currentStage = event.stages?.find((s: any) => s.id === selectedStageId)

  const handleExportCsv = () => {
    if (tab === 'cronograma' && currentStage) {
      exportRowsToCsv(
        `cronograma-${currentStage.code.toLowerCase()}.csv`,
        ['Order', 'Race #', term, 'Brand', 'Model', 'Category', 'Team', 'H.R.T.', 'H.S.P.', 'Authorized'],
        filteredDepartures.map((d) => [
          d.start_order,
          d.race_number || '',
          d.competitor_name,
          d.vehicle_brand,
          d.vehicle_model,
          d.category_name,
          d.team_name || 'Privateer',
          d.tech_inspection_time,
          d.scheduled_start_time,
          d.is_authorized ? 'YES' : 'NO',
        ])
      )
    } else if (tab === 'stage_results' && currentStage) {
      exportRowsToCsv(
        `results-${currentStage.code.toLowerCase()}.csv`,
        ['Pos', 'Cat Pos', 'Race #', term, 'Category', 'Team', 'H.S.', 'H.M.', 'T.M.', 'P.V.', 'P.WP.', 'D.T.', 'T.T.', 'Gap', 'Status'],
        filteredStageResults.map((r) => [
          r.overall_rank || '',
          r.category_rank || '',
          r.race_number || '',
          r.competitor_name,
          r.category_name,
          r.team_name || 'Privateer',
          r.confirmed_start_time,
          r.finish_time,
          formatMs(r.elapsed_ms),
          formatNonZeroMs(r.speed_penalty_ms),
          formatNonZeroMs(r.waypoint_penalty_ms),
          formatNonZeroMs(r.time_credit_ms),
          formatMs(r.net_time_ms),
          r.overall_rank ? formatGap(r.gap_to_leader_ms) : r.status.toUpperCase(),
          r.status.toUpperCase(),
        ])
      )
    } else if (tab === 'standings') {
      exportRowsToCsv(
        `event-standings-${event.id}.csv`,
        ['Pos', 'Cat Pos', 'Race #', term, 'Category', 'Team', 'Stages Done', 'Penalties', 'Credits', 'Total Net (T.T.)', 'Gap', 'Points'],
        filteredStandings.map((s: any) => [
          s.overall_rank || 'NC',
          s.category_rank || 'NC',
          s.race_number || '',
          s.competitor_name,
          s.category_name,
          s.team_name || 'Privateer',
          `${s.completed_stages_count}/${s.required_stages_count}`,
          formatNonZeroMs(s.total_penalty_ms),
          formatNonZeroMs(s.total_credit_ms),
          formatMs(s.total_net_ms),
          s.overall_rank ? formatGap(s.gap_to_leader_ms) : 'NC',
          s.points,
        ])
      )
    }
  }

  const registerPath = `/${championship.slug}/events/${event.id}/register`

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={`/${championship.slug}`}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to {championship.name}
        </Link>
      </div>

      <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="text-xs font-bold px-2 py-0.5 rounded"
              style={{ backgroundColor: `${accent}22`, color: accent }}
            >
              {sportLabel(event.sport_type)}
            </span>
            <span className="text-xs uppercase font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
              {event.status.replace('_', ' ')}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-white">{event.name}</h1>
          <div className="flex items-center gap-4 flex-wrap text-xs text-zinc-400 pt-0.5">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-zinc-500" />
              {event.location}
            </span>
            <span className="flex items-center gap-1 mono-time">
              <Calendar className="w-3.5 h-3.5 text-zinc-500" />
              {event.start_date} → {event.end_date}
            </span>
            {event.rules_url && (
              <a
                href={event.rules_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: accent }}
              >
                Regulations
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {event.status !== 'completed' &&
            (currentUser ? (
              <Link
                to={registerPath}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold text-zinc-950"
                style={{ backgroundColor: accent }}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register Entry
              </Link>
            ) : (
              <Link
                to={`/login?redirect=${encodeURIComponent(registerPath)}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-100"
              >
                <Lock className="w-3.5 h-3.5" />
                Sign In to Register
              </Link>
            ))}
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { key: 'standings', label: 'Event Standings' },
            { key: 'stage_results', label: 'Stage Results' },
            { key: 'cronograma', label: 'Cronograma (Start List)' },
            { key: 'entries', label: `Entries (${registrations.length})` },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as TabKey)}
              className={`px-3.5 py-2 rounded text-xs font-bold whitespace-nowrap transition-colors ${
                tab === t.key
                  ? 'text-zinc-950'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100 border border-zinc-800'
              }`}
              style={tab === t.key ? { backgroundColor: accent } : {}}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder={`Search ${term.toLowerCase()}, #, team...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded pl-8 pr-3 py-1.5 text-xs text-white w-48"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All Categories</option>
            {event.categories?.map((cat: any) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.code} — {cat.name}
              </option>
            ))}
          </select>

          {tab !== 'entries' && currentUser && (
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
        </div>
      </div>

      {(tab === 'stage_results' || tab === 'cronograma') && event.stages?.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          {event.stages.map((stg: any) => (
            <button
              key={stg.id}
              onClick={() => setSelectedStageId(stg.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium border ${
                selectedStageId === stg.id
                  ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                  : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-200'
              }`}
            >
              {stg.code}: {stg.name} ({stg.departure_count})
            </button>
          ))}
        </div>
      )}

      {tab === 'standings' && standingsData && (
        <div className="space-y-6">
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="px-3 py-2.5">Pos</th>
                    <th className="px-3 py-2.5">Cat</th>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">{term}</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Team</th>
                    {standingsData.stages.map((s: any) => (
                      <th key={s.id} className="px-3 py-2.5 text-right">
                        {s.code}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right">Penalties</th>
                    <th className="px-3 py-2.5 text-right">Credits</th>
                    <th className="px-3 py-2.5 text-right">Total (T.T.)</th>
                    <th className="px-3 py-2.5 text-right">Gap</th>
                    <th className="px-3 py-2.5 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {filteredStandings.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-8 text-center text-zinc-500">
                        No standings records published yet.
                      </td>
                    </tr>
                  ) : (
                    filteredStandings.map((row: any) => (
                      <tr key={row.registration_id} className="hover:bg-zinc-900/90">
                        <td className="px-3 py-2.5 mono-time font-bold" style={{ color: accent }}>
                          {row.overall_rank ? `#${row.overall_rank}` : <span className="text-zinc-500">NC</span>}
                        </td>
                        <td className="px-3 py-2.5 mono-time text-zinc-300">
                          {row.category_rank ? `P${row.category_rank}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 mono-time font-semibold text-zinc-200">
                          {row.race_number || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-white">{row.competitor_name}</div>
                          {(row.vehicle_brand || row.vehicle_model) && (
                            <div className="text-[11px] text-zinc-400">
                              {row.vehicle_brand} {row.vehicle_model}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-zinc-300">{row.category_name}</td>
                        <td className="px-3 py-2.5 text-zinc-400">{row.team_name || 'Privateer'}</td>
                        {row.stages.map((st: any) => (
                          <td key={st.stage_id} className="px-3 py-2.5 text-right mono-time text-zinc-300">
                            {st.status === 'finished' && st.net_time_ms !== null ? (
                              formatMs(st.net_time_ms)
                            ) : (
                              <span className="uppercase text-[11px] text-zinc-500">{st.status.replace('_', ' ')}</span>
                            )}
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right mono-time text-red-400">
                          {formatNonZeroMs(row.total_penalty_ms, '+')}
                        </td>
                        <td className="px-3 py-2.5 text-right mono-time text-emerald-400">
                          {formatNonZeroMs(row.total_credit_ms, '-')}
                        </td>
                        <td className="px-3 py-2.5 text-right mono-time font-bold text-white">
                          {row.overall_rank ? formatMs(row.total_net_ms) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right mono-time" style={{ color: accent }}>
                          {row.overall_rank
                            ? formatGap(
                                categoryFilter === 'all' ? row.gap_to_leader_ms : row.gap_to_category_ms
                              )
                            : `${row.completed_stages_count}/${row.required_stages_count} stg`}
                        </td>
                        <td className="px-3 py-2.5 text-right mono-time font-bold text-zinc-200">
                          {row.points || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {standingsData.team_standings?.length > 0 && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden max-w-xl">
              <div className="px-4 py-2.5 border-b border-zinc-800 font-semibold text-xs uppercase tracking-wider text-zinc-300">
                Event Team Classification
              </div>
              <table className="w-full text-xs text-left">
                <thead className="uppercase bg-zinc-950/60 text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="px-4 py-2">Pos</th>
                    <th className="px-4 py-2">Team</th>
                    <th className="px-4 py-2 text-right">Finishers</th>
                    <th className="px-4 py-2 text-right">Combined Time</th>
                    <th className="px-4 py-2 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {standingsData.team_standings.map((t: any) => (
                    <tr key={t.team_id}>
                      <td className="px-4 py-2 mono-time font-bold" style={{ color: accent }}>
                        #{t.rank}
                      </td>
                      <td className="px-4 py-2 font-semibold text-white">{t.team_name}</td>
                      <td className="px-4 py-2 text-right mono-time text-zinc-300">{t.classified_count}</td>
                      <td className="px-4 py-2 text-right mono-time text-zinc-300">{formatMs(t.combined_net_ms)}</td>
                      <td className="px-4 py-2 text-right mono-time font-bold text-white">{t.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'stage_results' && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="px-3 py-2.5">Pos</th>
                  <th className="px-3 py-2.5">Cat</th>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">{term}</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Team</th>
                  <th className="px-3 py-2.5 text-right">H.S.</th>
                  <th className="px-3 py-2.5 text-right">H.M.</th>
                  <th className="px-3 py-2.5 text-right">T.M.</th>
                  <th className="px-3 py-2.5 text-right">P.V.</th>
                  <th className="px-3 py-2.5 text-right">P.WP.</th>
                  <th className="px-3 py-2.5 text-right">D.T.</th>
                  <th className="px-3 py-2.5 text-right">T.T.</th>
                  <th className="px-3 py-2.5 text-right">Gap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredStageResults.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-8 text-center text-zinc-500">
                      No stage timing records yet.
                    </td>
                  </tr>
                ) : (
                  filteredStageResults.map((r) => (
                    <tr key={r.departure_id} className="hover:bg-zinc-900/90">
                      <td className="px-3 py-2.5 mono-time font-bold" style={{ color: accent }}>
                        {r.overall_rank ? `#${r.overall_rank}` : <span className="text-zinc-500 uppercase">{r.status}</span>}
                      </td>
                      <td className="px-3 py-2.5 mono-time text-zinc-300">
                        {r.category_rank ? `P${r.category_rank}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 mono-time font-semibold text-zinc-200">{r.race_number || '—'}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{r.competitor_name}</div>
                        {(r.vehicle_brand || r.vehicle_model) && (
                          <div className="text-[11px] text-zinc-400">
                            {r.vehicle_brand} {r.vehicle_model}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-zinc-300">{r.category_name}</td>
                      <td className="px-3 py-2.5 text-zinc-400">{r.team_name || 'Privateer'}</td>
                      <td className="px-3 py-2.5 text-right mono-time text-zinc-300">{r.confirmed_start_time || '—'}</td>
                      <td className="px-3 py-2.5 text-right mono-time text-zinc-300">{r.finish_time || '—'}</td>
                      <td className="px-3 py-2.5 text-right mono-time text-zinc-200">{formatMs(r.elapsed_ms)}</td>
                      <td className="px-3 py-2.5 text-right mono-time text-red-400">
                        {formatNonZeroMs((r.speed_penalty_ms || 0) + (r.other_penalty_ms || 0), '+')}
                      </td>
                      <td className="px-3 py-2.5 text-right mono-time text-red-400">
                        {formatNonZeroMs(r.waypoint_penalty_ms, '+')}
                      </td>
                      <td className="px-3 py-2.5 text-right mono-time text-emerald-400">
                        {formatNonZeroMs(r.time_credit_ms, '-')}
                      </td>
                      <td className="px-3 py-2.5 text-right mono-time font-bold text-white">
                        {formatMs(r.net_time_ms)}
                      </td>
                      <td className="px-3 py-2.5 text-right mono-time" style={{ color: accent }}>
                        {r.overall_rank
                          ? formatGap(categoryFilter === 'all' ? r.gap_to_leader_ms : r.gap_to_category_ms)
                          : r.status.toUpperCase()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'cronograma' && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="px-3 py-2.5">Ord</th>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">{term}</th>
                  <th className="px-3 py-2.5">Brand</th>
                  <th className="px-3 py-2.5">Reference</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Team</th>
                  <th className="px-3 py-2.5 text-right">Tech Check (H.R.T.)</th>
                  <th className="px-3 py-2.5 text-right">Start Time (H.S.P.)</th>
                  <th className="px-3 py-2.5 text-center">Start Auth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredDepartures.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-zinc-500">
                      No departures scheduled for this stage yet.
                    </td>
                  </tr>
                ) : (
                  filteredDepartures.map((d) => (
                    <tr key={d.id} className="hover:bg-zinc-900/90">
                      <td className="px-3 py-2.5 mono-time text-zinc-400">{d.start_order}</td>
                      <td className="px-3 py-2.5 mono-time font-bold" style={{ color: accent }}>
                        {d.race_number || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-white">{d.competitor_name}</td>
                      <td className="px-3 py-2.5 text-zinc-300">{d.vehicle_brand || '—'}</td>
                      <td className="px-3 py-2.5 text-zinc-300">{d.vehicle_model || '—'}</td>
                      <td className="px-3 py-2.5 text-zinc-300">{d.category_name}</td>
                      <td className="px-3 py-2.5 text-zinc-400">{d.team_name || 'Privateer'}</td>
                      <td className="px-3 py-2.5 text-right mono-time text-zinc-300">{d.tech_inspection_time || '—'}</td>
                      <td className="px-3 py-2.5 text-right mono-time font-bold text-white">
                        {d.scheduled_start_time || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            d.is_authorized
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {d.is_authorized ? 'Authorized' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'entries' && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">{term}</th>
                  <th className="px-4 py-2.5">Equipment</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Team</th>
                  <th className="px-4 py-2.5">Entered Stages</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredRegs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                      No entries registered yet.
                    </td>
                  </tr>
                ) : (
                  filteredRegs.map((r) => (
                    <tr key={r.id} className="hover:bg-zinc-900/90">
                      <td className="px-4 py-2.5 mono-time font-bold" style={{ color: accent }}>
                        {r.race_number || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-white">{r.competitor_name}</td>
                      <td className="px-4 py-2.5 text-zinc-300">
                        {r.vehicle_brand || r.vehicle_model ? `${r.vehicle_brand} ${r.vehicle_model}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-300">{r.category_name}</td>
                      <td className="px-4 py-2.5 text-zinc-400">{r.team_name || 'Privateer'}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          {r.stages?.map((s: any) => (
                            <span key={s.stage_id} className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 mono-time">
                              {s.code}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            r.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : r.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-red-500/15 text-red-400'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
