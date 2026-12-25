const KEY = 'bj-recent-clue-ids'
/**
 * Cap recent history below bank size (~130–150 per level).
 * If MAX is larger than the bank, almost every clue counts as "recent"
 * and picks become random — last game's questions can come straight back.
 */
const MAX = 120

export function readRecentClueIds(): string[] {
  try {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function rememberClueIds(ids: readonly string[]) {
  try {
    const prev = readRecentClueIds()
    const next = [...ids, ...prev.filter((id) => !ids.includes(id))].slice(0, MAX)
    const payload = JSON.stringify(next)
    localStorage.setItem(KEY, payload)
    // Drop legacy session-only copy if present.
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      // ignore
    }
  } catch {
    // private mode / quota — best-effort fallback
    try {
      const prev = readRecentClueIds()
      const next = [...ids, ...prev.filter((id) => !ids.includes(id))].slice(0, MAX)
      sessionStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }
}
