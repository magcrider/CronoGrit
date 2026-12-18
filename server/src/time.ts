import { db } from './db.js'

export function parseHMS(value?: string | null): number | null {
  if (!value || !value.trim()) return null
  const clean = value.trim()
  const parts = clean.split(':')
  if (parts.length < 2 || parts.length > 3) return null

  const hours = Number(parts[0])
  const minutes = Number(parts[1])
  const secParts = (parts[2] ?? '0').split('.')
  const seconds = Number(secParts[0])
  const millis = secParts[1] ? Number(secParts[1].padEnd(3, '0').slice(0, 3)) : 0

  if ([hours, minutes, seconds, millis].some((n) => Number.isNaN(n) || n < 0)) {
    return null
  }

  return ((hours * 3600 + minutes * 60 + seconds) * 1000) + millis
}

export function formatHMS(ms?: number | null): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return ''
  const sign = ms < 0 ? '-' : ''
  const abs = Math.abs(Math.round(ms))
  const totalSeconds = Math.floor(abs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  return `${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function recalculateStageResult(stageDepartureId: number) {
  const dep = db.prepare(`
    SELECT id, confirmed_start_time, status
    FROM stage_departures
    WHERE id = ?
  `).get(stageDepartureId) as any

  if (!dep) return null

  let result = db.prepare(`
    SELECT * FROM stage_results WHERE stage_departure_id = ?
  `).get(stageDepartureId) as any

  if (!result) {
    const info = db.prepare(`
      INSERT INTO stage_results (stage_departure_id) VALUES (?)
    `).run(stageDepartureId)
    result = db.prepare(`SELECT * FROM stage_results WHERE id = ?`).get(info.lastInsertRowid)
  }

  const adjustments = db.prepare(`
    SELECT kind, category, duration_ms
    FROM time_adjustments
    WHERE stage_result_id = ?
  `).all(result.id) as any[]

  let speedPenalty = 0
  let waypointPenalty = 0
  let otherPenalty = 0
  let timeCredit = 0

  for (const adj of adjustments) {
    if (adj.kind === 'credit') {
      timeCredit += adj.duration_ms
    } else if (adj.category === 'speed') {
      speedPenalty += adj.duration_ms
    } else if (adj.category === 'waypoint') {
      waypointPenalty += adj.duration_ms
    } else {
      otherPenalty += adj.duration_ms
    }
  }

  const startMs = parseHMS(dep.confirmed_start_time)
  const finishMs = parseHMS(result.finish_time)

  let elapsedMs: number | null = null
  let netTimeMs: number | null = null

  if (startMs !== null && finishMs !== null) {
    elapsedMs = finishMs >= startMs ? finishMs - startMs : (finishMs + 86400000) - startMs
    netTimeMs = Math.max(0, elapsedMs + speedPenalty + waypointPenalty + otherPenalty - timeCredit)
  }

  db.prepare(`
    UPDATE stage_results
    SET elapsed_ms = ?,
        speed_penalty_ms = ?,
        waypoint_penalty_ms = ?,
        other_penalty_ms = ?,
        time_credit_ms = ?,
        net_time_ms = ?
    WHERE id = ?
  `).run(elapsedMs, speedPenalty, waypointPenalty, otherPenalty, timeCredit, netTimeMs, result.id)

  return db.prepare(`SELECT * FROM stage_results WHERE id = ?`).get(result.id)
}

export function syncDeparturesForRegistration(registrationId: number) {
  const reg = db.prepare(`
    SELECT id, event_id, category_id, status
    FROM registrations
    WHERE id = ?
  `).get(registrationId) as any

  if (!reg || reg.status !== 'approved') return

  const selectedStages = db.prepare(`
    SELECT rs.stage_id
    FROM registration_stages rs
    JOIN stage_categories sc ON sc.stage_id = rs.stage_id AND sc.category_id = ?
    JOIN stages s ON s.id = rs.stage_id
    WHERE rs.registration_id = ?
    ORDER BY s.stage_order ASC
  `).all(reg.category_id, reg.id) as any[]

  for (const row of selectedStages) {
    const existing = db.prepare(`
      SELECT id FROM stage_departures WHERE stage_id = ? AND registration_id = ?
    `).get(row.stage_id, reg.id)

    if (!existing) {
      const maxOrderRow = db.prepare(`
        SELECT COALESCE(MAX(start_order), 0) as max_order
        FROM stage_departures
        WHERE stage_id = ?
      `).get(row.stage_id) as any

      const nextOrder = (maxOrderRow?.max_order ?? 0) + 1
      const baseInspectMinutes = 6 * 60 + nextOrder
      const baseStartMinutes = 8 * 60 + nextOrder
      const hrt = `${String(Math.floor(baseInspectMinutes / 60)).padStart(2, '0')}:${String(baseInspectMinutes % 60).padStart(2, '0')}:00`
      const hsp = `${String(Math.floor(baseStartMinutes / 60)).padStart(2, '0')}:${String(baseStartMinutes % 60).padStart(2, '0')}:00`

      const depInsert = db.prepare(`
        INSERT INTO stage_departures (
          stage_id, registration_id, start_order, tech_inspection_time, scheduled_start_time, is_authorized, status
        ) VALUES (?, ?, ?, ?, ?, 0, 'scheduled')
      `).run(row.stage_id, reg.id, nextOrder, hrt, hsp)

      db.prepare(`
        INSERT INTO stage_results (stage_departure_id) VALUES (?)
      `).run(depInsert.lastInsertRowid)
    }
  }
}
