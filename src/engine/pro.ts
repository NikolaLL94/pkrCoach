// Professional-level concepts, computed from the spot: board texture, SPR and geometric sizing,
// range-vs-range equity (range advantage / nuts advantage), hand buckets inside your own range,
// blockers, mixed-strategy frequencies, and how both ranges narrowed street by street.
// Everything is an estimate from inferred ranges; treat it as a way of THINKING, not as solver output.
import type { Card } from './cards'
import { RANK_CHARS, rankOf, suitOf } from './cards'
import { geometricFraction, spr as calcSpr } from './calc'
import type { HowToStep } from './howto'
import type { RangeStep } from './model'
import type { WeightedCombo } from './ranges'
import { adjustmentsVs } from './rangeCharts'
import { getStyle } from './styles'

const p0 = (x: number): string => `${(x * 100).toFixed(0)}%`
const bbf = (chips: number, bb: number): string => {
  const v = chips / bb
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}

// ---------------------------------------------------------------- board texture

export interface Texture {
  label: 'dry' | 'semi-wet' | 'wet'
  paired: boolean
  summary: string
  sizing: string
  score: number
}

export function boardTexture(board: readonly Card[]): Texture {
  const suits = [0, 0, 0, 0]
  const rankCount = new Map<number, number>()
  for (const c of board) {
    suits[suitOf(c)]!++
    rankCount.set(rankOf(c), (rankCount.get(rankOf(c)) ?? 0) + 1)
  }
  const maxSuit = Math.max(...suits)
  const paired = [...rankCount.values()].some((n) => n >= 2)
  const trips = [...rankCount.values()].some((n) => n >= 3)

  // flush potential: monotone / four-flush boards are the wettest; a mere two-tone board still has flush draws
  const flushScore = maxSuit >= 4 ? 3.5 : maxSuit === 3 ? (board.length === 3 ? 3.5 : 2.5) : maxSuit === 2 && board.length < 5 ? 1.2 : 0
  const ranks = new Set<number>([...rankCount.keys()])
  if (ranks.has(12)) ranks.add(-1) // the ace plays low
  let window = 0
  for (let start = -1; start <= 8; start++) {
    let cnt = 0
    for (let r = start; r < start + 5; r++) if (ranks.has(r)) cnt++
    window = Math.max(window, cnt)
  }
  // three ranks packed into a span of four (e.g. 9-8-7, Q-J-9) make far more straight draws than loosely spaced ones
  let tight = 0
  for (let start = -1; start <= 9; start++) {
    let cnt = 0
    for (let r = start; r < start + 4; r++) if (ranks.has(r)) cnt++
    tight = Math.max(tight, cnt)
  }
  const straightScore = window >= 4 ? 3 : tight >= 3 ? 2.6 : window === 3 ? 2 : window === 2 ? 0.8 : 0
  let score = flushScore + straightScore
  if (paired) score -= 0.8
  const label: Texture['label'] = score < 1 ? 'dry' : score <= 3.2 ? 'semi-wet' : 'wet'

  const high = RANK_CHARS[Math.max(...[...rankCount.keys()])]!
  const flushText =
    maxSuit >= 4 ? 'four to a flush' : maxSuit === 3 ? (board.length === 3 ? 'monotone' : 'three to a flush') : maxSuit === 2 && board.length < 5 ? 'two-tone' : 'rainbow'
  const connText = window >= 4 ? 'very connected' : window === 3 ? 'connected' : window === 2 ? 'slightly connected' : 'disconnected'
  const pairText = trips ? ', trips on board' : paired ? ', paired' : ''
  const summary = `${high}-high, ${flushText}, ${connText}${pairText}: ${label}.`

  let sizing: string
  if (trips || (paired && label === 'dry')) {
    sizing = 'Paired, static boards give few draws to charge, so bet small and often with your range advantage (about 25-33% pot) and keep big bets for the polarized spots.'
  } else if (label === 'dry') {
    sizing = 'Dry board: draws are scarce, so small bets (about 25-33% pot) work with a wide range. Big bets only make sense with a polarized range.'
  } else if (label === 'semi-wet') {
    sizing = 'Semi-wet board (some flush or straight draws are possible): medium bets (about 50% pot) balance value, protection and fold equity, and you should expect some draws to call.'
  } else {
    sizing = 'Wet board: opponents hold many draws, so bet larger (about 66-75% pot or more) to charge them, and expect more calls and raises. Check more often with medium-strength hands that do not like facing a raise.'
  }
  return { label, paired, summary, sizing, score }
}

