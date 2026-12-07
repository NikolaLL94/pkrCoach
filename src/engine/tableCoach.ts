// Coach for the N-player practice table (2 to 6 seats). It returns the same `Analysis` shape as the
// heads-up coach, so the same explanation panels can show it. Like the heads-up coach it never looks at
// opponents' hole cards: ranges are inferred from seats and betting. All EV numbers are model estimates.
import type { Card, Rng } from './cards'
import { cardsToString, handClassOf } from './cards'
import type { Analysis, CoachOption, Verdict } from './coach'
import { rankPhrase } from './coach'
import { equityVsCombos } from './equity'
import { countOuts, howToBetting, howToFacingBet } from './howto'
import type { HowToStep } from './howto'
import { HAND_EQUITY } from './rankings'
import { rangePercentile, rangeToCombos, topPercentRange } from './ranges'
import { RFI, pushPctFor, vsOpen } from './sixmax'
import type { Pos } from './sixmax'
import { getStyle } from './styles'
import { legalTable, potOf, seatPos } from './table'
import type { TAction, TLegal, TRecord, TState } from './table'

export interface TableCoachOpts { styleIds?: string[] }

const SEV: Record<Verdict, number> = { best: 0, good: 0, info: 0, inaccuracy: 1, mistake: 2, blunder: 3 }
const bbf = (chips: number, bb: number): string => { const v = chips / bb; return Number.isInteger(v) ? String(v) : v.toFixed(1) }
const pctf = (x: number): string => `${(x * 100).toFixed(0)}%`
const vMargin = (m: number, t: [number, number, number]): Verdict => (m <= t[0] ? 'good' : m <= t[1] ? 'inaccuracy' : m <= t[2] ? 'mistake' : 'blunder')
const vRatio = (r: number): Verdict => (r <= 0.04 ? 'good' : r <= 0.12 ? 'inaccuracy' : r <= 0.3 ? 'mistake' : 'blunder')

export const posKey = (label: string): Pos =>
  label === 'UTG' ? 'UTG' : label === 'UTG+1' || label === 'MP' || label === 'HJ' ? 'HJ' : label === 'CO' ? 'CO' : label === 'SB' || label === 'BTN/SB' ? 'SB' : 'BTN'

interface Ctx {
  s: TState
  la: TLegal
  seat: number
  chosen: TAction | null
  rng: Rng
  bb: number
  pot: number
  eff: number // effective stack in bb (against the biggest live opponent that can still call)
  label: string
  opts: TableCoachOpts
}

function keyOf(a: TAction, la: TLegal): string {
  if (a.type !== 'raise') return a.type
  const to = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, a.to ?? la.minRaiseTo))
  return to === la.maxRaiseTo ? 'shove' : `raise:${to}`
}

export function analyzeTable(s: TState, chosen: TAction | null, rng: Rng, opts: TableCoachOpts = {}): Analysis {
  const la = legalTable(s)
  if (!la) throw new Error('Nothing to analyze')
  const p = s.players[la.seat]!
  const others = s.players.filter((q) => q.seat !== la.seat && !q.folded)
  const effChips = Math.min(p.stack + p.bet, Math.max(0, ...others.map((q) => q.stack + q.bet)))
  const ctx: Ctx = { s, la, seat: la.seat, chosen, rng, bb: s.bb, pot: potOf(s), eff: effChips / s.bb, label: seatPos(s, la.seat), opts }
  const base = {
    handNo: s.id, actionIndex: s.actions.length, street: s.street, hole: [p.hole[0], p.hole[1]] as [Card, Card], board: [...s.board],
    potBB: ctx.pot / s.bb, toCallBB: la.callAmount / s.bb, effBB: ctx.eff,
  }
  const a = s.street === 'preflop' ? preflop(ctx) : postflop(ctx)
  return { ...base, ...a, chosenKey: chosen ? keyOf(chosen, la) : '' } as Analysis
}

type Body = Omit<Analysis, 'handNo' | 'actionIndex' | 'street' | 'hole' | 'board' | 'potBB' | 'toCallBB' | 'effBB' | 'chosenKey'>

// ------------------------------------------------------------------------------------------ preflop

function mkOptions(ctx: Ctx, raiseTo: number | null): CoachOption[] {
  const { la, bb } = ctx
  const o: CoachOption[] = []
  if (la.canFold) o.push({ key: 'fold', label: 'Fold', action: { type: 'fold' }, ev: null })
  if (la.canCheck) o.push({ key: 'check', label: 'Check', action: { type: 'check' }, ev: null })
  if (la.canCall) o.push({ key: 'call', label: `Call ${bbf(la.callAmount, bb)}bb`, action: { type: 'call' }, ev: null })
  if (la.canRaise && raiseTo !== null) {
    const to = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, Math.round(raiseTo / 5) * 5))
    o.push(to === la.maxRaiseTo ? { key: 'shove', label: `All-in (${bbf(to, bb)}bb)`, action: { type: 'raise', to }, ev: null } : { key: `raise:${to}`, label: `Raise to ${bbf(to, bb)}bb`, action: { type: 'raise', to }, ev: null })
  }
  return o
}

