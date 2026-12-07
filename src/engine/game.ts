import type { Card, Rng } from './cards'
import { fullDeck, shuffle } from './cards'
import { evaluate, categoryName } from './evaluator'

export type Seat = 0 | 1
export type Street = 'preflop' | 'flop' | 'turn' | 'river'
export type ActionType = 'fold' | 'check' | 'call' | 'raise'

/** 'raise' covers both bets and raises; `to` is the total committed on the street after the action. */
export interface Action {
  type: ActionType
  to?: number
}

export interface Player {
  stack: number // chips behind
  bet: number // chips committed on the current street
  invested: number // chips committed this hand
  hole: [Card, Card]
  folded: boolean
  allIn: boolean
  acted: boolean
}

export interface ActionRecord {
  seat: Seat
  street: Street
  type: ActionType
  to: number // street total after the action (0 for fold/check)
  amount: number // chips added by this action
  potBefore: number // pot (incl. bets on the table) before the action
  toCallBefore: number
  stackBefore: number // chips behind before the action
  isAllIn: boolean
  isBet: boolean // raise when there was no bet on the street
}

export interface HandResult {
  reason: 'fold' | 'showdown'
  winners: Seat[]
  pot: number
  net: [number, number] // chip change per seat
  scores: [number, number] | null
  handNames: [string, string] | null
}

export interface HandState {
  id: string
  handNo: number
  sb: number
  bb: number
  button: Seat // posts the small blind, acts first preflop, last postflop
  players: [Player, Player]
  board: Card[]
  street: Street
  toAct: Seat | null
  currentBet: number
  lastRaiseSize: number
  actions: ActionRecord[]
  finished: boolean
  result: HandResult | null
  startStacks: [number, number]
  runoutFrom: number | null // board length when betting ended early (all-in runout)
  deck: Card[]
}

export interface LegalActions {
  seat: Seat
  canFold: boolean
  canCheck: boolean
  canCall: boolean
  callAmount: number
  canRaise: boolean
  minRaiseTo: number
  maxRaiseTo: number
  pot: number
}

export function other(seat: Seat): Seat {
  return (1 - seat) as Seat
}

export function potTotal(s: HandState): number {
  return s.players[0].invested + s.players[1].invested
}

export function newHand(opts: {
  handNo: number
  button: Seat
  stacks: [number, number]
  sb: number
  bb: number
  rng: Rng
}): HandState {
  const deck = shuffle(fullDeck(), opts.rng)
  const mk = (stack: number): Player => ({
    stack,
    bet: 0,
    invested: 0,
    hole: [deck.pop()!, deck.pop()!],
    folded: false,
    allIn: false,
    acted: false,
  })
  const p0 = mk(opts.stacks[0])
  const p1 = mk(opts.stacks[1])
  const s: HandState = {
    id: `${Date.now().toString(36)}-${opts.handNo}-${Math.floor(opts.rng() * 1e6).toString(36)}`,
    handNo: opts.handNo,
    sb: opts.sb,
    bb: opts.bb,
    button: opts.button,
    players: [p0, p1],
    board: [],
    street: 'preflop',
    toAct: null,
    currentBet: 0,
    lastRaiseSize: opts.bb,
    actions: [],
    finished: false,
    result: null,
    startStacks: [opts.stacks[0], opts.stacks[1]],
    runoutFrom: null,
    deck,
  }
  const bbSeat = other(opts.button)
  post(s.players[opts.button], opts.sb)
  post(s.players[bbSeat], opts.bb)
  s.currentBet = Math.max(s.players[0].bet, s.players[1].bet)
  const first = pickNext(s, opts.button)
  if (first === null) endStreet(s)
  else s.toAct = first
  return s
}

function post(p: Player, amount: number): void {
  const a = Math.min(amount, p.stack)
  p.stack -= a
  p.bet += a
  p.invested += a
  if (p.stack === 0) p.allIn = true
}

function needsToAct(s: HandState, seat: Seat): boolean {
  const p = s.players[seat]
  const o = s.players[other(seat)]
  if (p.folded || p.allIn) return false
  if (o.allIn && p.bet >= o.bet) return false
  return !p.acted || p.bet < o.bet
}

function pickNext(s: HandState, first: Seat): Seat | null {
  if (needsToAct(s, first)) return first
  const second = other(first)
  if (needsToAct(s, second)) return second
  return null
}

export function legalActions(s: HandState): LegalActions | null {
  if (s.finished || s.toAct === null) return null
  const seat = s.toAct
  const p = s.players[seat]
  const o = s.players[other(seat)]
  const toCall = Math.max(0, Math.min(o.bet - p.bet, p.stack))
  const maxTo = Math.min(p.bet + p.stack, o.bet + o.stack)
  const minTo0 = s.currentBet === 0 ? s.bb : s.currentBet + s.lastRaiseSize
  const canRaise = maxTo > s.currentBet
  return {
    seat,
    canFold: toCall > 0,
    canCheck: o.bet <= p.bet,
    canCall: toCall > 0,
    callAmount: toCall,
    canRaise,
    minRaiseTo: canRaise ? Math.min(minTo0, maxTo) : 0,
    maxRaiseTo: canRaise ? maxTo : 0,
    pot: potTotal(s),
  }
}

export function clampRaise(la: LegalActions, to: number): number {
  return Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, Math.round(to)))
}

