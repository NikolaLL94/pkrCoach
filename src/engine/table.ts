// N-player no-limit hold'em table (2 to 6 seats) with side pots. Used by the practice tables.
// Simplifications: an all-in that is less than a full raise still lets earlier actors re-raise,
// and there are no antes. Chips are plain integers; the big blind is `bb` chips.
import type { Card, Rng } from './cards'
import { cardToString, cardsToString, fullDeck, shuffle } from './cards'
import { categoryName, evaluate } from './evaluator'

export type TStreet = 'preflop' | 'flop' | 'turn' | 'river'
export type TType = 'fold' | 'check' | 'call' | 'raise'
export interface TAction { type: TType; to?: number }

export interface TPlayer {
  seat: number
  name: string
  hole: [Card, Card]
  startStack: number
  stack: number
  bet: number // chips in front on the current street
  committed: number // chips put in this hand
  folded: boolean
  allIn: boolean
  acted: boolean
}

export interface TRecord {
  seat: number
  street: TStreet
  type: TType
  amount: number // chips added by this action
  to: number // total bet on this street after the action
  potBefore: number
  toCallBefore: number
  isAllIn: boolean
}

export interface TResult {
  net: number[]
  payouts: number[]
  showdown: number[] // seats that showed down (empty when everyone else folded)
  handNames: Record<number, string>
}

export interface TState {
  id: number
  n: number
  sb: number
  bb: number
  button: number
  sbSeat: number
  bbSeat: number
  players: TPlayer[]
  board: Card[]
  deck: Card[]
  street: TStreet
  toAct: number | null
  currentBet: number
  lastRaise: number
  actions: TRecord[]
  finished: boolean
  result: TResult | null
}

export interface TLegal {
  seat: number
  canFold: boolean
  canCheck: boolean
  canCall: boolean
  callAmount: number
  canRaise: boolean
  minRaiseTo: number
  maxRaiseTo: number
  pot: number
}

export const potOf = (s: TState): number => s.players.reduce((t, p) => t + p.committed, 0)

export function newTableHand(o: { id: number; button: number; stacks: number[]; sb: number; bb: number; rng: Rng; names: string[] }): TState {
  const n = o.stacks.length
  if (n < 2 || n > 9) throw new Error('2 to 9 players')
  const deck = shuffle(fullDeck(), o.rng)
  const players: TPlayer[] = o.stacks.map((st, seat) => ({
    seat, name: o.names[seat] ?? `P${seat + 1}`, hole: [deck.pop()!, deck.pop()!], startStack: st, stack: st, bet: 0, committed: 0, folded: false, allIn: false, acted: false,
  }))
  const sbSeat = n === 2 ? o.button : (o.button + 1) % n
  const bbSeat = n === 2 ? (o.button + 1) % n : (o.button + 2) % n
  const s: TState = {
    id: o.id, n, sb: o.sb, bb: o.bb, button: o.button, sbSeat, bbSeat, players, board: [], deck, street: 'preflop', toAct: null,
    currentBet: 0, lastRaise: o.bb, actions: [], finished: false, result: null,
  }
  post(s, sbSeat, o.sb)
  post(s, bbSeat, o.bb)
  s.currentBet = Math.max(s.players[sbSeat]!.bet, s.players[bbSeat]!.bet)
  s.toAct = nextToAct(s, bbSeat)
  if (s.toAct === null) settleStreet(s)
  return s
}

function post(s: TState, seat: number, amt: number) {
  const p = s.players[seat]!
  const a = Math.min(amt, p.stack)
  p.stack -= a
  p.bet += a
  p.committed += a
  if (p.stack === 0) p.allIn = true
}

function alive(s: TState) { return s.players.filter((p) => !p.folded) }
function canAct(p: TPlayer) { return !p.folded && !p.allIn }

function nextToAct(s: TState, from: number): number | null {
  for (let i = 1; i <= s.n; i++) {
    const p = s.players[(from + i) % s.n]!
    if (canAct(p) && (!p.acted || p.bet < s.currentBet)) return p.seat
  }
  return null
}