function preflop(ctx: Ctx): Body {
  const { s, la, seat, bb, label } = ctx
  const me = s.players[seat]!
  const pk = posKey(label)
  const isBB = seat === s.bbSeat
  const cls = handClassOf(me.hole[0], me.hole[1])
  const pct = rangePercentile(me.hole[0], me.hole[1])
  const pre = s.actions.filter((x) => x.street === 'preflop')
  const raises = pre.filter((x) => x.type === 'raise')
  const limpers = pre.filter((x) => x.type === 'call').length
  const behind = s.players.filter((q) => !q.folded && q.seat !== seat && !pre.some((x) => x.seat === q.seat)).length
  const iRaised = raises.some((x) => x.seat === seat)
  const openerRec: TRecord | undefined = raises[0]
  const openerLabel = openerRec ? seatPos(s, openerRec.seat) : ''
  const openerKey = openerRec ? posKey(openerLabel) : pk
  const last = raises[raises.length - 1]
  const facing = la.callAmount > 0
  const required = facing ? la.callAmount / (ctx.pot + la.callAmount) : null
  const facingAllIn = facing && la.callAmount >= me.stack
  const details: string[] = []
  const tags: string[] = []
  const eqRandom = HAND_EQUITY[cls]
  const rankTxt = rankPhrase(cls, pct)

  // ---- short stacks: push or fold
  if (ctx.eff <= 15 && (raises.length === 0 || facingAllIn || ctx.eff <= 12)) {
    return shortStack(ctx, { cls, pct, pk, isBB, raises, last, facingAllIn, required, rankTxt })
  }

  // ---- deep: range chart by seat
  let raiseLimit = 0
  let callLimit = 0
  let spot = ''
  let raiseTo: number | null = null
  const openSize = (s.bb * (label === 'SB' ? 3 : 2.5)) + limpers * s.bb
  if (raises.length === 0) {
    if (isBB) {
      raiseLimit = limpers > 0 ? 12 : 0
      callLimit = 100
      spot = limpers > 0 ? 'in the big blind after a limp' : 'in the big blind with no raise'
      raiseTo = limpers > 0 ? (3.5 + limpers) * s.bb : null
    } else {
      const base = RFI[pk]
      raiseLimit = limpers > 0 ? base * 0.7 : base
      callLimit = label === 'SB' && limpers > 0 ? Math.max(raiseLimit, 45) : raiseLimit
      spot = limpers > 0 ? `${label} behind ${limpers} limper${limpers > 1 ? 's' : ''}` : `opening from ${label}`
      raiseTo = limpers > 0 ? openSize + s.bb : openSize
    }
  } else if (raises.length === 1) {
    const v = vsOpen(isBB ? 'BB' : pk, openerKey)
    const sizeF = Math.max(0.5, Math.min(1.1, Math.pow(2.5 / Math.max(2, (openerRec?.to ?? 250) / bb), 0.7)))
    const squeeze = limpers > 0
    raiseLimit = v.three * (squeeze ? 1.1 : 1)
    callLimit = raiseLimit + v.call * sizeF * (squeeze ? 0.85 : 1)
    spot = `${isBB ? 'in the big blind' : `in the ${label}`} facing an open from ${openerLabel}`
    const ipHero = ipAgainst(s, seat, openerRec!.seat)
    raiseTo = (last!.to / bb) * (ipHero ? 3 : 3.6) * bb + limpers * bb
  } else if (raises.length === 2 && iRaised) {
    const threeBettor = last!.seat
    const ip = ipAgainst(s, seat, threeBettor)
    raiseLimit = ip ? 4.5 : 3
    callLimit = raiseLimit + (ip ? 15.5 : 7)
    spot = `after opening and facing a 3-bet from ${seatPos(s, threeBettor)}`
    raiseTo = last!.to * 2.3
  } else if (raises.length === 2) {
    raiseLimit = 2.5
    callLimit = 6
    spot = 'facing a raise and a re-raise'
    raiseTo = last!.to * 2.3
  } else {
    raiseLimit = 1.8
    callLimit = 3
    spot = 'facing a 4-bet or more'
    raiseTo = la.maxRaiseTo
  }
  const expected: 'raise' | 'call' | 'check' | 'fold' =
    pct <= raiseLimit && la.canRaise && raiseTo !== null ? 'raise' : pct <= callLimit ? (la.canCall ? 'call' : 'check') : la.canCheck ? 'check' : 'fold'
  const options = mkOptions(ctx, raiseTo)
  const recKey = expected === 'raise' ? options.find((o) => o.key.startsWith('raise') || o.key === 'shove')?.key ?? 'call' : expected
  const close = Math.abs(pct - Math.max(raiseLimit, callLimit)) <= Math.max(3, 0.12 * Math.max(raiseLimit, callLimit)) && raises.length === 0 && !isBB

  let verdict: Verdict = 'info'
  if (ctx.chosen) {
    const t = ctx.chosen.type
    const category = t
    if (category === expected) verdict = 'best'
    else if (expected === 'raise' && t === 'call') verdict = 'good'
    else if (expected === 'raise' && t === 'check') { verdict = pct <= 8 ? 'inaccuracy' : 'good'; if (verdict !== 'good') tags.push('passive-preflop') }
    else if (expected === 'raise' && t === 'fold') { verdict = vMargin(callLimit - pct, [3, 8, 18]); if (SEV[verdict] >= 1) tags.push('overfold-preflop') }
    else if ((expected === 'call' || expected === 'check') && t === 'fold') { verdict = vMargin(callLimit - pct, [3, 8, 18]); if (SEV[verdict] >= 1) tags.push('overfold-preflop') }
    else if ((expected === 'call' || expected === 'check') && t === 'raise') { verdict = vMargin(pct - raiseLimit, [8, 16, 30]); if (SEV[verdict] >= 1) tags.push('loose-aggression') }
    else if (expected === 'fold' && t === 'call') {
      verdict = vMargin(pct - callLimit, [4, 10, 20])
      if (raises.length === 0 && !isBB && label !== 'SB') { verdict = SEV[verdict] < 1 ? 'inaccuracy' : verdict; details.push('Open-limping gives the big blind a cheap flop and gives up the initiative. Raise or fold instead.') }
      if (SEV[verdict] >= 1) tags.push('loose-call')
    } else if (expected === 'fold' && t === 'raise') { verdict = vMargin(pct - callLimit, [6, 14, 26]); if (SEV[verdict] >= 1) tags.push('loose-aggression') }
    else if (expected === 'check' && t === 'call') verdict = 'good'
    if (close && (verdict === 'inaccuracy') && SEV[verdict] === 1) verdict = 'good'
    if (t === 'raise' && raises.length === 0 && !isBB) {
      const size = ((ctx.chosen.to ?? 0) / bb)
      if (size > 4 + limpers && verdict !== 'blunder') { if (SEV[verdict] < 1) verdict = 'inaccuracy'; tags.push('oversized-open'); details.push(`Opening to ${size.toFixed(1)}bb is large. 2.5bb (3bb from the small blind) works with the whole range and risks less.`) }
    }
  }

  // ---- text
  const sit = raises.length === 0
    ? limpers > 0 ? `${limpers} player${limpers > 1 ? 's have' : ' has'} limped in front of you` : isBB ? 'nobody has raised and you can check your option' : `nobody has entered the pot and ${behind} player${behind === 1 ? '' : 's'} act${behind === 1 ? 's' : ''} behind you`
    : raises.length === 1 ? `${openerLabel} opened to ${bbf(openerRec!.to, bb)}bb` : raises.length === 2 ? `there has been a raise to ${bbf(raises[0]!.to, bb)}bb and a re-raise to ${bbf(last!.to, bb)}bb` : 'the pot has been 4-bet or more'
  details.unshift(
    `Situation: you are ${label} and ${sit}. ${rankTxt}${eqRandom !== undefined ? ` (it wins about ${pctf(eqRandom)} against a random hand)` : ''}. Baseline ${spot}: raise about the top ${raiseLimit.toFixed(0)}%${callLimit > raiseLimit ? `, continue up to about ${callLimit.toFixed(0)}%` : ''}. This is a reference frequency from a simplified model, not a rule; real strategies mix actions.`,
  )
  if (required !== null) details.push(`Price: calling ${bbf(la.callAmount, bb)}bb into ${bbf(ctx.pot, bb)}bb needs ${pctf(required)} equity before accounting for position and what happens after the flop.`)
  if (close) details.push('Close decision: this hand sits near the edge of the range, so either choice costs very little.')
  const headline = close && (expected === 'raise' || expected === 'fold')
    ? `Close spot: ${cls} is right at the edge of the ${label} range. ${expected === 'raise' ? 'Raising is fine and folding is nearly as good.' : 'Folding is fine and raising is nearly as good.'}`
    : expected === 'raise' ? `Raise: ${cls} is strong enough to raise ${spot}.`
      : expected === 'call' ? `Call: ${cls} is in your continuing range ${spot}.`
        : expected === 'check' ? `Check: ${cls} does not need to raise here.`
          : `Fold: ${cls} is below the continuing range ${spot}.`

  const why: string[] = []
  why.push(`${rankTxt}. The ranking is a shortcut: how a hand really performs depends on the range your opponents hold, on position and on what happens after the flop.`)
  if (raises.length === 0 && !isBB) {
    why.push(`Seat matters a lot. From ${label} there ${behind === 1 ? 'is' : 'are'} ${behind} player${behind === 1 ? '' : 's'} left to act, and any of them can wake up with a strong hand or re-raise. That is why the baseline open range grows from about ${RFI.UTG}% in UTG to ${RFI.HJ}% in the hijack, ${RFI.CO}% in the cutoff and ${RFI.BTN}% on the button. Out of position (UTG, and the blinds) you also play the whole hand without the last-to-act advantage, so weak offsuit hands lose money in the long run.`)
    why.push(`Steal math: opening to 2.5bb risks 2.5bb to win the 1.5bb in the blinds. If you lost every time someone called, you would need everyone to fold about ${(250 / (250 + 150) * 100).toFixed(0)}% of the time. You are not that unlucky (you win some pots after a call), but it shows why a wide open needs few players behind you.`)
  } else if (raises.length === 1) {
    why.push(`Facing an open from ${openerLabel}: the earlier the opener sits, the stronger the range, so continue with fewer hands. The big blind gets the best price (it already has 1bb in) and defends the most. ${isBB ? '' : 'Other seats act out of position against the rest of the table or have players behind, so they 3-bet or fold more and call less.'} Re-raise (3-bet) your strongest hands for value, add a few suited hands with blockers as bluffs, call with hands that play well after the flop (suited, connected, pairs), and fold the rest.`)
  } else if (raises.length === 2) {
    why.push(`A 3-bet usually shows a narrow, strong range, especially at micro stakes where 3-bets are rare. Continue with the top of your range: re-raise (4-bet) the very best hands, call with strong hands that play well, and fold the rest. Folding the bottom of your range is correct, not weak.`)
  } else {
    why.push('After a 4-bet or more the ranges are very narrow, so only the very best hands continue.')
  }
  why.push('Keep three ideas apart: hand strength (equity against a specific range), strategy (how often a solver raises, calls or folds a hand) and expected value (what each action earns on average). The percentage ranking links them roughly, but it is not the same as any of them.')
  const styles = (ctx.opts.styleIds ?? []).filter((x, i) => x && s.players[i] && !s.players[i]!.folded && i !== seat)
  if (styles.length) why.push(`Adjust to the table: ${[...new Set(styles)].map((id) => `${getStyle(id).name}: ${getStyle(id).exploit}`).join(' ')}`)
  if (ctx.chosen && SEV[verdict] >= 1) why.push(`Your choice, ${describe(ctx)}, falls outside the baseline for this spot. One hand does not matter, but repeating the pattern shows up as a leak in your stats.`)

  const combos = cls.length === 2 ? 6 : cls.endsWith('s') ? 4 : 12
  const above = Math.round((pct / 100) * 1326)
  const howTo: HowToStep[] = [
    { title: '1. Where does your hand rank?', sec: 'R', text: `There are 1,326 starting-hand combinations: 78 pairs (13 × 6), 312 suited (78 × 4) and 936 offsuit (78 × 12). ${cls} has ${combos}. About ${above} combos rank above it (${above} ÷ 1,326 = ${pct.toFixed(0)}%)${pct > 50 ? `, so it is stronger than only about ${(100 - pct).toFixed(0)}% of hands` : `, so it is in the top ${pct.toFixed(0)}%`}. The ranking is by equity against a random hand with a small bonus for suited and connected hands.` },
    { title: '2. Compare with the baseline for your seat', sec: 'R', text: `${spot}: raise about the top ${raiseLimit.toFixed(0)}%${callLimit > raiseLimit ? ` and continue up to about the top ${callLimit.toFixed(0)}%` : ''}. Memory aid for opening: UTG 16%, hijack 20%, cutoff 27%, button 44%: you add roughly 4, then 7, then 17 points as the seats get later.` },
  ]
  if (required !== null) howTo.push({ title: '3. Price check', sec: 'O', text: `Calling costs ${bbf(la.callAmount, bb)}bb into a pot of ${bbf(ctx.pot, bb)}bb: break-even equity = ${bbf(la.callAmount, bb)} ÷ ${bbf(ctx.pot + la.callAmount, bb)} = ${pctf(required)}. This is the raw number. Equity realization depends on position, hand type (suited and connected hands realize more), stack depth and opponents, and it is lower out of position and in multiway pots.` })
  else if (raises.length === 0 && !isBB) howTo.push({ title: '3. Steal math for a 2.5bb open', sec: 'O', text: `You risk 2.5bb to win the blinds (1.5bb). Break-even fold frequency if you lost every call: 2.5 ÷ (2.5 + 1.5) = ${pctf(2.5 / 4)}. With ${behind} player${behind === 1 ? '' : 's'} still to act, the chance that all of them fold gets lower as ${behind} grows, which is why early seats open less.` })

  const pro: HowToStep[] = [
    { title: 'Position and players behind', text: `You are ${label}. ${behind} player${behind === 1 ? '' : 's'} still to act. Every extra player behind you adds a chance of a 3-bet or a cold call, so tighten up from early seats and widen toward the button.` },
    { title: 'Seat-by-seat opening map', text: `UTG ${RFI.UTG}%, hijack ${RFI.HJ}%, cutoff ${RFI.CO}%, button ${RFI.BTN}%, small blind ${RFI.SB}% (raise or fold). At micro stakes, widen against players who fold a lot to steals and tighten against players who 3-bet.` },
  ]
  return {
    equity: null, required, rangePct: null, method: 'range-chart', options, recommendedKey: recKey, evLossBB: null, verdict, tags,
    headline, details, why, howTo, pro,
  }
}

