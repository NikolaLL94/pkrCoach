// "How to work it out yourself": worked, step-by-step calculations using the numbers from the actual spot.
// Everything here is arithmetic you can do at the table; the coach's simulated numbers are only used
// where a human would have to estimate (e.g. "what share of villain's range do I beat?").
import type { Card } from './cards'
import { categoryOf, evaluate } from './evaluator'

/** The six PROFIT sections: Position, Range, Odds, Format, Insight, Tactics. */
export type DecisionKey = 'P' | 'R' | 'O' | 'F' | 'I' | 'T'

export interface HowToStep {
  title: string
  text: string
  /** Which PROFIT section this belongs to (used by the decision-steps view). */
  sec?: DecisionKey
}

const f = (chips: number, bb: number): string => {
  const v = chips / bb
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}
const p = (x: number): string => `${(x * 100).toFixed(0)}%`
const sgn = (x: number): string => (x >= 0 ? '+' : '') + x.toFixed(2)

/** Cards that improve your hand's category and are not simply the board improving by itself. */
export function countOuts(hole: readonly Card[], board: readonly Card[]): number | null {
  if (board.length < 3 || board.length > 4) return null
  const used = new Set<number>([...hole, ...board])
  const cur = categoryOf(evaluate([...hole, ...board]))
  let outs = 0
  for (let c = 0; c < 52; c++) {
    if (used.has(c)) continue
    const next = categoryOf(evaluate([...hole, ...board, c]))
    const boardOnly = categoryOf(evaluate([...board, c]))
    if (next > cur && next > boardOnly) outs++
  }
  return outs
}

export interface FacingInput {
  street: string
  bb: number
  pot: number // chips, including villain's bet
  toCall: number
  equity: number
  realization: number
  required: number
  rangePct: number
  outs: number | null
  ip: boolean
  callEV: number // bb
}

