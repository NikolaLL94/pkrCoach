// Shared by the browser and the game server: wire protocol, the privacy filter (what each player may see),
// and the session analysis that turns a finished online session into per-player hand records and leaks.
import type { Card, Rng } from './cards'
import { fullDeck } from './cards'
import type { Analysis } from './coach'
import { allInEVNet, analyzeDecision } from './coach'
import type { Action, ActionRecord, HandResult, HandState, LegalActions, Seat } from './game'
import { applyAction, legalActions, newHand, other, potTotal } from './game'
import type { HandRecord } from './record'

// ---------------------------------------------------------------- wire protocol
export type ClientMsg =
  | { t: 'create'; name: string; depthBB: number; bot: string | null }
  | { t: 'join'; code: string; name: string }
  | { t: 'rejoin'; code: string; token: string }
  | { t: 'action'; action: Action }
  | { t: 'ready' }
  | { t: 'end' }
  | { t: 'leave' }

export type ServerMsg =
  | { t: 'joined'; code: string; token: string; seat: Seat }
  | { t: 'view'; view: RoomView }
  | { t: 'session'; session: SessionData }
  | { t: 'error'; message: string }

export interface PublicPlayer {
  stack: number
  bet: number
  invested: number
  folded: boolean
  allIn: boolean
  hole: [Card, Card] | null // null = hidden from this viewer
}

export interface PublicHand {
  id: string
  handNo: number
  button: Seat
  sb: number
  bb: number
  board: Card[]
  street: string
  toAct: Seat | null
  pot: number
  currentBet: number
  players: [PublicPlayer, PublicPlayer]
  actions: ActionRecord[]
  finished: boolean
  result: HandResult | null
}

export interface RoomView {
  code: string
  you: Seat
  names: [string, string]
  online: [boolean, boolean]
  bot: boolean
  depthBB: number
  handsPlayed: number
  hand: PublicHand | null
  legal: LegalActions | null
  ready: [boolean, boolean]
  over: boolean
  net: [number, number] // chips won/lost over completed hands
  waiting: boolean // second player has not joined yet
}

/** A completed hand with both players' cards. Only sent after the session has ended. */
export interface RawHand {
  id: string
  handNo: number
  ts: number
  button: Seat
  sb: number
  bb: number
  startStacks: [number, number]
  hole: [[Card, Card], [Card, Card]]
  board: Card[]
  actions: ActionRecord[]
  net: [number, number]
  showdown: boolean
  runoutFrom: number | null
}

export interface SessionData {
  you: Seat
  names: [string, string]
  hands: RawHand[]
}

// ---------------------------------------------------------------- privacy filter
/** What `seat` may see. The opponent's cards are only revealed at a showdown. The deck is never sent. */
export function publicView(s: HandState, seat: Seat): PublicHand {
  const reveal = s.finished && s.result?.reason === 'showdown'
  const pl = (i: Seat): PublicPlayer => {
    const p = s.players[i]
    return {
      stack: p.stack, bet: p.bet, invested: p.invested, folded: p.folded, allIn: p.allIn,
      hole: i === seat || reveal ? [p.hole[0], p.hole[1]] : null,
    }
  }
  return {
    id: s.id, handNo: s.handNo, button: s.button, sb: s.sb, bb: s.bb, board: [...s.board], street: s.street,
    toAct: s.toAct, pot: potTotal(s), currentBet: s.currentBet, players: [pl(0), pl(1)],
    actions: s.actions.map((a) => ({ ...a })), finished: s.finished, result: s.result,
  }
}

export function legalFor(s: HandState, seat: Seat): LegalActions | null {
  return !s.finished && s.toAct === seat ? legalActions(s) : null
}

export function rawFromState(s: HandState): RawHand {
  const res = s.result!
  return {
    id: s.id, handNo: s.handNo, ts: Date.now(), button: s.button, sb: s.sb, bb: s.bb,
    startStacks: [s.startStacks[0], s.startStacks[1]],
    hole: [[s.players[0].hole[0], s.players[0].hole[1]], [s.players[1].hole[0], s.players[1].hole[1]]],
    board: [...s.board], actions: s.actions.map((a) => ({ ...a })), net: [res.net[0], res.net[1]],
    showdown: res.reason === 'showdown', runoutFrom: s.runoutFrom,
  }
}

// ---------------------------------------------------------------- replay
/** Rebuild the hand's starting state (blinds posted, known cards) so every decision can be replayed. */
export function rebuildStart(raw: RawHand): HandState {
  const s = newHand({ handNo: raw.handNo, button: raw.button, stacks: raw.startStacks, sb: raw.sb, bb: raw.bb, rng: () => 0.5 })
  s.id = raw.id
  s.players[0].hole = [raw.hole[0][0], raw.hole[0][1]]
  s.players[1].hole = [raw.hole[1][0], raw.hole[1][1]]
  const used = new Set<Card>([...raw.hole[0], ...raw.hole[1], ...raw.board])
  s.deck = [...fullDeck().filter((c) => !used.has(c)), ...[...raw.board].reverse()]
  return s
}

/** The state before each action, plus the final state. */
export function replay(raw: RawHand): { before: HandState[]; final: HandState } {
  let s = rebuildStart(raw)
  const before: HandState[] = []
  for (const a of raw.actions) {
    before.push(s)
    s = applyAction(s, a.type === 'raise' ? { type: 'raise', to: a.to } : { type: a.type })
  }
  return { before, final: s }
}

// ---------------------------------------------------------------- per-player analysis
export interface SeatAnalysis {
  seat: Seat
  records: HandRecord[] // hero-centric: this player is seat 0, as the stats code expects
  decisions: number
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0))

/** Analyse every decision `seat` made. Yields to the event loop between decisions so the page stays responsive. */
export async function analyseSeat(hands: RawHand[], seat: Seat, rng: Rng, onStep?: () => void): Promise<SeatAnalysis> {
  const me = seat
  const flip = (x: Seat): Seat => (x === me ? 0 : 1)
  const records: HandRecord[] = []
  let decisions = 0
  for (const raw of hands) {
    const { before, final } = replay(raw)
    const analyses: Analysis[] = []
    for (let i = 0; i < raw.actions.length; i++) {
      const a = raw.actions[i]!
      if (a.seat !== me) continue
      analyses.push(analyzeDecision(before[i]!, a.type === 'raise' ? { type: 'raise', to: a.to } : { type: a.type }, rng, {}))
      decisions++
      onStep?.()
      await tick()
    }
    const evNet = allInEVNet(final, me, rng)
    records.push({
      id: `${raw.id}-p${me}`, handNo: raw.handNo, ts: raw.ts, gameMode: 'cash', styleId: 'human',
      sb: raw.sb, bb: raw.bb,
      startStacks: [raw.startStacks[me], raw.startStacks[other(me)]],
      button: flip(raw.button),
      hole: [[raw.hole[me][0], raw.hole[me][1]], [raw.hole[other(me)][0], raw.hole[other(me)][1]]],
      board: [...raw.board],
      actions: raw.actions.map((a) => ({ ...a, seat: flip(a.seat) })),
      showdown: raw.showdown, runoutFrom: raw.runoutFrom,
      heroNet: raw.net[me], heroNetBB: raw.net[me] / raw.bb,
      heroAllInEVBB: evNet === null ? null : evNet / raw.bb,
      analyses, evLossBB: analyses.reduce((t, x) => t + (x.evLossBB ?? 0), 0),
    })
  }
  return { seat, records, decisions }
}

export const countDecisions = (hands: RawHand[]): number => hands.reduce((n, h) => n + h.actions.length, 0)
