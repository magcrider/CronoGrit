import { Request, Response, Router } from 'express'
import { db } from '../db.js'
import { parseHMS, recalculateStageResult, syncDeparturesForRegistration } from '../time.js'

export const apiRouter = Router()

const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
const SELF_REGISTER_ROLES = ['competitor', 'crew', 'spectator']
const ALL_ROLES = ['super_admin', 'championship_admin', 'competitor', 'crew', 'spectator']

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function loadUserProfile(userId: number) {
  const user = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
           tm.team_id, tm.member_role, t.name as team_name
    FROM users u
    LEFT JOIN team_members tm ON tm.user_id = u.id
    LEFT JOIN teams t ON t.id = tm.team_id
    WHERE u.id = ?
  `).get(userId) as any

  if (!user) return null

  const managedRows = db.prepare(`
    SELECT c.id, c.slug, c.name
    FROM championship_admins ca
    JOIN championships c ON c.id = ca.championship_id
    WHERE ca.user_id = ?
  `).all(userId) as any[]

  return {
    ...user,
    managed_championship_ids: managedRows.map((r) => r.id),
    managed_championships: managedRows,
  }
}

function getRequestUser(req: Request): any | null {
  const raw = req.header('x-user-id')
  if (!raw) return null
  const uid = Number(raw)
  if (!uid || Number.isNaN(uid)) return null
  return loadUserProfile(uid)
}

function requireAuth(req: Request, res: Response): any | null {
  const user = getRequestUser(req)
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in or create an account.' })
    return null
  }
  return user
}

function requireSuperAdmin(req: Request, res: Response): any | null {
  const user = requireAuth(req, res)
  if (!user) return null
  if (user.role !== 'super_admin') {
    res.status(403).json({ error: 'Super Administrator privileges required.' })
    return null
  }
  return user
}

function requireChampionshipAdmin(req: Request, res: Response, championshipId: number): any | null {
  const user = requireAuth(req, res)
  if (!user) return null
  if (user.role === 'super_admin') return user
  if (user.role === 'championship_admin' && user.managed_championship_ids.includes(Number(championshipId))) {
    return user
  }
  res.status(403).json({ error: 'You do not have permission to manage this championship.' })
  return null
}

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true })
})

apiRouter.get('/auth/me', (req, res) => {
  const user = getRequestUser(req)
  res.json({ user })
})

apiRouter.get('/auth/demo-accounts', (_req, res) => {
  const rows = db.prepare(`
    SELECT id, name, email, role
    FROM users
    ORDER BY
      CASE role
        WHEN 'super_admin' THEN 1
        WHEN 'championship_admin' THEN 2
        WHEN 'competitor' THEN 3
        WHEN 'crew' THEN 4
        ELSE 5
      END,
      id ASC
    LIMIT 8
  `).all() as any[]

  res.json(rows.map((r) => loadUserProfile(r.id)))
})

apiRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body as any
  if (!email) {
    res.status(400).json({ error: 'Email is required' })
    return
  }

  const row = db.prepare(`
    SELECT id, password FROM users WHERE lower(email) = lower(?)
  `).get(String(email).trim()) as any

  if (!row || (password !== undefined && row.password !== password)) {
    res.status(401).json({ error: 'Invalid email or password' })
    return
  }

  res.json({ user: loadUserProfile(row.id) })
})

apiRouter.post('/auth/register', (req, res) => {
  const { name, email, password = 'crono123', phone = '', role = 'competitor' } = req.body as any
  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' })
    return
  }

  const safeRole = SELF_REGISTER_ROLES.includes(role) ? role : 'competitor'

  try {
    const info = db.prepare(`
      INSERT INTO users (name, email, password, phone, role)
      VALUES (?, ?, ?, ?, ?)
    `).run(name.trim(), email.trim().toLowerCase(), String(password), phone.trim(), safeRole)

    res.status(201).json({ user: loadUserProfile(Number(info.lastInsertRowid)) })
  } catch (err: any) {
    res.status(400).json({ error: err.message?.includes('UNIQUE') ? 'An account with this email already exists' : err.message })
  }
})

apiRouter.get('/admin/users', (req, res) => {
  if (!requireSuperAdmin(req, res)) return

  const ids = db.prepare(`
    SELECT id FROM users
    ORDER BY
      CASE role
        WHEN 'super_admin' THEN 1
        WHEN 'championship_admin' THEN 2
        WHEN 'competitor' THEN 3
        WHEN 'crew' THEN 4
        ELSE 5
      END,
      name ASC
  `).all() as any[]

  res.json(ids.map((r) => loadUserProfile(r.id)))
})

apiRouter.post('/admin/users', (req, res) => {
  if (!requireSuperAdmin(req, res)) return

  const { name, email, password = 'crono123', phone = '', role = 'competitor', championship_ids = [], team_id } = req.body as any
  if (!name || !email) {
    res.status(400).json({ error: 'Name and email are required' })
    return
  }
  if (!ALL_ROLES.includes(role)) {
    res.status(400).json({ error: 'Invalid role' })
    return
  }

  try {
    const tx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO users (name, email, password, phone, role)
        VALUES (?, ?, ?, ?, ?)
      `).run(name.trim(), email.trim().toLowerCase(), String(password || 'crono123'), phone.trim(), role)

      const uid = Number(info.lastInsertRowid)

      if (role === 'championship_admin' && Array.isArray(championship_ids)) {
        const stmt = db.prepare(`INSERT OR IGNORE INTO championship_admins (championship_id, user_id) VALUES (?, ?)`)
        for (const cid of championship_ids) {
          stmt.run(Number(cid), uid)
        }
      }

      if (team_id) {
        const memberRole = role === 'crew' ? 'crew' : 'competitor'
        db.prepare(`
          INSERT OR REPLACE INTO team_members (team_id, user_id, member_role)
          VALUES (?, ?, ?)
        `).run(Number(team_id), uid, memberRole)
      }

      return uid
    })

    const createdId = tx()
    res.status(201).json(loadUserProfile(createdId))
  } catch (err: any) {
    res.status(400).json({ error: err.message?.includes('UNIQUE') ? 'Email already exists' : err.message })
  }
})