function describe(ctx: Ctx): string {
  const a = ctx.chosen!
  if (a.type === 'raise') return `raising to ${bbf(Math.max(ctx.la.minRaiseTo, Math.min(ctx.la.maxRaiseTo, a.to ?? ctx.la.minRaiseTo)), ctx.bb)}bb`
  return a.type === 'call' ? `calling ${bbf(ctx.la.callAmount, ctx.bb)}bb` : a.type === 'check' ? 'checking' : 'folding'
}

/** Is `seat` in position (acts later after the flop) against `other`? */
function ipAgainst(s: TState, seat: number, other: number): boolean {
  const d = (x: number) => { const k = (x - s.button + s.n) % s.n; return k === 0 ? s.n : k } // button acts last
  const rel = (x: number) => (x === s.button ? s.n : (x - s.button + s.n) % s.n)
  void d
  return rel(seat) > rel(other)
}

// ----------------------------------------------------------------------------- short stack (<= 15bb)

function shortStack(ctx: Ctx, i: { cls: string; pct: number; pk: Pos; isBB: boolean; raises: TRecord[]; last: TRecord | undefined; facingAllIn: boolean; required: number | null; rankTxt: string }): Body {
  const { s, la, seat, bb, eff, rng } = ctx
  const me = s.players[seat]!
  const details: string[] = []
  const tags: string[] = []
  const options: CoachOption[] = []
  if (la.canFold) options.push({ key: 'fold', label: 'Fold', action: { type: 'fold' }, ev: 0 })
  if (la.canCheck) options.push({ key: 'check', label: 'Check', action: { type: 'check' }, ev: 0 })
  let equity: number | null = null
  let required = i.required
  let rangePct: number | null = null
  let expectedKey: string
  let headline: string
  const howTo: HowToStep[] = []
  const why: string[] = []

  if (i.raises.length > 0) {
    const shover = i.last!
    const sp = posKey(seatPos(s, shover.seat))
    const shoverPct = i.facingAllIn || (shover.isAllIn) ? Math.min(100, pushPctFor(sp, Math.max(3, eff))) : Math.min(100, vsOpen('BB', sp).three + vsOpen('BB', sp).call)
    rangePct = shoverPct
    const valid = rangeToCombos(topPercentRange(shoverPct)).filter((c) => c.a !== me.hole[0] && c.b !== me.hole[0] && c.a !== me.hole[1] && c.b !== me.hole[1])
    equity = equityVsCombos(me.hole, [], valid, 2200, rng)
    const callAmt = la.callAmount
    required = callAmt / (ctx.pot + callAmt)
    const ev = (equity * (ctx.pot + callAmt) - callAmt) / bb
    if (la.canCall) options.push({ key: 'call', label: `Call ${bbf(callAmt, bb)}bb`, action: { type: 'call' }, ev })
    const best = ev > 0.02 ? 'call' : 'fold'
    expectedKey = best
    headline = best === 'call'
      ? `Call: against a ${sp} range of about ${shoverPct.toFixed(0)}% you have ${pctf(equity)} equity and need ${pctf(required)}.`
      : `Fold: you have ${pctf(equity)} equity against a ${sp} range of about ${shoverPct.toFixed(0)}% and need ${pctf(required)}.`
    details.push(`${i.rankTxt}. A shove from ${sp} with ${eff.toFixed(0)}bb is about ${shoverPct.toFixed(0)}% of hands. Break-even equity is ${bbf(callAmt, bb)} ÷ ${bbf(ctx.pot + callAmt, bb)} = ${pctf(required)}; you have ${pctf(equity)}.`)
    details.push('Near a pay jump or the bubble, call tighter than the raw numbers say (ICM).')
    why.push(`With a short stack the decision is a straight comparison: your equity against the shover's range versus the price. A button or small-blind shove is wide, so you can call with a wide range; an early-seat shove is tight, so you need a better hand. In tournaments the chips you lose are worth more than the chips you win near pay jumps, so tighten there.`)
    howTo.push(
      { title: '1. Estimate the shover\'s range', sec: 'R', text: `A ${sp} shove at ${eff.toFixed(0)}bb is roughly the top ${shoverPct.toFixed(0)}% of hands (later seats shove wider). Your hand: ${i.rankTxt}.` },
      { title: '2. Price check', sec: 'O', text: `Pot after the shove is ${bbf(ctx.pot, bb)}bb and it costs ${bbf(callAmt, bb)}bb to call: break-even = ${bbf(callAmt, bb)} ÷ ${bbf(ctx.pot + callAmt, bb)} = ${pctf(required)}.` },
      { title: '3. Compare equity with the price', sec: 'O', text: `Your equity against that range is about ${pctf(equity)}. EV(call) = ${pctf(equity)} × ${bbf(ctx.pot + callAmt, bb)} − ${bbf(callAmt, bb)} = ${ev >= 0 ? '+' : ''}${ev.toFixed(2)}bb. Call if positive, fold if negative.` },
    )
    if (ctx.chosen) {
      const t = ctx.chosen.type
      const chosenEV = t === 'fold' ? 0 : ev
      const loss = Math.max(0, Math.max(ev, 0) - chosenEV)
      if (loss > 0.02) {
        tags.push(t === 'fold' ? 'push-fold-overfold' : 'push-fold-bad-call')
        details.push(`This choice cost about ${loss.toFixed(2)}bb in the model.`)
      }
    }
  } else {
    const k = i.isBB ? null : i.pk
    const range = k ? Math.min(100, pushPctFor(k, Math.max(3, eff))) : 0
    rangePct = range
    const shove = i.pct <= range
    options.push({ key: 'shove', label: `All-in (${bbf(me.stack + me.bet, bb)}bb)`, action: { type: 'raise', to: la.maxRaiseTo }, ev: null })
    expectedKey = i.isBB ? 'check' : shove ? 'shove' : 'fold'
    headline = i.isBB ? `Check your option.` : shove ? `Shove: ${i.cls} is inside the ~${range.toFixed(0)}% shoving range from ${seatPos(s, seat)} at ${eff.toFixed(0)}bb.` : `Fold: ${i.cls} is outside the ~${range.toFixed(0)}% shoving range from ${seatPos(s, seat)} at ${eff.toFixed(0)}bb.`
    details.push(`${i.rankTxt}. Approximate shoving range from ${seatPos(s, seat)} with ${eff.toFixed(0)}bb: top ${range.toFixed(0)}% (it gets wider as your stack shrinks and as fewer players are left to act).`)
    why.push(`With ${eff.toFixed(0)}bb, raising and folding to a re-raise wastes chips, so the good plays are all-in or fold. A shove wins the blinds and antes when everyone folds and still has real equity when someone calls. The more players left to act, the tighter your shove should be.`)
    howTo.push(
      { title: '1. Where does your hand rank?', sec: 'R', text: `${i.cls}: ${i.rankTxt}.` },
      { title: '2. Look up the shoving range for your seat and stack', sec: 'R', text: `Seat ${seatPos(s, seat)}, ${eff.toFixed(0)}bb: shove about the top ${range.toFixed(0)}% of hands. Rule of thumb: the shorter the stack and the later the seat, the wider the shove.` },
      { title: '3. Steal math', sec: 'O', text: `You win the blinds and antes (${bbf(ctx.pot, bb)}bb now) every time everyone folds. The chance that all players behind fold is about the product of their fold frequencies, so fewer players behind means a wider shove.` },
    )
    if (ctx.chosen) {
      const t = ctx.chosen.type
      const did = t === 'raise' ? 'shove' : t === 'check' ? 'check' : t
      if (!i.isBB && ((did === 'fold' && shove) || (did !== 'fold' && !shove))) {
        const margin = Math.abs(i.pct - range)
        const v = vMargin(margin, [4, 10, 22])
        if (SEV[v] >= 1) tags.push(did === 'fold' ? 'push-fold-overfold' : t === 'call' ? 'limp-short-stack' : 'push-fold-bad-shove')
      }
    }
  }
  let verdict: Verdict = 'info'
  if (ctx.chosen) {
    const t = ctx.chosen.type
    const did = t === 'raise' ? (la.maxRaiseTo === Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, ctx.chosen.to ?? la.minRaiseTo)) ? 'shove' : 'raise') : t
    if (did === expectedKey) verdict = 'best'
    else if (i.raises.length > 0) {
      const ev = options.find((o) => o.key === 'call')?.ev ?? 0
      verdict = vRatio(Math.abs(ev) / Math.max(2, ctx.pot / bb))
    } else {
      const range = rangePct ?? 0
      verdict = vMargin(Math.abs(i.pct - range), [4, 10, 22])
      if (i.isBB) verdict = 'good'
    }
  }
  return {
    equity, required, rangePct, method: 'push-fold', options, recommendedKey: expectedKey, evLossBB: null, verdict, tags,
    headline, details, why, howTo,
    pro: [{ title: 'Stack and seat', text: `Effective stack ${eff.toFixed(1)}bb. Callers get wider when the shover is on the button or small blind (a wider range to beat), and tighter against early seats. With several short stacks at the table, the player to act last has the most information, so adjust to who is left behind you.` }],
  }
}

