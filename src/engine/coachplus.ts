// The "talking" part of the coach: the story of the hand, what the headline numbers mean in plain English,
// and a tactical plan with if-then branches for the next street.
import { cardsToString } from './cards'
import type { HandState, Seat, Street } from './game'
import { describeAction, other } from './game'
import type { HowToStep } from './howto'

const f1 = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1))
const p0 = (x: number): string => `${(x * 100).toFixed(0)}%`

// ---------------------------------------------------------------- P: where am I, what happened

export function storyOf(state: HandState, hero: Seat): string {
  const bb = state.bb
  const who = (s: Seat) => (s === hero ? 'You' : 'Villain')
  const parts: string[] = []
  const btn = who(state.button)
  const bigBlind = who(other(state.button))
  parts.push(`Preflop: ${btn} (button) ${btn === 'You' ? 'post' : 'posts'} ${f1(state.sb / bb)}bb and ${bigBlind.toLowerCase()} (big blind) ${bigBlind === 'You' ? 'post' : 'posts'} 1bb.`)
  let street: Street | '' = 'preflop'
  for (const a of state.actions) {
    if (a.street !== street) {
      street = a.street
      const n = street === 'flop' ? 3 : street === 'turn' ? 4 : 5
      parts.push(`${street[0]!.toUpperCase()}${street.slice(1)} [${cardsToString(state.board.slice(0, n))}]:`)
    }
    parts.push(`${who(a.seat)} ${describeAction(a, bb)}.`)
  }
  return parts.join(' ')
}

export interface SpotInput {
  state: HandState
  hero: Seat
  effBB: number
  potBB: number
  sprNow: number | null
  isButton: boolean
}

export function spotStep(i: SpotInput): HowToStep {
  const pos = i.isButton
    ? 'You are on the button (small blind): you act first before the flop but LAST on every later street, so you are in position.'
    : 'You are the big blind: you act last before the flop but FIRST on every later street, so you are out of position.'
  const sprText = i.sprNow !== null ? ` Stack-to-pot ratio (SPR) is ${i.sprNow.toFixed(1)}.` : ''
  return {
    sec: 'P',
    title: 'The spot and the story so far',
    text:
      `${pos} Effective stack ${f1(i.effBB)}bb (the smaller stack is all that can be won or lost), pot ${f1(i.potBB)}bb.${sprText} ` +
      `The story: ${storyOf(i.state, i.hero)} ` +
      `Always start here: position, depth and the line so far decide which plans are available before you think about your cards.`,
  }
}

// ---------------------------------------------------------------- R and O: what the numbers mean

export interface NumbersInput {
  rangePct: number
  equity: number
  required: number | null
  street: Street
  /** equity against only the strongest half of villain's estimated range */
  equityTight: number | null
  /** bb you can win/lose for context */
  toCallBB: number
}

function equityBand(eq: number): string {
  if (eq >= 0.8) return 'a crushing favourite'
  if (eq >= 0.65) return 'a clear favourite'
  if (eq >= 0.52) return 'slightly ahead'
  if (eq >= 0.4) return 'roughly even to a small underdog'
  if (eq >= 0.25) return 'a clear underdog'
  return 'a big underdog'
}

