import { EXTRA_HOST_CODES, HOST_ACCESS_CODE, AUTH_STORAGE_KEY } from './config'

export type UserRole = 'guest' | 'host'

export type AuthSession = {
  role: UserRole
  displayName: string
}

export function canPlayDifficulty(
  role: UserRole,
  difficulty: 'easy' | 'medium' | 'hard',
): boolean {
  if (role === 'host') return true
  return difficulty === 'easy'
}

export function clampDifficultyForRole(
  role: UserRole,
  difficulty: 'easy' | 'medium' | 'hard',
): 'easy' | 'medium' | 'hard' {
  return canPlayDifficulty(role, difficulty) ? difficulty : 'easy'
}

function normalizeCode(code: string): string {
  return code.trim().toLowerCase()
}

export function verifyHostCode(code: string): boolean {
  const value = normalizeCode(code)
  if (!value) return false
  const allowed = [HOST_ACCESS_CODE, ...EXTRA_HOST_CODES].map(normalizeCode)
  return allowed.includes(value)
}

export function readSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    if (parsed?.role !== 'guest' && parsed?.role !== 'host') return null
    if (typeof parsed.displayName !== 'string' || !parsed.displayName.trim()) {
      return null
    }
    return {
      role: parsed.role,
      displayName: parsed.displayName.trim().slice(0, 32),
    }
  } catch {
    return null
  }
}

export function writeSession(session: AuthSession): void {
  sessionStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      role: session.role,
      displayName: session.displayName.trim().slice(0, 32),
    }),
  )
}

export function clearSession(): void {
  sessionStorage.removeItem(AUTH_STORAGE_KEY)
}

export function createGuestSession(displayName?: string): AuthSession {
  return {
    role: 'guest',
    displayName: (displayName?.trim() || 'Guest').slice(0, 32),
  }
}

export function createHostSession(displayName?: string): AuthSession {
  return {
    role: 'host',
    displayName: (displayName?.trim() || 'Host').slice(0, 32),
  }
}
