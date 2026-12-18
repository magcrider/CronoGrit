# CronoGrit

CronoGrit is a multi-sport race timing, event operations, and live leaderboard web application built for endurance and stage-based competitions (Motorcycle Rally Raid, MTB/Gravel stage races, Enduro, and Trail Running).

It provides race organizers with full ownership over championship structures, stage eligibility rules, competitor registrations, start-line schedules (*Cronograma*), and stage chronometry without relying on rigid CMS plugins.

## Core Capabilities

- **Championship Directory & Scoped URLs:** Platform home (`/`) lists hosted championships across endurance disciplines, with each championship isolated under its own unique URL (`/:slug`) and custom organizer accent theme.
- **Historical & Upcoming Journey:** Championship hubs showcase both historical completed editions and upcoming open events, giving visitors and competitors the full multi-season timeline.
- **Role-Based Governance:** Supports unauthenticated Visitors alongside `super_admin` (platform-wide user management and exclusive championship creation), `championship_admin` (scoped strictly to assigned championships), `competitor`, `crew`, and `spectator` accounts.
- **Stage & Category Inheritance:** Define categories at the event level with automatic inheritance across stages and per-stage category exclusions when specific terrain is restricted.
- **Flexible Stage Registration:** Authenticated competitors can register for a full multi-stage event or select individual stages, attach payment references, and submit event-specific technical/safety fields.
- **Start Line & Scrutineering (*Cronograma*):** Approving a registration assigns an event race number and generates eligible stage departure slots with technical inspection times (`H.R.T.`), scheduled departure times (`H.S.P.`), and start-line authorization flags.
- **Stage Chronometry & Adjustments:** Calculates raw elapsed stage times (`T.M. = H.M. - H.S.`), tracks categorized penalties (`P.V.` speed, `P.WP.` waypoint, manual) and time credits (`D.T.` assistance, refuel, neutralization), and computes official net times (`T.T.`).

## Tech Stack

- **Frontend (`client/`):** React, TypeScript, Vite, React Router, Tailwind CSS
- **Backend (`server/`):** Node.js, Express, TypeScript, SQLite (`better-sqlite3`)

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Installation

```bash
npm install
```

### Seed Sample Data (Optional)

The API automatically seeds a sample dataset on first boot if the local SQLite database is empty. To reset and re-seed manually at any time:

```bash
npm run seed
```

### Run in Development

Starts both the Express API (`http://localhost:3001`) and the Vite dev server (`http://localhost:5173`):

```bash
npm run dev
```

### Production Build

```bash
npm run build
```

## Project Layout

```text
CronoGrit/
├── client/          # React + Vite frontend (Public Race Hub & Race Control Console)
├── server/          # Express REST API & SQLite persistence layer
└── package.json     # Workspace scripts
```
