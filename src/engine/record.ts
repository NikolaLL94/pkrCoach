import type { Card, Rng } from './cards'
import type { Analysis } from './coach'
import { allInEVNet } from './coach'
import type { ActionRecord, HandState, Seat } from './game'

export type GameMode = 'cash' | 'match'

export const HERO: Seat = 0
export const VILLAIN: Seat = 1

export interface HandRecord {
  id: string
  handNo: number
  ts: number
  gameMode: GameMode
  styleId: string
  sb: number
  bb: number
  startStacks: [number, number]
  button: Seat
  hole: [[Card, Card], [Card, Card]]
  board: Card[]
  actions: ActionRecord[]
  showdown: boolean
  runoutFrom: number | null
  heroNet: number // chips
  heroNetBB: number
  heroAllInEVBB: number | null // equity-adjusted net (bb) when all-in before the river
  analyses: Analysis[]
  evLossBB: number
}

export function buildRecord(
  state: HandState,
  meta: { gameMode: GameMode; styleId: string },
  analyses: Analysis[],
  rng: Rng,
): HandRecord {
  const res = state.result!
  const evNet = allInEVNet(state, HERO, rng)
  return {
    id: state.id,
    handNo: state.handNo,
    ts: Date.now(),
    gameMode: meta.gameMode,
    styleId: meta.styleId,
    sb: state.sb,
    bb: state.bb,
    startStacks: [state.startStacks[0], state.startStacks[1]],
    button: state.button,
    hole: [
      [state.players[0].hole[0], state.players[0].hole[1]],
      [state.players[1].hole[0], state.players[1].hole[1]],
    ],
    board: [...state.board],
    actions: state.actions.map((a) => ({ ...a })),
    showdown: res.reason === 'showdown',
    runoutFrom: state.runoutFrom,
    heroNet: res.net[HERO],
    heroNetBB: res.net[HERO] / state.bb,
    heroAllInEVBB: evNet === null ? null : evNet / state.bb,
    analyses,
    evLossBB: analyses.reduce((s, a) => s + (a.evLossBB ?? 0), 0),
  }
}
