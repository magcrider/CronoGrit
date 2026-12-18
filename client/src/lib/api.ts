export function getStoredUserId(): string | null {
  return localStorage.getItem('cronogrit_auth_uid')
}

export function setStoredUserId(id: number | null) {
  if (id === null) {
    localStorage.removeItem('cronogrit_auth_uid')
  } else {
    localStorage.setItem('cronogrit_auth_uid', String(id))
  }
}

export async function apiFetch<T = any>(path: string, options?: RequestInit): Promise<T> {
  const uid = getStoredUserId()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as any) || {}),
  }
  if (uid) {
    headers['x-user-id'] = uid
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data as T
}

export function formatMs(ms?: number | null): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—'
  const abs = Math.abs(Math.round(ms))
  const totalSec = Math.floor(abs / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const prefix = ms < 0 ? '-' : ''
  return `${prefix}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function formatNonZeroMs(ms?: number | null, prefix = ''): string {
  if (!ms || ms <= 0) return '—'
  return `${prefix}${formatMs(ms)}`
}

export function formatGap(ms?: number | null): string {
  if (ms === null || ms === undefined) return '—'
  if (ms === 0) return 'LEADER'
  return `+${formatMs(ms)}`
}

export function sportLabel(sportType: string): string {
  const labels: Record<string, string> = {
    rally_raid: 'Rally Raid',
    mtb_gravel: 'MTB / Gravel',
    trail_run: 'Trail Running',
    enduro: 'Enduro',
    road_cycling: 'Road Cycling',
  }
  return labels[sportType] || sportType
}

export function roleLabel(role?: string): string {
  const labels: Record<string, string> = {
    super_admin: 'Super Admin',
    championship_admin: 'Championship Admin',
    competitor: 'Competitor',
    crew: 'Team Crew',
    spectator: 'Spectator',
  }
  return role ? labels[role] || role : 'Visitor'
}

export function competitorTerm(sportType?: string): string {
  if (sportType === 'rally_raid' || sportType === 'enduro') return 'Pilot'
  if (sportType === 'mtb_gravel' || sportType === 'road_cycling') return 'Rider'
  if (sportType === 'trail_run') return 'Runner'
  return 'Competitor'
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escapeCell = (val: any) => {
    const str = val === null || val === undefined ? '' : String(val)
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ]

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
