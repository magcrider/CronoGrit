import React, { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Lock } from 'lucide-react'
import { apiFetch, sportLabel } from '../lib/api'
import { useSession } from '../context/SessionContext'
import { useChampionship } from '../components/ChampionshipLayout'

export function EventRegister() {
  const { eventId: rawEventId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { currentUser, canManageChampionship } = useSession()
  const { championship, reloadChampionship } = useChampionship()

  const accent = championship?.accent_color || '#f59e0b'

  const [event, setEvent] = useState<any>(null)
  const [teams, setTeams] = useState<any[]>([])

  const [categoryId, setCategoryId] = useState<number | ''>('')
  const [teamId, setTeamId] = useState<number | ''>('')
  const [participationType, setParticipationType] = useState<'competitive' | 'touring'>('competitive')
  const [vehicleBrand, setVehicleBrand] = useState('')
  const [vehicleModel, setVehicleModel] = useState('')
  const [selectedStages, setSelectedStages] = useState<number[]>([])
  const [formAnswers, setFormAnswers] = useState<Record<string, string>>({})
  const [paymentReference, setPaymentReference] = useState('')

  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    apiFetch(`/events/${rawEventId}`).then((ev) => {
      setEvent(ev)
      if (ev.categories?.length > 0) {
        const firstCatId = ev.categories[0].id
        setCategoryId(firstCatId)
        const eligible = ev.stages
          .filter((s: any) => s.category_ids.includes(firstCatId))
          .map((s: any) => s.id)
        setSelectedStages(eligible)
      }
    })
    apiFetch('/teams').then(setTeams)
  }, [rawEventId])

  useEffect(() => {
    if (currentUser?.team_id) {
      setTeamId(currentUser.team_id)
    }
  }, [currentUser])

  if (!event) {
    return <div className="text-sm text-zinc-400 py-10">Loading registration form...</div>
  }

  if (!currentUser) {
    const redirectParam = encodeURIComponent(location.pathname)
    return (
      <div className="max-w-lg mx-auto bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-4">
        <Lock className="w-10 h-10 mx-auto" style={{ color: accent }} />
        <h2 className="text-xl font-bold text-white">Account Required to Enter Events</h2>
        <p className="text-xs text-zinc-400">
          Visitors can explore public schedules and results, but you need a CronoGrit participant account to register for <strong className="text-white">{event.name}</strong>.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to={`/login?redirect=${redirectParam}`}
            className="px-4 py-2 rounded text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-white"
          >
            Sign In
          </Link>
          <Link
            to={`/register?redirect=${redirectParam}`}
            className="px-4 py-2 rounded text-xs font-bold text-zinc-950"
            style={{ backgroundColor: accent }}
          >
            Create Account
          </Link>
        </div>
      </div>
    )
  }

  const eligibleStageIds = event.stages
    .filter((s: any) => !categoryId || s.category_ids.includes(Number(categoryId)))
    .map((s: any) => s.id)

  const handleCategoryChange = (nextCatId: number) => {
    setCategoryId(nextCatId)
    const allowed = event.stages
      .filter((s: any) => s.category_ids.includes(nextCatId))
      .map((s: any) => s.id)
    setSelectedStages((prev) => {
      const filtered = prev.filter((sid) => allowed.includes(sid))
      return filtered.length > 0 ? filtered : allowed
    })
  }

  const toggleStage = (stageId: number) => {
    if (!eligibleStageIds.includes(stageId)) return
    setSelectedStages((prev) =>
      prev.includes(stageId) ? prev.filter((s) => s !== stageId) : [...prev, stageId]
    )
  }

  const allEligibleSelected =
    eligibleStageIds.length > 0 && eligibleStageIds.every((sid: number) => selectedStages.includes(sid))

  const calculatedPrice = allEligibleSelected
    ? event.full_price
    : event.stages
        .filter((s: any) => selectedStages.includes(s.id))
        .reduce((acc: number, s: any) => acc + Number(s.stage_price || 0), 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    try {
      await apiFetch(`/events/${event.id}/registrations`, {
        method: 'POST',
        body: JSON.stringify({
          category_id: Number(categoryId),
          team_id: teamId ? Number(teamId) : null,
          participation_type: participationType,
          vehicle_brand: vehicleBrand,
          vehicle_model: vehicleModel,
          stage_ids: selectedStages,
          form_answers: formAnswers,
          payment_amount: calculatedPrice,
          payment_reference: paymentReference,
        }),
      })

      await reloadChampionship()
      setSubmitted(true)
    } catch (err: any) {
      setError(err.message)
    }
  }

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-4">
        <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
        <h2 className="text-xl font-bold">Registration Submitted</h2>
        <p className="text-sm text-zinc-400">
          Your entry for <strong className="text-white">{event.name}</strong> has been queued for approval by {championship.name} Race Control.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={() => navigate(`/${championship.slug}/events/${event.id}`)}
            className="px-4 py-2 rounded text-xs font-bold text-zinc-950"
            style={{ backgroundColor: accent }}
          >
            Go to Race Center
          </button>
          {canManageChampionship(championship.id) && (
            <Link
              to={`/${championship.slug}/control`}
              className="px-4 py-2 rounded text-xs font-medium bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            >
              Open Race Control
            </Link>
          )}
        </div>
      </div>
    )
  }

  const showEquipment = event.sport_type !== 'trail_run'

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <Link
          to={`/${championship.slug}/events/${event.id}`}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to {event.name}
        </Link>
        <div className="mt-2 flex items-center gap-2">
          <span
            className="text-xs px-2 py-0.5 rounded font-bold"
            style={{ backgroundColor: `${accent}22`, color: accent }}
          >
            {sportLabel(event.sport_type)}
          </span>
          <span className="text-xs text-zinc-400">{event.location}</span>
        </div>
        <h1 className="text-2xl font-bold mt-1">{event.name} — Event Registration</h1>
      </div>

      {error && <div className="p-3 rounded bg-red-500/15 border border-red-500/30 text-xs text-red-300">{error}</div>}

      <form onSubmit={handleSubmit} className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-6 space-y-6">
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase text-zinc-500 font-semibold">Registering Account</div>
            <div className="text-sm font-bold text-white">{currentUser.name}</div>
            <div className="text-xs text-zinc-400">{currentUser.email}</div>
          </div>
          <span className="text-xs uppercase font-bold px-2.5 py-1 rounded bg-zinc-900 text-zinc-300">
            {currentUser.role}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">Category</label>
            <select
              value={categoryId}
              onChange={(e) => handleCategoryChange(Number(e.target.value))}
              required
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
            >
              {event.categories.map((cat: any) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code} — {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">Team (Optional)</label>
            <select
              value={teamId}
              onChange={(e) => setTeamId(e.target.value ? Number(e.target.value) : '')}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
            >
              <option value="">Independent / Privateer</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">Participation Mode</label>
            <select
              value={participationType}
              onChange={(e) => setParticipationType(e.target.value as any)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
            >
              <option value="competitive">Competitive (Crono)</option>
              <option value="touring">Touring (Non-Timed)</option>
            </select>
          </div>
        </div>

        {showEquipment && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Vehicle / Bike Brand
              </label>
              <input
                type="text"
                placeholder="e.g. Honda, KTM, Specialized"
                value={vehicleBrand}
                onChange={(e) => setVehicleBrand(e.target.value)}
                required
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Model / Reference
              </label>
              <input
                type="text"
                placeholder="e.g. CRF 300 Rally, Epic Evo"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                required
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Select Stages to Enter
            </label>
            <button
              type="button"
              onClick={() => setSelectedStages(eligibleStageIds)}
              className="text-xs hover:underline"
              style={{ color: accent }}
            >
              Select All Eligible ({event.currency} {event.full_price})
            </button>
          </div>

          <div className="space-y-2">
            {event.stages.map((stg: any) => {
              const allowed = eligibleStageIds.includes(stg.id)
              const checked = selectedStages.includes(stg.id)
              return (
                <label
                  key={stg.id}
                  className={`flex items-center justify-between p-3 rounded border text-sm ${
                    !allowed
                      ? 'bg-zinc-950/40 border-zinc-900 text-zinc-600 cursor-not-allowed'
                      : checked
                      ? 'bg-zinc-950 border-zinc-600 text-white cursor-pointer'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-300 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      disabled={!allowed}
                      checked={checked}
                      onChange={() => toggleStage(stg.id)}
                      className="accent-amber-500"
                    />
                    <div>
                      <div className="font-semibold">
                        {stg.code} — {stg.name}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {stg.stage_date} • {stg.distance_km} km
                        {!allowed && ' • Not open to selected category'}
                      </div>
                    </div>
                  </div>
                  <span className="mono-time text-xs font-semibold">
                    {event.currency} {stg.stage_price}
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        {event.form_fields?.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-zinc-800">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Event Technical & Safety Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {event.form_fields.map((field: any) => (
                <div key={field.key}>
                  <label className="block text-xs text-zinc-300 mb-1">
                    {field.label} {field.required && <span style={{ color: accent }}>*</span>}
                  </label>
                  <input
                    type="text"
                    required={Boolean(field.required)}
                    value={formAnswers[field.key] || ''}
                    onChange={(e) => setFormAnswers({ ...formAnswers, [field.key]: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Payment Evidence / Transfer Reference
            </label>
            <input
              type="text"
              required
              placeholder="e.g. TRX-994821 / Bank Receipt ID"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded p-3 flex items-center justify-between">
            <div>
              <div className="text-xs text-zinc-400">Entry Fee Due</div>
              <div className="text-lg font-bold mono-time" style={{ color: accent }}>
                {event.currency} {calculatedPrice}
              </div>
            </div>
            <button
              type="submit"
              disabled={selectedStages.length === 0}
              className="px-4 py-2 rounded text-xs font-bold disabled:opacity-40 text-zinc-950"
              style={{ backgroundColor: accent }}
            >
              Submit Entry
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