apiRouter.patch('/admin/users/:id', (req, res) => {
  if (!requireSuperAdmin(req, res)) return

  const targetId = Number(req.params.id)
  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetId) as any
  if (!existing) {
    res.status(404).json({ error: 'User not found' })
    return
  }

  const { role, championship_ids } = req.body as any
  const nextRole = role && ALL_ROLES.includes(role) ? role : existing.role

  const tx = db.transaction(() => {
    db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(nextRole, targetId)

    if (Array.isArray(championship_ids)) {
      db.prepare(`DELETE FROM championship_admins WHERE user_id = ?`).run(targetId)
      if (nextRole === 'championship_admin') {
        const stmt = db.prepare(`INSERT OR IGNORE INTO championship_admins (championship_id, user_id) VALUES (?, ?)`)
        for (const cid of championship_ids) {
          stmt.run(Number(cid), targetId)
        }
      }
    } else if (nextRole !== 'championship_admin') {
      db.prepare(`DELETE FROM championship_admins WHERE user_id = ?`).run(targetId)
    }
  })

  tx()
  res.json(loadUserProfile(targetId))
})

apiRouter.get('/teams', (_req, res) => {
  const teams = db.prepare(`SELECT * FROM teams ORDER BY name ASC`).all() as any[]
  const members = db.prepare(`
    SELECT tm.team_id, tm.member_role, u.id as user_id, u.name, u.role
    FROM team_members tm
    JOIN users u ON u.id = tm.user_id
    ORDER BY u.name ASC
  `).all() as any[]

  res.json(
    teams.map((team) => ({
      ...team,
      members: members.filter((m) => m.team_id === team.id),
    }))
  )
})

