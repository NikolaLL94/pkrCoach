// Position-aware bots for the practice tables. They reuse the style parameters of the heads-up bots
// and scale the preflop ranges by seat (see sixmax.ts for the baseline open frequencies).
import type { Rng } from './cards'
import { equityVsCombos } from './equity'
import { callShovePct, rangePercentile, rangeToCombos, topPercentRange } from './ranges'
import { RFI, pushPctFor } from './sixmax'
import type { Pos } from './sixmax'
import type { StyleParams } from './styles'
import { legalTable, potOf, seatPos } from './table'
import type { TAction, TLegal, TState } from './table'

const FOLD: TAction = { type: 'fold' }
const CHECK: TAction = { type: 'check' }
const CALL: TAction = { type: 'call' }

const posKey = (label: string): Pos => (label === 'UTG' ? 'UTG' : label === 'UTG+1' || label === 'MP' || label === 'HJ' ? 'HJ' : label === 'CO' ? 'CO' : label === 'SB' || label === 'BTN/SB' ? 'SB' : 'BTN')
// how wide a seat's open is compared with the button, used to size defence ranges
const OPENER_WIDTH: Record<string, number> = { UTG: 0.35, HJ: 0.45, CO: 0.6, BTN: 0.8, SB: 0.8 }

function sanitize(a: TAction, la: TLegal): TAction {
  if (a.type === 'raise') {
    if (!la.canRaise) return la.canCall ? CALL : CHECK
    return { type: 'raise', to: Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, a.to ?? la.minRaiseTo)) }
  }
  if (a.type === 'check' && !la.canCheck) return la.canCall ? CALL : FOLD
  if (a.type === 'call' && !la.canCall) return la.canCheck ? CHECK : FOLD
  if (a.type === 'fold' && !la.canFold) return CHECK
  return a
}

export function botAction(s: TState, seat: number, style: StyleParams, rng: Rng): TAction {
  const la = legalTable(s)
  if (!la || la.seat !== seat) throw new Error('Not this seat to act')
  return sanitize(s.street === 'preflop' ? preflop(s, seat, style, rng, la) : postflop(s, seat, style, rng, la), la)
}

function preflop(s: TState, seat: number, style: StyleParams, rng: Rng, la: TLegal): TAction {
  const p = s.players[seat]!
  const bb = s.bb
  const label = seatPos(s, seat)
  const isBB = seat === s.bbSeat && s.n > 2 ? true : label === 'BB'
  const pk = posKey(label)
  const pct = rangePercentile(p.hole[0], p.hole[1]) + (rng() - 0.5) * 5
  const raises = s.actions.filter((a) => a.type === 'raise')
  const limpers = s.actions.filter((a) => a.type === 'call').length
  const eff = Math.min(p.stack + p.bet, ...s.players.filter((q) => q.seat !== seat && !q.folded).map((q) => q.stack + q.bet)) / bb
  const shove: TAction = { type: 'raise', to: la.maxRaiseTo }
  const raiseTo = (to: number): TAction => (to >= 0.45 * (p.bet + p.stack) ? shove : { type: 'raise', to: Math.round(to / 5) * 5 })
  const foldOrCheck = la.canCheck ? CHECK : FOLD
  const scale = s.n === 2 ? 1 : style.open / 72
  const facingAllIn = la.callAmount >= p.stack && la.callAmount > 0
  const hero = s.actions.find((a) => a.seat === seat && a.type === 'raise')
  const lastRaiser = raises.length ? raises[raises.length - 1]!.seat : -1
  const openerPos = raises.length ? posKey(seatPos(s, raises[0]!.seat)) : pk
  const width = s.n === 2 ? 1 : (OPENER_WIDTH[openerPos] ?? 0.8)

  if (facingAllIn && (raises.length >= 1 || eff > 20)) {
    if (eff <= 25) return pct <= callShovePct(eff) * style.shoveScale * (width < 1 ? 0.5 + width / 2 : 1) ? CALL : FOLD
    return pct <= (raises.length >= 2 ? 2.5 : 4) * style.shoveScale ? CALL : FOLD
  }
  // short-stack push or fold
  if (eff <= 15) {
    if (raises.length === 0) {
      if (isBB) return CHECK
      const k: Pos = s.n === 2 && label === 'BTN/SB' ? 'SB' : pk
      return pct <= pushPctFor(k, Math.max(3, eff)) * style.shoveScale ? shove : foldOrCheck
    }
    if (pct <= style.threeBet * 1.2 * Math.max(0.5, width)) return shove
    if (pct <= style.defend * 0.7 * Math.max(0.4, width) && eff > 8) return CALL
    return foldOrCheck
  }
  if (raises.length === 0) {
    if (isBB) return limpers > 0 && pct <= style.threeBet * 1.6 ? raiseTo((3.5 + rng() + limpers) * bb) : CHECK
    const base = s.n === 2 ? style.open : (label === 'SB' ? RFI.SB : RFI[pk]) * scale
    const rfi = Math.min(100, base)
    if (pct <= rfi) return raiseTo((label === 'SB' && s.n > 2 ? 3 : 2.1 + rng() * 0.5 + limpers) * bb * (0.9 + 0.1 * style.sizeMult))
    if (style.limp > 0 && pct <= rfi + style.limp * 0.5) return CALL
    return foldOrCheck
  }
  const last = raises[raises.length - 1]!
  const openBB = Math.max(2, last.to / bb)
  if (raises.length === 1) {
    const total = style.defend * width * (isBB ? 1 : label === 'SB' || label === 'BTN/SB' ? 0.6 : 0.45) * Math.pow(2.3 / openBB, 0.8)
    const three = style.threeBet * width * (isBB || s.n === 2 ? 1 : 0.8)
    const sz = (last.to / bb) * (label === 'BTN' || label === 'BTN/SB' ? 3 : 3.6) + limpers
    if (pct <= three) return raiseTo((sz + rng() * 0.5) * bb)
    if (pct <= total) return CALL
    if (pct <= total + 6 && rng() < 0.1 * (style.bluff / 0.3)) return raiseTo(sz * bb)
    return foldOrCheck
  }
  if (raises.length === 2) {
    const mine = hero !== undefined && lastRaiser !== seat
    if (mine) {
      if (pct <= style.fourBet * 0.9) return raiseTo((last.to / bb) * 2.3 * bb)
      if (pct <= style.callThreeBet * Math.max(0.5, width)) return CALL
      return foldOrCheck
    }
    if (pct <= 2.5) return raiseTo((last.to / bb) * 2.3 * bb)
    if (pct <= 6) return CALL
    return foldOrCheck
  }
  if (pct <= 1.8) return shove
  return pct <= 3 ? CALL : foldOrCheck
}