export function applyAction(prev: HandState, action: Action): HandState {
  const s = structuredClone(prev) as HandState
  const la = legalActions(s)
  if (!la) throw new Error('No action possible')
  const seat = la.seat
  const p = s.players[seat]
  const potBefore = potTotal(s)
  const stackBefore = p.stack
  const toCallBefore = la.callAmount
  let amount = 0
  let to = 0
  let isBet = false

  switch (action.type) {
    case 'fold':
      if (!la.canFold) throw new Error('Cannot fold')
      p.folded = true
      break
    case 'check':
      if (!la.canCheck) throw new Error('Cannot check')
      p.acted = true
      break
    case 'call': {
      if (!la.canCall) throw new Error('Cannot call')
      amount = la.callAmount
      p.stack -= amount
      p.bet += amount
      p.invested += amount
      if (p.stack === 0) p.allIn = true
      p.acted = true
      to = p.bet
      break
    }
    case 'raise': {
      if (!la.canRaise) throw new Error('Cannot raise')
      to = clampRaise(la, action.to ?? la.minRaiseTo)
      amount = to - p.bet
      isBet = s.currentBet === 0
      const inc = to - s.currentBet
      p.stack -= amount
      p.bet = to
      p.invested += amount
      if (p.stack === 0) p.allIn = true
      p.acted = true
      if (inc >= s.lastRaiseSize) s.lastRaiseSize = inc
      s.currentBet = to
      break
    }
  }

  s.actions.push({
    seat,
    street: s.street,
    type: action.type,
    to,
    amount,
    potBefore,
    toCallBefore,
    stackBefore,
    isAllIn: p.allIn,
    isBet,
  })

  if (p.folded) {
    settle(s, 'fold')
    return s
  }
  const next = pickNext(s, other(seat))
  if (next !== null) {
    s.toAct = next
    return s
  }
  endStreet(s)
  return s
}

function endStreet(s: HandState): void {
  s.players[0].bet = 0
  s.players[1].bet = 0
  s.players[0].acted = false
  s.players[1].acted = false
  s.currentBet = 0
  s.lastRaiseSize = s.bb
  s.toAct = null

  const noMoreBetting = s.players[0].allIn || s.players[1].allIn
  if (s.street === 'river') {
    settle(s, 'showdown')
    return
  }
  if (noMoreBetting) {
    s.runoutFrom = s.board.length
    while (s.board.length < 5) dealNext(s)
    s.street = 'river'
    settle(s, 'showdown')
    return
  }
  dealNext(s)
  const first = pickNext(s, other(s.button))
  if (first === null) {
    // should not happen, but guard against stuck states
    settle(s, 'showdown')
    return
  }
  s.toAct = first
}

function dealNext(s: HandState): void {
  if (s.board.length === 0) {
    s.board.push(s.deck.pop()!, s.deck.pop()!, s.deck.pop()!)
    s.street = 'flop'
  } else if (s.board.length === 3) {
    s.board.push(s.deck.pop()!)
    s.street = 'turn'
  } else if (s.board.length === 4) {
    s.board.push(s.deck.pop()!)
    s.street = 'river'
  }
}

function settle(s: HandState, reason: 'fold' | 'showdown'): void {
  const [p0, p1] = s.players
  const matched = Math.min(p0.invested, p1.invested)
  const refund: [number, number] = [p0.invested - matched, p1.invested - matched]
  const pot = matched * 2
  const win: [number, number] = [0, 0]
  let winners: Seat[]
  let scores: [number, number] | null = null
  let handNames: [string, string] | null = null

  if (reason === 'fold') {
    const w: Seat = p0.folded ? 1 : 0
    winners = [w]
    win[w] = pot
  } else {
    const sc0 = evaluate([...p0.hole, ...s.board])
    const sc1 = evaluate([...p1.hole, ...s.board])
    scores = [sc0, sc1]
    handNames = [categoryName(sc0), categoryName(sc1)]
    if (sc0 > sc1) {
      winners = [0]
      win[0] = pot
    } else if (sc1 > sc0) {
      winners = [1]
      win[1] = pot
    } else {
      winners = [0, 1]
      const half = Math.floor(pot / 2)
      win[0] = half
      win[1] = half
      const odd = pot - half * 2
      win[other(s.button)] += odd // odd chip to the big blind heads-up
    }
  }

  p0.stack += win[0] + refund[0]
  p1.stack += win[1] + refund[1]
  s.finished = true
  s.toAct = null
  s.result = {
    reason,
    winners,
    pot,
    net: [p0.stack - s.startStacks[0], p1.stack - s.startStacks[1]],
    scores,
    handNames,
  }
}

export function describeAction(a: ActionRecord, bb: number): string {
  const f = (n: number) => (n / bb).toFixed(n % bb === 0 ? 0 : 1)
  switch (a.type) {
    case 'fold':
      return 'folds'
    case 'check':
      return 'checks'
    case 'call':
      return a.isAllIn ? `calls all-in (${f(a.amount)}bb)` : `calls ${f(a.amount)}bb`
    case 'raise':
      return a.isAllIn
        ? `${a.isBet ? 'bets' : 'raises'} all-in to ${f(a.to)}bb`
        : `${a.isBet ? 'bets' : 'raises to'} ${f(a.to)}bb`
  }
}
