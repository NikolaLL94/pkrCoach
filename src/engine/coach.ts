// The coach analyses each hero decision WITHOUT looking at the villain's hole cards:
// it estimates villain's range from the betting line, then compares options by a simple EV model.
// All EV numbers are model estimates (no re-raises, simplified fold equity/realization) - treat
// them as a guide to the right direction, not solver output.
import type { Card, Rng } from './cards'
import { cardsToString, handClassOf } from './cards'
import type { Action, HandState, LegalActions, Seat, Street } from './game'
import { clampRaise, describeAction, legalActions, other, potTotal } from './game'
import { HAND_EQUITY } from './rankings'
import type { HowToStep } from './howto'
import { proPostflop, proPreflop } from './pro'
import { countOuts, howToBetting, howToCallShove, howToFacingBet, howToPreflop, howToShove } from './howto'
import { equityVsCombos, rangeVsRangeEquity } from './equity'
import { numbersExplainer, planPostflop, planPreflop, planPushFold, spotStep, tightestHalf } from './coachplus'
import { formatPlan, formatSteps } from './tournament'
import type { TournamentCtx } from './tournament'
import { estimateRange } from './model'
import type { RangeStep } from './model'
import type { WeightedCombo } from './ranges'
import { callShovePct, rangeBand, rangePercentile, rangeToCombos, TOTAL_COMBOS } from './ranges'

export type Verdict = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'info'

export interface CoachOption {
  key: string
  label: string
  action: Action
  ev: number | null // bb, relative to the current decision (fold = 0)
}

export interface Analysis {
  handNo: number
  actionIndex: number
  street: Street
  hole: [Card, Card]
  board: Card[]
  potBB: number
  toCallBB: number
  effBB: number
  equity: number | null
  required: number | null
  rangePct: number | null
  method: 'ev-model' | 'range-chart' | 'push-fold'
  options: CoachOption[]
  chosenKey: string
  recommendedKey: string
  evLossBB: number | null
  verdict: Verdict
  tags: string[]
  headline: string
  details: string[]
  /** Longer explanation (paragraphs) of why the recommendation is what it is. */
  why: string[]
  /** Worked arithmetic you can repeat at the table, using this spot's numbers. */
  howTo: HowToStep[]
  /** Professional-level view: ranges, board texture, SPR, blockers, mixed strategies, exploits. */
  pro: HowToStep[]
  /** Extra PROFIT steps: spot/story (P), what the numbers mean (R, O), format (F), plan (T). Optional on old records. */
  extra?: HowToStep[]
}

export interface AnalyzeOpts {
  styleId?: string
  /** Present in tournament (match) mode; adds ICM / stack-zone / blind-clock guidance. */
  tournament?: TournamentCtx | null
}

const bbf = (chips: number, bb: number): string => {
  const v = chips / bb
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}
const pctf = (x: number): string => `${(x * 100).toFixed(0)}%`

function keyOf(a: Action, la: LegalActions): string {
  if (a.type !== 'raise') return a.type
  const to = clampRaise(la, a.to ?? la.minRaiseTo)
  return to === la.maxRaiseTo ? 'shove' : `raise:${to}`
}

function raiseLabel(to: number, la: LegalActions, bb: number, pot: number, isBet: boolean): string {
  if (to === la.maxRaiseTo) return `All-in (${bbf(to, bb)}bb)`
  if (isBet) return `Bet ${bbf(to, bb)}bb (${pctf(to / Math.max(1, pot))} pot)`
  return `Raise to ${bbf(to, bb)}bb`
}

function verdictFromRatio(ratio: number): Verdict {
  if (ratio <= 0.04) return 'good'
  if (ratio <= 0.12) return 'inaccuracy'
  if (ratio <= 0.3) return 'mistake'
  return 'blunder'
}

function verdictFromMargin(margin: number, t: [number, number, number]): Verdict {
  if (margin <= t[0]) return 'good'
  if (margin <= t[1]) return 'inaccuracy'
  if (margin <= t[2]) return 'mistake'
  return 'blunder'
}

const SEVERITY: Record<Verdict, number> = { best: 0, good: 0, info: 0, inaccuracy: 1, mistake: 2, blunder: 3 }

interface Ctx {
  state: HandState
  la: LegalActions
  seat: Seat
  chosen: Action | null
  rng: Rng
  pot: number
  bb: number
  effBB: number
  raisesBefore: number
  isButton: boolean
  styleId?: string
  tournament: TournamentCtx | null
  base: Pick<Analysis, 'handNo' | 'actionIndex' | 'street' | 'hole' | 'board' | 'potBB' | 'toCallBB' | 'effBB'>
}