export function numbersExplainer(i: NumbersInput): HowToStep[] {
  const combos = Math.round((i.rangePct / 100) * 1326)
  const rangeKind =
    i.rangePct <= 8 ? 'a very narrow, very strong range (premium hands only)'
    : i.rangePct <= 20 ? 'a narrow, strong range'
    : i.rangePct <= 40 ? 'a medium-strength range'
    : i.rangePct <= 65 ? 'a wide range'
    : 'almost any hand'
  const rangeStep: HowToStep = {
    sec: 'R',
    title: `What "villain's range ~${i.rangePct.toFixed(0)}%" means`,
    text:
      `The coach never sees villain's cards. From the way he has played this hand it works out which starting hands he would play like this, and ${i.rangePct.toFixed(0)}% says he holds one of the strongest ${i.rangePct.toFixed(0)}% of all 1,326 possible hands: about ${combos} combinations, ${rangeKind}. ` +
      `Scale: 100% is any two cards, 50% is the best half, about 10% is pairs from 77 up plus the best ace hands and KQs, about 5% is 99+ and AK/AQs. ` +
      `Every aggressive action narrows it and every check or call removes his strongest hands, which is why the percentage shrinks as the hand goes on. ` +
      `It is an inference from betting patterns, not a read of his actual cards: a real player who is tighter than this makes your hand worse, and a looser one makes it better.`,
  }
  const need = i.required !== null ? ` To call ${i.toCallBB > 0 ? `${f1(i.toCallBB)}bb ` : ''}you need ${p0(i.required)}, so ${i.equity >= i.required ? `you have ${((i.equity - i.required) * 100).toFixed(0)} points of cushion` : `you are ${((i.required - i.equity) * 100).toFixed(0)} points short`}.` : ''
  const sens =
    i.equityTight !== null && Math.abs(i.equity - i.equityTight) >= 0.02
      ? ` Stress test: if villain is actually tighter and holds only the strongest half of that range, your equity becomes ${p0(i.equityTight)}${i.required !== null ? ` (${i.equityTight >= i.required ? 'still enough' : 'no longer enough'} for the price)` : ''}. When the answer flips between the two, the spot is close and depends on how much you trust the read.`
      : ''
  const oddsStep: HowToStep = {
    sec: 'O',
    title: `What "your equity ${p0(i.equity)}" means`,
    text:
      `Equity is your share of the pot if the remaining cards were dealt out thousands of times against hands from villain's range (each hand weighted by how likely he is to have it; ties count half). ` +
      `${p0(i.equity)} means you win about ${Math.round(i.equity * 100)} of every 100 deals: you are ${equityBand(i.equity)}. ` +
      `${i.street === 'river' ? 'On the river no cards are left, so this is exactly the share of his range that you beat.' : 'Before the river it includes the chance that either of you improves.'}` +
      need +
      sens +
      ` It is not a promise for this hand: even at ${p0(i.equity)} you lose the other ${Math.round((1 - i.equity) * 100)} times, and decisions are judged by whether the long-run math is right, not by one result.`,
  }
  return [rangeStep, oddsStep]
}

/** Strongest-half sensitivity combos. `strength` is equity-vs-random per combo (key = low*52+high). */
export function tightestHalf<T extends { a: number; b: number; w: number }>(combos: readonly T[], strength: Float32Array): T[] {
  const sorted = [...combos].sort((x, y) => strength[Math.min(y.a, y.b) * 52 + Math.max(y.a, y.b)]! - strength[Math.min(x.a, x.b) * 52 + Math.max(x.a, x.b)]!)
  const total = sorted.reduce((s, c) => s + c.w, 0)
  const out: T[] = []
  let acc = 0
  for (const c of sorted) {
    out.push(c)
    acc += c.w
    if (acc >= total / 2) break
  }
  return out
}

// ---------------------------------------------------------------- T: plan

export interface PlanInput {
  street: Street
  facingBet: boolean
  potBB: number
  toCallBB: number
  equity: number
  required: number | null
  best: { key: string; label: string; ev: number | null }
  second: { label: string; ev: number | null } | null
  bucket: string | null
  texture: string | null
  ip: boolean
  sprNow: number | null
  outs: number | null
  close: boolean
}

