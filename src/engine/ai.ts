import type { Rng } from './cards'
import type { Action, HandState, LegalActions, Seat } from './game'
import { clampRaise, legalActions, other, potTotal } from './game'
import { equityVsCombos } from './equity'
import { estimateRange } from './model'
import { callShovePct, pushPct, rangePercentile } from './ranges'
import type { StyleParams } from './styles'

const CHECK: Action = { type: 'check' }
const FOLD: Action = { type: 'fold' }
const CALL: Action = { type: 'call' }

function sanitize(a: Action, la: LegalActions): Action {
  if (a.type === 'raise') {
    if (!la.canRaise) return la.canCall ? CALL : CHECK
    return { type: 'raise', to: clampRaise(la, a.to ?? la.minRaiseTo) }
  }
  if (a.type === 'check' && !la.canCheck) return la.canCall ? CALL : FOLD
  if (a.type === 'call' && !la.canCall) return la.canCheck ? CHECK : FOLD
  if (a.type === 'fold' && !la.canFold) return la.canCheck ? CHECK : CALL
  return a
}

export function chooseAction(state: HandState, seat: Seat, style: StyleParams, rng: Rng): Action {
  const la = legalActions(state)
  if (!la || la.seat !== seat) throw new Error('Not this seat to act')
  const a = state.street === 'preflop' ? preflop(state, seat, style, rng, la) : postflop(state, seat, style, rng, la)
  return sanitize(a, la)
}

function preflop(state: HandState, seat: Seat, style: StyleParams, rng: Rng, la: LegalActions): Action {
  const p = state.players[seat]
  const o = state.players[other(seat)]
  const bb = state.bb
  const isButton = state.button === seat
  const effBB = Math.min(p.stack + p.bet, o.stack + o.bet) / bb
  const raisesBefore = state.actions.filter((x) => x.street === 'preflop' && x.type === 'raise').length
  const pct = rangePercentile(p.hole[0], p.hole[1]) + (rng() - 0.5) * 5
  const foldOrCheck: Action = la.canCheck ? CHECK : FOLD
  const shove: Action = { type: 'raise', to: la.maxRaiseTo }
  const raiseBB = (x: number): Action => {
    const to = clampRaise(la, Math.round((x * bb) / 5) * 5)
    return to >= 0.45 * (p.bet + p.stack) ? shove : { type: 'raise', to }
  }
  const facingAllIn = la.callAmount >= p.stack && la.callAmount > 0

  // Facing a shove (or a 5-bet): decide by equity against the estimated shoving range.
  if (facingAllIn && (raisesBefore >= 1 || effBB > 20)) {
    if (effBB <= 25) {
      return pct <= callShovePct(effBB) * style.shoveScale ? CALL : FOLD
    }
    const est = estimateRange(state, other(seat), rng, 20)
    const eq = equityVsCombos(p.hole, [], est.combos, 500, rng)
    const required = la.callAmount / (potTotal(state) + la.callAmount)
    return eq >= required + style.callMargin + 0.03 ? CALL : FOLD
  }

  // Short-stack push/fold regime.
  if (effBB <= 20) {
    if (raisesBefore === 0) {
      if (isButton) {
        const push = pushPct(effBB) * style.shoveScale
        if (pct <= push) return shove
        if (effBB > 12 && pct <= push + style.limp * 0.4) return CALL
        return FOLD
      }
      return pct <= 22 * style.shoveScale ? shove : CHECK
    }
    // facing a non-all-in raise at a short stack
    if (pct <= style.threeBet * 1.3) return shove
    if (pct <= style.defend * 0.85) return CALL
    return FOLD
  }

  // Deep-stack ranges.
  if (raisesBefore === 0) {
    if (isButton) {
      if (pct <= style.open) return raiseBB((2.1 + rng() * 0.7) * style.sizeMult)
      if (pct <= style.open + style.limp) return CALL
      return FOLD
    }
    // BB with the option after a limp
    return pct <= style.threeBet * 1.6 ? raiseBB(3.5 + rng()) : CHECK
  }
  if (raisesBefore === 1) {
    const openBB = Math.max(2, o.bet / bb)
    const defend = style.defend * Math.pow(2.3 / openBB, 0.8)
    if (pct <= style.threeBet) return raiseBB((o.bet / bb) * (3 + rng() * 0.6))
    if (pct <= defend) return CALL
    if (pct <= defend + 8 && rng() < 0.12 * (style.bluff / 0.3)) return raiseBB((o.bet / bb) * 3.2)
    return foldOrCheck
  }
  if (raisesBefore === 2) {
    if (pct <= style.fourBet) return raiseBB((o.bet / bb) * (2.2 + rng() * 0.3))
    if (pct <= style.callThreeBet) return CALL
    if (pct <= style.callThreeBet + 5 && rng() < style.bluff * 0.25) return raiseBB((o.bet / bb) * 2.3)
    return foldOrCheck
  }
  // 4-bet or more: equity based
  const est = estimateRange(state, other(seat), rng, 20)
  const eq = equityVsCombos(p.hole, [], est.combos, 500, rng)
  const required = la.callAmount / (potTotal(state) + la.callAmount)
  if (eq > 0.62 && la.canRaise) return shove
  return eq >= required + style.callMargin + 0.03 ? CALL : foldOrCheck
}

