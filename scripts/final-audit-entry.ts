/** Bundle entry for final-audit.mjs — re-exports game + data APIs. */
export { CATEGORY_MAP, getCluesForDifficulty } from '../src/data'
export { buildBoard } from '../src/game/buildBoard'
export {
  cancelClue,
  finishClueWithAwards,
  halfPoints,
  newGame,
  nextPicker,
  revealAnswer,
  selectCell,
  startGame,
  winnerOf,
  wrongPenalty,
} from '../src/game/engine'
export { parsePersistedGame } from '../src/game/persist'
