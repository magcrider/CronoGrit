import { Router } from 'express'
import { db } from '../db.js'
import { parseHMS, recalculateStageResult, syncDeparturesForRegistration } from '../time.js'

export const apiRouter = Router()

const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true })
})

apiRouter.get('/users', (_req, res) => {
  const users = db.prepare(`
    SELECT u.*,
           tm.team_id,
           tm.member_role,
           t.name as team_name
    FROM users u
    LEFT JOIN team_members tm ON tm.user_id = u.id
    LEFT JOIN teams t ON t.id = tm.team_id
    ORDER BY
      CASE u.role
        WHEN 'admin' THEN 1
        WHEN 'competitor' THEN 2
        WHEN 'crew' THEN 3
        ELSE 4
      END,
      u.name ASC
  `).all()
  res.json(users)
})

apiRouter.post('/users', (req, res) => {
  const { name, email, phone = '', role = 'competitor', team_id } = req.body as any
  if (!name || !email) {
    res.status(400).json({ error: 'Name and email are required' })
    return
  }

  try {
    const info = db.prepare(`
      INSERT INTO users (name, email, phone, role)
      VALUES (?, ?, ?, ?)
    `).run(name.trim(), email.trim().toLowerCase(), phone.trim(), role)

    if (team_id) {
      const memberRole = role === 'crew' ? 'crew' : 'competitor'
      db.prepare(`
        INSERT OR REPLACE INTO team_members (team_id, user_id, member_role)
        VALUES (?, ?, ?)
      `).run(Number(team_id), info.lastInsertRowid, memberRole)
    }

    const created = db.prepare(`SELECT * FROM users WHERE id = ?`).get(info.lastInsertRowid)
    res.status(201).json(created)
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Could not create user' })
  }
})

apiRouter.get('/teams', (_req, res) => {
  const teams = db.prepare(`SELECT * FROM teams ORDER BY name ASC`).all() as any[]
  const members = db.prepare(`
    SELECT tm.team_id, tm.member_role, u.id as user_id, u.name, u.email, u.role
    FROM team_members tm
    JOIN users u ON u.id = tm.user_id
    ORDER BY u.name ASC
  `).all() as any[]

  const result = teams.map((team) => ({
    ...team,
    members: members.filter((m) => m.team_id === team.id),
  }))

  res.json(result)
})

