/** Fisher–Yates shuffle (copy — never mutates input). */
export function shuffle<T>(input: readonly T[], random = Math.random): T[] {
  const arr = [...input]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

export function pickOne<T>(input: readonly T[], random = Math.random): T | undefined {
  if (input.length === 0) return undefined
  return input[Math.floor(random() * input.length)]
}

/** Stable-ish seed string from clue ids (for anti-repeat). */
export function boardSeedFromIds(ids: readonly string[]): string {
  return [...ids].sort().join('|')
}