// ------------------------------------------------------------------------------------------ postflop

function oppRangePct(s: TState, q: number): number {
  const pre = s.actions.filter((a) => a.street === 'preflop')
  const raises = pre.filter((a) => a.type === 'raise')
  const myPre = pre.filter((a) => a.seat === q)
  const label = posKey(seatPos(s, q))
  let pct: number
  if (myPre.some((a) => a.type === 'raise')) {
    const idx = raises.findIndex((a) => a.seat === q)
    pct = idx === 0 ? RFI[label] : idx === 1 ? 9 : 4.5
  } else if (myPre.some((a) => a.type === 'call')) {
    pct = raises.length === 0 ? 32 : raises.length === 1 ? (q === s.bbSeat ? 34 : 18) : 9
  } else pct = q === s.bbSeat ? 55 : 45
  const post = s.actions.filter((a) => a.street !== 'preflop' && a.seat === q)
  for (const a of post) pct *= a.type === 'raise' ? 0.55 : a.type === 'call' ? 0.8 : 1
  return Math.max(5, Math.min(100, pct))
}

function postflop(ctx: Ctx): Body {
  const { s, la, seat, bb, rng } = ctx
  const me = s.players[seat]!
  const pot = ctx.pot
  const c = la.callAmount
  const opps = s.players.filter((q) => q.seat !== seat && !q.folded)
  const ip = opps.every((q) => ((seat === s.button ? s.n : (seat - s.button + s.n) % s.n) > (q.seat === s.button ? s.n : (q.seat - s.button + s.n) % s.n)))
  const multi = opps.length > 1
  const R = (s.street === 'river' ? 1 : ip ? 1 : 0.9) * (multi ? 0.95 : 1)
  const pcts = opps.map((q) => oppRangePct(s, q.seat))
  const clean = (pct: number) => rangeToCombos(topPercentRange(pct)).filter((x) => x.a !== me.hole[0] && x.b !== me.hole[0] && x.a !== me.hole[1] && x.b !== me.hole[1])
  const eqs = pcts.map((pc) => equityVsCombos(me.hole, s.board, clean(pc), 800, rng))
  const equity = eqs.reduce((t, x) => t * x, 1)
  const rangePct = pcts.reduce((t, x) => t + x, 0) / Math.max(1, pcts.length)
  const eqR = equity * R
  const required = c > 0 ? c / (pot + c) : null
  const isBet = s.currentBet === 0
  const options: CoachOption[] = []
  if (la.canFold) options.push({ key: 'fold', label: 'Fold', action: { type: 'fold' }, ev: 0 })
  if (la.canCheck) options.push({ key: 'check', label: 'Check', action: { type: 'check' }, ev: (eqR * pot) / bb })
  if (la.canCall) options.push({ key: 'call', label: `Call ${bbf(c, bb)}bb`, action: { type: 'call' }, ev: (eqR * (pot + c) - c) / bb })
  const info = new Map<number, { F: number; eqCalled: number; ev: number }>()
  const raiseEV = (to: number): number => {
    const extra = to - me.bet
    const cv = to - s.currentBet
    const frac = (extra - (isBet ? 0 : c)) / Math.max(1, pot)
    let F = 1
    let eqCalled = 1
    opps.forEach((q, k) => {
      const reqV = (to - q.bet) / (pot + extra + (to - q.bet))
      const fold = Math.max(0.05, Math.min(0.85, 0.9 * (reqV)))
      F *= fold
      const tight = Math.max(4, pcts[k]! * (frac >= 0.9 ? 0.45 : frac >= 0.55 ? 0.55 : 0.7))
      eqCalled *= equityVsCombos(me.hole, s.board, clean(tight), 500, rng)
    })
    void cv
    const ev = (F * pot + (1 - F) * (eqCalled * R * (pot + extra + (to - s.currentBet) * opps.length) - extra)) / bb
    info.set(to, { F, eqCalled, ev })
    return ev
  }
  const add = (to: number) => {
    const clamped = Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, to))
    const key = clamped === la.maxRaiseTo ? 'shove' : `raise:${clamped}`
    if (options.some((x) => x.key === key)) return
    const label = clamped === la.maxRaiseTo ? `All-in (${bbf(clamped, bb)}bb)` : isBet ? `Bet ${bbf(clamped, bb)}bb (${pctf(clamped / Math.max(1, pot))} pot)` : `Raise to ${bbf(clamped, bb)}bb`
    options.push({ key, label, action: { type: 'raise', to: clamped }, ev: raiseEV(clamped) })
  }
  if (la.canRaise) {
    if (isBet) for (const f of [0.33, 0.66, 1]) add(Math.round((f * pot) / 5) * 5)
    else add(s.currentBet * 2.6)
    if (la.maxRaiseTo <= pot * 3) add(la.maxRaiseTo)
  }
  const chosenKey = ctx.chosen ? keyOf(ctx.chosen, la) : ''
  if (ctx.chosen?.type === 'raise' && !options.some((x) => x.key === chosenKey)) add(Math.max(la.minRaiseTo, Math.min(la.maxRaiseTo, ctx.chosen.to ?? la.minRaiseTo)))

  const scored = options.filter((x) => x.ev !== null)
  const best = scored.reduce((a, b) => (b.ev! > a.ev! ? b : a), scored[0]!)
  const chosenOpt = options.find((x) => x.key === chosenKey)
  const potBB = pot / bb
  const details: string[] = []
  const tags: string[] = []
  let verdict: Verdict = 'info'
  let evLoss: number | null = null
  details.push(`${opps.length === 1 ? "Villain's" : `The ${opps.length} opponents'`} likely hands: about ${rangePct.toFixed(0)}% of all starting hands on average, inferred from the seats and the betting. Your equity ${multi ? 'against all of them together (a rough product of your equity against each)' : 'against that range'} is about ${pctf(equity)}${required !== null ? `; calling needs ${pctf(required)} to break even` : ''}.`)
  if (ctx.chosen && chosenOpt && chosenOpt.ev !== null) {
    evLoss = Math.max(0, best.ev! - chosenOpt.ev)
    verdict = chosenOpt.key === best.key ? 'best' : vRatio(evLoss / Math.max(2, potBB))
    if (verdict === 'best') evLoss = 0
    if (SEV[verdict] >= 1) {
      const t = ctx.chosen.type
      if (t === 'fold') { tags.push('overfold'); if (required !== null && equity > required) details.push(`You folded with ${pctf(equity)} equity when ${pctf(required)} was enough.`) }
      else if (t === 'call') {
        if (best.key === 'fold') { tags.push('bad-call'); if (required !== null) details.push(`Calling needed ${pctf(required)} equity but you only had ${pctf(equity)}.`) }
        else { tags.push('passive-vs-bet'); details.push('A raise had a higher estimated EV than calling.') }
      } else if (t === 'check') { tags.push(equity >= 0.6 ? 'missed-value' : 'missed-bet'); details.push(equity >= 0.6 ? `Checking a ${pctf(equity)}-equity hand misses value; ${best.label.toLowerCase()} was better.` : `Betting (${best.label.toLowerCase()}) outperformed checking.`) }
      else if (t === 'raise') {
        if (best.key.startsWith('raise') || best.key === 'shove') { tags.push('bet-sizing'); details.push(`Your sizing was less effective than ${best.label.toLowerCase()}.`) }
        else { tags.push(equity < 0.4 ? 'unprofitable-bluff' : 'thin-bet'); details.push(equity < 0.4 ? 'This bluff needs more fold equity than the estimated ranges give you, especially against several opponents.' : 'Betting this hand is likely to be called only by better hands.') }
      }
    }
  }
  if (multi) details.push(`Multiway pot (${opps.length + 1} players): everyone's equity shrinks, someone usually has a good hand, and bluffs need all of the others to fold. Bluff less and value bet only strong hands.`)
  details.push(ip ? 'You act last among the remaining players, so you realize your equity well.' : 'You are out of position against at least one player, so equity is discounted by about 10% for realization.')
  const headline = `${best.label} has the highest estimated EV (${best.ev!.toFixed(2)}bb).`
  const strengthWord = equity >= 0.8 ? 'a very strong hand' : equity >= 0.65 ? 'a strong hand' : equity >= 0.5 ? 'a medium-strength hand that is slightly ahead' : equity >= 0.35 ? 'a marginal hand' : 'a weak hand'
  const why: string[] = [
    `Step 1 - what your opponents can have. ${opps.map((q, k) => `${q.name} (${seatPos(s, q.seat)}): about ${pcts[k]!.toFixed(0)}%`).join('; ')}. The range narrows with every bet, raise and call. Your hand has ${pctf(equity)} equity: ${strengthWord}.`,
  ]
  if (c > 0 && required !== null) {
    why.push(`Step 2 - the price. To call ${bbf(c, bb)}bb into ${bbf(pot, bb)}bb you get ${(pot / c).toFixed(1)} to 1, so you need ${pctf(required)} equity. You have ${pctf(equity)}, which is ${equity >= required ? 'more than needed, so folding gives up profit' : 'less than needed, so calling loses money in the long run unless you improve or can win by bluffing later'}. Shortcuts: a half-pot bet needs 25%, a pot-size bet 33%.`)
    why.push(`Step 3 - defending enough. Against a bet this size you should continue about ${pctf(pot / (pot + c))} of the time with your whole range, but micro-stakes players usually bet more value than bluffs, especially on the river, so fold more than that with one pair against big bets.`)
  } else {
    why.push(`Step 2 - whether to bet. You bet for value when worse hands call, and as a bluff when villain folds often enough. With ${pctf(equity)} equity this hand ${equity >= 0.62 ? 'is a good value bet' : equity >= 0.45 ? 'is medium strength: keep the pot small or bet small' : 'rarely wins at showdown, so it can only profit as a bluff'}${multi ? ', and against several players you need more equity than heads-up to bet for value' : ''}.`)
  }
  why.push(ip ? 'Position matters. You act last, so you see what the others do first and realize your full equity.' : 'Position matters. Someone acts after you, so you realize less of your equity (the model discounts it by about 10%).')
  why.push(`Step 4 - comparing lines. Estimated EV in big blinds: ${options.filter((o) => o.ev !== null).map((o) => `${o.label} ${o.ev! >= 0 ? '+' : ''}${o.ev!.toFixed(2)}`).join(' | ')}. The best is ${best.label}.`)
  const styles = opps.map((q) => ctx.opts.styleIds?.[q.seat]).filter((x): x is string => !!x)
  if (styles.length) why.push(`At this table: ${[...new Set(styles)].map((id) => `${getStyle(id).name} - ${getStyle(id).exploit}`).join(' ')}`)
  if (ctx.chosen && SEV[verdict] >= 1 && tags.length) why.push(`Your choice cost about ${(evLoss ?? 0).toFixed(2)}bb on average. Pattern flagged: ${tags.map((t) => t.replace(/-/g, ' ')).join(', ')}.`)
  why.push('Caution: this is a model. Ranges come from seats and betting, not from your opponents\' real tendencies, and re-raises are ignored, so use it as guidance.')

  let howTo: HowToStep[]
  if (c > 0 && required !== null) {
    howTo = howToFacingBet({ street: s.street, bb, pot, toCall: c, equity, realization: R, required, rangePct, outs: countOuts(me.hole, s.board), ip, callEV: options.find((x) => x.key === 'call')?.ev ?? 0 })
  } else {
    const betOpt = best.key.startsWith('raise') || best.key === 'shove' ? best : options.find((x) => x.key.startsWith('raise') || x.key === 'shove')
    const bi = betOpt?.action.to !== undefined ? info.get(betOpt.action.to) : undefined
    howTo = howToBetting({
      street: s.street, bb, pot, equity, rangePct, ip, realization: R,
      checkEV: options.find((x) => x.key === 'check')?.ev ?? (eqR * pot) / bb,
      bet: betOpt && bi && betOpt.action.to !== undefined ? { label: betOpt.label, extra: betOpt.action.to - me.bet, F: bi.F, eqCalled: bi.eqCalled, ev: bi.ev } : null,
    })
  }
  if (multi) howTo.push({ title: `${howTo.length + 1}. Adjust for ${opps.length + 1} players`, sec: 'O', text: `Multiply your equities against each opponent to get a rough multiway equity (${eqs.map(pctf).join(' × ')} = ${pctf(equity)}). Every extra opponent cuts your equity, so hands that are strong heads-up (top pair, weak kicker) become medium or marginal.` })

  const spr = Math.min(me.stack, Math.max(...opps.map((q) => q.stack))) / Math.max(1, pot)
  const board = s.board
  const suits = new Map<number, number>()
  for (const cd of board) suits.set(cd % 4, (suits.get(cd % 4) ?? 0) + 1)
  const maxSuit = Math.max(...suits.values())
  const ranks = board.map((cd) => Math.floor(cd / 4)).sort((a, b) => a - b)
  const paired = new Set(ranks).size < ranks.length
  const connected = ranks.length >= 3 && ranks[ranks.length - 1]! - ranks[0]! <= 4
  const tex = `${maxSuit >= 3 ? 'monotone or flush-heavy' : maxSuit === 2 ? 'two-tone (flush draws possible)' : 'rainbow'}${paired ? ', paired' : ''}${connected ? ', connected (straight draws)' : ', not very connected'}`
  const pro: HowToStep[] = [
    { title: 'Board texture', text: `The board is ${tex}. Wet boards give draws and make one pair vulnerable, so bet bigger for value and protection. On dry boards bet small and often.` },
    { title: 'Stack-to-pot ratio', text: `SPR is about ${spr.toFixed(1)}. Below about 3, top pair is often worth stacking off; above 6, you need two pair or better to play a big pot.` },
    { title: 'Position and players', text: `${opps.length} opponent${opps.length === 1 ? '' : 's'} left, you are ${ip ? 'in' : 'out of'} position. ${multi ? 'In multiway pots check more with medium hands and bet for value with strong ones.' : 'Heads-up you can bet and bluff more.'}` },
  ]
  return { equity, required, rangePct, method: 'ev-model', options, recommendedKey: best.key, evLossBB: evLoss, verdict, tags, headline, details, why, howTo, pro }
}

export const _t = { cardsToString }