export function planPostflop(i: PlanInput): HowToStep[] {
  const steps: HowToStep[] = []
  const bestEV = i.best.ev !== null ? `${i.best.ev >= 0 ? '+' : ''}${i.best.ev.toFixed(2)}bb` : 'n/a'
  const gap = i.best.ev !== null && i.second && i.second.ev !== null ? i.best.ev - i.second.ev : null
  steps.push({
    sec: 'T',
    title: 'Recommended play',
    text:
      `${i.best.label} (estimated ${bestEV}).` +
      (i.second ? ` Next best: ${i.second.label}${i.second.ev !== null ? ` (${i.second.ev >= 0 ? '+' : ''}${i.second.ev.toFixed(2)}bb)` : ''}.` : '') +
      (gap !== null ? ` The gap is ${gap.toFixed(2)}bb, so ${i.close ? 'this is a close spot where either action is fine and a solver would mix them' : 'the best line is clear'}.` : '') +
      (i.texture && i.street !== 'river' ? ` On this ${i.texture} board ${i.texture === 'wet' ? 'bigger bets charge the draws' : i.texture === 'dry' ? 'small bets are enough' : 'a medium size is right'}.` : ''),
  })

  // if-then branches
  const k = i.best.key
  let plan: string
  const river = i.street === 'river'
  if (k === 'fold') {
    plan = 'Fold and move on: paying to "see what happens" loses money when your equity is below the price. Note which cards would have changed the answer, and keep the chips for a better spot.'
  } else if (i.facingBet && k === 'call') {
    plan = river
      ? `This is the last decision: calling wins the pot ${p0(i.equity)} of the time against his estimated range and the price needs ${i.required !== null ? p0(i.required) : 'less'}. After the call there is nothing more to plan.`
      : `Call, then re-run the numbers on the next card. ${i.outs !== null && i.outs > 0 ? `About ${i.outs} cards improve you: if one comes, bet or raise for value; ` : 'If a card improves your hand, bet or raise for value; '}` +
        `if a blank comes and he bets again, recalculate the price (a pot-size bet needs 33%, a half-pot bet 25%) and fold when your equity is short. ${i.ip ? 'In position you can also check back a blank and take the free card.' : 'Out of position, expect to check-call or check-fold the next street.'}`
  } else if (i.facingBet && (k === 'shove' || k.startsWith('raise'))) {
    plan = river
      ? 'Raising on the river is a value raise or a pure bluff: only do it with hands that beat what calls, or with hands that cannot win otherwise. If he re-raises, your hand has to be strong.'
      : `Raise to charge draws and deny equity. If he calls, keep betting the cards that keep your range ahead and give up on cards that help him; if he re-raises, compare your equity with the new price before continuing (${i.bucket ? `your hand is in ${i.bucket}` : 'use your hand bucket'}).`
  } else if (!i.facingBet && (k === 'shove' || k.startsWith('raise'))) {
    plan = river
      ? 'Bet for value if worse hands call, or as a bluff with a hand that cannot win at showdown. A bet that only better hands call loses money.'
      : `Bet now and plan the next street: if he calls, keep betting on cards that favour your range and with hands that still have value or equity; if he check-raises, use the price formula (call ÷ pot after call) and your bucket to decide. ${i.sprNow !== null && i.sprNow < 4 ? 'The low SPR means the stacks will go in soon, so be sure you are happy to commit.' : ''}`
  } else {
    plan = river
      ? 'Check and take the showdown: betting would turn your hand into a bluff that only better hands call.'
      : `Check ${i.ip ? 'back to control the pot and see a free card' : 'and let villain act'}. If he bets, decide by price: call when your equity beats the required percentage, raise as a semi-bluff only with real draw equity, and fold hands with neither.`
  }
  steps.push({ sec: 'T', title: 'If-then plan', text: plan.trim() })

  // trap to avoid
  let trap: string
  if (i.facingBet && i.required !== null && i.equity < i.required) {
    trap = 'Trap: calling because "the pot is big" or "he might be bluffing". Pot size is already inside the pot-odds number; if the equity is short, the call loses money however large the pot is.'
  } else if (!i.facingBet && i.equity >= 0.62 && k === 'check') {
    trap = 'Trap: checking strong hands too often. Slow-playing gives free cards and gives up value; bet unless villain is very likely to bluff into you.'
  } else if (i.equity >= 0.8) {
    trap = 'Trap: playing a huge favourite too passively. The question is not whether you are ahead but how to get paid: choose the size worse hands will still call.'
  } else if (i.sprNow !== null && i.sprNow > 8) {
    trap = 'Trap: stacking off with one pair at a high SPR. Deep stacks reward strong hands; keep the pot small with medium hands.'
  } else {
    trap = 'Trap: deciding from the result of previous hands or from your gut. Re-run the same checklist each time: position, range, odds, format, insight, tactics.'
  }
  steps.push({ sec: 'T', title: 'Common trap here', text: trap })
  return steps
}