export function howToFacingBet(i: FacingInput): HowToStep[] {
  const { bb, pot, toCall: c } = i
  const before = Math.max(1, pot - c)
  const frac = c / before
  const eqR = i.equity * i.realization
  const steps: HowToStep[] = []

  steps.push({
    title: '1. Price: how much equity do you need?',
    text:
      `The pot is ${f(pot, bb)}bb and it costs ${f(c, bb)}bb to call, so the pot after you call is ${f(pot, bb)} + ${f(c, bb)} = ${f(pot + c, bb)}bb. ` +
      `Break-even equity = what you pay ÷ the pot after you call = ${f(c, bb)} ÷ ${f(pot + c, bb)} = ${p(i.required)}. ` +
      `If you win more often than that, calling makes money.`,
  })
  steps.push({
    title: '2. Shortcut by bet size',
    text:
      `Villain bet ${f(c, bb)}bb into ${f(before, bb)}bb, which is ${(frac * 100).toFixed(0)}% of the pot. ` +
      `Memorize: 1/3 pot needs 20%, 1/2 pot needs 25%, 2/3 pot needs 29%, pot-size needs 33%, 2x pot needs 40%. ` +
      `The formula is bet ÷ (pot before the bet + 2 × bet).`,
  })

  if (i.outs !== null && i.outs >= 0 && (i.street === 'flop' || i.street === 'turn')) {
    const o = i.outs
    const cardsToCome = i.street === 'flop' ? 2 : 1
    const unseen = i.street === 'flop' ? 47 : 46
    const exact = cardsToCome === 2 ? 1 - ((unseen - o) / unseen) * ((unseen - 1 - o) / (unseen - 1)) : o / unseen
    const rule = cardsToCome === 2 ? o * 4 : o * 2
    steps.push({
      title: '3. Your equity: count outs (draws)',
      text:
        `Count the cards that improve your hand: about ${o} here (cards that move you up a hand category; only count outs that would make you the BEST hand). ` +
        `Rule of ${cardsToCome === 2 ? '4 (two cards to come)' : '2 (one card to come)'}: ${o} × ${cardsToCome === 2 ? 4 : 2} = about ${rule}%. ` +
        (cardsToCome === 2 && o > 8 ? `With more than 8 outs the rule overshoots, so subtract (outs − 8): ${rule}% − ${o - 8}% = about ${rule - (o - 8)}%. ` : '') +
        `Exact: ${cardsToCome === 2 ? `1 − (${unseen - o}/${unseen}) × (${unseen - 1 - o}/${unseen - 1})` : `${o}/${unseen}`} = ${(exact * 100).toFixed(0)}%. ` +
        (Math.abs(exact - i.equity) > 0.05
          ? `The simulation says ${p(i.equity)}, ${i.equity < exact ? 'lower' : 'higher'} than ${(exact * 100).toFixed(0)}%, because ${i.equity < exact ? 'some outs are "dirty": they improve you but can still lose to a hand that is ahead of you, or villain also improves. Discount your outs a little when villain is likely to have a strong made hand' : 'you can also win without hitting an out, for example when villain is bluffing or has less than you'}. `
          : '') +
        `Use this for drawing hands. If you already have a made hand, use the next step instead.`,
    })
  }
  steps.push({
    title: `${i.outs !== null && (i.street === 'flop' || i.street === 'turn') ? '4' : '3'}. Your equity: made hands`,
    text:
      `Ask: what share of villain's range does my hand beat? Villain's range here is about ${i.rangePct.toFixed(0)}% of all hands. ` +
      `Split it mentally into hands that beat you, hands that you beat, and bluffs. ` +
      (i.street === 'river'
        ? `On the river there are no cards to come, so equity is exactly the share you beat (a tie counts half). `
        : `Before the river add the chance that you improve (outs) or that villain does. `) +
      `The coach's simulation puts your equity at ${p(i.equity)}.`,
  })
  steps.push({
    title: 'Final step: compare and compute the EV',
    text:
      `${i.realization < 1 ? `You are out of position, so you will not realize all your equity: ${p(i.equity)} × ${i.realization} = ${p(eqR)}. ` : `You are in position, so you realize your full equity: ${p(eqR)}. `}` +
      `Compare ${p(eqR)} (your equity) with ${p(i.required)} (needed). ` +
      `EV of calling = equity × pot after the call − what you pay = ${p(eqR)} × ${f(pot + c, bb)} − ${f(c, bb)} = ${sgn(i.callEV)}bb. ` +
      `Folding is always 0, so call when this is positive and fold when it is negative.` +
      (Math.abs(eqR - i.required) < 0.04
        ? ` This one is almost exactly break-even (${p(eqR)} vs ${p(i.required)}), so the calculation alone will not decide it. Tiebreakers: position (you realize more), hands that can improve and win a big pot later (implied odds), whether villain bluffs often, and blockers to the hands that beat you. Close spots cost very little either way, so do not agonize.`
        : ''),
  })
  return steps
}

export interface BettingInput {
  street: string
  bb: number
  pot: number
  equity: number
  rangePct: number
  ip: boolean
  realization: number
  checkEV: number // bb
  bet: { label: string; extra: number; F: number; eqCalled: number; ev: number } | null
}