apiRouter.post('/teams', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return

  const { name, country = '' } = req.body as any
  if (!name) {
    res.status(400).json({ error: 'Team name is required' })
    return
  }
  try {
    const info = db.prepare(`INSERT INTO teams (name, country) VALUES (?, ?)`).run(name.trim(), country.trim())
    const teamId = Number(info.lastInsertRowid)
    if (user.role === 'competitor' || user.role === 'crew') {
      db.prepare(`
        INSERT OR REPLACE INTO team_members (team_id, user_id, member_role)
        VALUES (?, ?, ?)
      `).run(teamId, user.id, user.role)
    }
    const team = db.prepare(`SELECT * FROM teams WHERE id = ?`).get(teamId)
    res.status(201).json({ ...(team as any), members: [] })
  } catch (err: any) {
    res.status(400).json({ error: err.message })
  }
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

function buildChampionshipPayload(championship: any) {
  const events = db.prepare(`
    SELECT e.*,
           (SELECT COUNT(*) FROM stages s WHERE s.event_id = e.id) as stage_count,
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'approved') as approved_registrations,
           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'pending') as pending_registrations
    FROM events e
    WHERE e.championship_id = ?
    ORDER BY e.start_date ASC
  `).all(championship.id) as any[]

  const admins = db.prepare(`
    SELECT u.id, u.name, u.email
    FROM championship_admins ca
    JOIN users u ON u.id = ca.user_id
    WHERE ca.championship_id = ?
  `).all(championship.id)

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

  const upcomingEvents = events
    .filter((e) => e.status !== 'completed')
    .sort((a, b) => a.start_date.localeCompare(b.start_date))

  const historicalEvents = events
    .filter((e) => e.status === 'completed')
    .sort((a, b) => b.start_date.localeCompare(a.start_date))

  return {
    championship: {
      ...championship,
      admins,
    },
    events,
    upcoming_events: upcomingEvents,
    historical_events: historicalEvents,
    competitor_standings: competitorStandings,
    team_standings: teamStandings,
  }
}

apiRouter.get('/championships', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*,
           (SELECT COUNT(*) FROM events e WHERE e.championship_id = c.id) as event_count,
           (SELECT COUNT(*) FROM events e WHERE e.championship_id = c.id AND e.status != 'completed') as upcoming_count,
           (SELECT COUNT(*) FROM events e WHERE e.championship_id = c.id AND e.status = 'completed') as historical_count,
           (SELECT MIN(e.start_date) FROM events e WHERE e.championship_id = c.id AND e.status != 'completed') as next_event_date
    FROM championships c
    ORDER BY c.id ASC
  `).all() as any[]

  const adminRows = db.prepare(`
    SELECT ca.championship_id, u.id, u.name, u.email
    FROM championship_admins ca
    JOIN users u ON u.id = ca.user_id
  `).all() as any[]

  res.json(
    rows.map((c) => ({
      ...c,
      admins: adminRows.filter((a) => a.championship_id === c.id),
    }))
  )
})

apiRouter.get('/championships/slug/:slug', (req, res) => {
  const championship = db.prepare(`SELECT * FROM championships WHERE slug = ?`).get(req.params.slug) as any
  if (!championship) {
    res.status(404).json({ error: 'Championship not found' })
    return
  }
  res.json(buildChampionshipPayload(championship))
})

apiRouter.post('/championships', (req, res) => {
  if (!requireSuperAdmin(req, res)) return

  const {
    name,
    slug,
    organizer_name = '',
    description = '',
    season_year = new Date().getFullYear(),
    sport_type = 'rally_raid',
    accent_color = '#f59e0b',
    admin_user_ids = [],
  } = req.body as any

  if (!name) {
    res.status(400).json({ error: 'Championship name is required' })
    return
  }

  const cleanSlug = slugify(slug || name)
  const reserved = ['login', 'register', 'admin', 'api']
  if (!cleanSlug || reserved.includes(cleanSlug)) {
    res.status(400).json({ error: 'Please choose a valid unique URL slug' })
    return
  }

  try {
    const tx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO championships (slug, name, organizer_name, description, season_year, sport_type, accent_color)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        cleanSlug,
        name.trim(),
        organizer_name.trim(),
        description.trim(),
        Number(season_year),
        sport_type,
        accent_color
      )

      const champId = Number(info.lastInsertRowid)
      if (Array.isArray(admin_user_ids)) {
        const stmt = db.prepare(`INSERT OR IGNORE INTO championship_admins (championship_id, user_id) VALUES (?, ?)`)
        for (const uid of admin_user_ids) {
          db.prepare(`UPDATE users SET role = 'championship_admin' WHERE id = ? AND role != 'super_admin'`).run(Number(uid))
          stmt.run(champId, Number(uid))
        }
      }
      return champId
    })

    const createdId = tx()
    res.status(201).json(db.prepare(`SELECT * FROM championships WHERE id = ?`).get(createdId))
  } catch (err: any) {
    res.status(400).json({ error: err.message?.includes('UNIQUE') ? 'URL slug is already in use' : err.message })
  }
})

apiRouter.patch('/championships/:id', (req, res) => {
  const champId = Number(req.params.id)
  const user = requireChampionshipAdmin(req, res, champId)
  if (!user) return

  const existing = db.prepare(`SELECT * FROM championships WHERE id = ?`).get(champId) as any
  if (!existing) {
    res.status(404).json({ error: 'Championship not found' })
    return
  }

  const b = req.body as any
  const nextSlug = user.role === 'super_admin' && b.slug ? slugify(b.slug) : existing.slug

  db.prepare(`
    UPDATE championships
    SET slug = ?,
        name = ?,
        organizer_name = ?,
        description = ?,
        accent_color = ?,
        sport_type = ?
    WHERE id = ?
  `).run(
    nextSlug,
    b.name ?? existing.name,
    b.organizer_name ?? existing.organizer_name,
    b.description ?? existing.description,
    b.accent_color ?? existing.accent_color,
    b.sport_type ?? existing.sport_type,
    champId
  )

  if (user.role === 'super_admin' && Array.isArray(b.admin_user_ids)) {
    db.prepare(`DELETE FROM championship_admins WHERE championship_id = ?`).run(champId)
    const stmt = db.prepare(`INSERT OR IGNORE INTO championship_admins (championship_id, user_id) VALUES (?, ?)`)
    for (const uid of b.admin_user_ids) {
      stmt.run(champId, Number(uid))
    }
  }

  res.json(db.prepare(`SELECT * FROM championships WHERE id = ?`).get(champId))
})

apiRouter.get('/events/:id', (req, res) => {
  const eventId = Number(req.params.id)
  const event = db.prepare(`
    SELECT e.*, c.name as championship_name, c.slug as championship_slug, c.accent_color
    FROM events e
    JOIN championships c ON c.id = e.championship_id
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
  if (!body.championship_id || !body.name || !body.location || !body.start_date || !body.end_date) {
    res.status(400).json({ error: 'Championship, name, location, and dates are required' })
    return
  }

  const champId = Number(body.championship_id)
  if (!requireChampionshipAdmin(req, res, champId)) return

  const champ = db.prepare(`SELECT sport_type FROM championships WHERE id = ?`).get(champId) as any
  if (!champ) {
    res.status(404).json({ error: 'Championship not found' })
    return
  }

  const info = db.prepare(`
    INSERT INTO events (
      championship_id, name, subtitle, description, location, sport_type,
      start_date, end_date, registration_closes_at, full_price, currency,
      rules_url, form_fields_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    champId,
    body.name.trim(),
    (body.subtitle || '').trim(),
    (body.description || '').trim(),
    body.location.trim(),
    body.sport_type || champ.sport_type || 'rally_raid',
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

  if (!requireChampionshipAdmin(req, res, existing.championship_id)) return

  const b = req.body as any
  db.prepare(`
    UPDATE events
    SET name = ?,
        subtitle = ?,
        description = ?,
        location = ?,
        start_date = ?,
        end_date = ?,
        registration_closes_at = ?,
        full_price = ?,
        status = ?
    WHERE id = ?
  `).run(
    b.name ?? existing.name,
    b.subtitle ?? existing.subtitle,
    b.description ?? existing.description,
    b.location ?? existing.location,
    b.start_date ?? existing.start_date,
    b.end_date ?? existing.end_date,
    b.registration_closes_at ?? existing.registration_closes_at,
    b.full_price !== undefined ? Number(b.full_price) : existing.full_price,
    b.status ?? existing.status,
    eventId
  )

  res.json(db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId))
})

apiRouter.post('/events/:id/categories', (req, res) => {
  const eventId = Number(req.params.id)
  const ev = db.prepare(`SELECT championship_id FROM events WHERE id = ?`).get(eventId) as any
  if (!ev) {
    res.status(404).json({ error: 'Event not found' })
    return
  }
  if (!requireChampionshipAdmin(req, res, ev.championship_id)) return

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
  const ev = db.prepare(`SELECT championship_id FROM events WHERE id = ?`).get(eventId) as any
  if (!ev) {
    res.status(404).json({ error: 'Event not found' })
    return
  }
  if (!requireChampionshipAdmin(req, res, ev.championship_id)) return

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
  const stg = db.prepare(`
    SELECT s.id, e.championship_id
    FROM stages s
    JOIN events e ON e.id = s.event_id
    WHERE s.id = ?
  `).get(stageId) as any

  if (!stg) {
    res.status(404).json({ error: 'Stage not found' })
    return
  }
  if (!requireChampionshipAdmin(req, res, stg.championship_id)) return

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
  const ev = db.prepare(`SELECT championship_id FROM events WHERE id = ?`).get(eventId) as any
  if (!ev) {
    res.status(404).json({ error: 'Event not found' })
    return
  }

  const caller = getRequestUser(req)
  const isManager =
    caller &&
    (caller.role === 'super_admin' ||
      (caller.role === 'championship_admin' && caller.managed_championship_ids.includes(ev.championship_id)))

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
      id: r.id,
      event_id: r.event_id,
      user_id: r.user_id,
      category_id: r.category_id,
      category_name: r.category_name,
      category_code: r.category_code,
      team_id: r.team_id,
      team_name: r.team_name,
      race_number: r.race_number,
      participation_type: r.participation_type,
      vehicle_brand: r.vehicle_brand,
      vehicle_model: r.vehicle_model,
      competitor_name: r.competitor_name,
      status: r.status,
      stages: regStages.filter((s) => s.registration_id === r.id),
      ...(isManager
        ? {
            competitor_email: r.competitor_email,
            competitor_phone: r.competitor_phone,
            payment_amount: r.payment_amount,
            payment_reference: r.payment_reference,
            form_answers: JSON.parse(r.form_answers_json || '{}'),
          }
        : {}),
    }))
  )
})

apiRouter.post('/events/:id/registrations', (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return

  const eventId = Number(req.params.id)
  const ev = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any
  if (!ev) {
    res.status(404).json({ error: 'Event not found' })
    return
  }

  const body = req.body as any
  const canPickOtherUser =
    user.role === 'super_admin' ||
    (user.role === 'championship_admin' && user.managed_championship_ids.includes(ev.championship_id))

  const targetUserId = canPickOtherUser && body.user_id ? Number(body.user_id) : user.id

  if (!body.category_id || !Array.isArray(body.stage_ids) || body.stage_ids.length === 0) {
    res.status(400).json({ error: 'Category and at least one stage are required' })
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
        targetUserId,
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
    res.status(400).json({ error: err.message?.includes('UNIQUE') ? 'Already registered for this event' : err.message })
  }
})

apiRouter.patch('/registrations/:id/review', (req, res) => {
  const regId = Number(req.params.id)
  const reg = db.prepare(`
    SELECT r.*, e.championship_id
    FROM registrations r
    JOIN events e ON e.id = r.event_id
    WHERE r.id = ?
  `).get(regId) as any

  if (!reg) {
    res.status(404).json({ error: 'Registration not found' })
    return
  }

  if (!requireChampionshipAdmin(req, res, reg.championship_id)) return

  const { status, race_number } = req.body as any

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
    SELECT s.*, e.name as event_name, e.location as event_location, e.sport_type, e.championship_id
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
  const existing = db.prepare(`
    SELECT sd.*, e.championship_id
    FROM stage_departures sd
    JOIN stages s ON s.id = sd.stage_id
    JOIN events e ON e.id = s.event_id
    WHERE sd.id = ?
  `).get(depId) as any

  if (!existing) {
    res.status(404).json({ error: 'Departure not found' })
    return
  }

  if (!requireChampionshipAdmin(req, res, existing.championship_id)) return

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
  const dep = db.prepare(`
    SELECT sd.id, e.championship_id
    FROM stage_departures sd
    JOIN stages s ON s.id = sd.stage_id
    JOIN events e ON e.id = s.event_id
    WHERE sd.id = ?
  `).get(depId) as any

  if (!dep) {
    res.status(404).json({ error: 'Departure not found' })
    return
  }

  if (!requireChampionshipAdmin(req, res, dep.championship_id)) return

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
    SELECT ta.id, sr.stage_departure_id, e.championship_id
    FROM time_adjustments ta
    JOIN stage_results sr ON sr.id = ta.stage_result_id
    JOIN stage_departures sd ON sd.id = sr.stage_departure_id
    JOIN stages s ON s.id = sd.stage_id
    JOIN events e ON e.id = s.event_id
    WHERE ta.id = ?
  `).get(adjId) as any

  if (!adj) {
    res.status(404).json({ error: 'Adjustment not found' })
    return
  }

  if (!requireChampionshipAdmin(req, res, adj.championship_id)) return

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
