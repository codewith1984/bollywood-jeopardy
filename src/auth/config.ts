/**
 * Soft access gate for this static app (no backend).
 * Change HOST_ACCESS_CODE before you share the link.
 *
 * Note: anyone who can read the built JS can bypass this.
 * Good enough for party / office control; use Supabase later for real accounts.
 */
export const HOST_ACCESS_CODE = '3569'

/** Optional extra codes (same host powers). */
export const EXTRA_HOST_CODES: string[] = ['1629', '1357', '2468']

export const AUTH_STORAGE_KEY = 'bollywood-jeopardy-auth-v1'