export function legalTable(s: TState): TLegal | null {
  if (s.finished || s.toAct === null) return null
  const p = s.players[s.toAct]!
  const toCall = Math.min(s.currentBet - p.bet, p.stack)
  const othersCanAct = s.players.some((q) => q.seat !== p.seat && canAct(q))
  const max = p.bet + p.stack
  const canRaise = p.stack > toCall && othersCanAct
  return {
    seat: p.seat, canFold: toCall > 0, canCheck: toCall === 0, canCall: toCall > 0, callAmount: toCall, canRaise,
    minRaiseTo: Math.min(max, s.currentBet + s.lastRaise), maxRaiseTo: max, pot: potOf(s),
  }
}

/** Copy a state (plain objects only, so it also works on reactive proxies). */
export function cloneState(s: TState): TState {
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, hole: [p.hole[0], p.hole[1]] as [Card, Card] })),
    board: [...s.board],
    deck: [...s.deck],
    actions: s.actions.map((a) => ({ ...a })),
    result: s.result ? { ...s.result, net: [...s.result.net], payouts: [...s.result.payouts], showdown: [...s.result.showdown], handNames: { ...s.result.handNames } } : null,
  }
}

export function applyTable(prev: TState, action: TAction): TState {
  const la = legalTable(prev)
  if (!la) throw new Error('No action allowed')
  const s = cloneState(prev)
  const p = s.players[la.seat]!
  const potBefore = potOf(s)
  let type = action.type
  if (type === 'check' && !la.canCheck) type = la.canCall ? 'call' : 'check'
  if (type === 'call' && !la.canCall) type = 'check'
  if (type === 'fold' && !la.canFold) type = 'check'
  if (type === 'raise' && !la.canRaise) type = la.canCall ? 'call' : 'check'
  let amount = 0
  let isAllIn = false
  if (type === 'fold') p.folded = true
  else if (type === 'call') { amount = la.callAmount; p.stack -= amount; p.bet += amount; p.committed += amount; isAllIn = p.stack === 0 }
  else if (type === 'raise') {
    const to = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, Math.round(action.to ?? la.minRaiseTo)))
    amount = to - p.bet
    const raiseBy = to - s.currentBet
    p.stack -= amount
    p.bet = to
    p.committed += amount
    isAllIn = p.stack === 0
    if (raiseBy >= s.lastRaise) {
      s.lastRaise = raiseBy
      for (const q of s.players) if (q.seat !== p.seat && canAct(q)) q.acted = false
    }
    s.currentBet = Math.max(s.currentBet, to)
  }
  if (p.stack === 0) p.allIn = true
  p.acted = true
  s.actions.push({ seat: p.seat, street: s.street, type, amount, to: p.bet, potBefore, toCallBefore: la.callAmount, isAllIn })
  if (alive(s).length === 1) { finish(s); return s }
  const nxt = nextToAct(s, p.seat)
  if (nxt !== null) { s.toAct = nxt; return s }
  settleStreet(s)
  return s
}

/** Close the betting round: collect bets, deal the next street, or finish. */
function settleStreet(s: TState) {
  for (;;) {
    for (const p of s.players) { p.bet = 0; p.acted = false }
    s.currentBet = 0
    s.lastRaise = s.bb
    if (s.street === 'river') { finish(s); return }
    if (s.street === 'preflop') { s.board.push(s.deck.pop()!, s.deck.pop()!, s.deck.pop()!); s.street = 'flop' }
    else { s.board.push(s.deck.pop()!); s.street = s.street === 'flop' ? 'turn' : 'river' }
    if (s.players.filter(canAct).length <= 1) continue // everyone else is all-in: run it out
    s.toAct = nextToAct(s, s.button)
    if (s.toAct !== null) return
  }
}