function postflop(s: TState, seat: number, style: StyleParams, rng: Rng, la: TLegal): TAction {
  const p = s.players[seat]!
  const opps = s.players.filter((q) => q.seat !== seat && !q.folded)
  const facingBet = la.callAmount > 0
  const range = rangeToCombos(topPercentRange(facingBet ? 34 : 55))
  const eq1 = equityVsCombos(p.hole, s.board, range, 450, rng)
  const eq = Math.pow(eq1, Math.max(1, opps.length) * 0.9 + (opps.length > 1 ? 0.1 : 0))
  const pot = potOf(s)
  const toCall = la.callAmount
  const street = s.street
  const preRaisers = s.actions.filter((a) => a.street === 'preflop' && a.type === 'raise')
  const isAggressor = preRaisers.length > 0 && preRaisers[preRaisers.length - 1]!.seat === seat
  const ip = opps.every((q) => (q.seat - s.button + s.n) % s.n < (seat - s.button + s.n) % s.n || (seat === s.button))
  const bb = s.bb
  const bet = (f: number): TAction => {
    const target = Math.round((f * style.sizeMult * pot) / 5) * 5
    const to = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, s.currentBet + Math.max(target, bb)))
    return to >= 0.55 * (p.bet + p.stack) ? { type: 'raise', to: la.maxRaiseTo } : { type: 'raise', to }
  }
  if (toCall > 0) {
    const betSize = toCall / Math.max(1, pot - toCall)
    const required = toCall / (pot + toCall)
    const overfold = style.id === 'rec' ? 0.04 + 0.05 * betSize : 0
    const thr = required + style.callMargin + overfold + (opps.length > 1 ? 0.03 : 0) + (rng() - 0.5) * 0.06
    if (la.canRaise && toCall < p.stack) {
      const valueRaise = eq > 0.8 && rng() < 0.3 + style.raiseFreq * 2
      const bluffRaise = opps.length === 1 && eq > 0.12 && eq < 0.3 && street !== 'river' && rng() < style.bluff * style.raiseFreq * 0.8
      if (valueRaise || bluffRaise) {
        const to = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, s.currentBet * (2.5 + rng() * 0.7)))
        return to >= 0.5 * (p.bet + p.stack) ? { type: 'raise', to: la.maxRaiseTo } : { type: 'raise', to }
      }
    }
    if (eq >= thr) return CALL
    if (eq >= thr - 0.12 && rng() < Math.max(0, -style.callMargin) * 2.5) return CALL
    return FOLD
  }
  if (!la.canRaise) return CHECK
  const valueMin = style.valueThreshold + (street === 'river' ? 0.04 : 0) - (opps.length > 1 ? 0.04 : 0)
  if (eq >= valueMin && rng() < (street === 'river' ? 0.9 : 0.8)) return bet(eq > 0.85 ? 0.7 + rng() * 0.35 : 0.45 + rng() * 0.25)
  if (eq >= 0.52 && eq < valueMin && ip && opps.length === 1 && rng() < 0.35) return bet(0.33)
  if (isAggressor && street === 'flop') {
    const f = style.cbet * (eq < 0.25 ? 0.6 : 1) * (opps.length === 1 ? 1 : 0.5)
    if (rng() < f) return bet(0.33 + rng() * 0.15)
  }
  if (street !== 'river' && opps.length === 1 && eq > 0.18 && eq < 0.45 && rng() < style.bluff * (ip ? 1 : 0.7) * 0.8) return bet(0.55 + rng() * 0.2)
  if (street === 'river' && opps.length === 1 && eq < 0.12 && rng() < style.bluff * 0.7) return bet(0.66 + rng() * 0.34)
  return CHECK
}