function postflop(state: HandState, seat: Seat, style: StyleParams, rng: Rng, la: LegalActions): Action {
  const p = state.players[seat]
  const est = estimateRange(state, other(seat), rng, 35)
  const eq = equityVsCombos(p.hole, state.board, est.combos, 700, rng)
  const pot = potTotal(state)
  const toCall = la.callAmount
  const street = state.street
  const lastPreflopRaiser = [...state.actions].reverse().find((x) => x.street === 'preflop' && x.type === 'raise')?.seat
  const isAggressor = lastPreflopRaiser === seat
  const ip = state.button === seat
  const bb = state.bb

  const betFrac = (f: number): Action => {
    const target = Math.round((f * style.sizeMult * pot) / 5) * 5
    const to = clampRaise(la, state.currentBet + Math.max(target, bb))
    return to >= 0.55 * (p.bet + p.stack) ? { type: 'raise', to: la.maxRaiseTo } : { type: 'raise', to }
  }

  if (toCall > 0) {
    const betSize = toCall / Math.max(1, pot - toCall)
    const required = toCall / (pot + toCall)
    const overfold = style.id === 'rec' ? 0.04 + 0.05 * betSize : 0
    const thr = required + style.callMargin + overfold + (rng() - 0.5) * 0.06
    if (la.canRaise && toCall < p.stack) {
      const valueRaise = eq > 0.8 && rng() < 0.3 + style.raiseFreq * 2
      const bluffRaise = eq > 0.12 && eq < 0.3 && street !== 'river' && rng() < style.bluff * style.raiseFreq * 0.8
      if (valueRaise || bluffRaise) {
        const to = clampRaise(la, state.currentBet * (2.5 + rng() * 0.7))
        return to >= 0.5 * (p.bet + p.stack) ? { type: 'raise', to: la.maxRaiseTo } : { type: 'raise', to }
      }
    }
    if (eq >= thr) return CALL
    if (eq >= thr - 0.12 && rng() < Math.max(0, -style.callMargin) * 2.5) return CALL
    return FOLD
  }

  if (!la.canRaise) return CHECK
  const valueMin = style.valueThreshold + (street === 'river' ? 0.04 : 0)
  if (eq >= valueMin && rng() < (street === 'river' ? 0.9 : 0.8)) {
    return betFrac(eq > 0.85 ? 0.7 + rng() * 0.35 : 0.45 + rng() * 0.25)
  }
  if (eq >= 0.52 && eq < valueMin && ip && rng() < 0.35) return betFrac(0.33)
  if (isAggressor && street === 'flop') {
    const f = style.cbet * (eq < 0.25 ? 0.6 : 1)
    if (rng() < f) return betFrac(0.33 + rng() * 0.15)
  }
  if (street !== 'river' && eq > 0.18 && eq < 0.45 && rng() < style.bluff * (ip ? 1 : 0.7) * 0.8) {
    return betFrac(0.55 + rng() * 0.2)
  }
  if (street === 'river' && eq < 0.12 && rng() < style.bluff * 0.7) return betFrac(0.66 + rng() * 0.34)
  return CHECK
}