export function analyzeDecision(state: HandState, chosen: Action | null, rng: Rng, opts: AnalyzeOpts = {}): Analysis {
  const la = legalActions(state)
  if (!la) throw new Error('Nothing to analyze')
  const seat = la.seat
  const p = state.players[seat]
  const o = state.players[other(seat)]
  const bb = state.bb
  const pot = potTotal(state)
  const effBB = Math.min(p.stack + p.bet, o.stack + o.bet) / bb
  const raisesBefore = state.actions.filter((x) => x.street === 'preflop' && x.type === 'raise').length
  const ctx: Ctx = {
    state, la, seat, chosen, rng, pot, bb, effBB, raisesBefore,
    isButton: state.button === seat,
    styleId: opts.styleId,
    tournament: opts.tournament ?? null,
    base: {
      handNo: state.handNo,
      actionIndex: state.actions.length,
      street: state.street,
      hole: [p.hole[0], p.hole[1]],
      board: [...state.board],
      potBB: pot / bb,
      toCallBB: la.callAmount / bb,
      effBB,
    },
  }
  const facingAllIn = la.callAmount >= p.stack && la.callAmount > 0
  if (state.street === 'preflop') {
    if (effBB <= 20 && ((raisesBefore === 0 && ctx.isButton) || facingAllIn)) return pushFold(ctx, facingAllIn)
    if (raisesBefore <= 2 && !facingAllIn) return rangeChart(ctx)
  }
  return evModel(ctx)
}

type FinishIn = Omit<Analysis, keyof Ctx['base'] | 'chosenKey' | 'extra'> & { chosenKey?: string; extra?: HowToStep[] }

/** Default PROFIT section for the worked arithmetic: hand-ranking / range steps are R, the rest is O (odds & math). */
function tagHowTo(steps: HowToStep[], method: Analysis['method']): HowToStep[] {
  return steps.map((st) => {
    if (st.sec) return st
    if (method === 'range-chart' && /^[12]\./.test(st.title)) return { ...st, sec: 'R' as const }
    if (method === 'push-fold' && /^2\./.test(st.title) && /range/i.test(st.title)) return { ...st, sec: 'R' as const }
    return { ...st, sec: 'O' as const }
  })
}

function finish(ctx: Ctx, a: FinishIn): Analysis {
  const chosenKey = ctx.chosen ? keyOf(ctx.chosen, ctx.la) : ''
  const p = ctx.state.players[ctx.seat]
  const o = ctx.state.players[other(ctx.seat)]
  const sprNow = ctx.state.street === 'preflop' ? null : Math.min(p.stack, o.stack) / Math.max(1, ctx.pot)
  const extra: HowToStep[] = [
    spotStep({ state: ctx.state, hero: ctx.seat, effBB: ctx.effBB, potBB: ctx.pot / ctx.bb, sprNow, isButton: ctx.isButton }),
    ...(a.extra ?? []),
    ...formatSteps(ctx.tournament, {
      bb: ctx.bb, effBB: ctx.effBB, isButton: ctx.isButton,
      invHero: p.bet, invVillain: o.bet, toCall: ctx.la.callAmount,
    }),
    ...formatPlan(ctx.tournament, ctx.effBB, a.recommendedKey, ctx.isButton),
  ]
  return { ...ctx.base, ...a, howTo: tagHowTo(a.howTo, a.method), extra, chosenKey: a.chosenKey ?? chosenKey }
}

// ---------------------------------------------------------------- push / fold (<= 20bb)

