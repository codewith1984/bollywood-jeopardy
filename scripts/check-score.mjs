import { build } from 'esbuild'
import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

mkdirSync('.tmp-score', { recursive: true })
const r = await build({
  entryPoints: ['src/game/engine.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  banner: {
    js: `const __m=new Map();globalThis.sessionStorage={getItem:k=>__m.has(k)?__m.get(k):null,setItem:(k,v)=>__m.set(k,String(v)),removeItem:k=>__m.delete(k),clear:()=>__m.clear()};`,
  },
})
writeFileSync('.tmp-score/e.mjs', r.outputFiles[0].text)
const m = await import(pathToFileURL('.tmp-score/e.mjs').href)

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg)
    process.exit(1)
  }
}

let s = m.startGame({
  teamAName: 'Boys',
  teamBName: 'Girls',
  difficulty: 'easy',
})
const cell = s.board[0].cells[0]
const half = m.halfPoints(cell.value)
console.log('start', s.teamA.score, s.teamB.score, 'cell', cell.value, 'half', half)

// Wrong from 0 must go negative (−50% of cell value)
s = m.selectCell(s, cell)
s = m.revealAnswer(s)
s = m.finishClueWithAwards(s, { team: 'A', delta: -half })
console.log('after A wrong from 0', s.teamA.score, s.teamB.score)
assert(s.teamA.score === -half, `A should be ${-half}, got ${s.teamA.score}`)
assert(s.teamB.score === 0, 'B should stay 0')

// Correct then wrong
const cell2 = s.board[0].cells[1]
const half2 = m.halfPoints(cell2.value)
s = m.selectCell(s, cell2)
s = m.revealAnswer(s)
s = m.finishClueWithAwards(s, { team: 'B', delta: cell2.value })
assert(s.teamB.score === cell2.value, 'B full points')

const cell3 = s.board[0].cells[2]
const half3 = m.halfPoints(cell3.value)
const bBefore = s.teamB.score
s = m.selectCell(s, cell3)
s = m.revealAnswer(s)
s = m.finishClueWithAwards(s, { team: 'B', delta: -half3 })
console.log('after B wrong', s.teamA.score, s.teamB.score)
assert(s.teamB.score === bBefore - half3, `B should lose half cell (${half3})`)

// Scoring before reveal must be a no-op
const cell4 = s.board[0].cells[3]
const aBefore = s.teamA.score
s = m.selectCell(s, cell4)
s = m.finishClueWithAwards(s, { team: 'A', delta: cell4.value })
assert(s.phase === 'clue', 'still on clue before reveal')
assert(s.teamA.score === aBefore, 'no score before reveal')
assert(s.active?.clue.id === cell4.clue.id, 'cell still active')

console.log('PASS')
rmSync('.tmp-score', { recursive: true, force: true })