apiRouter.post('/teams', (req, res) => {
  const { name, country = '' } = req.body as any
  if (!name) {
    res.status(400).json({ error: 'Team name is required' })
    return
  }
  try {
    const info = db.prepare(`INSERT INTO teams (name, country) VALUES (?, ?)`).run(name.trim(), country.trim())
    const team = db.prepare(`SELECT * FROM teams WHERE id = ?`).get(info.lastInsertRowid)
    res.status(201).json({ ...(team as any), members: [] })
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
})

apiRouter.get('/championships', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*,
           (SELECT COUNT(*) FROM events e WHERE e.championship_id = c.id) as event_count
    FROM championships c
    ORDER BY c.season_year DESC, c.id DESC
  `).all()
  res.json(rows)
})

apiRouter.post('/championships', (req, res) => {
  const { name, description = '', season_year, sport_type = 'rally_raid' } = req.body as any
  if (!name || !season_year) {
    res.status(400).json({ error: 'Name and season_year are required' })
    return
  }
  const info = db.prepare(`
    INSERT INTO championships (name, description, season_year, sport_type)
    VALUES (?, ?, ?, ?)
  `).run(name.trim(), description.trim(), Number(season_year), sport_type)

  res.status(201).json(db.prepare(`SELECT * FROM championships WHERE id = ?`).get(info.lastInsertRowid))
})

function computeEventStandingsData(eventId: number) {
  const event = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any
  if (!event) return null

  const stages = db.prepare(`
    SELECT * FROM stages WHERE event_id = ? ORDER BY stage_order ASC
  `).all(eventId) as any[]

  const stageCategories = db.prepare(`
    SELECT sc.stage_id, sc.category_id
    FROM stage_categories sc
    JOIN stages s ON s.id = sc.stage_id
    WHERE s.event_id = ?
  `).all(eventId) as any[]

  const registrations = db.prepare(`
    SELECT r.*,
           u.name as competitor_name,
           u.email as competitor_email,
           c.name as category_name,
           c.code as category_code,
           t.name as team_name
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    JOIN categories c ON c.id = r.category_id
    LEFT JOIN teams t ON t.id = r.team_id
    WHERE r.event_id = ? AND r.status = 'approved'
    ORDER BY COALESCE(r.race_number, 9999) ASC, u.name ASC
  `).all(eventId) as any[]

  const departures = db.prepare(`
    SELECT sd.*,
           sr.finish_time,
           sr.elapsed_ms,
           sr.speed_penalty_ms,
           sr.waypoint_penalty_ms,
           sr.other_penalty_ms,
           sr.time_credit_ms,
           sr.net_time_ms,
           sr.is_official
    FROM stage_departures sd
    JOIN stages s ON s.id = sd.stage_id
    LEFT JOIN stage_results sr ON sr.stage_departure_id = sd.id
    WHERE s.event_id = ?
  `).all(eventId) as any[]

  const entries = registrations.map((reg) => {
    const requiredStageIds = stages
      .filter((stg) => stageCategories.some((sc) => sc.stage_id === stg.id && sc.category_id === reg.category_id))
      .map((stg) => stg.id)

    const regDeps = departures.filter((d) => d.registration_id === reg.id)

    let completedRequiredStages = 0
    let completedAnyStages = 0
    let totalElapsedMs = 0
    let totalPenaltyMs = 0
    let totalCreditMs = 0
    let totalNetMs = 0
    let hasDisqualificationOrDnf = false

    const stageBreakdown = stages.map((stg) => {
      const dep = regDeps.find((d) => d.stage_id === stg.id)
      const eligible = requiredStageIds.includes(stg.id)
      if (!dep) {
        return {
          stage_id: stg.id,
          stage_code: stg.code,
          eligible,
          entered: false,
          status: eligible ? 'not_entered' : 'n/a',
          net_time_ms: null,
        }
      }

      if (['dnf', 'dns', 'dsq'].includes(dep.status)) {
        if (eligible) hasDisqualificationOrDnf = true
        return {
          stage_id: stg.id,
          stage_code: stg.code,
          eligible,
          entered: true,
          status: dep.status,
          net_time_ms: null,
        }
      }

      if (dep.status === 'finished' && dep.net_time_ms !== null && dep.net_time_ms !== undefined) {
        completedAnyStages += 1
        if (eligible) completedRequiredStages += 1
        totalElapsedMs += dep.elapsed_ms ?? 0
        totalPenaltyMs += (dep.speed_penalty_ms ?? 0) + (dep.waypoint_penalty_ms ?? 0) + (dep.other_penalty_ms ?? 0)
        totalCreditMs += dep.time_credit_ms ?? 0
        totalNetMs += dep.net_time_ms
      }

      return {
        stage_id: stg.id,
        stage_code: stg.code,
        eligible,
        entered: true,
        status: dep.status,
        net_time_ms: dep.net_time_ms ?? null,
      }
    })

    const isFullFinisher =
      reg.participation_type === 'competitive' &&
      requiredStageIds.length > 0 &&
      completedRequiredStages === requiredStageIds.length &&
      !hasDisqualificationOrDnf

    return {
      registration_id: reg.id,
      user_id: reg.user_id,
      race_number: reg.race_number,
      competitor_name: reg.competitor_name,
      category_id: reg.category_id,
      category_code: reg.category_code,
      category_name: reg.category_name,
      team_id: reg.team_id,
      team_name: reg.team_name,
      participation_type: reg.participation_type,
      vehicle_brand: reg.vehicle_brand,
      vehicle_model: reg.vehicle_model,
      required_stages_count: requiredStageIds.length,
      completed_stages_count: completedAnyStages,
      is_full_finisher: isFullFinisher,
      total_elapsed_ms: completedAnyStages > 0 ? totalElapsedMs : null,
      total_penalty_ms: totalPenaltyMs,
      total_credit_ms: totalCreditMs,
      total_net_ms: completedAnyStages > 0 ? totalNetMs : null,
      stages: stageBreakdown,
    }
  })

  const classified = entries
    .filter((e) => e.is_full_finisher && e.total_net_ms !== null)
    .sort((a, b) => (a.total_net_ms ?? 0) - (b.total_net_ms ?? 0))

  const partialOrUnclassified = entries
    .filter((e) => !e.is_full_finisher)
    .sort((a, b) => {
      if (b.completed_stages_count !== a.completed_stages_count) {
        return b.completed_stages_count - a.completed_stages_count
      }
      return (a.total_net_ms ?? Number.MAX_SAFE_INTEGER) - (b.total_net_ms ?? Number.MAX_SAFE_INTEGER)
    })

  const leaderTime = classified[0]?.total_net_ms ?? null
  const categoryCounters: Record<number, number> = {}
  const categoryLeaders: Record<number, number> = {}

  const rankedClassified = classified.map((entry, idx) => {
    const catId = entry.category_id
    categoryCounters[catId] = (categoryCounters[catId] ?? 0) + 1
    if (categoryLeaders[catId] === undefined && entry.total_net_ms !== null) {
      categoryLeaders[catId] = entry.total_net_ms
    }
    const catRank = categoryCounters[catId]
    const points = F1_POINTS[catRank - 1] ?? 0

    return {
      ...entry,
      overall_rank: idx + 1,
      category_rank: catRank,
      gap_to_leader_ms: leaderTime !== null && entry.total_net_ms !== null ? entry.total_net_ms - leaderTime : 0,
      gap_to_category_ms:
        categoryLeaders[catId] !== undefined && entry.total_net_ms !== null
          ? entry.total_net_ms - categoryLeaders[catId]
          : 0,
      points,
    }
  })

  const unranked = partialOrUnclassified.map((entry) => ({
    ...entry,
    overall_rank: null,
    category_rank: null,
    gap_to_leader_ms: null,
    gap_to_category_ms: null,
    points: 0,
  }))

  const teamMap = new Map<number, any>()
  for (const row of rankedClassified) {
    if (!row.team_id) continue
    const current = teamMap.get(row.team_id) || {
      team_id: row.team_id,
      team_name: row.team_name,
      points: 0,
      classified_count: 0,
      combined_net_ms: 0,
    }
    current.points += row.points
    current.classified_count += 1
    current.combined_net_ms += row.total_net_ms ?? 0
    teamMap.set(row.team_id, current)
  }

  const teamStandings = Array.from(teamMap.values())
    .sort((a, b) => b.points - a.points || a.combined_net_ms - b.combined_net_ms)
    .map((t, index) => ({ ...t, rank: index + 1 }))

  return {
    event,
    stages,
    standings: [...rankedClassified, ...unranked],
    team_standings: teamStandings,
  }
}

apiRouter.get('/championships/:id/summary', (req, res) => {
  const champId = Number(req.params.id)
  const championship = db.prepare(`SELECT * FROM championships WHERE id = ?`).get(champId) as any
  if (!championship) {
    res.status(404).json({ error: 'Championship not found' })
    return
  }

  const events = db.prepare(`
    SELECT * FROM events WHERE championship_id = ? ORDER BY start_date ASC
  `).all(champId) as any[]

  const riderTotals = new Map<number, any>()
  const teamTotals = new Map<number, any>()

  for (const ev of events) {
    const evData = computeEventStandingsData(ev.id)
    if (!evData) continue

    for (const row of evData.standings) {
      if (!row.overall_rank) continue
      const existing = riderTotals.get(row.user_id) || {
        user_id: row.user_id,
        competitor_name: row.competitor_name,
        team_id: row.team_id,
        team_name: row.team_name,
        category_name: row.category_name,
        points: 0,
        events_scored: 0,
        best_overall_rank: row.overall_rank,
      }
      existing.points += row.points
      existing.events_scored += 1
      existing.best_overall_rank = Math.min(existing.best_overall_rank, row.overall_rank)
      riderTotals.set(row.user_id, existing)
    }

    for (const tm of evData.team_standings) {
      const existingTm = teamTotals.get(tm.team_id) || {
        team_id: tm.team_id,
        team_name: tm.team_name,
        points: 0,
        classified_entries: 0,
      }
      existingTm.points += tm.points
      existingTm.classified_entries += tm.classified_count
      teamTotals.set(tm.team_id, existingTm)
    }
  }

  const competitorStandings = Array.from(riderTotals.values())
    .sort((a, b) => b.points - a.points || a.best_overall_rank - b.best_overall_rank)
    .map((item, idx) => ({ ...item, rank: idx + 1 }))

  const teamStandings = Array.from(teamTotals.values())
    .sort((a, b) => b.points - a.points || b.classified_entries - a.classified_entries)
    .map((item, idx) => ({ ...item, rank: idx + 1 }))

  res.json({
    championship,
    events,
    competitor_standings: competitorStandings,
    team_standings: teamStandings,
  })
})

apiRouter.get('/events', (_req, res) => {
  const events = db.prepare(`
    SELECT e.*,
           c.name as championship_name,
           (SELECT COUNT(*) FROM stages s WHERE s.event_id = e.id) as stage_count,
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'approved') as approved_registrations,
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'pending') as pending_registrations
    FROM events e
    LEFT JOIN championships c ON c.id = e.championship_id
    ORDER BY e.start_date ASC
  `).all() as any[]

  res.json(
    events.map((e) => ({
      ...e,
      form_fields: JSON.parse(e.form_fields_json || '[]'),
    }))
  )
})

apiRouter.get('/events/:id', (req, res) => {
  const eventId = Number(req.params.id)
  const event = db.prepare(`
    SELECT e.*, c.name as championship_name
    FROM events e
    LEFT JOIN championships c ON c.id = e.championship_id
    WHERE e.id = ?
  `).get(eventId) as any

  if (!event) {
    res.status(404).json({ error: 'Event not found' })
    return
  }

  const categories = db.prepare(`
    SELECT * FROM categories WHERE event_id = ? ORDER BY id ASC
  `).all(eventId)

  const stages = db.prepare(`
    SELECT s.*,
           (SELECT COUNT(*) FROM stage_departures sd WHERE sd.stage_id = s.id) as departure_count
    FROM stages s
    WHERE s.event_id = ?
    ORDER BY s.stage_order ASC
  `).all(eventId) as any[]

  const stageCatRows = db.prepare(`
    SELECT sc.stage_id, sc.category_id
    FROM stage_categories sc
    JOIN stages s ON s.id = sc.stage_id
    WHERE s.event_id = ?
  `).all(eventId) as any[]

  const enrichedStages = stages.map((stg) => ({
    ...stg,
    category_ids: stageCatRows.filter((r) => r.stage_id === stg.id).map((r) => r.category_id),
  }))

  res.json({
    ...event,
    form_fields: JSON.parse(event.form_fields_json || '[]'),
    categories,
    stages: enrichedStages,
  })
})

apiRouter.post('/events', (req, res) => {
  const body = req.body as any
  if (!body.name || !body.location || !body.start_date || !body.end_date) {
    res.status(400).json({ error: 'Missing required event fields' })
    return
  }

  const info = db.prepare(`
    INSERT INTO events (
      championship_id, name, subtitle, description, location, sport_type,
      start_date, end_date, registration_closes_at, full_price, currency,
      rules_url, form_fields_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    body.championship_id ? Number(body.championship_id) : null,
    body.name.trim(),
    (body.subtitle || '').trim(),
    (body.description || '').trim(),
    body.location.trim(),
    body.sport_type || 'rally_raid',
    body.start_date,
    body.end_date,
    body.registration_closes_at || body.start_date,
    Number(body.full_price || 0),
    body.currency || 'USD',
    body.rules_url || '',
    JSON.stringify(body.form_fields || []),
    body.status || 'open'
  )

  res.status(201).json(db.prepare(`SELECT * FROM events WHERE id = ?`).get(info.lastInsertRowid))
})