function finish(s: TState) {
  s.finished = true
  s.toAct = null
  const live = alive(s)
  const payouts = s.players.map(() => 0)
  const handNames: Record<number, string> = {}
  let showdown: number[] = []
  const levels = [...new Set(s.players.map((p) => p.committed).filter((c) => c > 0))].sort((a, b) => a - b)
  let prev = 0
  const score = new Map<number, number>()
  if (live.length > 1) {
    while (s.board.length < 5) s.board.push(s.deck.pop()!)
    for (const p of live) { const sc = evaluate([...p.hole, ...s.board]); score.set(p.seat, sc); handNames[p.seat] = categoryName(sc) }
  }
  for (const lvl of levels) {
    const pot = s.players.reduce((t, p) => t + Math.max(0, Math.min(p.committed, lvl) - prev), 0)
    const elig = live.filter((p) => p.committed >= lvl)
    prev = lvl
    if (!pot) continue
    if (elig.length === 0) continue
    if (elig.length === 1 || live.length === 1) { payouts[elig[0]!.seat]! += pot; continue }
    const best = Math.max(...elig.map((p) => score.get(p.seat)!))
    const winners = elig.filter((p) => score.get(p.seat) === best).sort((a, b) => ((a.seat - s.button + s.n - 1) % s.n) - ((b.seat - s.button + s.n - 1) % s.n))
    const share = Math.floor(pot / winners.length)
    let rem = pot - share * winners.length
    for (const w of winners) { payouts[w.seat]! += share + (rem > 0 ? 1 : 0); if (rem > 0) rem-- }
    showdown = [...new Set([...showdown, ...elig.map((p) => p.seat)])]
  }
  if (live.length === 1) showdown = []
  s.result = { net: s.players.map((p, i) => payouts[i]! - p.committed), payouts, showdown, handNames }
  for (const p of s.players) p.stack += payouts[p.seat]!
}

const POS6 = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']
/** Position label of a seat, counted from the button. */
export function seatPos(s: { n: number; button: number }, seat: number): string {
  const d = (seat - s.button + s.n) % s.n
  if (s.n === 2) return d === 0 ? 'BTN/SB' : 'BB'
  if (s.n === 3) return ['BTN', 'SB', 'BB'][d]!
  if (s.n === 4) return ['BTN', 'SB', 'BB', 'CO'][d]!
  if (s.n === 5) return ['BTN', 'SB', 'BB', 'UTG', 'CO'][d]!
  if (s.n === 6) return POS6[d]!
  return ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'CO'][d] ?? 'MP'
}

const num = (x: number) => String(x)
/** Export a finished hand in a CoinPoker-style text format so the hand-history reviewer can analyse it. */
export function toHandText(s: TState, hero: number, when = '2026/01/01 12:00:00 CET'): string {
  const nm = (i: number) => s.players[i]!.name.replace(/\s+/g, '_')
  const L: string[] = []
  L.push(`CoinPoker Hand #${s.id}: NLH (${s.sb}/${s.bb}) ${when}`)
  L.push(`Table 'Practice' ${s.n}-max Seat #${s.button + 1} is the button`)
  for (const p of s.players) L.push(`Seat ${p.seat + 1}: ${nm(p.seat)} (${num(p.startStack)} in chips)`)
  L.push(`${nm(s.sbSeat)}: posts small blind ${Math.min(s.sb, s.players[s.sbSeat]!.startStack)}`)
  L.push(`${nm(s.bbSeat)}: posts big blind ${Math.min(s.bb, s.players[s.bbSeat]!.startStack)}`)
  L.push('*** HOLE CARDS ***')
  L.push(`Dealt to ${nm(hero)} [${cardsToString(s.players[hero]!.hole)}]`)
  let street: TStreet = 'preflop'
  const bet = new Map<string, number>()
  let facing = 0
  const boardAt: Record<string, string> = {
    flop: `*** FLOP *** [${s.board.slice(0, 3).map(cardToString).join(' ')}]`,
    turn: `*** TURN *** [${s.board.slice(0, 3).map(cardToString).join(' ')}] [${s.board.slice(3, 4).map(cardToString).join(' ')}]`,
    river: `*** RIVER *** [${s.board.slice(0, 4).map(cardToString).join(' ')}] [${s.board.slice(4, 5).map(cardToString).join(' ')}]`,
  }
  void bet
  for (const a of s.actions) {
    if (a.street !== street) { street = a.street; L.push(boardAt[street]!); facing = 0 }
    const who = nm(a.seat)
    if (a.type === 'fold') L.push(`${who}: folds`)
    else if (a.type === 'check') L.push(`${who}: checks`)
    else if (a.type === 'call') L.push(`${who}: calls ${a.amount}`)
    else if (street !== 'preflop' && facing === 0) { L.push(`${who}: bets ${a.amount}`); facing = a.to }
    else { L.push(`${who}: raises ${a.amount} to ${a.to}`); facing = a.to }
    if (street === 'preflop' && a.type === 'raise') facing = a.to
  }
  L.push('*** SUMMARY ***')
  return L.join('\n') + '\n'
}