// ---------------------------------------------------------------- helpers

function weightSum(combos: readonly WeightedCombo[], pred: (c: WeightedCombo) => boolean): number {
  let s = 0
  for (const c of combos) if (pred(c)) s += c.w
  return s
}

const key = (a: number, b: number): number => Math.min(a, b) * 52 + Math.max(a, b)

export function timelineText(label: string, steps: RangeStep[]): string {
  if (!steps.length) return `${label}: no actions yet, so the range is every hand (100%).`
  const parts = steps.map((s) => `${s.street} ${s.desc} → ${s.pct < 10 ? s.pct.toFixed(1) : s.pct.toFixed(0)}% of hands`)
  return `${label}: start 100% → ${parts.join(' → ')}.`
}

export interface MixOption {
  label: string
  key: string
  ev: number
}

/** Frequencies for close spots. Weights come from a softmax of EV with a temperature tied to the pot. */
export function mixFrequencies(options: MixOption[], potBB: number): { label: string; key: string; pct: number }[] {
  const sorted = [...options].sort((a, b) => b.ev - a.ev)
  const top = sorted.slice(0, 3)
  const tau = Math.max(0.06, potBB * 0.025)
  const w = top.map((o) => Math.exp((o.ev - top[0]!.ev) / tau))
  const sum = w.reduce((a, b) => a + b, 0)
  return top.map((o, i) => ({ label: o.label, key: o.key, pct: Math.round((w[i]! / sum) * 100) })).filter((x) => x.pct >= 5)
}

export function isCloseSpot(options: MixOption[], potBB: number): boolean {
  if (options.length < 2) return false
  const sorted = [...options].sort((a, b) => b.ev - a.ev)
  const gap = sorted[0]!.ev - sorted[1]!.ev
  return gap < Math.max(0.12, potBB * 0.03)
}

// ---------------------------------------------------------------- the postflop pro view

export interface ProInput {
  board: Card[]
  hole: [Card, Card]
  street: 'flop' | 'turn' | 'river'
  bb: number
  pot: number // chips
  effStackBehind: number // chips
  ip: boolean
  villainCombos: WeightedCombo[] // villain's estimated range (not filtered for your cards)
  heroCombos: WeightedCombo[] // your range as villain sees it
  strength: Float32Array // equity vs a random hand on this board for each combo (key = low*52+high)
  rangeEq: number // equity of your range vs villain's range
  villainTrace: RangeStep[]
  heroTrace: RangeStep[]
  options: MixOption[]
  chosenKey: string
  styleId?: string
  facingBet: boolean
}

const STREETS_LEFT = { flop: 3, turn: 2, river: 1 } as const

/** The numbers behind the pro steps, so other parts of the coach can quote them. */
export interface ProFacts {
  rangeEq: number
  heroNuts: number
  vilNuts: number
  sprNow: number | null
  bucket: string // e.g. 'upper-middle of your range'
  bucketPct: number // share of your range your hand beats
  texture: string
  close: boolean
  mix: string | null
}

export interface ProResult {
  steps: HowToStep[]
  facts: ProFacts
}

