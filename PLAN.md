# Bollywood Jeopardy — plan (living)

## Product

Party quiz for **Team A vs Team B** (custom names). Host-driven. Soft guest/host access gate (no backend accounts).

**Every new game = different 30-clue board** from Easy / Medium / Hard banks.

## Phases

| # | Phase | Status |
|---|--------|--------|
| 1 | Foundation (Vite/React/TS/Tailwind, theme) | Done |
| 2 | Engine (single-team host awards, control, finish) | Done |
| 3 | UI (setup, board, modal scoreboard, game over) | Done |
| 4 | Question banks (accuracy + depth) | In progress |
| 5 | Board variety (shuffle, anti-repeat, tag spread) | In progress |
| 6 | Ship (README, Pages base, build) | Done |

## Host scoring (locked)

Host does **not** need to know every answer in advance.

1. Open clue — teams answer out loud  
2. **Reveal** answer when the host needs it  
3. Pick **exactly one** team that scores (or **Nobody**)  
4. Choose award amount for that team only  
5. Choose who picks first next  
6. Apply → continue to board  

| Award button | Meaning |
|--------------|---------|
| **+full** | Full cell value (100…500) |
| **+half** | Half cell value (50…250) |
| **−half** | Deduct half (scores can go negative) |
| **0** / Nobody | No change |

Typical party patterns:

- One team nails it → that team **+full**, they pick next  
- Wrong answer → that team **−half**, other team picks next  
- Nobody scores → **Nobody**, host picks who goes next  

Scores + custom names persist in the browser tab for the live match.

## Data rules

- Clues must be fact-checked (film/year/person)
- Prefer short party-friendly wording
- `accept[]` for common aliases (DDLJ, SRK, …)
- Tags for board diversity (avoid 10× same star)

## Next after this pass

- More bank depth (target 150+ per mode)
- Optional Final Jeopardy round
- Optional buzzer timer
- Separate git repo + GitHub Pages deploy