apiRouter.patch('/events/:id', (req, res) => {
  const eventId = Number(req.params.id)
  const existing = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any
  if (!existing) {
    res.status(404).json({ error: 'Event not found' })
    return
  }

  const b = req.body as any
  db.prepare(`
    UPDATE events
    SET name = ?,
        subtitle = ?,
        description = ?,
        location = ?,
        sport_type = ?,
        start_date = ?,
        end_date = ?,
        registration_closes_at = ?,
        full_price = ?,
        status = ?,
        form_fields_json = ?
    WHERE id = ?
  `).run(
    b.name ?? existing.name,
    b.subtitle ?? existing.subtitle,
    b.description ?? existing.description,
    b.location ?? existing.location,
    b.sport_type ?? existing.sport_type,
    b.start_date ?? existing.start_date,
    b.end_date ?? existing.end_date,
    b.registration_closes_at ?? existing.registration_closes_at,
    b.full_price !== undefined ? Number(b.full_price) : existing.full_price,
    b.status ?? existing.status,
    b.form_fields ? JSON.stringify(b.form_fields) : existing.form_fields_json,
    eventId
  )

  res.json(db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId))
})

apiRouter.post('/events/:id/categories', (req, res) => {
  const eventId = Number(req.params.id)
  const { code, name } = req.body as any
  if (!code || !name) {
    res.status(400).json({ error: 'Category code and name required' })
    return
  }

  const info = db.prepare(`
    INSERT INTO categories (event_id, code, name) VALUES (?, ?, ?)
  `).run(eventId, code.trim().toUpperCase(), name.trim())

  const eventStages = db.prepare(`SELECT id FROM stages WHERE event_id = ?`).all(eventId) as any[]
  const insertInherit = db.prepare(`INSERT OR IGNORE INTO stage_categories (stage_id, category_id) VALUES (?, ?)`)
  for (const stg of eventStages) {
    insertInherit.run(stg.id, info.lastInsertRowid)
  }

  res.status(201).json(db.prepare(`SELECT * FROM categories WHERE id = ?`).get(info.lastInsertRowid))
})

