import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, Clock, Palette, Plus, Settings2, ShieldAlert, Trash2, X } from 'lucide-react'
import { apiFetch, formatMs, formatNonZeroMs } from '../lib/api'
import { useSession } from '../context/SessionContext'
import { useChampionship } from '../components/ChampionshipLayout'

type ControlTab = 'timing' | 'registrations' | 'setup'

export function RaceControl() {
  const location = useLocation()
  const { currentUser, canManageChampionship } = useSession()
  const { data: champData, championship, reloadChampionship } = useChampionship()

  const accent = championship?.accent_color || '#f59e0b'
  const isAllowed = canManageChampionship(championship?.id)

  const [tab, setTab] = useState<ControlTab>('timing')
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null)
  const [eventDetail, setEventDetail] = useState<any>(null)
  const [selectedStageId, setSelectedStageId] = useState<number | null>(null)

  const [registrations, setRegistrations] = useState<any[]>([])
  const [raceNumDrafts, setRaceNumDrafts] = useState<Record<number, string>>({})

  const [departures, setDepartures] = useState<any[]>([])
  const [editingDep, setEditingDep] = useState<any>(null)

  const [depForm, setDepForm] = useState<any>({})
  const [adjKind, setAdjKind] = useState<'penalty' | 'credit'>('penalty')
  const [adjCategory, setAdjCategory] = useState('speed')
  const [adjHms, setAdjHms] = useState('00:01:00')
  const [adjReason, setAdjReason] = useState('')

  const [newEvName, setNewEvName] = useState('')
  const [newEvSubtitle, setNewEvSubtitle] = useState('')
  const [newEvLocation, setNewEvLocation] = useState('')
  const [newEvStart, setNewEvStart] = useState('2027-03-14')
  const [newEvEnd, setNewEvEnd] = useState('2027-03-15')
  const [newEvPrice, setNewEvPrice] = useState('160')
  const [newEvStatus, setNewEvStatus] = useState('open')

  const [newCatCode, setNewCatCode] = useState('')
  const [newCatName, setNewCatName] = useState('')

  const [newStgCode, setNewStgCode] = useState('')
  const [newStgName, setNewStgName] = useState('')
  const [newStgDate, setNewStgDate] = useState('2027-03-14')
  const [newStgKm, setNewStgKm] = useState('140')
  const [newStgPrice, setNewStgPrice] = useState('90')

  const [brandColor, setBrandColor] = useState(accent)
  const [feedback, setFeedback] = useState('')

  const events = champData?.events || []

  useEffect(() => {
    setBrandColor(championship?.accent_color || '#f59e0b')
    if (events.length > 0 && (!selectedEventId || !events.some((e: any) => e.id === selectedEventId))) {
      setSelectedEventId(events[0].id)
    }
  }, [championship?.id, events.length])

  const loadEventContext = async (evId: number) => {
    const [detail, regs] = await Promise.all([
      apiFetch<any>(`/events/${evId}`),
      apiFetch<any[]>(`/events/${evId}/registrations`),
    ])
    setEventDetail(detail)
    setRegistrations(regs)

    if (detail.stages?.length > 0) {
      const stillExists = detail.stages.some((s: any) => s.id === selectedStageId)
      const targetStage = stillExists ? selectedStageId : detail.stages[0].id
      setSelectedStageId(targetStage)
    } else {
      setSelectedStageId(null)
      setDepartures([])
    }
  }

  const loadDepartures = async (stgId: number) => {
    const data = await apiFetch<any>(`/stages/${stgId}/departures`)
    setDepartures(data.departures || [])
    if (editingDep) {
      const refreshed = (data.departures || []).find((d: any) => d.id === editingDep.id)
      if (refreshed) openDrawer(refreshed)
    }
  }

  useEffect(() => {
    if (isAllowed && selectedEventId) {
      loadEventContext(selectedEventId)
    }
  }, [isAllowed, selectedEventId])

  useEffect(() => {
    if (isAllowed && selectedStageId) {
      loadDepartures(selectedStageId)
    }
  }, [isAllowed, selectedStageId])

  if (!isAllowed) {
    return (
      <div className="max-w-lg mx-auto bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 mx-auto" style={{ color: accent }} />
        <h2 className="text-lg font-bold text-white">Championship Administrator Access Required</h2>
        <p className="text-xs text-zinc-400">
          Only the Super Administrator or a Championship Administrator assigned to <strong className="text-white">{championship.name}</strong> can access this Race Control console.
        </p>
        <Link
          to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
          className="inline-block px-4 py-2 rounded text-xs font-bold text-zinc-950"
          style={{ backgroundColor: accent }}
        >
          Sign In with Authorized Account
        </Link>
      </div>
    )
  }

  const openDrawer = (dep: any) => {
    setEditingDep(dep)
    setDepForm({
      start_order: dep.start_order,
      tech_inspection_time: dep.tech_inspection_time || '',
      scheduled_start_time: dep.scheduled_start_time || '',
      is_authorized: Boolean(dep.is_authorized),
      confirmed_start_time: dep.confirmed_start_time || '',
      finish_time: dep.finish_time || '',
      status: dep.status || 'scheduled',
      is_official: Boolean(dep.is_official),
    })
  }

  const handleQuickAuthorize = async (dep: any) => {
    await apiFetch(`/departures/${dep.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_authorized: !dep.is_authorized }),
    })
    if (selectedStageId) loadDepartures(selectedStageId)
  }

  const handleSaveDeparture = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingDep) return
    await apiFetch(`/departures/${editingDep.id}`, {
      method: 'PATCH',
      body: JSON.stringify(depForm),
    })
    setFeedback(`Saved timing for #${editingDep.race_number || ''} ${editingDep.competitor_name}`)
    if (selectedStageId) await loadDepartures(selectedStageId)
    await reloadChampionship()
  }

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingDep) return
    await apiFetch(`/departures/${editingDep.id}/adjustments`, {
      method: 'POST',
      body: JSON.stringify({
        kind: adjKind,
        category: adjCategory,
        duration_hms: adjHms,
        reason: adjReason,
      }),
    })
    setAdjReason('')
    if (selectedStageId) await loadDepartures(selectedStageId)
    await reloadChampionship()
  }

  const handleDeleteAdjustment = async (adjId: number) => {
    await apiFetch(`/adjustments/${adjId}`, { method: 'DELETE' })
    if (selectedStageId) await loadDepartures(selectedStageId)
    await reloadChampionship()
  }

  const handleReviewRegistration = async (reg: any, status: 'approved' | 'rejected') => {
    const draftNum = raceNumDrafts[reg.id]
    await apiFetch(`/registrations/${reg.id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        race_number: draftNum !== undefined ? draftNum : reg.race_number,
      }),
    })
    if (selectedEventId) {
      await loadEventContext(selectedEventId)
      await reloadChampionship()
      if (selectedStageId) await loadDepartures(selectedStageId)
    }
  }

  const handleToggleStageCategory = async (stage: any, catId: number) => {
    const exists = stage.category_ids.includes(catId)
    const next = exists
      ? stage.category_ids.filter((id: number) => id !== catId)
      : [...stage.category_ids, catId]

    await apiFetch(`/stages/${stage.id}/categories`, {
      method: 'PUT',
      body: JSON.stringify({ category_ids: next }),
    })
    if (selectedEventId) loadEventContext(selectedEventId)
  }

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    const created = await apiFetch('/events', {
      method: 'POST',
      body: JSON.stringify({
        championship_id: championship.id,
        name: newEvName,
        subtitle: newEvSubtitle,
        location: newEvLocation,
        sport_type: championship.sport_type,
        start_date: newEvStart,
        end_date: newEvEnd,
        registration_closes_at: newEvStart,
        full_price: Number(newEvPrice),
        status: newEvStatus,
      }),
    })
    setNewEvName('')
    setNewEvSubtitle('')
    setNewEvLocation('')
    await reloadChampionship()
    setSelectedEventId(created.id)
    setFeedback(`Event "${created.name}" added to ${championship.name}`)
  }

  const handleUpdateEventStatus = async (status: string) => {
    if (!selectedEventId) return
    await apiFetch(`/events/${selectedEventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
    await loadEventContext(selectedEventId)
    await reloadChampionship()
  }

  const handleUpdateBrandColor = async () => {
    await apiFetch(`/championships/${championship.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accent_color: brandColor }),
    })
    await reloadChampionship()
    setFeedback('Championship accent color updated')
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEventId) return
    await apiFetch(`/events/${selectedEventId}/categories`, {
      method: 'POST',
      body: JSON.stringify({ code: newCatCode, name: newCatName }),
    })
    setNewCatCode('')
    setNewCatName('')
    loadEventContext(selectedEventId)
  }

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEventId) return
    await apiFetch(`/events/${selectedEventId}/stages`, {
      method: 'POST',
      body: JSON.stringify({
        code: newStgCode,
        name: newStgName,
        stage_date: newStgDate,
        distance_km: Number(newStgKm),
        stage_price: Number(newStgPrice),
      }),
    })
    setNewStgCode('')
    setNewStgName('')
    loadEventContext(selectedEventId)
  }

  const pendingCount = registrations.filter((r) => r.status === 'pending').length

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: accent }}>
            {championship.name} • {currentUser?.role === 'super_admin' ? 'Super Admin Mode' : 'Assigned Championship Admin'}
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Championship Control Desk</h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {events.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Event:</span>
              <select
                value={selectedEventId || ''}
                onChange={(e) => {
                  setEditingDep(null)
                  setSelectedEventId(Number(e.target.value))
                }}
                className="bg-zinc-900 border border-zinc-700 rounded px-3 py-1.5 text-xs font-semibold text-white"
              >
                {events.map((ev: any) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setTab('timing')}
              className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
                tab === 'timing' ? 'text-zinc-950' : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
              }`}
              style={tab === 'timing' ? { backgroundColor: accent } : {}}
            >
              <Clock className="w-3.5 h-3.5" />
              Departures & Timing
            </button>
            <button
              onClick={() => setTab('registrations')}
              className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
                tab === 'registrations' ? 'text-zinc-950' : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
              }`}
              style={tab === 'registrations' ? { backgroundColor: accent } : {}}
            >
              Approvals
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold">
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setTab('setup')}
              className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${
                tab === 'setup' ? 'text-zinc-950' : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
              }`}
              style={tab === 'setup' ? { backgroundColor: accent } : {}}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Events & Branding
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="px-3 py-2 rounded bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-emerald-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tab === 'timing' && eventDetail && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {eventDetail.stages?.map((stg: any) => (
                <button
                  key={stg.id}
                  onClick={() => {
                    setEditingDep(null)
                    setSelectedStageId(stg.id)
                  }}
                  className={`px-3 py-1.5 rounded text-xs font-semibold border ${
                    selectedStageId === stg.id
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {stg.code} — {stg.name} ({stg.departure_count})
                </button>
              ))}
            </div>
            <span className="text-xs text-zinc-400">
              Select a row to edit H.R.T., H.S.P., start/finish timestamps, and penalties/credits
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
            <div className={`${editingDep ? 'xl:col-span-2' : 'xl:col-span-3'} bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                    <tr>
                      <th className="px-2.5 py-2.5">Ord</th>
                      <th className="px-2.5 py-2.5">#</th>
                      <th className="px-2.5 py-2.5">Competitor</th>
                      <th className="px-2.5 py-2.5">Cat</th>
                      <th className="px-2.5 py-2.5 text-center">Auth</th>
                      <th className="px-2.5 py-2.5 text-right">H.S.P.</th>
                      <th className="px-2.5 py-2.5 text-right">H.S.</th>
                      <th className="px-2.5 py-2.5 text-right">H.M.</th>
                      <th className="px-2.5 py-2.5 text-right">T.M.</th>
                      <th className="px-2.5 py-2.5 text-right">Pen</th>
                      <th className="px-2.5 py-2.5 text-right">D.T.</th>
                      <th className="px-2.5 py-2.5 text-right">T.T.</th>
                      <th className="px-2.5 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {departures.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="px-4 py-8 text-center text-zinc-500">
                          No departures on this stage yet. Approve registrations to generate departures.
                        </td>
                      </tr>
                    ) : (
                      departures.map((d) => {
                        const totalPen = (d.speed_penalty_ms || 0) + (d.waypoint_penalty_ms || 0) + (d.other_penalty_ms || 0)
                        const isSelected = editingDep?.id === d.id
                        return (
                          <tr
                            key={d.id}
                            onClick={() => openDrawer(d)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-amber-500/15' : 'hover:bg-zinc-900'
                            }`}
                          >
                            <td className="px-2.5 py-2 mono-time text-zinc-400">{d.start_order}</td>
                            <td className="px-2.5 py-2 mono-time font-bold" style={{ color: accent }}>
                              {d.race_number || '—'}
                            </td>
                            <td className="px-2.5 py-2 font-semibold text-white">{d.competitor_name}</td>
                            <td className="px-2.5 py-2 text-zinc-400">{d.category_code}</td>
                            <td
                              className="px-2.5 py-2 text-center"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleQuickAuthorize(d)
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(d.is_authorized)}
                                onChange={() => {}}
                                className="accent-emerald-500 cursor-pointer"
                              />
                            </td>
                            <td className="px-2.5 py-2 text-right mono-time text-zinc-400">{d.scheduled_start_time || '—'}</td>
                            <td className="px-2.5 py-2 text-right mono-time text-zinc-200">{d.confirmed_start_time || '—'}</td>
                            <td className="px-2.5 py-2 text-right mono-time text-zinc-200">{d.finish_time || '—'}</td>
                            <td className="px-2.5 py-2 text-right mono-time text-zinc-300">{formatMs(d.elapsed_ms)}</td>
                            <td className="px-2.5 py-2 text-right mono-time text-red-400">
                              {formatNonZeroMs(totalPen, '+')}
                            </td>
                            <td className="px-2.5 py-2 text-right mono-time text-emerald-400">
                              {formatNonZeroMs(d.time_credit_ms, '-')}
                            </td>
                            <td className="px-2.5 py-2 text-right mono-time font-bold text-white">
                              {formatMs(d.net_time_ms)}
                            </td>
                            <td className="px-2.5 py-2">
                              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200">
                                {d.status}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {editingDep && (
              <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-4 space-y-5 sticky top-20">
                <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
                  <div>
                    <div className="text-xs font-bold mono-time" style={{ color: accent }}>
                      #{editingDep.race_number || '—'} • {editingDep.category_name}
                    </div>
                    <h3 className="font-bold text-base text-white">{editingDep.competitor_name}</h3>
                    <div className="text-xs text-zinc-400">
                      {editingDep.vehicle_brand} {editingDep.vehicle_model}
                    </div>
                  </div>
                  <button onClick={() => setEditingDep(null)} className="text-zinc-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveDeparture} className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-zinc-400 mb-1">Start Order</label>
                      <input
                        type="number"
                        value={depForm.start_order}
                        onChange={(e) => setDepForm({ ...depForm, start_order: Number(e.target.value) })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 mono-time text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">H.R.T. (Tech)</label>
                      <input
                        type="text"
                        placeholder="06:05:00"
                        value={depForm.tech_inspection_time}
                        onChange={(e) => setDepForm({ ...depForm, tech_inspection_time: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 mono-time text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">H.S.P. (Sched)</label>
                      <input
                        type="text"
                        placeholder="08:05:00"
                        value={depForm.scheduled_start_time}
                        onChange={(e) => setDepForm({ ...depForm, scheduled_start_time: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 mono-time text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-zinc-400 mb-1">Confirmed Start (H.S.)</label>
                      <input
                        type="text"
                        placeholder="08:05:00"
                        value={depForm.confirmed_start_time}
                        onChange={(e) => setDepForm({ ...depForm, confirmed_start_time: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 mono-time text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">Finish Time (H.M.)</label>
                      <input
                        type="text"
                        placeholder="11:42:15"
                        value={depForm.finish_time}
                        onChange={(e) => setDepForm({ ...depForm, finish_time: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 mono-time text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-end">
                    <div>
                      <label className="block text-zinc-400 mb-1">Stage Status</label>
                      <select
                        value={depForm.status}
                        onChange={(e) => setDepForm({ ...depForm, status: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-white"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="authorized">Authorized</option>
                        <option value="started">Started</option>
                        <option value="finished">Finished</option>
                        <option value="dns">DNS</option>
                        <option value="dnf">DNF</option>
                        <option value="dsq">DSQ</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-3 pb-1.5">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={depForm.is_authorized}
                          onChange={(e) => setDepForm({ ...depForm, is_authorized: e.target.checked })}
                          className="accent-emerald-500"
                        />
                        <span>Authorized</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={depForm.is_official}
                          onChange={(e) => setDepForm({ ...depForm, is_official: e.target.checked })}
                          className="accent-amber-500"
                        />
                        <span>Official</span>
                      </label>
                    </div>
                  </div>

                  <div className="bg-zinc-950 border border-zinc-800 rounded p-2.5 flex items-center justify-between">
                    <div>
                      <span className="text-zinc-400">Net Total (T.T.): </span>
                      <span className="mono-time font-bold text-sm" style={{ color: accent }}>
                        {formatMs(editingDep.net_time_ms)}
                      </span>
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded font-bold text-zinc-950"
                      style={{ backgroundColor: accent }}
                    >
                      Save Timestamps
                    </button>
                  </div>
                </form>

                <div className="border-t border-zinc-800 pt-3 space-y-3 text-xs">
                  <div className="font-semibold uppercase tracking-wider text-zinc-400">
                    Penalties (P.V. / P.WP.) & Time Credits (D.T.)
                  </div>

                  {editingDep.adjustments?.length > 0 ? (
                    <div className="space-y-1.5">
                      {editingDep.adjustments.map((adj: any) => (
                        <div
                          key={adj.id}
                          className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5"
                        >
                          <div>
                            <span
                              className={`font-bold mono-time mr-2 ${
                                adj.kind === 'credit' ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {adj.kind === 'credit' ? '-' : '+'}
                              {formatMs(adj.duration_ms)}
                            </span>
                            <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 mr-1.5">
                              {adj.category}
                            </span>
                            <span className="text-zinc-400">{adj.reason}</span>
                          </div>
                          <button
                            onClick={() => handleDeleteAdjustment(adj.id)}
                            className="text-zinc-500 hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-zinc-500">No time adjustments recorded.</p>
                  )}

                  <form onSubmit={handleAddAdjustment} className="space-y-2 pt-1">
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={adjKind}
                        onChange={(e) => {
                          const nextKind = e.target.value as 'penalty' | 'credit'
                          setAdjKind(nextKind)
                          setAdjCategory(nextKind === 'credit' ? 'assistance' : 'speed')
                        }}
                        className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-white"
                      >
                        <option value="penalty">+ Penalty</option>
                        <option value="credit">- Credit (D.T.)</option>
                      </select>

                      <select
                        value={adjCategory}
                        onChange={(e) => setAdjCategory(e.target.value)}
                        className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-white"
                      >
                        {adjKind === 'penalty' ? (
                          <>
                            <option value="speed">Speed (P.V.)</option>
                            <option value="waypoint">Waypoint (P.WP.)</option>
                            <option value="manual">Manual</option>
                          </>
                        ) : (
                          <>
                            <option value="assistance">Assistance</option>
                            <option value="refuel">Refuel</option>
                            <option value="manual">Manual D.T.</option>
                          </>
                        )}
                      </select>

                      <input
                        type="text"
                        placeholder="00:02:00"
                        value={adjHms}
                        onChange={(e) => setAdjHms(e.target.value)}
                        required
                        className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 mono-time text-white"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Reason / Zone note"
                        value={adjReason}
                        onChange={(e) => setAdjReason(e.target.value)}
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded font-semibold bg-zinc-800 hover:bg-zinc-700 text-white shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'registrations' && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="uppercase bg-zinc-950/70 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Competitor</th>
                  <th className="px-3 py-2.5">Category & Team</th>
                  <th className="px-3 py-2.5">Equipment</th>
                  <th className="px-3 py-2.5">Stages</th>
                  <th className="px-3 py-2.5">Payment Ref</th>
                  <th className="px-3 py-2.5">Form Data</th>
                  <th className="px-3 py-2.5">Race #</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {registrations.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-zinc-500">
                      No registrations submitted for this event yet.
                    </td>
                  </tr>
                ) : (
                  registrations.map((reg) => (
                    <tr key={reg.id} className={reg.status === 'pending' ? 'bg-amber-500/5' : ''}>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            reg.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : reg.status === 'pending'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-red-500/15 text-red-400'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{reg.competitor_name}</div>
                        <div className="text-zinc-400">{reg.competitor_phone || reg.competitor_email}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-zinc-200">{reg.category_name}</div>
                        <div className="text-zinc-500">{reg.team_name || 'Privateer'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-300">
                        {reg.vehicle_brand} {reg.vehicle_model}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1 flex-wrap">
                          {reg.stages?.map((s: any) => (
                            <span key={s.stage_id} className="px-1.5 py-0.5 rounded bg-zinc-800 mono-time">
                              {s.code}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 mono-time">
                        <div className="text-zinc-200">{reg.payment_reference || '—'}</div>
                        <div className="text-zinc-500">${reg.payment_amount}</div>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-400 max-w-xs">
                        {Object.entries(reg.form_answers || {}).map(([k, v]) => (
                          <div key={k} className="truncate">
                            <span className="text-zinc-500">{k}:</span> {String(v)}
                          </div>
                        ))}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          placeholder="Auto"
                          value={raceNumDrafts[reg.id] !== undefined ? raceNumDrafts[reg.id] : reg.race_number || ''}
                          onChange={(e) => setRaceNumDrafts({ ...raceNumDrafts, [reg.id]: e.target.value })}
                          className="w-16 bg-zinc-950 border border-zinc-800 rounded px-2 py-1 mono-time text-white"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleReviewRegistration(reg, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold"
                          >
                            <Check className="w-3 h-3" />
                            Approve
                          </button>
                          {reg.status !== 'rejected' && (
                            <button
                              onClick={() => handleReviewRegistration(reg, 'rejected')}
                              className="px-2 py-1 rounded bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-300"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-6">
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-3 text-xs">
              <h2 className="font-bold text-sm flex items-center gap-2 text-white">
                <Palette className="w-4 h-4" style={{ color: accent }} />
                Organizer Brand Accent Color
              </h2>
              <p className="text-zinc-400">
                Customize the primary color used across <code className="text-zinc-200">/{championship.slug}</code>.
              </p>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="w-10 h-8 bg-transparent cursor-pointer"
                />
                <span className="mono-time text-zinc-300">{brandColor}</span>
                <button
                  type="button"
                  onClick={handleUpdateBrandColor}
                  className="px-3.5 py-1.5 rounded font-bold text-zinc-950 ml-auto"
                  style={{ backgroundColor: brandColor }}
                >
                  Apply Theme Color
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateEvent} className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-3 text-xs">
              <h2 className="font-bold text-sm text-white">Add Event to {championship.name}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Event Title"
                  value={newEvName}
                  onChange={(e) => setNewEvName(e.target.value)}
                  required
                  className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
                <input
                  type="text"
                  placeholder="Subtitle (e.g. Round 4)"
                  value={newEvSubtitle}
                  onChange={(e) => setNewEvSubtitle(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
                <input
                  type="text"
                  placeholder="Location"
                  value={newEvLocation}
                  onChange={(e) => setNewEvLocation(e.target.value)}
                  required
                  className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
                <select
                  value={newEvStatus}
                  onChange={(e) => setNewEvStatus(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                >
                  <option value="open">Open / Upcoming</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed (Historical Archive)</option>
                </select>
                <input
                  type="date"
                  value={newEvStart}
                  onChange={(e) => setNewEvStart(e.target.value)}
                  required
                  className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
                <input
                  type="date"
                  value={newEvEnd}
                  onChange={(e) => setNewEvEnd(e.target.value)}
                  required
                  className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="number"
                  placeholder="Full Event Price"
                  value={newEvPrice}
                  onChange={(e) => setNewEvPrice(e.target.value)}
                  className="w-36 bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded font-bold text-zinc-950"
                  style={{ backgroundColor: accent }}
                >
                  Create Event
                </button>
              </div>
            </form>
          </div>

          {eventDetail && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-5 space-y-5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold uppercase" style={{ color: accent }}>
                    Selected Event Configuration
                  </div>
                  <h2 className="text-base font-bold text-white">{eventDetail.name}</h2>
                </div>
                <select
                  value={eventDetail.status}
                  onChange={(e) => handleUpdateEventStatus(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                >
                  <option value="open">Status: Open</option>
                  <option value="in_progress">Status: In Progress</option>
                  <option value="completed">Status: Completed (Archive)</option>
                </select>
              </div>

              <form onSubmit={handleAddCategory} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Code (e.g. PRO)"
                  value={newCatCode}
                  onChange={(e) => setNewCatCode(e.target.value)}
                  required
                  className="w-28 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  placeholder="Category Name"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  required
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                />
                <button type="submit" className="px-3 py-1.5 rounded font-semibold bg-zinc-800 hover:bg-zinc-700 text-white">
                  <Plus className="w-3.5 h-3.5 inline mr-1" />
                  Category
                </button>
              </form>

              <form onSubmit={handleAddStage} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  placeholder="Code (SS3)"
                  value={newStgCode}
                  onChange={(e) => setNewStgCode(e.target.value)}
                  required
                  className="bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  placeholder="Stage Name"
                  value={newStgName}
                  onChange={(e) => setNewStgName(e.target.value)}
                  required
                  className="sm:col-span-2 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                />
                <input
                  type="date"
                  value={newStgDate}
                  onChange={(e) => setNewStgDate(e.target.value)}
                  required
                  className="bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 text-white"
                />
                <div className="flex gap-1">
                  <input
                    type="number"
                    placeholder="$"
                    value={newStgPrice}
                    onChange={(e) => setNewStgPrice(e.target.value)}
                    className="w-14 bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-white"
                  />
                  <button type="submit" className="flex-1 px-2 py-1.5 rounded font-semibold bg-zinc-800 hover:bg-zinc-700 text-white">
                    + Stage
                  </button>
                </div>
              </form>

              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <div className="font-semibold text-zinc-300">
                  Stage × Category Eligibility Matrix (Inherited by Default)
                </div>
                {eventDetail.stages?.length === 0 || eventDetail.categories?.length === 0 ? (
                  <p className="text-zinc-500">Add categories and stages above to configure stage eligibility.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border border-zinc-800">
                      <thead className="bg-zinc-950 text-zinc-400">
                        <tr>
                          <th className="p-2 border-b border-zinc-800">Stage</th>
                          {eventDetail.categories.map((cat: any) => (
                            <th key={cat.id} className="p-2 border-b border-zinc-800 text-center">
                              {cat.code}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800">
                        {eventDetail.stages.map((stg: any) => (
                          <tr key={stg.id}>
                            <td className="p-2 font-semibold text-white">
                              {stg.code} — {stg.name}
                            </td>
                            {eventDetail.categories.map((cat: any) => (
                              <td key={cat.id} className="p-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={stg.category_ids.includes(cat.id)}
                                  onChange={() => handleToggleStageCategory(stg, cat.id)}
                                  className="accent-amber-500 cursor-pointer"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