export function howToBetting(i: BettingInput): HowToStep[] {
  const { bb, pot } = i
  const steps: HowToStep[] = []
  steps.push({
    title: '1. Value or bluff? Check your equity first',
    text:
      `Your equity against villain's estimated range (${i.rangePct.toFixed(0)}% of hands) is ${p(i.equity)}. ` +
      `Rough guide: 60%+ is a value bet (worse hands call), 40-55% is a medium hand that often prefers checking or a small bet, and below ~35% it can only profit as a bluff. ` +
      `To estimate it yourself, count what share of villain's range you beat.`,
  })
  if (i.bet) {
    const b = i.bet.extra
    const frac = b / pot
    const needFold = b / (pot + b)
    const callerNeeds = b / (pot + 2 * b)
    steps.push({
      title: '2. Bluff math for the bet size',
      text:
        `Betting ${f(b, bb)}bb into ${f(pot, bb)}bb is ${(frac * 100).toFixed(0)}% of the pot. ` +
        `A pure bluff breaks even if villain folds at least bet ÷ (pot + bet) = ${f(b, bb)} ÷ ${f(pot + b, bb)} = ${p(needFold)} of the time. ` +
        `Villain needs ${p(callerNeeds)} equity to call (bet ÷ (pot + 2 × bet)). ` +
        `Balance idea: about ${p(frac / (1 + 2 * frac))} of your betting range at this size can be bluffs (1/3 pot: 20%, 1/2: 25%, pot: 33%).`,
    })
    steps.push({
      title: '3. EV of the bet',
      text:
        `EV = fold% × pot + call% × (equity when called × final pot − chips you add). ` +
        `Here: villain folds about ${p(i.bet.F)} of its range; when called you have about ${p(i.bet.eqCalled)} and the final pot is ${f(pot + 2 * b, bb)}bb. ` +
        `So EV ≈ ${p(i.bet.F)} × ${f(pot, bb)} + ${p(1 - i.bet.F)} × (${p(i.bet.eqCalled * i.realization)} × ${f(pot + 2 * b, bb)} − ${f(b, bb)}) = ${sgn(i.bet.ev)}bb.`,
    })
  }
  steps.push({
    title: `${i.bet ? '4' : '2'}. EV of checking`,
    text:
      `Checking keeps the pot at ${f(pot, bb)}bb and you realize ${p(i.equity * i.realization)} of it: ${p(i.equity * i.realization)} × ${f(pot, bb)} = ${sgn(i.checkEV)}bb. ` +
      `Bet if the bet's EV is higher than the check's EV. ` +
      (i.ip ? 'In position you can check back safely and still see a free card.' : 'Out of position, checking gives villain a free card and the choice to bet, so betting is a little better than the raw numbers say.'),
  })
  return steps
}

export interface PushFoldInput {
  bb: number
  pot: number
  effStack: number
  extra: number // chips added by the shove
  callPct: number
  F: number
  equity: number
  ev: number
  effBB: number
}

export function howToShove(i: PushFoldInput): HowToStep[] {
  const { bb } = i
  return [
    {
      title: '1. How often does the big blind fold?',
      text:
        `Against a ${f(i.effStack, bb)}bb shove the big blind should call about ${i.callPct.toFixed(0)}% of hands (pot odds make it call wide, but not everything). ` +
        `So the big blind folds 100% − ${i.callPct.toFixed(0)}% = ${p(i.F)} of the time and you win the blinds (${f(i.pot, bb)}bb).`,
    },
    {
      title: '2. What happens when you are called?',
      text:
        `Your hand has about ${p(i.equity)} equity against the calling range. The final pot is 2 × ${f(i.effStack, bb)} = ${f(2 * i.effStack, bb)}bb and you added ${f(i.extra, bb)}bb to get there.`,
    },
    {
      title: '3. Combine',
      text:
        `EV(shove) = fold% × blinds + call% × (equity × final pot − chips added) = ${p(i.F)} × ${f(i.pot, bb)} + ${p(1 - i.F)} × (${p(i.equity)} × ${f(2 * i.effStack, bb)} − ${f(i.extra, bb)}) = ${sgn(i.ev)}bb. ` +
        `Folding is 0bb. Shove if the shove's EV is above 0.`,
    },
    {
      title: 'Memory aids',
      text:
        `Rule of thumb: the percentage of hands to shove is roughly 600 ÷ your stack in bb (${i.effBB.toFixed(0)}bb → about ${Math.min(100, Math.round(600 / i.effBB))}%). ` +
        `Fold equity is the reason: the shorter you are, the more the blinds are worth, so each fold is worth more.`,
    },
  ]
}

export interface CallShoveInput {
  bb: number
  pot: number
  toCall: number
  equity: number
  required: number
  rangePct: number
  ev: number
}

export function howToCallShove(i: CallShoveInput): HowToStep[] {
  const { bb } = i
  return [
    {
      title: '1. Price',
      text: `Calling costs ${f(i.toCall, bb)}bb to win a pot of ${f(i.pot, bb)}bb (the pot after you call is ${f(i.pot + i.toCall, bb)}bb). Break-even equity = ${f(i.toCall, bb)} ÷ ${f(i.pot + i.toCall, bb)} = ${p(i.required)}.`,
    },
    {
      title: '2. Villain\'s range',
      text: `A short stack shoves wide, about ${i.rangePct.toFixed(0)}% of hands here. Compare your hand with that whole range, not with the best hand it could hold.`,
    },
    {
      title: '3. Compare',
      text: `Your equity against that range is about ${p(i.equity)}. EV(call) = ${p(i.equity)} × ${f(i.pot + i.toCall, bb)} − ${f(i.toCall, bb)} = ${sgn(i.ev)}bb. Call if positive, fold if negative; ${p(i.equity)} vs ${p(i.required)} needed.`,
    },
  ]
}

