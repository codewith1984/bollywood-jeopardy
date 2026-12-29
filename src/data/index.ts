import type { Clue, Difficulty } from '../types'
import { BATCH2_HARD, BATCH2_MEDIUM } from './batch2Clues'
import { BATCH3_HARD, BATCH3_MEDIUM } from './batch3Clues'
import { EASY_CLUES } from './easy'
import { EXTRA_HARD, EXTRA_MEDIUM } from './extraClues'
import { HARD_CLUES } from './hard'
import { MEDIUM_CLUES } from './medium'
import { NEW_EASY, NEW_HARD, NEW_MEDIUM } from './newClues'

export { CATEGORIES, CATEGORY_MAP } from './categories'

const BANKS: Record<Difficulty, readonly Clue[]> = {
  easy: [...EASY_CLUES, ...NEW_EASY],
  medium: [...MEDIUM_CLUES, ...NEW_MEDIUM, ...EXTRA_MEDIUM, ...BATCH2_MEDIUM, ...BATCH3_MEDIUM],
  hard: [...HARD_CLUES, ...NEW_HARD, ...EXTRA_HARD, ...BATCH2_HARD, ...BATCH3_HARD],
}

export function getCluesForDifficulty(difficulty: Difficulty): readonly Clue[] {
  return BANKS[difficulty]
}

export function bankStats(difficulty: Difficulty) {
  const clues = BANKS[difficulty]
  const categories = new Set(clues.map((c) => c.categoryId))
  return {
    clues: clues.length,
    categories: categories.size,
  }
}