export function proPostflop(i: ProInput): ProResult {
  const steps: HowToStep[] = []
  let sprFact: number | null = null
  let bucketName = ''
  let bucketPctile = 0
  let mixFact: string | null = null
  const { bb } = i
  const potBB = i.pot / bb

  // 1. both ranges, street by street
  steps.push({
    sec: 'R',
    title: 'Hand reading: how the ranges narrowed',
    text:
      `${timelineText("Villain's range", i.villainTrace)} ` +
      `${timelineText('What villain thinks you have', i.heroTrace)} ` +
      `Pros do this on every street: each action removes the hands that would not have played that way. Narrow villain's range before you decide, and remember that villain is doing the same to yours.`,
  })

  // 2. range advantage / nuts advantage
  const nutThr = 0.9
  const heroTotal = weightSum(i.heroCombos, () => true) || 1
  const vilTotal = weightSum(i.villainCombos, () => true) || 1
  const heroNuts = weightSum(i.heroCombos, (c) => i.strength[key(c.a, c.b)]! >= nutThr) / heroTotal
  const vilNuts = weightSum(i.villainCombos, (c) => i.strength[key(c.a, c.b)]! >= nutThr) / vilTotal
  const rangeAdv = i.rangeEq
  const rangeEq = i.rangeEq
  let adviceRA: string
  if (rangeAdv >= 0.54 && heroNuts >= vilNuts + 0.03) {
    adviceRA = 'You have both range advantage and nuts advantage: you can bet big and often, and threaten all-in on later streets.'
  } else if (rangeAdv >= 0.54) {
    adviceRA = 'You have range advantage but not much more of the very strongest hands: bet small and often with most of your range (it denies equity cheaply) and keep sizing modest.'
  } else if (rangeAdv <= 0.46 && vilNuts > heroNuts + 0.03) {
    adviceRA = "Villain has the advantage in both range strength and the very best hands: check more, defend with your best medium hands, and avoid building a big pot without a strong holding."
  } else if (rangeAdv <= 0.46) {
    adviceRA = 'Villain has the stronger range overall, though you still hold some strong hands: bet less often, but when you do, mix in value and a few semi-bluffs.'
  } else if (heroNuts >= vilNuts + 0.04) {
    adviceRA = 'Ranges are about even in raw equity, but you have more very strong hands (nuts advantage): a polarized bet (big value + bluffs) is natural.'
  } else {
    adviceRA = 'The ranges are close to even here: play your specific hand and the opponent, not the board.'
  }
  steps.push({
    sec: 'R',
    title: 'Range advantage and nuts advantage',
    text:
      `Your range has ${p0(rangeAdv)} equity against villain's on this board (50% = even). ` +
      `${p0(heroNuts)} of your range is very strong (top 10% of hands on this board) versus ${p0(vilNuts)} of villain's. ${adviceRA}`,
  })

  // 3. board texture and sizing
  const tex = boardTexture(i.board)
  steps.push({
    sec: 'R',
    title: 'Board texture and bet sizing',
    text: `${tex.summary} ${tex.sizing}`,
  })

  // 4. SPR and geometric sizing
  if (i.effStackBehind > 0 && i.pot > 0) {
    const sprNow = calcSpr(i.effStackBehind, i.pot)
    sprFact = sprNow
    const left = STREETS_LEFT[i.street]
    const f = geometricFraction(sprNow, left)
    let commit: string
    if (sprNow <= 3) commit = 'Low SPR: top pair or better is usually committed, and one or two bets finish the stack.'
    else if (sprNow <= 6) commit = 'Medium SPR: strong top pair and better can stack off; weaker pairs prefer a smaller pot.'
    else if (sprNow <= 13) commit = 'High SPR: one pair is not strong enough to stack off against a coherent line; two pair or better, or a big draw, is.'
    else commit = 'Very high SPR: only near-nuts hands want all the chips in, so keep the pot small with medium hands.'
    steps.push({
      sec: 'P',
      title: 'Stack-to-pot ratio and geometric sizing',
      text:
        `SPR = ${bbf(i.effStackBehind, bb)}bb behind ÷ ${bbf(i.pot, bb)}bb pot = ${sprNow.toFixed(1)}. ${commit} ` +
        `If you want the stacks in by the river, betting the same fraction on each of the ${left} remaining street${left > 1 ? 's' : ''} needs about ${p0(f)} of the pot each time ` +
        `(formula: ((1 + 2 × SPR)^(1/${left}) − 1) ÷ 2). Plan bet sizes backwards from the stack so the river is a natural all-in.`,
    })
  }

  // 5. hand bucket inside your own range
  const hKey = key(i.hole[0], i.hole[1])
  const hs = i.strength[hKey]!
  let below = 0
  for (const c of i.heroCombos) {
    const sc = i.strength[key(c.a, c.b)]!
    if (sc < hs - 1e-6) below += c.w
    else if (Math.abs(sc - hs) <= 1e-6) below += c.w * 0.5
  }
  const pctile = below / heroTotal
  let bucket: string
  let plan: string
  if (pctile >= 0.9) {
    bucket = 'the top of your range (nutted / very strong)'
    plan = i.facingBet ? 'Raise or call to keep villain\'s worse hands in; at high SPR consider slow-playing only if villain bets often.' : 'Bet for value and size up: this is a hand you want to build the pot with.'
  } else if (pctile >= 0.65) {
    bucket = 'the upper-middle of your range (value / strong bluff-catcher)'
    plan = i.facingBet ? 'Usually a call. Raise only for protection or against a likely bluffer.' : 'A value bet with a smaller size, or a check-call line if villain bluffs a lot.'
  } else if (pctile >= 0.35) {
    bucket = 'the middle of your range (showdown value / bluff-catcher)'
    plan = i.facingBet ? 'A bluff-catcher: call against enough bluffs, fold against a value-heavy line. Do not raise.' : 'Check and showdown. Betting turns your hand into a bluff that only better hands call.'
  } else {
    bucket = 'the bottom of your range (air or a draw)'
    plan = i.facingBet ? 'Fold unless the draw has enough equity and implied odds; do not call to "see what happens".' : 'Check, or choose it as a bluff if it has good blockers or draw equity (semi-bluff).'
  }
  bucketName = bucket
  bucketPctile = pctile
  steps.push({
    sec: 'R',
    title: 'Where your hand sits in your own range',
    text:
      `Compared with every hand your line could contain, your hand is stronger than about ${p0(pctile)} of them, so it is in ${bucket}. ${plan} ` +
      `Pros bucket the hand first (value / bluff-catcher / bluff), then choose the action and the size.`,
  })

  // 6. blockers
  const strongThr = 0.8
  const weakThr = 0.4
  const blocksAny = (c: WeightedCombo): boolean => c.a === i.hole[0] || c.a === i.hole[1] || c.b === i.hole[0] || c.b === i.hole[1]
  const strongAll = weightSum(i.villainCombos, (c) => i.strength[key(c.a, c.b)]! >= strongThr)
  const strongBlocked = weightSum(i.villainCombos, (c) => i.strength[key(c.a, c.b)]! >= strongThr && blocksAny(c))
  const weakAll = weightSum(i.villainCombos, (c) => i.strength[key(c.a, c.b)]! < weakThr)
  const weakBlocked = weightSum(i.villainCombos, (c) => i.strength[key(c.a, c.b)]! < weakThr && blocksAny(c))
  const baseline = 1 - (1225 / 1326) // two cards remove about 7.6% of random combos
  if (strongAll > 0.5 && weakAll > 0.5) {
    const sb = strongBlocked / strongAll
    const wb = weakBlocked / weakAll
    let read = ''
    if (sb > baseline + 0.1 && sb > wb) {
      read = 'You block more of his strong hands than his weak ones: his bet is more likely a bluff than usual, so this hand is better at calling and at bluffing than its raw strength suggests.'
    } else if (wb > baseline + 0.1 && wb > sb) {
      read = 'You block his weak hands and bluffs more than his strong ones: fewer bluffs remain, so be more willing to fold as a bluff-catcher and less willing to bluff yourself.'
    } else {
      read = 'Your cards remove about an average share of both: blockers are not a deciding factor here.'
    }
    steps.push({
      sec: 'R',
      title: 'Blockers',
      text:
        `A random pair of cards blocks about ${p0(baseline)} of any range. Your hand blocks ${p0(sb)} of villain's strongest combos and ${p0(wb)} of his weakest. ${read}`,
    })
  }

  // 7. close spot: mix
  const potForMix = Math.max(potBB, 1)
  if (isCloseSpot(i.options, potForMix)) {
    const mix = mixFrequencies(i.options, potForMix)
    const chosen = i.options.find((o) => o.key === i.chosenKey)
    mixFact = mix.map((m) => `${m.label} ${m.pct}%`).join(', ')
    steps.push({
      sec: 'T',
      title: 'Close decision: a mixed strategy',
      text:
        `The top options are within a few hundredths of a big blind, so a solver would mix them: about ${mix.map((m) => `${m.label} ${m.pct}%`).join(', ')}. ` +
        `Pros randomize close spots (use the seconds on the clock, or the suit of a card) so they cannot be exploited.` +
        (chosen ? ` Your choice (${chosen.label}) is fine here.` : ''),
    })
  }

  // 8. exploit the opponent
  if (i.styleId) {
    const st = getStyle(i.styleId)
    const notes: string[] = []
    if (st.callMargin <= -0.08) notes.push('This player calls too wide: bluff less, and bet your medium-strength hands for value more often and bigger.')
    if (st.callMargin >= 0.05) notes.push('This player folds too much to pressure: bluff more often, c-bet and fire a second barrel with draws.')
    if (st.bluff >= 0.45) notes.push('This player bluffs a lot: widen your bluff-catching range and check-call with medium hands rather than raising.')
    if (st.bluff <= 0.1) notes.push('This player rarely bluffs: fold your bluff-catchers to large bets, especially on the river.')
    if (st.raiseFreq >= 0.25) notes.push('This player raises often: avoid thin value bets you cannot call a raise with, and slow-play only your strongest hands.')
    if (st.cbet >= 0.75) notes.push('This player c-bets nearly always, so its c-bet range is weak: float and check-raise more.')
    if (st.cbet <= 0.45) notes.push('This player c-bets rarely: when it does bet, its range is strong, so respect it.')
    if (notes.length) {
      steps.push({
        sec: 'I',
        title: `Exploiting this opponent (${st.name})`,
        text: `${notes.join(' ')} The best strategy against a leaky player is not the balanced one: deviate in the direction that wins the most, then re-balance if it adjusts.`,
      })
    }
  }
  return {
    steps,
    facts: {
      rangeEq, heroNuts, vilNuts, sprNow: sprFact, bucket: bucketName, bucketPct: bucketPctile,
      texture: tex.label, close: mixFact !== null, mix: mixFact,
    },
  }
}

/** Pro notes that apply to preflop decisions: position, sizing and exploitation. */
export function proPreflop(styleId: string | undefined, isButton: boolean, effBB: number): HowToStep[] {
  const steps: HowToStep[] = []
  steps.push({
    sec: 'P',
    title: 'Position and stack depth',
    text: isButton
      ? 'On the button you act last on every later street, so your hands realize more equity: that is why the button range is so wide. The deeper the stacks, the more position and hand playability (suited, connected hands) are worth.'
      : `Out of position you realize less equity, so defend with hands that play well (suited, connected, pairs) and fold the weakest offsuit hands. ${effBB > 40 ? 'At these depths the 3-bet and 4-bet ranges matter more than calling.' : 'At shorter stacks the pot odds are better but flexibility is limited; shoving and folding gain weight.'}`,
  })
  if (styleId) {
    const st = getStyle(styleId)
    steps.push({
      sec: 'I',
      title: `Exploiting this opponent (${st.name})`,
      text: `${adjustmentsVs(st).join(' ')} Pros keep a balanced baseline and then move away from it only as far as the opponent's leaks justify.`,
    })
  }
  return steps
}