function pushFold(ctx: Ctx, facingAllIn: boolean): Analysis {
  const { state, la, seat, rng, pot, bb, effBB } = ctx
  const p = state.players[seat]
  const o = state.players[other(seat)]
  const hole = p.hole
  const E = Math.min(p.stack + p.bet, o.stack + o.bet)
  const options: CoachOption[] = [{ key: 'fold', label: 'Fold', action: { type: 'fold' }, ev: 0 }]
  const details: string[] = []
  let equity: number
  let required: number | null = null
  let rangePct: number
  let pf: { F: number; callPct: number; extra: number } | null = null

  if (facingAllIn) {
    const rng2 = estimateRange(state, other(seat), rng, 10)
    const valid = rng2.combos.filter((c) => c.a !== hole[0] && c.b !== hole[0] && c.a !== hole[1] && c.b !== hole[1])
    equity = equityVsCombos(hole, [], valid, 2500, rng)
    rangePct = (rng2.combos.reduce((s, c) => s + c.w, 0) / TOTAL_COMBOS) * 100
    const c = la.callAmount
    required = c / (pot + c)
    options.push({ key: 'call', label: `Call ${bbf(c, bb)}bb`, action: { type: 'call' }, ev: (equity * (pot + c) - c) / bb })
    details.push(
      `Villain's shoving range is estimated at ~${rangePct.toFixed(0)}% of hands. You have ${pctf(equity)} equity and need ${pctf(required)} to call.`,
    )
  } else {
    const callPct = Math.min(100, callShovePct(effBB))
    const callCombos = rangeToCombos(rangeBand(0, callPct)).filter(
      (c) => c.a !== hole[0] && c.b !== hole[0] && c.a !== hole[1] && c.b !== hole[1],
    )
    equity = equityVsCombos(hole, [], callCombos, 2500, rng)
    rangePct = callPct
    const F = 1 - callPct / 100
    const extra = E - p.bet
    pf = { F, callPct, extra }
    const ev = (F * pot + (1 - F) * (equity * 2 * E - extra)) / bb
    options.push({ key: 'shove', label: `All-in (${bbf(E, bb)}bb)`, action: { type: 'raise', to: la.maxRaiseTo }, ev })
    details.push(
      `Pushing ${bbf(E, bb)}bb: villain should call ~${callPct.toFixed(0)}% of hands vs a shove (approx. Nash). You have ${pctf(equity)} equity when called and win the blinds ${pctf(F)} of the time.`,
    )
    details.push(`Approximate push/fold model - close decisions can differ from a real solver.`)
  }

  const best = options.reduce((a, b) => (b.ev! > a.ev! ? b : a))
  const chosenKey = ctx.chosen ? keyOf(ctx.chosen, la) : ''
  const chosenOpt = options.find((x) => x.key === chosenKey)
  let verdict: Verdict = 'info'
  let evLoss: number | null = null
  const tags: string[] = []
  if (ctx.chosen) {
    if (chosenOpt) {
      evLoss = Math.max(0, best.ev! - chosenOpt.ev!)
      verdict = chosenOpt.key === best.key ? 'best' : verdictFromRatio(evLoss / Math.max(2, ctx.base.potBB))
      if (verdict === 'best' || verdict === 'good') evLoss = verdict === 'best' ? 0 : evLoss
      if (SEVERITY[verdict] >= 1) {
        tags.push(chosenOpt.key === 'fold' ? 'push-fold-overfold' : facingAllIn ? 'push-fold-bad-call' : 'push-fold-bad-shove')
      }
    } else if (ctx.chosen.type === 'call' && !facingAllIn) {
      verdict = effBB <= 10 ? 'inaccuracy' : 'info'
      details.push(`You limped. At ${effBB.toFixed(0)}bb, limping is rarely best - most hands should shove or fold.`)
      if (verdict === 'inaccuracy') tags.push('limp-short-stack')
    } else if (ctx.chosen.type === 'raise') {
      verdict = 'info'
      details.push('A non-all-in raise at this depth was not evaluated; at this stack depth the push/fold shove is the benchmark.')
    }
  }
  const headline =
    best.key === 'fold'
      ? `Fold is best here (${best.ev!.toFixed(2)}bb vs ${options[1]!.ev!.toFixed(2)}bb).`
      : `${best.key === 'call' ? 'Calling' : 'Shoving'} is best here (${best.ev!.toFixed(2)}bb vs fold 0.00bb).`
  const why: string[] = []
  if (facingAllIn) {
    const callEV = options.find((o) => o.key === 'call')!.ev!
    why.push(
      `Villain has put all their chips in, so there are no later decisions - it is purely about price. You must call ${bbf(la.callAmount, bb)}bb to win a pot of ${bbf(pot, bb)}bb, so you need ${pctf(required!)} equity just to break even.`,
    )
    why.push(
      `Short-stacked players shove a wide range (the model puts it at about ${rangePct.toFixed(0)}% of hands here), so even moderate hands often have enough equity. Your hand has ${pctf(equity)} against that range, which is ${equity >= required! ? 'above' : 'below'} the break-even point.`,
    )
    why.push(
      `Estimated EV: calling is worth ${callEV.toFixed(2)}bb and folding is 0.00bb. ${callEV > 0 ? 'Call: you are getting a good enough price.' : 'Fold: the price is too high for this hand.'} Remember that ranges are wide at short stacks, so do not fold decent hands to every shove.`,
    )
  } else if (pf) {
    const shoveEV = options.find((o) => o.key === 'shove')!.ev!
    why.push(
      `At ${effBB.toFixed(0)}bb the ${bbf(pot, bb)}bb of blinds is a large part of your stack, so winning it without a fight matters. A shove puts maximum pressure on the big blind, who has to call off their whole stack: a correct defender only calls with about ${pf.callPct.toFixed(0)}% of hands.`,
    )
    why.push(
      `That gives you two ways to win. The big blind folds about ${pctf(pf.F)} of the time and you collect ${bbf(pot, bb)}bb. When they do call, your hand has ${pctf(equity)} equity against their calling range, and you risked ${bbf(pf.extra, bb)}bb more to win a final pot of ${bbf(2 * E, bb)}bb.`,
    )
    why.push(
      `Combining both: EV(shove) = fold% x pot + call% x (equity x final pot - chips risked) = ${shoveEV.toFixed(2)}bb, compared with 0.00bb for folding. Ranges widen as the stack shrinks because the blinds are worth more relative to your stack; as a memory aid, shove% is roughly 600 divided by your stack in bb.`,
    )
  }
  let howTo: HowToStep[]
  if (facingAllIn) {
    howTo = howToCallShove({
      bb, pot, toCall: la.callAmount, equity, required: required!, rangePct,
      ev: options.find((o2) => o2.key === 'call')!.ev!,
    })
  } else {
    howTo = howToShove({
      bb, pot, effStack: E, extra: pf!.extra, callPct: pf!.callPct, F: pf!.F, equity,
      ev: options.find((o2) => o2.key === 'shove')!.ev!, effBB,
    })
  }
  const extraPF: HowToStep[] = [
    ...numbersExplainer({ rangePct, equity, required, street: 'preflop', equityTight: null, toCallBB: la.callAmount / bb }),
    ...planPushFold({ bestKey: best.key, facingAllIn, effBB, cls: handClassOf(hole[0], hole[1]) }),
  ]
  return finish(ctx, {
    equity, required, rangePct, method: 'push-fold', options, recommendedKey: best.key,
    evLossBB: evLoss, verdict, tags, headline, details, why, howTo,
    pro: proPreflop(ctx.styleId, ctx.isButton, effBB),
    extra: extraPF,
  })
}

// ---------------------------------------------------------------- preflop range chart (> 20bb, up to 3-bet)