export interface PreflopInput {
  bb: number
  cls: string
  pct: number
  raiseLimit: number
  callLimit: number
  spot: string
  isButton: boolean
  raisesBefore: number
  pot: number
  toCall: number
  openTo: number // chips of the raise being faced (0 when none)
}

export function howToPreflop(i: PreflopInput): HowToStep[] {
  const { bb } = i
  const combos = i.cls.length === 2 ? 6 : i.cls.endsWith('s') ? 4 : 12
  const above = Math.round((i.pct / 100) * 1326)
  const rankText =
    i.pct <= 50
      ? `About ${above} combos rank above it, so it sits in the top ${i.pct.toFixed(0)}% of hands (${above} ÷ 1,326).`
      : `About ${above} of the 1,326 combos rank above it (${above} ÷ 1,326 = ${i.pct.toFixed(0)}%), so it is stronger than only about ${(100 - i.pct).toFixed(0)}% of hands.`
  const sbFirst = i.isButton && i.raisesBefore === 0
  const steps: HowToStep[] = [
    {
      title: '1. Where does your hand rank?',
      text:
        `There are 1,326 starting-hand combinations: 78 pairs (13 × 6), 312 suited (78 × 4) and 936 offsuit (78 × 12). ${i.cls} has ${combos}. ${rankText} ` +
        `The ranking uses equity against a random hand (plus a small bonus for suited and connected hands). That is only a shortcut, because the real value of a hand depends on the range your opponent holds. ` +
        `Quick references: top 5% is 77+ and AJs+/AQo+; top 15% adds suited broadways and A9s+; top 50% is any ace, any pair, and most connected or suited hands.`,
    },
    {
      title: '2. Compare with the baseline for this spot',
      text: `${i.spot}: the baseline is to raise about the top ${i.raiseLimit.toFixed(0)}%${i.callLimit < 100 ? ` and continue up to about the top ${i.callLimit.toFixed(0)}%` : ', and complete or fold the rest'}. ${i.cls} ${i.pct <= 50 ? `is in the top ${i.pct.toFixed(0)}%` : `is stronger than only about ${(100 - i.pct).toFixed(0)}% of hands`}. These are reference frequencies from a simplified model, not a rule to raise everything above a line; solver strategies mix actions hand by hand.`,
    },
  ]
  if (i.toCall > 0) {
    const req = i.toCall / (i.pot + i.toCall)
    steps.push({
      title: sbFirst ? '3. Price check (completing for 0.5bb)' : '3. Price check',
      text:
        `Calling costs ${f(i.toCall, bb)}bb into a pot of ${f(i.pot, bb)}bb: break-even equity = ${f(i.toCall, bb)} ÷ ${f(i.pot + i.toCall, bb)} = ${p(req)}. ` +
        (sbFirst
          ? `This is only the raw break-even. You will have position after the flop, which helps you realize more of your equity, but the big blind can still raise your limp and then you decide again. `
          : `This is only the raw break-even. How much of your equity you actually realize depends on position, the type of hand (suited and connected hands realize more than offsuit gappers), stack depth and your opponent, so against a raise out of position you want more than this. `) +
        `A hand in your calling range usually has 35-45% against a wide opening range; against a 3-bet you need more because the range is much stronger.`,
    })
  } else if (i.isButton && i.raisesBefore === 0) {
    const risk = 2.5 - 0.5
    steps.push({
      title: '3. Steal math for a 2.5bb open',
      text:
        `You already posted 0.5bb. Opening to 2.5bb adds ${risk}bb to win the big blind (1bb). If you lost every time you were called, you would need the big blind to fold ${risk} ÷ (${risk} + 1) = ${p(risk / (risk + 1))}. ` +
        `You do not lose every time though: you win about 45-50% of called pots and act last, so a raise is profitable with most hands even when the big blind defends a lot. Smaller sizes need fewer folds.`,
    })
  }
  return steps
}

