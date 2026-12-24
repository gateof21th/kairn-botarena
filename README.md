[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/gateof21th/kairn-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/gateof21th/kairn-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

# BotArena — a replayable duel arena for autonomous bots

Two bot strategies bid on delivery orders. Watch a duel live, replay a loss
order by order, and compare two versions of your own bot on identical tasks.
Static files only, no build step, no network requests, points only.

## Open it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Then open that address in desktop Chrome. (Any static file server works;
ES modules do not load from a double-clicked `file://` page.)
Keyboard: `←` / `→` step through orders in Arena and Replay, `Space`
plays/pauses the live duel. Deep links work too, e.g.
`?shot=replay&seed=20261224&a=taktik2&b=marge` opens that exact replay —
the screenshots in `screenshots/` were captured that way from the running app.

## The duel

- Exactly **30 delivery orders**, each needing **1–5 capacity units** with a
  **price ceiling of 8–28 points**.
- Each bot starts each leg with **24 capacity units**. Cost is **3 points
  per unit**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid, or pass.
- A bid is valid only **above cost**, **at or below the ceiling**, with
  **enough capacity** left. The **lowest valid bid wins**; equal bids go to
  **Seat 1** (fixed seat priority, shown on screen). No valid bid → the order
  goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same 30 orders are played **twice with seats swapped** (fresh 24
  capacity each leg). Higher total wins; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play / pause / step forward and
   back through all 60 orders with bids, winner, capacity and running score.
2. **Replay** — reopen any finished duel from its seed, scrub order by order,
   read why each order was won or lost. Seed and duel-log hash are shown large.
3. **Leaderboard** — round-robin of all built-in bots over a fixed seed set:
   wins, draws, losses, league points (3/1/0) and average score.
4. **Version compare** — version X vs version Y against the same three
   opponents on the same seeds, with the score difference and every order
   whose outcome changed.
5. **Developer** — the bot interface, plus JSON export/import of a full duel
   log (import re-runs the duel and verifies the hash).

Built-in bots: **Sprint** (cost + 1 volume), **Marge** (margin), **Taktik v1**
(capacity-aware), **Taktik v2** (retuned, reserves capacity), **Sniper**
(high-margin only) and **Zufall-fix** (seeded pseudo-random). All deterministic.

## Determinism

Same seed + same two bots ⇒ byte-identical duel log. The log carries a short
hash (`#…`, shown in the header and on the replay screen); export/import
verifies it by replaying the duel from the seed.

## Add your own bot

A bot is a JavaScript function that receives the visible state and returns an
integer bid or `null` to pass:

```js
export const myBot = {
  id: "my-bot", name: "MyBot", colour: "#ffffff",
  blurb: "What it does, in one line.",
  bid(state) {
    // state = { order:{index,size,ceiling}, cost, capacity,
    //           ordersLeft, leg, seat, score, seed, history }
    const profit = state.order.ceiling - state.cost;
    if (profit < 4 || state.capacity < state.order.size) return null;
    return state.cost + Math.ceil(profit * 0.4);
  },
};
```

Add it to `BOTS` in `game/src/engine.js` and it appears in every screen.
Keep it deterministic — derive randomness from `state.seed`, like Zufall-fix.

## Layout

- `game/` — the app (`index.html`, `style.css`, `src/engine.js`, `src/app.js`)
- `main.ts` — Node 22 entry that copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library
- `screenshots/` — real captures of the running app
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged

MIT licensed; see `LICENSE`.
