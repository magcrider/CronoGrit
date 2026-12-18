import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.resolve(__dirname, '../data')

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

const dbPath = path.join(dataDir, 'cronogrit.db')
export const db = new Database(dbPath)

db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

export function initSchema() {
  const champCols = db.prepare(`PRAGMA table_info(championships)`).all() as any[]
  if (champCols.length > 0 && !champCols.some((c) => c.name === 'slug')) {
    db.pragma('foreign_keys = OFF')
    db.exec(`
      DROP TABLE IF EXISTS time_adjustments;
      DROP TABLE IF EXISTS stage_results;
      DROP TABLE IF EXISTS stage_departures;
      DROP TABLE IF EXISTS registration_stages;
      DROP TABLE IF EXISTS registrations;
      DROP TABLE IF EXISTS stage_categories;
      DROP TABLE IF EXISTS stages;
      DROP TABLE IF EXISTS categories;
      DROP TABLE IF EXISTS events;
      DROP TABLE IF EXISTS championship_admins;
      DROP TABLE IF EXISTS championships;
      DROP TABLE IF EXISTS team_members;
      DROP TABLE IF EXISTS teams;
      DROP TABLE IF EXISTS users;
    `)
    db.pragma('foreign_keys = ON')
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS championships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      organizer_name TEXT NOT NULL DEFAULT '',
      description TEXT DEFAULT '',
      season_year INTEGER NOT NULL,
      sport_type TEXT NOT NULL DEFAULT 'rally_raid',
      accent_color TEXT NOT NULL DEFAULT '#f59e0b',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL DEFAULT 'crono123',
      phone TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'competitor',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS championship_admins (
      championship_id INTEGER NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (championship_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      championship_id INTEGER NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      description TEXT DEFAULT '',
      location TEXT NOT NULL,
      sport_type TEXT NOT NULL DEFAULT 'rally_raid',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      registration_closes_at TEXT NOT NULL,
      full_price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      rules_url TEXT DEFAULT '',
      form_fields_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      stage_order INTEGER NOT NULL,
      stage_date TEXT NOT NULL,
      distance_km REAL NOT NULL DEFAULT 0,
      stage_price REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS stage_categories (
      stage_id INTEGER NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      PRIMARY KEY (stage_id, category_id)
    );

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      country TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS team_members (
      team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      member_role TEXT NOT NULL DEFAULT 'competitor',
      PRIMARY KEY (team_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      race_number INTEGER,
      participation_type TEXT NOT NULL DEFAULT 'competitive',
      vehicle_brand TEXT DEFAULT '',
      vehicle_model TEXT DEFAULT '',
      form_answers_json TEXT NOT NULL DEFAULT '{}',
      payment_amount REAL NOT NULL DEFAULT 0,
      payment_reference TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS registration_stages (
      registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
      stage_id INTEGER NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
      PRIMARY KEY (registration_id, stage_id)
    );

    CREATE TABLE IF NOT EXISTS stage_departures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_id INTEGER NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
      registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
      start_order INTEGER NOT NULL DEFAULT 1,
      tech_inspection_time TEXT DEFAULT '',
      scheduled_start_time TEXT DEFAULT '',
      is_authorized INTEGER NOT NULL DEFAULT 0,
      confirmed_start_time TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled',
      UNIQUE (stage_id, registration_id)
    );

    CREATE TABLE IF NOT EXISTS stage_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_departure_id INTEGER NOT NULL UNIQUE REFERENCES stage_departures(id) ON DELETE CASCADE,
      finish_time TEXT DEFAULT '',
      elapsed_ms INTEGER,
      speed_penalty_ms INTEGER NOT NULL DEFAULT 0,
      waypoint_penalty_ms INTEGER NOT NULL DEFAULT 0,
      other_penalty_ms INTEGER NOT NULL DEFAULT 0,
      time_credit_ms INTEGER NOT NULL DEFAULT 0,
      net_time_ms INTEGER,
      is_official INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS time_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_result_id INTEGER NOT NULL REFERENCES stage_results(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'manual',
      duration_ms INTEGER NOT NULL,
      reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
}
