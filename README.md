# Heads-Up Trainer

Heads-up no-limit hold'em against a computer opponent, with a built-in coach.
Vue 3 + TypeScript + Vite. Everything runs in the browser; hands are stored in IndexedDB.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # engine, AI and coach tests
npm run build
```

## Features

- Full HU NLHE engine (blinds, min-raise rules, all-ins, uncalled-bet refunds, runouts)
- Stack depths 10-250bb, a random depth per hand, or a freezeout match with rising blinds
- 6 opponent styles (solid reg, nit, LAG, calling station, maniac, weak-tight rec)
- Coach: equity vs the range inferred from the betting, pot odds, EV of fold/call/raise sizes,
  push/fold advice at short stacks, preflop range charts deeper
- Stats: bb/100, all-in EV-adjusted line, VPIP/PFR/3-bet/fold-to-3-bet/c-bet/fold-to-c-bet/WTSD/W$SD/AF,
  position splits, ranked leaks with fixes
- Hand history with per-decision review, JSON export/import
- AI review: copy a ready-made prompt, or add an Anthropic API key in Settings to run it in-app

- Resizable coach panel (Normal / Wide / XL) next to a compact table
- Range viewer: what each player type does, a strength view with the cumulative "top %" of every hand, a "highlight the top X%" slider, and a 10%-step ruler
- Poker math tab: interactive pot-odds, outs, bluff/MDF, EV and SPR calculators plus reference tables
- Pro-level coach view: hand reading (range narrowing per street), range and nuts advantage, board texture and sizing, SPR and geometric sizing, your hand's bucket in your own range, blockers, mixed-strategy frequencies, exploits per opponent
- Stats by stack depth, fold to turn/river bets and river bluff-catch success

- **Decision steps (PROFIT)**: a button in the coach panel that splits every decision into six easy-to-remember questions: Position & stacks, Range, Odds & math, Format, Insight on opponent, Tactics, each with the question to ask, a one-line memory tip, this hand's takeaway and the worked steps
- Plain-English explanation of "villain range ~X%" and "your equity Y%", with a stress test against a tighter villain
- Tournament format (Settings → Tournament): blind levels, M-ratio, stack zones, chip-EV vs prize-equity (ICM) notes, prize structure; ICM and M calculators in the Poker math tab
- Coach report on the Stats tab: HU benchmark grading, leaks with drills, next-session plan

Keys at the table: `F` fold, `C` check/call, `R` raise, `H` hint, `D` next hand.

## Layout

```
src/engine   cards, evaluator, game, equity, model (range estimation), ai, coach, stats, storage, review
src/composables/useGame.ts   game controller
src/components               table, action bar, coach panel, stats, history, settings
```

## Caveats

The coach's EV numbers are model estimates (inferred ranges, simplified fold equity and realization,
no villain re-raises). The push/fold and preflop charts are approximations, not solver output.


## Practice tables

- **HU table**: heads-up against a computer opponent with live coaching.
- **6-max table**: 3 to 6 players against bots of different styles (mixed micro-stakes table, tough regulars, soft table). It runs fully in the browser (no server). Press *End and analyse* for results, stats, biggest losses and leak findings. The engine is `src/engine/table.ts` (side pots included), the bots are `tableBot.ts`, and the report is `tableReport.ts` (it reuses the hand-history reviewer).

## Online play (two players or a bot)

The online mode needs the small game server in `server/` (Node + `ws`). The server owns the deck and the rules, so a
player never receives the opponent's cards and cannot send an illegal action.

```bash
npm install            # installs ws and tsx
npm run dev            # starts the app AND the online-play server together (port 8787)
npm run dev:web        # app only, if you run the server yourself
npm run server         # websocket server only (override the port with PORT=...)

# production: one process serves the built app and the websocket
npm run start          # builds, then serves dist/ and /ws on :8787
```

Open **Play online**, create a room, and send the link (or the 5-letter code) to a friend. Or choose a bot opponent.
At the end of the session press **End and analyse** for a report on both players' decisions and leaks.
Rooms live in server memory (they expire after 2 hours idle); a refreshed page rejoins automatically.


## Hosting it

The app is a static front end **plus** a long-running websocket server, so it needs a host that runs a Node process
(static-only hosts such as GitHub Pages or plain Netlify cannot run the online mode; the offline Table, Course and
Train pages would still work there).

Options that work with the included `Dockerfile` (one container, port 8787):

- **Fly.io / Render / Railway**: create a service from this repo, set the port to 8787, and add a health check on `/health`.
  They provide HTTPS automatically. Run a **single instance**: rooms live in that process's memory.
- **A small VPS** (Hetzner, DigitalOcean): `docker build -t hu . && docker run -d -p 8787:8787 hu`, with Caddy or nginx
  in front for HTTPS and websocket proxying (`/ws` must allow the `Upgrade` header).

Environment variables:

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to listen on (default 8787) |
| `TRUST_PROXY=1` | Read the client address from `X-Forwarded-For`. Set only when behind your own proxy (the Dockerfile sets it) |
| `ALLOWED_ORIGINS` | Comma-separated websocket origins, e.g. `https://trainer.example.com`. Default: the site's own host only |

Built-in protections: server-side deck and rules (opponent cards never leave the server before a showdown), message
size and rate limits, per-address connection and room caps, origin check against cross-site websocket hijacking,
heartbeat to drop dead connections, security headers (CSP, nosniff, no framing), path-traversal safe static serving.
Not included: accounts, persistent storage of rooms, abuse reporting. Add those before opening it to the public.
