/**
 * Verify every bank clue has a host hint that does not leak the answer.
 * Run: node scripts/check-hints.mjs
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const STOP = new Set([
  'which',
  'whose',
  'india',
  'indian',
  'film',
  'films',
  'movie',
  'award',
  'awards',
  'oscar',
  'national',
  'classic',
  'director',
  'composer',
  'music',
  'dance',
  'actor',
  'actress',
  'star',
  'stars',
  'song',
  'songs',
  'title',
  'track',
  'year',
  'years',
  'decade',
  'release',
  'released',
  'about',
  'after',
  'before',
  'under',
  'world',
  'first',
  'best',
  'from',
  'with',
  'that',
  'this',
  'their',
  'there',
  'where',
  'when',
  'what',
  'same',
  'lead',
  'male',
  'female',
  'pair',
  'city',
  'state',
  'sport',
  'team',
  'role',
  'roles',
  'drama',
  'comedy',
  'romance',
  ' thrille'.trim(),
  'thriller',
  'biopic',
  'based',
  'story',
  'screen',
  'played',
  'plays',
  'starring',
  'opposite',
  'between',
  'during',
  'while',
  'still',
  'often',
  'called',
  'known',
  'popular',
  'famous',
  'legend',
  'legendary',
  'original',
  'version',
  'versions',
  'number',
  'item',
  'party',
  'wedding',
  'family',
  'friend',
  'friends',
  'brother',
  'sister',
  'father',
  'mother',
  'daughter',
  'village',
  'mumbai',
  'bombay',
  'delhi',
  'punjab',
  'kashmir',
  'rajasthan',
  'kolkata',
  'calcutta',
  'varanasi',
  'banaras',
  'europe',
  'spain',
  'swiss',
  'train',
  'court',
  'hockey',
  'cricket',
  'boxing',
  'wrestling',
  'athletics',
  'running',
  'sprint',
  'track',
  'cycling',
  'steeplechase',
  'sound',
  'mixing',
  'costume',
  'design',
  'lifetime',
  'achievement',
  'foreign',
  'language',
  'nominee',
  'nomination',
  'cannes',
  'festival',
  'parallel',
  'cinema',
  'bollywood',
  'hindi',
  'tamil',
  'bengali',
  'bangla',
  'english',
  'french',
  'british',
  'mughal',
  'historical',
  'period',
  'underworld',
  'political',
  'satire',
  'farce',
  'cult',
  'blockbuster',
  'comeback',
  'debut',
  'dual',
  'double',
  'remake',
  'adaptation',
  'shakespeare',
  'hamlet',
  'macbeth',
  'othello',
  'errors',
  'comedy',
  'errors',
])

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(s, min = 5) {
  return norm(s)
    .split(' ')
    .filter((t) => t.length >= min && !STOP.has(t) && !/^\d+$/.test(t))
}

function wholePhraseLeak(hint, phrase) {
  const h = ` ${norm(hint)} `
  const p = norm(phrase)
  if (p.length < 4) return false
  return h.includes(` ${p} `) || h.startsWith(`${p} `) || h.endsWith(` ${p}`) || h === ` ${p} `
}

async function main() {
  mkdirSync('.tmp-verify', { recursive: true })
  const result = await build({
    entryPoints: ['src/data/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
    banner: {
      js: `
        const __mem = new Map();
        globalThis.sessionStorage = {
          getItem: (k) => (__mem.has(k) ? __mem.get(k) : null),
          setItem: (k, v) => { __mem.set(k, String(v)); },
          removeItem: (k) => { __mem.delete(k); },
          clear: () => { __mem.clear(); },
        };
      `,
    },
  })
  const out = '.tmp-verify/hints-bank.mjs'
  writeFileSync(out, result.outputFiles[0].text)
  const mod = await import(pathToFileURL(out).href)
  const { getCluesForDifficulty, CLUE_HINTS, bankStats } = mod

  const allIds = new Set()
  const missing = []
  const leaks = []
  const soft = []
  let total = 0

  for (const d of ['easy', 'medium', 'hard']) {
    const clues = getCluesForDifficulty(d)
    total += clues.length
    console.log(d, bankStats(d))
    for (const c of clues) {
      allIds.add(c.id)
      const hint = c.hint?.trim()
      if (!hint) {
        missing.push(c.id)
        continue
      }
      const answers = [c.answer, ...(c.accept || [])]
      for (const a of answers) {
        if (wholePhraseLeak(hint, a)) {
          leaks.push({ id: c.id, kind: 'phrase', answer: a, hint })
        }
      }
      // Strong token leak: distinctive answer tokens (>=5) fully inside hint
      for (const tok of tokens(c.answer, 5)) {
        if (wholePhraseLeak(hint, tok) || norm(hint).split(' ').includes(tok)) {
          // allow if clue itself already contains that token (not a new leak)
          if (norm(c.clue).includes(tok)) continue
          soft.push({ id: c.id, kind: 'token', token: tok, answer: c.answer, hint })
        }
      }
    }
  }

  const orphan = Object.keys(CLUE_HINTS).filter((id) => !allIds.has(id))

  console.log('\nTOTAL clues', total)
  console.log('MISSING hints', missing.length)
  if (missing.length) console.log(missing.join('\n'))
  console.log('\nHARD leaks (answer phrase in hint)', leaks.length)
  for (const x of leaks) console.log(`${x.id} :: ${x.answer} :: ${x.hint}`)
  console.log('\nSOFT token flags (review)', soft.length)
  for (const x of soft) console.log(`${x.id} :: ${x.token} :: ${x.hint}`)
  console.log('\nORPHAN hint keys', orphan.length)
  if (orphan.length) console.log(orphan.join(', '))

  try {
    rmSync('.tmp-verify', { recursive: true, force: true })
  } catch {}

  if (missing.length || leaks.length) {
    process.exitCode = 1
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
