import type { Clue, Difficulty } from '../types'
import { EASY_CLUES } from './easy'
import { HARD_CLUES } from './hard'
import { hintFor } from './hints'
import { MEDIUM_CLUES } from './medium'
import { NEW_EASY, NEW_HARD, NEW_MEDIUM } from './newClues'

export { CATEGORIES, CATEGORY_MAP } from './categories'
export { CLUE_HINTS, hintFor } from './hints'

function withHints(clues: readonly Clue[]): Clue[] {
  return clues.map((c) => {
    const hint = c.hint?.trim() || hintFor(c.id)
    return hint ? { ...c, hint } : { ...c }
  })
}

const BANKS: Record<Difficulty, readonly Clue[]> = {
  easy: withHints([...EASY_CLUES, ...NEW_EASY]),
  medium: withHints([...MEDIUM_CLUES, ...NEW_MEDIUM]),
  hard: withHints([...HARD_CLUES, ...NEW_HARD]),
}

export function getCluesForDifficulty(difficulty: Difficulty): readonly Clue[] {
  return BANKS[difficulty]
}

export function bankStats(difficulty: Difficulty) {
  const clues = BANKS[difficulty]
  const categories = new Set(clues.map((c) => c.categoryId))
  const withHint = clues.filter((c) => Boolean(c.hint?.trim())).length
  return {
    clues: clues.length,
    categories: categories.size,
    withHint,
  }
}