/** Plain wording for where a hand ranks: top X% for good hands, 'stronger than only about Y%' for weak ones. */
export function rankPhrase(cls: string, pct: number): string {
  return pct <= 50
    ? `${cls} ranks in the top ${pct.toFixed(0)}% of starting hands`
    : `${cls} is stronger than only about ${(100 - pct).toFixed(0)}% of starting hands`
}

function rangeChart(ctx: Ctx): Analysis {
  const { state, la, seat, bb, raisesBefore, isButton } = ctx
  const p = state.players[seat]
  const o = state.players[other(seat)]
  const pct = rangePercentile(p.hole[0], p.hole[1])
  const cls = handClassOf(p.hole[0], p.hole[1])
  const openBB = Math.max(2, o.bet / bb)
  let raiseLimit = 0
  let callLimit = 0
  let spot = ''
  if (raisesBefore === 0 && isButton) {
    raiseLimit = 72
    callLimit = 100
    spot = 'opening from the button'
  } else if (raisesBefore === 0) {
    raiseLimit = 24
    callLimit = 100
    spot = 'in the big blind after a limp'
  } else if (raisesBefore === 1) {
    raiseLimit = 13
    callLimit = Math.max(25, Math.min(70, 62 * Math.pow(2.3 / openBB, 0.8)))
    spot = `facing a ${bbf(o.bet, bb)}bb raise`
  } else {
    raiseLimit = 7
    callLimit = 34
    spot = `facing a ${bbf(o.bet, bb)}bb 3-bet`
  }
  const sbFirst = raisesBefore === 0 && isButton
  const marginal = sbFirst && pct > 82
  const expected = pct <= raiseLimit ? 'raise' : pct <= callLimit ? (la.canCall ? 'call' : 'check') : la.canCheck ? 'check' : 'fold'
  const options: CoachOption[] = []
  if (la.canFold) options.push({ key: 'fold', label: 'Fold', action: { type: 'fold' }, ev: null })
  if (la.canCheck) options.push({ key: 'check', label: 'Check', action: { type: 'check' }, ev: null })
  if (la.canCall) options.push({ key: 'call', label: `Call ${bbf(la.callAmount, bb)}bb${sbFirst ? ' (complete)' : ''}`, action: { type: 'call' }, ev: null })
  if (la.canRaise) {
    const to = clampRaise(la, raisesBefore === 0 ? 2.5 * bb : o.bet * 3)
    options.push({ key: `raise:${to}`, label: `Raise to ${bbf(to, bb)}bb`, action: { type: 'raise', to }, ev: null })
  }
  const recommendedKey = expected === 'raise' ? options.find((x) => x.key.startsWith('raise') || x.key === 'shove')?.key ?? expected : expected

  const details: string[] = [
    ...(sbFirst ? [`Situation: you are the button and small blind, first to act, and the big blind has not acted yet. You can fold, call 0.5bb to complete (a limp), or raise. If you complete and the big blind raises, that is a new decision.`] : []),
    `${rankPhrase(cls, pct)} (ranked by equity against a random hand, with credit for suited and connected hands). Baseline for ${spot}: raise about the top ${raiseLimit.toFixed(0)}%${callLimit < 100 ? `, continue up to about ${callLimit.toFixed(0)}%` : ', and complete or fold the rest'}. This is a reference frequency, not a rule: real solver strategies mix actions hand by hand.`,
  ]
  let verdict: Verdict = 'info'
  const tags: string[] = []
  if (ctx.chosen) {
    const t = ctx.chosen.type
    const category = t === 'raise' ? 'raise' : t
    if (category === expected) verdict = 'best'
    else if (expected === 'raise' && t === 'call') {
      verdict = isButton || raisesBefore > 0 ? 'good' : 'good'
    } else if (expected === 'raise' && t === 'check') {
      verdict = pct <= 12 ? 'inaccuracy' : 'good'
      if (verdict === 'inaccuracy') {
        tags.push('passive-preflop')
        details.push(`With ${cls} you can raise for value instead of checking behind.`)
      }
    } else if (expected === 'raise' && t === 'fold') {
      verdict = verdictFromMargin(callLimit - pct, [4, 10, 22])
      if (SEVERITY[verdict] >= 1) tags.push(isButton && raisesBefore === 0 ? 'overfold-btn' : 'overfold-preflop')
    } else if ((expected === 'call' || expected === 'check') && t === 'fold' && marginal) {
      verdict = 'good'
      details.push(`Close decision: completing the worst hands for 0.5bb and folding them are both near break-even, so the difference is small.`)
    } else if ((expected === 'call' || expected === 'check') && t === 'fold') {
      verdict = verdictFromMargin(callLimit - pct, [4, 10, 22])
      if (SEVERITY[verdict] >= 1) tags.push(isButton && raisesBefore === 0 ? 'overfold-btn' : 'overfold-preflop')
    } else if ((expected === 'call' || expected === 'check') && t === 'raise') {
      verdict = verdictFromMargin(pct - raiseLimit, [12, 22, 40])
      if (SEVERITY[verdict] >= 1) tags.push('loose-aggression')
    } else if (expected === 'fold' && t === 'call') {
      verdict = verdictFromMargin(pct - callLimit, [6, 14, 28])
      if (SEVERITY[verdict] >= 1) tags.push('loose-call')
    } else if (expected === 'fold' && t === 'raise') {
      verdict = verdictFromMargin(pct - callLimit, [10, 20, 35])
      if (SEVERITY[verdict] >= 1) tags.push('loose-aggression')
    } else if (expected === 'check' && t === 'call') verdict = 'good'
    if (t === 'call' && raisesBefore === 0 && isButton && pct <= 55 && ctx.effBB > 20) {
      verdict = 'inaccuracy'
      tags.push('limp-strong')
      details.push(`Limping a top-${pct.toFixed(0)}% hand gives up value; raise it.`)
    }
    if (t === 'raise' && raisesBefore === 0 && isButton) {
      const size = (ctx.chosen.to ?? 0) / bb
      if (size > 3.6 && verdict !== 'blunder') {
        if (SEVERITY[verdict] < 1) verdict = 'inaccuracy'
        tags.push('oversized-open')
        details.push(`Opening to ${size.toFixed(1)}bb is large for heads-up; 2-3bb works with the whole range and risks less.`)
      }
    }
  }
  const eqVsRandom = HAND_EQUITY[cls]
  const why: string[] = []
  const eqTxt = eqVsRandom !== undefined ? ` (it wins about ${pctf(eqVsRandom)} against a random hand)` : ''
  why.push(
    `${rankPhrase(cls, pct)}${eqTxt}. The ranking is a shortcut: how well a hand really does depends on the range your opponent holds, on position and on what happens after the flop.`,
  )
  if (raisesBefore === 0 && isButton) {
    why.push(
      `Heads-up the button is the small blind: you act last on every later street, which is a big edge, and you only risk half a big blind to enter. The big blind has to defend against a raise with a wide range, but they do not have a strong hand most of the time, so raising about ${raiseLimit}% of hands to 2-3bb is profitable. Weaker hands are a mix: completing for 0.5bb gets a cheap flop with position (the big blind can still raise), while folding gives up that cheap chance. For the very worst hands the two are close.`,
    )
    why.push(
      `Memory aid: on the button, think "almost everything" - raise about 70% and complete or fold the rest (the worst offsuit trash is close either way). A smaller size (2-2.5bb) works with the whole range because a fold wins the same blinds while losing less when called.`,
    )
  } else if (raisesBefore === 0) {
    why.push(
      `The button limped, so the range is capped: strong hands would have raised. You have position disadvantage but the best price (you already have a big blind in), so raise ${raiseLimit}% of hands for value and to take the initiative, and check the rest and see a free flop.`,
    )
  } else if (raisesBefore === 1) {
    why.push(
      `You face a ${bbf(o.bet, bb)}bb raise. The price matters: a smaller raise lets you defend more because you need less equity (a 2.5bb open gives you roughly 2.5 to 1 pot odds from the big blind). Against this size a reasonable defending range is about ${callLimit.toFixed(0)}% of hands, so ${cls} (${pct <= 50 ? `top ${pct.toFixed(0)}%` : `about ${pct.toFixed(0)}% of the way down`}) is ${pct <= raiseLimit ? 'strong enough to 3-bet for value' : pct <= callLimit ? 'a solid call' : 'below the defending range'}.`,
    )
    why.push(
      `Memory aid for the big blind: defend about 60% against a small open, 3-bet the top ~13% (premiums plus a few suited bluffs like A5s and K9s-type hands with blockers), call the middle, fold the worst ~35%. Fold more as the raise gets larger.`,
    )
  } else {
    why.push(
      `A 3-bet represents a narrow, strong range, so you should continue with fewer hands: 4-bet about ${raiseLimit}% (the very best hands, plus a few bluffs) and call up to about ${callLimit}% in total. Folding the bottom of your range here is correct, not weak - calling with weak hands out of position loses money over time.`,
    )
  }
  if (ctx.chosen && SEVERITY[verdict] >= 1) {
    why.push(`Your choice was ${describeChosen(ctx)}, which falls outside the reference range for this spot. A single hand does not matter, but repeating this pattern is what shows up as a leak in your stats.`)
  }
  why.push('Keep three ideas apart: hand strength (equity against a specific range), strategy (how often a solver raises, completes or folds a hand) and expected value (what each action earns on average). The percentage ranking links them roughly, but it is not the same as any of them.')
  why.push('These reference ranges are a baseline. Exploit your opponent: against players who fold too much, open and 3-bet wider; against players who call too much, tighten up and value bet more.')

  const headline =
    expected === 'raise'
      ? `Raise: ${cls} is a clear aggressive hand here.`
      : expected === 'call'
        ? marginal
          ? `Close spot: ${cls} is among the weakest hands. Completing for 0.5bb is fine, and folding is nearly as good.`
          : `Continue: ${cls} is in your calling range.`
        : expected === 'check'
          ? `Check: ${cls} doesn't need to raise here.`
          : `Fold: ${cls} is below the continuing range here.`
  const howTo = howToPreflop({
    bb, cls, pct, raiseLimit, callLimit, spot, isButton, raisesBefore,
    pot: ctx.pot, toCall: la.callAmount, openTo: o.bet,
  })
  return finish(ctx, {
    equity: null, required: null, rangePct: null, method: 'range-chart', options, recommendedKey,
    evLossBB: null, verdict, tags, headline, details, why, howTo,
    pro: proPreflop(ctx.styleId, isButton, ctx.effBB),
    extra: planPreflop({ expected, cls, pct, raiseLimit, callLimit, raisesBefore, isButton, effBB: ctx.effBB }),
  })
}