apiRouter.post('/events/:id/stages', (req, res) => {
  const eventId = Number(req.params.id)
  const { code, name, stage_order, stage_date, distance_km = 0, stage_price = 0 } = req.body as any
  if (!code || !name || !stage_date) {
    res.status(400).json({ error: 'Stage code, name, and date are required' })
    return
  }

  const maxOrder = db.prepare(`SELECT COALESCE(MAX(stage_order), 0) as m FROM stages WHERE event_id = ?`).get(eventId) as any
  const order = stage_order ? Number(stage_order) : (maxOrder?.m ?? 0) + 1

  const info = db.prepare(`
    INSERT INTO stages (event_id, code, name, stage_order, stage_date, distance_km, stage_price)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(eventId, code.trim().toUpperCase(), name.trim(), order, stage_date, Number(distance_km), Number(stage_price))

  const eventCats = db.prepare(`SELECT id FROM categories WHERE event_id = ?`).all(eventId) as any[]
  const insertInherit = db.prepare(`INSERT OR IGNORE INTO stage_categories (stage_id, category_id) VALUES (?, ?)`)
  for (const cat of eventCats) {
    insertInherit.run(info.lastInsertRowid, cat.id)
  }

  res.status(201).json({
    ...(db.prepare(`SELECT * FROM stages WHERE id = ?`).get(info.lastInsertRowid) as any),
    category_ids: eventCats.map((c) => c.id),
  })
})

apiRouter.put('/stages/:stageId/categories', (req, res) => {
  const stageId = Number(req.params.stageId)
  const { category_ids } = req.body as any
  if (!Array.isArray(category_ids)) {
    res.status(400).json({ error: 'category_ids array required' })
    return
  }

  const tx = db.transaction((ids: number[]) => {
    db.prepare(`DELETE FROM stage_categories WHERE stage_id = ?`).run(stageId)
    const stmt = db.prepare(`INSERT INTO stage_categories (stage_id, category_id) VALUES (?, ?)`)
    for (const cid of ids) {
      stmt.run(stageId, Number(cid))
    }
  })

  tx(category_ids)
  res.json({ stage_id: stageId, category_ids: category_ids.map(Number) })
})

apiRouter.get('/events/:id/registrations', (req, res) => {
  const eventId = Number(req.params.id)
  const regs = db.prepare(`
    SELECT r.*,
           u.name as competitor_name,
           u.email as competitor_email,
           u.phone as competitor_phone,
           c.name as category_name,
           c.code as category_code,
           t.name as team_name
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    JOIN categories c ON c.id = r.category_id
    LEFT JOIN teams t ON t.id = r.team_id
    WHERE r.event_id = ?
    ORDER BY
      CASE r.status WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END,
      COALESCE(r.race_number, 9999) ASC,
      r.id DESC
  `).all(eventId) as any[]

  const regStages = db.prepare(`
    SELECT rs.registration_id, s.id as stage_id, s.code, s.name
    FROM registration_stages rs
    JOIN stages s ON s.id = rs.stage_id
    WHERE s.event_id = ?
    ORDER BY s.stage_order ASC
  `).all(eventId) as any[]

  res.json(
    regs.map((r) => ({
      ...r,
      form_answers: JSON.parse(r.form_answers_json || '{}'),
      stages: regStages.filter((s) => s.registration_id === r.id),
    }))
  )
})

apiRouter.post('/events/:id/registrations', (req, res) => {
  const eventId = Number(req.params.id)
  const body = req.body as any

  if (!body.user_id || !body.category_id || !Array.isArray(body.stage_ids) || body.stage_ids.length === 0) {
    res.status(400).json({ error: 'Competitor, category, and at least one stage are required' })
    return
  }

  try {
    const tx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO registrations (
          event_id, user_id, category_id, team_id, participation_type,
          vehicle_brand, vehicle_model, form_answers_json, payment_amount, payment_reference, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(
        eventId,
        Number(body.user_id),
        Number(body.category_id),
        body.team_id ? Number(body.team_id) : null,
        body.participation_type || 'competitive',
        (body.vehicle_brand || '').trim(),
        (body.vehicle_model || '').trim(),
        JSON.stringify(body.form_answers || {}),
        Number(body.payment_amount || 0),
        (body.payment_reference || '').trim()
      )

      const insertStage = db.prepare(`INSERT INTO registration_stages (registration_id, stage_id) VALUES (?, ?)`)
      for (const sid of body.stage_ids) {
        insertStage.run(info.lastInsertRowid, Number(sid))
      }

      return info.lastInsertRowid
    })

    const newId = tx()
    res.status(201).json(db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(newId))
  } catch (err: any) {
    res.status(400).json({ error: err.message?.includes('UNIQUE') ? 'Competitor is already registered for this event' : err.message })
  }
})

apiRouter.patch('/registrations/:id/review', (req, res) => {
  const regId = Number(req.params.id)
  const { status, race_number } = req.body as any

  const reg = db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(regId) as any
  if (!reg) {
    res.status(404).json({ error: 'Registration not found' })
    return
  }

  let assignedNumber = race_number !== undefined && race_number !== '' ? Number(race_number) : reg.race_number
  if (status === 'approved' && !assignedNumber) {
    const maxNum = db.prepare(`
      SELECT COALESCE(MAX(race_number), 100) as m FROM registrations WHERE event_id = ?
    `).get(reg.event_id) as any
    assignedNumber = (maxNum?.m ?? 100) + 1
  }

  db.prepare(`
    UPDATE registrations
    SET status = ?, race_number = ?
    WHERE id = ?
  `).run(status ?? reg.status, assignedNumber, regId)

  if ((status ?? reg.status) === 'approved') {
    syncDeparturesForRegistration(regId)
  }

  res.json(db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(regId))
})

apiRouter.get('/stages/:stageId/departures', (req, res) => {
  const stageId = Number(req.params.stageId)
  const stage = db.prepare(`
    SELECT s.*, e.name as event_name, e.location as event_location, e.sport_type
    FROM stages s
    JOIN events e ON e.id = s.event_id
    WHERE s.id = ?
  `).get(stageId)

  if (!stage) {
    res.status(404).json({ error: 'Stage not found' })
    return
  }

  const rows = db.prepare(`
    SELECT sd.*,
           r.race_number,
           r.participation_type,
           r.vehicle_brand,
           r.vehicle_model,
           r.category_id,
           c.name as category_name,
           c.code as category_code,
           u.id as user_id,
           u.name as competitor_name,
           t.name as team_name,
           sr.id as stage_result_id,
           sr.finish_time,
           sr.elapsed_ms,
           sr.speed_penalty_ms,
           sr.waypoint_penalty_ms,
           sr.other_penalty_ms,
           sr.time_credit_ms,
           sr.net_time_ms,
           sr.is_official
    FROM stage_departures sd
    JOIN registrations r ON r.id = sd.registration_id
    JOIN users u ON u.id = r.user_id
    JOIN categories c ON c.id = r.category_id
    LEFT JOIN teams t ON t.id = r.team_id
    LEFT JOIN stage_results sr ON sr.stage_departure_id = sd.id
    WHERE sd.stage_id = ?
    ORDER BY sd.start_order ASC, COALESCE(r.race_number, 9999) ASC
  `).all(stageId) as any[]

  const adjustments = db.prepare(`
    SELECT ta.*
    FROM time_adjustments ta
    JOIN stage_results sr ON sr.id = ta.stage_result_id
    JOIN stage_departures sd ON sd.id = sr.stage_departure_id
    WHERE sd.stage_id = ?
    ORDER BY ta.id ASC
  `).all(stageId) as any[]

  const departures = rows.map((row) => ({
    ...row,
    adjustments: adjustments.filter((a) => a.stage_result_id === row.stage_result_id),
  }))

  res.json({ stage, departures })
})

apiRouter.patch('/departures/:id', (req, res) => {
  const depId = Number(req.params.id)
  const existing = db.prepare(`SELECT * FROM stage_departures WHERE id = ?`).get(depId) as any
  if (!existing) {
    res.status(404).json({ error: 'Departure not found' })
    return
  }

  const b = req.body as any
  const isAuthorized = b.is_authorized !== undefined ? (b.is_authorized ? 1 : 0) : existing.is_authorized
  const confirmedStart = b.confirmed_start_time !== undefined ? b.confirmed_start_time : existing.confirmed_start_time

  let nextStatus = b.status ?? existing.status
  if (b.finish_time && b.status === undefined && !['dns', 'dnf', 'dsq'].includes(nextStatus)) {
    nextStatus = 'finished'
  } else if (confirmedStart && nextStatus === 'scheduled' && isAuthorized) {
    nextStatus = 'started'
  } else if (isAuthorized && nextStatus === 'scheduled') {
    nextStatus = 'authorized'
  }

  db.prepare(`
    UPDATE stage_departures
    SET start_order = ?,
        tech_inspection_time = ?,
        scheduled_start_time = ?,
        is_authorized = ?,
        confirmed_start_time = ?,
        status = ?
    WHERE id = ?
  `).run(
    b.start_order !== undefined ? Number(b.start_order) : existing.start_order,
    b.tech_inspection_time ?? existing.tech_inspection_time,
    b.scheduled_start_time ?? existing.scheduled_start_time,
    isAuthorized,
    confirmedStart,
    nextStatus,
    depId
  )

  let sr = db.prepare(`SELECT * FROM stage_results WHERE stage_departure_id = ?`).get(depId) as any
  if (!sr) {
    const ins = db.prepare(`INSERT INTO stage_results (stage_departure_id) VALUES (?)`).run(depId)
    sr = db.prepare(`SELECT * FROM stage_results WHERE id = ?`).get(ins.lastInsertRowid)
  }

  if (b.finish_time !== undefined || b.is_official !== undefined) {
    db.prepare(`
      UPDATE stage_results
      SET finish_time = ?,
          is_official = ?
      WHERE id = ?
    `).run(
      b.finish_time !== undefined ? b.finish_time : sr.finish_time,
      b.is_official !== undefined ? (b.is_official ? 1 : 0) : sr.is_official,
      sr.id
    )
  }

  const updatedResult = recalculateStageResult(depId)
  const updatedDep = db.prepare(`SELECT * FROM stage_departures WHERE id = ?`).get(depId)

  res.json({ departure: updatedDep, result: updatedResult })
})

apiRouter.post('/departures/:id/adjustments', (req, res) => {
  const depId = Number(req.params.id)
  const { kind, category = 'manual', duration_hms, duration_ms, reason = '' } = req.body as any

  if (!['penalty', 'credit'].includes(kind)) {
    res.status(400).json({ error: 'Invalid adjustment kind' })
    return
  }

  const ms = duration_ms !== undefined ? Number(duration_ms) : parseHMS(duration_hms)
  if (!ms || ms <= 0) {
    res.status(400).json({ error: 'Valid positive duration required (HH:MM:SS)' })
    return
  }

  let sr = db.prepare(`SELECT * FROM stage_results WHERE stage_departure_id = ?`).get(depId) as any
  if (!sr) {
    const ins = db.prepare(`INSERT INTO stage_results (stage_departure_id) VALUES (?)`).run(depId)
    sr = db.prepare(`SELECT * FROM stage_results WHERE id = ?`).get(ins.lastInsertRowid)
  }

  db.prepare(`
    INSERT INTO time_adjustments (stage_result_id, kind, category, duration_ms, reason)
    VALUES (?, ?, ?, ?, ?)
  `).run(sr.id, kind, category, ms, reason.trim())

  const updated = recalculateStageResult(depId)
  res.status(201).json(updated)
})

apiRouter.delete('/adjustments/:id', (req, res) => {
  const adjId = Number(req.params.id)
  const adj = db.prepare(`
    SELECT ta.id, sr.stage_departure_id
    FROM time_adjustments ta
    JOIN stage_results sr ON sr.id = ta.stage_result_id
    WHERE ta.id = ?
  `).get(adjId) as any

  if (!adj) {
    res.status(404).json({ error: 'Adjustment not found' })
    return
  }

  db.prepare(`DELETE FROM time_adjustments WHERE id = ?`).run(adjId)
  const updated = recalculateStageResult(adj.stage_departure_id)
  res.json(updated)
})

apiRouter.get('/stages/:stageId/results', (req, res) => {
  const stageId = Number(req.params.stageId)
  const stage = db.prepare(`
    SELECT s.*, e.name as event_name, e.location as event_location, e.sport_type
    FROM stages s
    JOIN events e ON e.id = s.event_id
    WHERE s.id = ?
  `).get(stageId)

  if (!stage) {
    res.status(404).json({ error: 'Stage not found' })
    return
  }

  const rows = db.prepare(`
    SELECT sd.id as departure_id,
           sd.start_order,
           sd.scheduled_start_time,
           sd.confirmed_start_time,
           sd.status,
           r.id as registration_id,
           r.race_number,
           r.participation_type,
           r.vehicle_brand,
           r.vehicle_model,
           r.category_id,
           c.name as category_name,
           c.code as category_code,
           u.id as user_id,
           u.name as competitor_name,
           t.name as team_name,
           sr.finish_time,
           sr.elapsed_ms,
           sr.speed_penalty_ms,
           sr.waypoint_penalty_ms,
           sr.other_penalty_ms,
           sr.time_credit_ms,
           sr.net_time_ms,
           sr.is_official
    FROM stage_departures sd
    JOIN registrations r ON r.id = sd.registration_id
    JOIN users u ON u.id = r.user_id
    JOIN categories c ON c.id = r.category_id
    LEFT JOIN teams t ON t.id = r.team_id
    LEFT JOIN stage_results sr ON sr.stage_departure_id = sd.id
    WHERE sd.stage_id = ?
  `).all(stageId) as any[]

  const finishers = rows
    .filter((r) => r.status === 'finished' && r.net_time_ms !== null && r.participation_type === 'competitive')
    .sort((a, b) => a.net_time_ms - b.net_time_ms)

  const others = rows
    .filter((r) => !(r.status === 'finished' && r.net_time_ms !== null && r.participation_type === 'competitive'))
    .sort((a, b) => a.start_order - b.start_order)

  const leaderNet = finishers[0]?.net_time_ms ?? null
  const catRankCount: Record<number, number> = {}
  const catLeaderNet: Record<number, number> = {}

  const rankedFinishers = finishers.map((item, idx) => {
    const cid = item.category_id
    catRankCount[cid] = (catRankCount[cid] ?? 0) + 1
    if (catLeaderNet[cid] === undefined) {
      catLeaderNet[cid] = item.net_time_ms
    }

    return {
      ...item,
      overall_rank: idx + 1,
      category_rank: catRankCount[cid],
      gap_to_leader_ms: leaderNet !== null ? item.net_time_ms - leaderNet : 0,
      gap_to_category_ms: item.net_time_ms - catLeaderNet[cid],
    }
  })

  const unranked = others.map((item) => ({
    ...item,
    overall_rank: null,
    category_rank: null,
    gap_to_leader_ms: null,
    gap_to_category_ms: null,
  }))

  res.json({
    stage,
    results: [...rankedFinishers, ...unranked],
  })
})

apiRouter.get('/events/:id/standings', (req, res) => {
  const eventId = Number(req.params.id)
  const data = computeEventStandingsData(eventId)
  if (!data) {
    res.status(404).json({ error: 'Event not found' })
    return
  }
  res.json(data)
})
