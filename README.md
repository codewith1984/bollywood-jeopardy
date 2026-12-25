# Bollywood Jeopardy

**Team A vs Team B** party quiz in Jeopardy style — Bollywood films, songs, dialogues, stars, craft, decades, dance, and awards.

Every **New game** builds a **fresh 6×5 board** (30 clues) from a large Easy / Medium / Hard bank. Same look; different questions. Custom team names stay on the scoreboard.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- Static host (GitHub Pages ready)

## Access (Guest vs Host)

Simple **login / access gate** (no backend):

| Role | How | What they can play |
|------|-----|--------------------|
| **Guest** | Continue as Guest | **Easy only** |
| **Host** | Access code | Easy + Medium + Hard |

- Host codes: `3569`, `1629`, `1357`, `2468` (set in `src/auth/config.ts`)
- Session is kept for the **browser tab** until **Sign out**

This is a **soft gate** for party/office control. Anyone who inspects the built JavaScript can bypass it. For real user accounts and server-side control, add something like Supabase later.

## Local run

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Scripts

| Command | What it does |
|---------|----------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Typecheck + production build → `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | TypeScript project references check |
| `npm test` / `npm run verify` | Run game-logic verification script |

## Build

```bash
npm run build
npm run preview
```

## Rules (v1) — host scores after reveal

Both teams play in the same room. The host does **not** need to memorize answers.

1. Team marked **picks next** chooses a cell  
2. Teams answer out loud  
3. Host hits **Reveal** when they need the answer (score buttons stay disabled until then)  
4. Host picks **one** team that scores (or **Nobody**)  
5. Host chooses the award for that team only  
6. One tap applies the score and returns to the board  
7. **Undo last score** reverses a mis-tap (until the next cell is opened)

| Award | Points |
|--------|--------|
| **Correct** (+full) | Full cell value (100–500) |
| **Half** | Half value (50–250) |
| **Wrong** (−half) | Minus half (can go negative) |
| **Nobody** / 0 | No change |

Only **one team** can receive points on a given clue. Wrong answers cost **half** the cell. Scores and custom names show live on the clue modal and the main scoreboard, and the match is restored if you refresh the same tab.

Host keys: **R** reveal (plain `R` only — **Cmd/Ctrl+R** still refreshes the page)

**New board** and **Back to setup** ask for confirmation before wiping scores.

## Modes

| Mode | Feel |
|------|------|
| Easy | Blockbusters, superstars, chart songs |
| Medium | Decades, supporting cast, music credits |
| Hard | Classics, craft, deeper cuts |

## GitHub Pages

`vite.config.ts` sets `base: '/bollywood-jeopardy/'`.

1. Push this folder as repo `bollywood-jeopardy`
2. Build and deploy from `dist/`
3. Open `https://<user>.github.io/bollywood-jeopardy/`

## Project layout

```text
src/
  auth/         Guest/host access gate + session
  components/   Login, setup, board, clue modal, scores, game over
  game/         Board builder + match engine + persistence
  data/         easy / medium / hard Bollywood banks
  lib/          shuffle + recent-clue memory (localStorage)
scripts/        Logic verification helpers
```

## Notes

- No backend — scores and auth session live in the browser (tab / localStorage).
- Question banks live under `src/data/`; prefer short party-friendly wording and fact-checked clues.
- Change host codes in `src/auth/config.ts` before you share a public link.
