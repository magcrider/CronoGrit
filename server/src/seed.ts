import { db, initSchema } from './db.js'
import { parseHMS, recalculateStageResult } from './time.js'

export function seedDatabase(force = false) {
  initSchema()

  const countRow = db.prepare(`SELECT COUNT(*) as c FROM users`).get() as any
  if (countRow.c > 0 && !force) {
    return false
  }

  db.exec(`
    DELETE FROM time_adjustments;
    DELETE FROM stage_results;
    DELETE FROM stage_departures;
    DELETE FROM registration_stages;
    DELETE FROM registrations;
    DELETE FROM stage_categories;
    DELETE FROM stages;
    DELETE FROM categories;
    DELETE FROM events;
    DELETE FROM championships;
    DELETE FROM team_members;
    DELETE FROM teams;
    DELETE FROM users;
  `)

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, phone, role) VALUES (?, ?, ?, ?)
  `)

  const adminId = Number(insertUser.run('Mateo Salazar', 'control@cronogrit.local', '+57 310 555 0100', 'admin').lastInsertRowid)
  const crewId = Number(insertUser.run('Diego Mendoza', 'diego.crew@cronogrit.local', '+57 310 555 0109', 'crew').lastInsertRowid)
  insertUser.run('Laura Espectador', 'spectator@cronogrit.local', '+57 310 555 0199', 'spectator')

  const competitors = [
    { name: 'Valeria Montoya', email: 'valeria@demo.local', phone: '+57 311 000 1001', brand: 'Honda', model: 'CRF 300 Rally', catIdx: 0, teamIdx: 0, num: 101 },
    { name: 'Santiago Ríos', email: 'santiago@demo.local', phone: '+57 311 000 1002', brand: 'KTM', model: '450 Rally Replica', catIdx: 0, teamIdx: 1, num: 102 },
    { name: 'Andrés Castellanos', email: 'andres@demo.local', phone: '+57 311 000 1003', brand: 'Husqvarna', model: 'FE 450', catIdx: 0, teamIdx: 0, num: 103 },
    { name: 'Camila Herrera', email: 'camila@demo.local', phone: '+57 311 000 1004', brand: 'Hero', model: 'Xpulse 200 4V', catIdx: 1, teamIdx: 2, num: 201 },
    { name: 'Nicolás Duarte', email: 'nicolas@demo.local', phone: '+57 311 000 1005', brand: 'Honda', model: 'XR 190L', catIdx: 1, teamIdx: 2, num: 202 },
    { name: 'Julián Restrepo', email: 'julian@demo.local', phone: '+57 311 000 1006', brand: 'Voge', model: '300 Rally', catIdx: 1, teamIdx: 3, num: 203 },
    { name: 'Mariana Peña', email: 'mariana@demo.local', phone: '+57 311 000 1007', brand: 'KTM', model: '390 Adventure R', catIdx: 2, teamIdx: 1, num: 301 },
    { name: 'Felipe Cárdenas', email: 'felipe@demo.local', phone: '+57 311 000 1008', brand: 'Yamaha', model: 'Ténéré 700', catIdx: 2, teamIdx: 3, num: 302 },
    { name: 'Sebastián Mora', email: 'sebastian@demo.local', phone: '+57 311 000 1009', brand: 'Royal Enfield', model: 'Himalayan 450', catIdx: 2, teamIdx: 0, num: 303 },
    { name: 'Daniela Vargas', email: 'daniela@demo.local', phone: '+57 311 000 1010', brand: 'Honda', model: 'CRF 250F', catIdx: 3, teamIdx: 2, num: 401 },
    { name: 'Paula Quintero', email: 'paula@demo.local', phone: '+57 311 000 1011', brand: 'Hero', model: 'Xpulse 200 Rally', catIdx: 3, teamIdx: 1, num: 402 },
    { name: 'Tomás Mejía', email: 'tomas@demo.local', phone: '+57 311 000 1012', brand: 'BMW', model: 'F 900 GS', catIdx: 2, teamIdx: null, num: null },
    { name: 'Esteban Lozano', email: 'esteban@demo.local', phone: '+57 311 000 1013', brand: 'GasGas', model: 'EC 350F', catIdx: 0, teamIdx: 3, num: null },
  ]

  const insertTeam = db.prepare(`INSERT INTO teams (name, country) VALUES (?, ?)`)
  const teamIds = [
    Number(insertTeam.run('Condor Desert Racing', 'CO').lastInsertRowid),
    Number(insertTeam.run('Altiplano Grit Motorsport', 'CO').lastInsertRowid),
    Number(insertTeam.run('Cordillera Trail Factory', 'EC').lastInsertRowid),
    Number(insertTeam.run('Páramo Enduro Squad', 'PE').lastInsertRowid),
  ]

  const insertTeamMember = db.prepare(`INSERT INTO team_members (team_id, user_id, member_role) VALUES (?, ?, ?)`)
  insertTeamMember.run(teamIds[0], crewId, 'crew')

  const competitorUserIds: number[] = []
  for (const comp of competitors) {
    const uid = Number(insertUser.run(comp.name, comp.email, comp.phone, 'competitor').lastInsertRowid)
    competitorUserIds.push(uid)
    if (comp.teamIdx !== null) {
      insertTeamMember.run(teamIds[comp.teamIdx], uid, 'competitor')
    }
  }

  const champId = Number(
    db.prepare(`
      INSERT INTO championships (name, description, season_year, sport_type)
      VALUES (?, ?, ?, ?)
    `).run(
      'Andes Grit Rally Raid Series',
      'Multi-round off-road navigation and endurance rally championship across high-altitude gravel and desert stages.',
      2026,
      'rally_raid'
    ).lastInsertRowid
  )

  const formFields = JSON.stringify([
    { key: 'blood_type', label: 'Blood Type', type: 'text', required: true },
    { key: 'emergency_contact', label: 'Emergency Phone', type: 'text', required: true },
    { key: 'navigation_device', label: 'Navigation Setup (Roadbook / GPS)', type: 'text', required: false },
  ])

  const event1Id = Number(
    db.prepare(`
      INSERT INTO events (
        championship_id, name, subtitle, description, location, sport_type,
        start_date, end_date, registration_closes_at, full_price, currency,
        rules_url, form_fields_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      champId,
      'Rally del Altiplano 300',
      'Round 1 — High Plains & Canyon Navigation',
      'Two-day rally raid featuring fast gravel plateaus on Day 1 and technical broken canyon tracks on Day 2.',
      'Villa de Leyva, Boyacá',
      'rally_raid',
      '2026-08-14',
      '2026-08-16',
      '2026-08-10',
      180,
      'USD',
      'https://example.org/rules/altiplano-2026.pdf',
      formFields,
      'in_progress'
    ).lastInsertRowid
  )

  const event2Id = Number(
    db.prepare(`
      INSERT INTO events (
        championship_id, name, subtitle, description, location, sport_type,
        start_date, end_date, registration_closes_at, full_price, currency,
        rules_url, form_fields_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      champId,
      'Desierto de la Tatacoa Raid',
      'Round 2 — Dry Badlands Marathon',
      'Three-stage desert navigation round with sand washes, speed-controlled villages, and marathon bivouac.',
      'Villavieja, Huila',
      'rally_raid',
      '2026-10-09',
      '2026-10-11',
      '2026-10-04',
      240,
      'USD',
      'https://example.org/rules/tatacoa-2026.pdf',
      formFields,
      'open'
    ).lastInsertRowid
  )

  const standaloneEventId = Number(
    db.prepare(`
      INSERT INTO events (
        championship_id, name, subtitle, description, location, sport_type,
        start_date, end_date, registration_closes_at, full_price, currency,
        rules_url, form_fields_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      null,
      'Sierra Gravel & MTB Traverse',
      'Standalone Endurance Cycling Stage Race',
      'Two-stage mountain gravel grinder open to MTB and Gravel bikes with cumulative split classification.',
      'Guasca, Cundinamarca',
      'mtb_gravel',
      '2026-11-21',
      '2026-11-22',
      '2026-11-17',
      95,
      'USD',
      '',
      JSON.stringify([{ key: 'uci_id', label: 'Federation / License ID (Optional)', type: 'text', required: false }]),
      'open'
    ).lastInsertRowid
  )

  const insertCat = db.prepare(`INSERT INTO categories (event_id, code, name) VALUES (?, ?, ?)`)
  const e1Cats = [
    Number(insertCat.run(event1Id, 'PRO', 'Pro Rally 450').lastInsertRowid),
    Number(insertCat.run(event1Id, 'TRL', 'Trail Light 300').lastInsertRowid),
    Number(insertCat.run(event1Id, 'BIG', 'MaxiTrail / Big Adv').lastInsertRowid),
    Number(insertCat.run(event1Id, 'WMN', 'Rally Women').lastInsertRowid),
  ]

  for (const [code, name] of [['PRO', 'Pro Rally 450'], ['TRL', 'Trail Light 300'], ['BIG', 'MaxiTrail / Big Adv'], ['WMN', 'Rally Women']]) {
    insertCat.run(event2Id, code, name)
  }

  const mtbCats = [
    Number(insertCat.run(standaloneEventId, 'GRV-OPEN', 'Gravel Open').lastInsertRowid),
    Number(insertCat.run(standaloneEventId, 'MTB-PRO', 'MTB Marathon').lastInsertRowid),
  ]

  const insertStage = db.prepare(`
    INSERT INTO stages (event_id, code, name, stage_order, stage_date, distance_km, stage_price)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  const e1Stage1 = Number(insertStage.run(event1Id, 'SS1', 'Stage 1 — High Plateau Loop', 1, '2026-08-15', 168, 105).lastInsertRowid)
  const e1Stage2 = Number(insertStage.run(event1Id, 'SS2', 'Stage 2 — Narrow Canyon Ridge', 2, '2026-08-16', 194, 105).lastInsertRowid)

  const e2Stage1 = Number(insertStage.run(event2Id, 'SS1', 'Stage 1 — Red Dunes Sector', 1, '2026-10-09', 145, 95).lastInsertRowid)
  const e2Stage2 = Number(insertStage.run(event2Id, 'SS2', 'Stage 2 — Marathon Loop', 2, '2026-10-10', 215, 95).lastInsertRowid)
  const e2Stage3 = Number(insertStage.run(event2Id, 'SS3', 'Stage 3 — Riverbed Sprint', 3, '2026-10-11', 110, 80).lastInsertRowid)

  const mtbS1 = Number(insertStage.run(standaloneEventId, 'STG1', 'Day 1 — Páramo Ascent', 1, '2026-11-21', 78, 55).lastInsertRowid)
  const mtbS2 = Number(insertStage.run(standaloneEventId, 'STG2', 'Day 2 — Forest Ridge', 2, '2026-11-22', 64, 55).lastInsertRowid)

  const insertStageCat = db.prepare(`INSERT INTO stage_categories (stage_id, category_id) VALUES (?, ?)`)
  for (const cid of e1Cats) {
    insertStageCat.run(e1Stage1, cid)
    insertStageCat.run(e1Stage2, cid)
  }

  const e2CatRows = db.prepare(`SELECT id, code FROM categories WHERE event_id = ?`).all(event2Id) as any[]
  for (const cat of e2CatRows) {
    insertStageCat.run(e2Stage1, cat.id)
    insertStageCat.run(e2Stage2, cat.id)
    if (cat.code !== 'BIG') {
      insertStageCat.run(e2Stage3, cat.id)
    }
  }

  for (const cid of mtbCats) {
    insertStageCat.run(mtbS1, cid)
    insertStageCat.run(mtbS2, cid)
  }

  const insertReg = db.prepare(`
    INSERT INTO registrations (
      event_id, user_id, category_id, team_id, race_number, participation_type,
      vehicle_brand, vehicle_model, form_answers_json, payment_amount, payment_reference, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertRegStage = db.prepare(`INSERT INTO registration_stages (registration_id, stage_id) VALUES (?, ?)`)
  const insertDep = db.prepare(`
    INSERT INTO stage_departures (
      stage_id, registration_id, start_order, tech_inspection_time,
      scheduled_start_time, is_authorized, confirmed_start_time, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertRes = db.prepare(`
    INSERT INTO stage_results (stage_departure_id, finish_time, is_official)
    VALUES (?, ?, ?)
  `)
  const insertAdj = db.prepare(`
    INSERT INTO time_adjustments (stage_result_id, kind, category, duration_ms, reason)
    VALUES (?, ?, ?, ?, ?)
  `)

  const ss1Times = [
    { hs: '08:00:00', hm: '11:12:40', adjs: [] },
    { hs: '08:01:00', hm: '11:10:15', adjs: [{ kind: 'penalty', category: 'speed', hms: '00:04:00', reason: 'DZ-2 overspeed +16 km/h' }] },
    { hs: '08:02:00', hm: '11:18:52', adjs: [{ kind: 'credit', category: 'assistance', hms: '00:03:20', reason: 'Medical stop assist at KM 84' }] },
    { hs: '08:05:00', hm: '11:44:10', adjs: [] },
    { hs: '08:06:00', hm: '11:49:05', adjs: [{ kind: 'penalty', category: 'speed', hms: '00:02:00', reason: 'Village zone overspeed' }] },
    { hs: '08:07:00', hm: '11:41:30', adjs: [{ kind: 'penalty', category: 'waypoint', hms: '00:15:00', reason: 'Missed WP-14 canyon turn' }] },
    { hs: '08:10:00', hm: '11:52:18', adjs: [{ kind: 'credit', category: 'refuel', hms: '00:02:00', reason: 'Neutralized fuel queue' }] },
    { hs: '08:11:00', hm: '11:58:44', adjs: [] },
    { hs: '08:12:00', hm: '12:06:12', adjs: [{ kind: 'penalty', category: 'speed', hms: '00:01:30', reason: 'DZ-1 overspeed' }] },
    { hs: '08:15:00', hm: '11:47:22', adjs: [] },
    { hs: '08:16:00', hm: '11:53:09', adjs: [{ kind: 'credit', category: 'assistance', hms: '00:02:45', reason: 'Gate blockage credit' }] },
  ]

  const ss2Times = [
    { hs: '08:00:00', hm: '11:36:18', status: 'finished', adjs: [{ kind: 'penalty', category: 'speed', hms: '00:01:00', reason: 'DZ-3 entry speed' }] },
    { hs: '08:01:00', hm: '11:34:50', status: 'finished', adjs: [] },
    { hs: '08:02:00', hm: '11:40:05', status: 'finished', adjs: [] },
    { hs: '08:05:00', hm: '12:12:33', status: 'finished', adjs: [{ kind: 'credit', category: 'refuel', hms: '00:02:30', reason: 'Refuel neutralization' }] },
    { hs: '08:06:00', hm: '12:19:40', status: 'finished', adjs: [] },
    { hs: '08:07:00', hm: '', status: 'dnf', adjs: [] },
    { hs: '08:10:00', hm: '12:21:14', status: 'finished', adjs: [] },
    { hs: '08:11:00', hm: '12:28:02', status: 'finished', adjs: [{ kind: 'penalty', category: 'waypoint', hms: '00:10:00', reason: 'Skipped ridge WP-09' }] },
    null,
    { hs: '08:15:00', hm: '12:16:45', status: 'finished', adjs: [] },
    { hs: '08:16:00', hm: '12:20:11', status: 'finished', adjs: [] },
  ]

  competitors.forEach((comp, idx) => {
    const uid = competitorUserIds[idx]
    const isPending = idx >= 11
    const singleStageOnly = idx === 8

    const regId = Number(
      insertReg.run(
        event1Id,
        uid,
        e1Cats[comp.catIdx],
        comp.teamIdx !== null ? teamIds[comp.teamIdx] : null,
        comp.num,
        'competitive',
        comp.brand,
        comp.model,
        JSON.stringify({
          blood_type: idx % 2 === 0 ? 'O+' : 'A+',
          emergency_contact: '+57 300 999 88' + String(idx).padStart(2, '0'),
          navigation_device: idx < 3 ? 'ICO + Paper Roadbook' : 'Digital Roadbook Tablet',
        }),
        singleStageOnly ? 105 : 180,
        `TRX-2026-${8400 + idx}`,
        isPending ? 'pending' : 'approved'
      ).lastInsertRowid
    )

    insertRegStage.run(regId, e1Stage1)
    if (!singleStageOnly) {
      insertRegStage.run(regId, e1Stage2)
    }

    if (!isPending) {
      const s1 = ss1Times[idx]
      const hrt = `06:${String(idx).padStart(2, '0')}:00`
      const hsp = s1.hs

      const dep1Id = Number(
        insertDep.run(e1Stage1, regId, idx + 1, hrt, hsp, 1, s1.hs, 'finished').lastInsertRowid
      )
      const res1Id = Number(insertRes.run(dep1Id, s1.hm, 1).lastInsertRowid)
      for (const adj of s1.adjs) {
        insertAdj.run(res1Id, adj.kind, adj.category, parseHMS(adj.hms), adj.reason)
      }
      recalculateStageResult(dep1Id)

      const s2 = ss2Times[idx]
      if (!singleStageOnly && s2) {
        const dep2Id = Number(
          insertDep.run(
            e1Stage2,
            regId,
            idx + 1,
            hrt,
            s2.hs,
            1,
            s2.hs,
            s2.status
          ).lastInsertRowid
        )
        const res2Id = Number(insertRes.run(dep2Id, s2.hm, s2.status === 'finished' ? 1 : 0).lastInsertRowid)
        for (const adj of s2.adjs) {
          insertAdj.run(res2Id, adj.kind, adj.category, parseHMS(adj.hms), adj.reason)
        }
        recalculateStageResult(dep2Id)
      }
    }
  })

  void adminId
  return true
}

const isDirectRun = process.argv[1] && process.argv[1].includes('seed')
if (isDirectRun) {
  seedDatabase(true)
  console.log('Database seeded.')
}