export interface PreflopPlanInput {
  expected: string // raise | call | check | fold | shove
  cls: string
  pct: number
  raiseLimit: number
  callLimit: number
  raisesBefore: number
  isButton: boolean
  effBB: number
}

export function planPreflop(i: PreflopPlanInput): HowToStep[] {
  const action =
    i.expected === 'raise' ? `Raise: ${i.cls} (top ${i.pct.toFixed(0)}%) is inside the raising range (top ${i.raiseLimit.toFixed(0)}%).`
    : i.expected === 'call' ? `Call: ${i.cls} (top ${i.pct.toFixed(0)}%) is in the continuing range (top ${i.callLimit.toFixed(0)}%) but not strong enough to raise.`
    : i.expected === 'check' ? `Check: ${i.cls} has no need to raise here; take the free flop.`
    : `Fold: ${i.cls} (top ${i.pct.toFixed(0)}%) is outside the continuing range (top ${i.callLimit.toFixed(0)}%).`
  let next: string
  if (i.expected === 'fold') {
    next = 'Fold without regret: the blinds are a small price, and calling out of position with the bottom of your range loses more than it saves.'
  } else if (i.raisesBefore === 0) {
    next = 'If villain folds, you win the blinds. If he calls, you will usually be in position: continue-bet on boards that favour your range (dry, high-card flops) and slow down on wet, connected flops. If he 3-bets, use the 4-bet / call / fold ranges for your hand.'
  } else if (i.raisesBefore === 1) {
    next = 'If you 3-bet and he folds you win the pot; if he 4-bets, continue only with the top of your range. If you call, you will be out of position: aim for boards that suit your hand and fold when the flop misses and he bets big.'
  } else {
    next = 'Facing a 3-bet or more the ranges are narrow: continue with the hands that have the equity for the price, and fold the rest rather than calling out of position with weak hands.'
  }
  return [
    { sec: 'T', title: 'Recommended play', text: action },
    { sec: 'T', title: 'If-then plan', text: next },
    {
      sec: 'T',
      title: 'Common trap here',
      text: i.isButton
        ? 'Trap: folding or limping the button. Heads-up the button wins by raising nearly everything and playing in position.'
        : 'Trap: defending too little, or defending with the wrong hands. The big blind gets a good price, so defend wide, but prefer suited and connected hands to weak offsuit ones.',
    },
  ]
}

export interface PushFoldPlanInput {
  bestKey: string
  facingAllIn: boolean
  effBB: number
  cls: string
}

export function planPushFold(i: PushFoldPlanInput): HowToStep[] {
  const t =
    i.bestKey === 'fold'
      ? `Fold ${i.cls}: it does not have the equity or the fold equity to be profitable here. Wait for a better hand, but remember the blinds keep coming (${i.effBB.toFixed(0)}bb leaves little time).`
      : i.facingAllIn
        ? `Call: the price is good enough for ${i.cls}. Once the chips are in, the hand plays itself; do not second-guess a correct call that loses.`
        : `Shove: ${i.cls} makes money from the folds and when called. If he folds you pick up the blinds; if he calls, you are playing for your stack with a hand that has enough equity. Next hand, note how he responded and adjust.`
  return [
    { sec: 'T', title: 'Recommended play', text: t },
    {
      sec: 'T',
      title: 'Common trap here',
      text: 'Trap: limping or min-raising at short stacks. At this depth most hands should shove or fold; anything in between gives villain a cheap way to push you around.',
    },
  ]
}