function describeChosen(ctx: Ctx): string {
  const a = ctx.chosen!
  const rec = { type: a.type, to: a.type === 'raise' ? clampRaise(ctx.la, a.to ?? ctx.la.minRaiseTo) : 0, amount: 0, isAllIn: false, isBet: ctx.state.currentBet === 0 } as Parameters<typeof describeAction>[0]
  return describeAction(rec, ctx.bb)
}

// ---------------------------------------------------------------- EV model (postflop, deep preflop shoves)

function evModel(ctx: Ctx): Analysis {
  const { state, la, seat, rng, pot, bb } = ctx
  const p = state.players[seat]
  const o = state.players[other(seat)]
  const hole = p.hole
  const villainTrace: RangeStep[] = []
  const est = estimateRange(state, other(seat), rng, 45, villainTrace)
  const valid: WeightedCombo[] = est.combos.filter(
    (c) => c.a !== hole[0] && c.b !== hole[0] && c.a !== hole[1] && c.b !== hole[1],
  )
  const equity = equityVsCombos(hole, state.board, valid, 1800, rng)
  const totalW = valid.reduce((s, c) => s + c.w, 0)
  const rangePct = (est.combos.reduce((s, c) => s + c.w, 0) / TOTAL_COMBOS) * 100
  const ip = state.button === seat
  const R = state.street === 'river' || state.street === 'preflop' ? 1 : ip ? 1 : 0.9
  const eqR = equity * R
  const c = la.callAmount
  const required = c > 0 ? c / (pot + c) : null

  const strength = new Float32Array(52 * 52)
  if (est.ranked) for (const r of est.ranked) strength[r.a * 52 + r.b] = r.eq

  const raiseInfo = new Map<number, { F: number; eqCalled: number; ev: number }>()
  const raiseEV = (to: number): number => {
    const extra = to - p.bet
    const cv = to - o.bet
    const reqV = cv / (pot + extra + cv)
    const T = Math.min(0.92, Math.max(0.2, reqV + 0.15))
    const cont: WeightedCombo[] = []
    let foldW = 0
    for (const x of valid) {
      if (strength[x.a * 52 + x.b]! >= T) cont.push(x)
      else foldW += x.w
    }
    const F = totalW > 0 ? foldW / totalW : 0
    const eqC = cont.length ? equityVsCombos(hole, state.board, cont, 1000, rng) : 0.5
    const ev = (F * pot + (1 - F) * (eqC * R * (pot + extra + cv) - extra)) / bb
    raiseInfo.set(to, { F, eqCalled: eqC, ev })
    return ev
  }

  const options: CoachOption[] = []
  if (la.canFold) options.push({ key: 'fold', label: 'Fold', action: { type: 'fold' }, ev: 0 })
  if (la.canCheck) options.push({ key: 'check', label: 'Check', action: { type: 'check' }, ev: (eqR * pot) / bb })
  if (la.canCall) {
    options.push({ key: 'call', label: `Call ${bbf(c, bb)}bb`, action: { type: 'call' }, ev: (eqR * (pot + c) - c) / bb })
  }
  const isBet = state.currentBet === 0
  const evaluable = state.street !== 'preflop' && est.ranked !== null
  const addRaise = (to: number) => {
    const clamped = clampRaise(la, to)
    const key = clamped === la.maxRaiseTo ? 'shove' : `raise:${clamped}`
    if (options.some((x) => x.key === key)) return
    options.push({
      key,
      label: raiseLabel(clamped, la, bb, pot, isBet),
      action: { type: 'raise', to: clamped },
      ev: evaluable ? raiseEV(clamped) : null,
    })
  }
  if (la.canRaise && evaluable) {
    if (isBet) for (const f of [0.33, 0.66, 1]) addRaise(Math.round((f * pot) / 5) * 5)
    else addRaise(state.currentBet * 2.6)
    if (la.maxRaiseTo <= pot * 3) addRaise(la.maxRaiseTo)
  }
  const chosenKey = ctx.chosen ? keyOf(ctx.chosen, la) : ''
  if (ctx.chosen?.type === 'raise' && !options.some((x) => x.key === chosenKey)) {
    addRaise(clampRaise(la, ctx.chosen.to ?? la.minRaiseTo))
  }

  const scored = options.filter((x) => x.ev !== null)
  const best = scored.reduce((a, b) => (b.ev! > a.ev! ? b : a), scored[0]!)
  const chosenOpt = options.find((x) => x.key === chosenKey)
  const potBB = pot / bb
  const details: string[] = []
  const tags: string[] = []
  let verdict: Verdict = 'info'
  let evLoss: number | null = null

  details.push(
    `Villain's likely hands: the best ~${rangePct.toFixed(0)}% of all starting hands (about ${Math.round((rangePct / 100) * 1326)} of 1,326 combos), inferred from his betting. ` +
      `Against those hands you win about ${Math.round(equity * 100)} of every 100 deals (${pctf(equity)} equity)` +
      `${required !== null ? `; calling needs ${pctf(required)} to break even` : ''}.`,
  )
  if (ctx.chosen && chosenOpt && chosenOpt.ev !== null) {
    evLoss = Math.max(0, best.ev! - chosenOpt.ev)
    verdict = chosenOpt.key === best.key ? 'best' : verdictFromRatio(evLoss / Math.max(2, potBB))
    if (verdict === 'best') evLoss = 0
    if (SEVERITY[verdict] >= 1) {
      const t = ctx.chosen.type
      if (t === 'fold') {
        tags.push('overfold')
        if (required !== null && equity > required) details.push(`You folded with ${pctf(equity)} equity when ${pctf(required)} was enough.`)
      } else if (t === 'call') {
        if (best.key === 'fold') {
          tags.push('bad-call')
          if (required !== null) details.push(`Calling needed ${pctf(required)} equity but you only had ${pctf(equity)}.`)
        } else {
          tags.push('passive-vs-bet')
          details.push('A raise had a higher estimated EV than calling - you may be giving up fold equity or value.')
        }
      } else if (t === 'check') {
        tags.push(equity >= 0.6 ? 'missed-value' : 'missed-bet')
        details.push(
          equity >= 0.6
            ? `Checking a ${pctf(equity)}-equity hand misses value; ${best.label.toLowerCase()} was better.`
            : `Betting (${best.label.toLowerCase()}) outperformed checking.`,
        )
      } else if (t === 'raise') {
        if (best.key.startsWith('raise') || best.key === 'shove') {
          tags.push('bet-sizing')
          details.push(`Your sizing was less effective than ${best.label.toLowerCase()}.`)
        } else {
          tags.push(equity < 0.4 ? 'unprofitable-bluff' : 'thin-bet')
          details.push(
            equity < 0.4
              ? 'This bluff needs more fold equity than the estimated villain range gives you.'
              : 'Betting this hand into villain\'s range is likely to be called only by better hands.',
          )
        }
      }
    }
  } else if (ctx.chosen && ctx.chosen.type === 'raise') {
    details.push('Preflop raises at this depth were not evaluated by the EV model.')
  }
  if (state.street === 'river' && la.canRaise && isBet && ctx.chosen === null) {
    details.push('River: no more cards to come - bet hands that beat what calls you, and bluff with hands that cannot win at showdown.')
  }
  details.push(ip ? 'You are in position, so you realize your equity well.' : 'You are out of position, so equity is discounted by about 10% for realization.')

  const headline = `${best.label} has the highest estimated EV (${best.ev!.toFixed(2)}bb).`

  // ---- long-form explanation
  const why: string[] = []
  const streetName = state.street === 'preflop' ? 'preflop' : `on the ${state.street}`
  const strengthWord =
    equity >= 0.8 ? 'a very strong hand' : equity >= 0.65 ? 'a strong hand' : equity >= 0.5 ? 'a medium-strength hand that is slightly ahead' : equity >= 0.35 ? 'a marginal hand' : 'a weak hand'
  why.push(
    `Step 1 - what villain can have. Based on the betting, villain's range is about ${rangePct.toFixed(0)}% of all hands (it narrows with each aggressive action and each call). Against that range your hand has ${pctf(equity)} equity: ${strengthWord}.`,
  )
  if (c > 0 && required !== null) {
    const potOdds = (pot / c).toFixed(1)
    why.push(
      `Step 2 - the price. To call ${bbf(c, bb)}bb into a pot of ${bbf(pot, bb)}bb you get ${potOdds} to 1, so you need at least ${pctf(required)} equity to break even. You have ${pctf(equity)}, which is ${equity >= required ? 'more than needed, so folding gives up profit' : 'less than needed, so calling loses money in the long run unless you improve or can win by bluffing later'}. As a shortcut: facing a half-pot bet you need 25%, a pot-size bet 33%, a 2x pot bet 40%.`,
    )
    why.push(
      `Step 3 - defending enough. If you fold too often villain can bluff you profitably with any hand. Against a bet of this size you should continue about ${pctf(pot / (pot + c))} of the time with your whole range (minimum defence frequency), choosing the hands with the best equity or blockers.`,
    )
  } else {
    why.push(
      `Step 2 - the question is whether to bet. When you act first you are choosing between a free card or showdown (check) and betting. You bet for value when worse hands will call, and as a bluff when villain folds often enough. With ${pctf(equity)} equity this hand ${equity >= 0.62 ? 'is a good value bet: the hands that call are mostly worse' : equity >= 0.45 ? 'is a medium-strength hand: it is often better to keep the pot small or bet small to get called by worse' : 'does not win at showdown often, so it can only profit as a bluff if villain folds enough'}.`,
    )
  }
  if (!ip) {
    why.push('Position matters. You are out of position, so villain sees your action first and you realize less of your equity - the model discounts it by about 10%. That is why marginal hands are folded more often and betting strong hands for value matters more.')
  } else {
    why.push('Position matters. You act last, so you get to see what villain does first and can realize your full equity - this lets you call and bluff more, and take free showdowns.')
  }
  why.push(
    `Step 4 - comparing lines. Estimated EV in big blinds: ${options
      .filter((o) => o.ev !== null)
      .map((o) => `${o.label} ${o.ev! >= 0 ? '+' : ''}${o.ev!.toFixed(2)}`)
      .join(' | ')}. The best is ${best.label}.${state.street === 'river' ? ' On the river there are no more cards, so your equity is exactly your showdown strength - value bet when worse hands call, bluff only with hands that cannot win otherwise.' : ' Before the river, hands that can improve (draws) also gain value from betting because villain can fold.'}`,
  )
  if (ctx.chosen && SEVERITY[verdict] >= 1 && tags.length) {
    why.push(`Your choice cost about ${(evLoss ?? 0).toFixed(2)}bb on average. Pattern flagged: ${tags.map(leakTitleFor).join(', ')}. The same pattern repeated is what drives your stats away from a winning profile.`)
  }
  why.push(
    `Caution: this is a model. Ranges are inferred from the betting and not from your opponent's real tendencies, and it ignores re-raises, so use it as guidance. ${streetName === 'preflop' ? '' : 'Against opponents who bluff too much, call wider; against ones who bluff rarely, fold more.'}`.trim(),
  )

  // ---- worked arithmetic ("how to calculate it yourself")
  let howTo: HowToStep[]
  if (c > 0 && required !== null) {
    howTo = howToFacingBet({
      street: state.street, bb, pot, toCall: c, equity, realization: R, required, rangePct,
      outs: countOuts(hole, state.board), ip, callEV: options.find((x) => x.key === 'call')?.ev ?? 0,
    })
  } else {
    const betOpt = best.key.startsWith('raise') || best.key === 'shove'
      ? best
      : options.find((x) => x.key.startsWith('raise') || x.key === 'shove')
    const info = betOpt?.action.to !== undefined ? raiseInfo.get(clampRaise(la, betOpt.action.to)) : undefined
    howTo = howToBetting({
      street: state.street, bb, pot, equity, rangePct, ip, realization: R,
      checkEV: options.find((x) => x.key === 'check')?.ev ?? (eqR * pot) / bb,
      bet: betOpt && info && betOpt.action.to !== undefined
        ? { label: betOpt.label, extra: clampRaise(la, betOpt.action.to) - p.bet, F: info.F, eqCalled: info.eqCalled, ev: info.ev }
        : null,
    })
  }

  // ---- professional-level view
  let pro: HowToStep[]
  let proFacts: ReturnType<typeof proPostflop>['facts'] | null = null
  if (state.street !== 'preflop' && est.ranked) {
    const heroTrace: RangeStep[] = []
    const heroEst = estimateRange(state, seat, rng, 30, heroTrace)
    const rangeEq = rangeVsRangeEquity(state.board, heroEst.combos, est.combos, 1200, rng)
    const proRes = proPostflop({
      board: state.board,
      hole: [hole[0], hole[1]],
      street: state.street,
      bb, pot,
      effStackBehind: Math.min(p.stack, o.stack),
      ip,
      villainCombos: est.combos,
      heroCombos: heroEst.combos,
      strength,
      rangeEq,
      villainTrace,
      heroTrace,
      options: options.filter((x) => x.ev !== null).map((x) => ({ label: x.label, key: x.key, ev: x.ev! })),
      chosenKey,
      styleId: ctx.styleId,
      facingBet: c > 0,
    })
    pro = proRes.steps
    proFacts = proRes.facts
  } else {
    pro = proPreflop(ctx.styleId, ctx.isButton, ctx.effBB)
  }

  // ---- coach layer: meaning of the numbers, stress test vs a tighter villain, tactical plan
  let equityTight: number | null = null
  if (state.street !== 'preflop' && est.ranked && valid.length > 4) {
    const tight = tightestHalf(valid, strength)
    if (tight.length) equityTight = equityVsCombos(hole, state.board, tight, 900, rng)
  }
  const extraEV: HowToStep[] = [
    ...numbersExplainer({ rangePct, equity, required, street: state.street, equityTight, toCallBB: c / bb }),
    ...planPostflop({
      street: state.street, facingBet: c > 0, potBB, toCallBB: c / bb, equity, required,
      best: { key: best.key, label: best.label, ev: best.ev },
      second: (() => {
        const o2 = scored.filter((x) => x.key !== best.key).sort((x, y) => y.ev! - x.ev!)[0]
        return o2 ? { label: o2.label, ev: o2.ev } : null
      })(),
      bucket: proFacts?.bucket ?? null, texture: proFacts?.texture ?? null, ip,
      sprNow: Math.min(p.stack, o.stack) / Math.max(1, pot), outs: state.street === 'flop' || state.street === 'turn' ? countOuts(hole, state.board) : null,
      close: proFacts?.close ?? false,
    }),
  ]
  return finish(ctx, {
    equity, required, rangePct, method: 'ev-model', options, recommendedKey: best.key,
    evLossBB: evLoss, verdict, tags, headline, details, why, howTo, pro, extra: extraEV,
  })
}

function leakTitleFor(tag: string): string {
  return tag.replace(/-/g, ' ')
}

// ---------------------------------------------------------------- all-in EV (luck adjustment)

/** Hero's expected net chips for a hand that went all-in before the river, by equity against the actual cards. */
export function allInEVNet(state: HandState, heroSeat: Seat, rng: Rng): number | null {
  if (!state.finished || state.runoutFrom === null || state.runoutFrom >= 5) return null
  const board = state.board.slice(0, state.runoutFrom)
  const hero = state.players[heroSeat]
  const vil = state.players[other(heroSeat)]
  const matched = Math.min(hero.invested, vil.invested)
  const eq = equityVsCombos(hero.hole, board, [{ a: vil.hole[0], b: vil.hole[1], w: 1 }], 6000, rng)
  const refund = hero.invested - matched
  return eq * matched * 2 + refund - hero.invested
}

export function describeHole(h: [Card, Card]): string {
  return cardsToString(h)
}
