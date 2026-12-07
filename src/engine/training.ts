// Modern (solver-era) training: think in frequencies, ranges and board patterns, with a pro-style routine.
import type { Card, Rng } from './cards'
import { cardsToString, fullDeck, shuffle } from './cards'
import { equityVsCombos } from './equity'
import { boardTexture } from './pro'
import { BASELINE, chartFor } from './rangeCharts'
import type { SpotId } from './rangeCharts'
import { classCombos, rangeToCombos, topPercentRange } from './ranges'
import { HAND_RANKING } from './rankings'

// ---------------------------------------------------------------- 1. preflop frequencies

export interface MixQuestion {
  spot: SpotId
  spotLabel: string
  scenario: string
  cls: string
  options: string[] // action names
  freq: number[] // equilibrium-style frequency of each option (sums to 1)
  mixed: boolean
}

const MIX_SPOTS: { spot: SpotId; label: string; scenario: string; options: ['raise' | 'call' | 'fold', string][] }[] = [
  { spot: 'btn-open', label: 'Button opens', scenario: 'You are on the button (small blind), 100bb deep, first to act.', options: [['raise', 'Raise to 2.5bb'], ['fold', 'Fold']] },
  { spot: 'bb-vs-open', label: 'Big blind vs open', scenario: 'You are in the big blind. The button opens to 2.5bb. 100bb deep.', options: [['raise', '3-bet to about 9bb'], ['call', 'Call'], ['fold', 'Fold']] },
  { spot: 'btn-vs-3bet', label: 'Button vs 3-bet', scenario: 'You opened on the button and the big blind 3-bets to about 9bb. 100bb deep.', options: [['raise', '4-bet to about 20bb'], ['call', 'Call'], ['fold', 'Fold']] },
]

export function makeMixQuestion(rng: Rng, only?: SpotId): MixQuestion {
  const defs = only ? MIX_SPOTS.filter((s) => s.spot === only) : MIX_SPOTS
  const def = defs[Math.floor(rng() * defs.length)]!
  const chart = chartFor(BASELINE, def.spot)
  const cells = chart.rows.flat()
  // half of the questions come from the interesting zone: hands with a mixed frequency or near a cutoff
  const mixedCells = cells.filter((c) => (c.raise > 0 && c.raise < 1) || (c.call > 0 && c.call < 1))
  const pool = rng() < 0.4 && mixedCells.length ? mixedCells : cells
  const cell = pool[Math.floor(rng() * pool.length)]!
  const freq = def.options.map(([k]) => (k === 'fold' ? Math.max(0, 1 - cell.raise - cell.call) : k === 'raise' ? cell.raise : cell.call))
  const sum = freq.reduce((a, b) => a + b, 0)
  const norm = freq.map((f) => f / sum)
  return { spot: def.spot, spotLabel: def.label, scenario: def.scenario, cls: cell.cls, options: def.options.map((o) => o[1]), freq: norm, mixed: norm.filter((f) => f > 0.02 && f < 0.98).length >= 2 }
}

export type MixGrade = 'best' | 'mix' | 'mistake'

/** Pros ask: is this action in the strategy at all? ≥ 50% is the main action, 15-50% is a legitimate mix, below is a mistake. */
export function gradeMix(q: MixQuestion, chosen: number): MixGrade {
  const f = q.freq[chosen]!
  const best = Math.max(...q.freq)
  if (f >= 0.5 || f >= best - 0.001) return 'best'
  if (f >= 0.15) return 'mix'
  return 'mistake'
}

export function mixExplain(q: MixQuestion): string {
  const parts = q.options.map((o, i) => `${o} ${Math.round(q.freq[i]! * 100)}%`)
  const chart = chartFor(BASELINE, q.spot)
  return `Baseline strategy for ${q.cls}: ${parts.join(' · ')}. ${q.mixed ? 'This hand sits on the edge of a range, so a mix is correct: pick the action by a randomiser, do not always do the same thing.' : 'This is a clear decision.'} (${chart.note})`
}

// ---------------------------------------------------------------- 2. flop trainer

export type FlopAnswer = 'small' | 'big' | 'check'

export interface FlopSpot {
  board: Card[]
  boardText: string
  texture: string
  /** the facts the answer is built from, in plain words */
  facts: string[]
  /** who the board favours */
  favours: 'you' | 'villain' | 'even'
  answer: FlopAnswer
  closeCall: FlopAnswer | null // an alternative that is also fine
  explain: string
}

const ANSWER_TEXT: Record<FlopAnswer, string> = {
  small: 'bet small (about 1/3 pot) with most of your range',
  big: 'bet big (about 2/3 pot) with strong hands and draws, and check the rest',
  check: 'check most of your range and bet selectively',
}

/**
 * Board-pattern model for the preflop raiser in position (button) against a big-blind caller, 100bb deep.
 * It encodes the standard solver tendencies: high, dry and paired boards favour the raiser (small bet, high frequency);
 * low and connected boards favour the caller (check more); connected boards with high cards give the raiser a nut
 * advantage (bigger bets). It is a rule-of-thumb model, not solver output.
 */
export function evaluateFlop(board: Card[]): FlopSpot {
  const ranks = board.map((c) => c % 13).sort((a, b) => b - a) // 12 = ace ... 0 = deuce
  const high = ranks[0]!
  const suits = new Map<number, number>()
  for (const c of board) suits.set(Math.floor(c / 13), (suits.get(Math.floor(c / 13)) ?? 0) + 1)
  const maxSuit = Math.max(...suits.values())
  const paired = new Set(ranks).size < 3
  const tex = boardTexture(board)
  const names = 'AKQJT98765432'
  const highName = names[12 - high]!
  const broadway = high >= 9 // J or higher
  const acesOrKings = high >= 11
  const facts = [
    `High card ${highName}${broadway ? ' (the raiser has more of these hands)' : high <= 6 ? ' (low board: the caller has more of these hands)' : ''}.`,
    `${maxSuit === 3 ? 'Monotone' : maxSuit === 2 ? 'Two-tone (flush draws possible)' : 'Rainbow (no flush draws)'}${paired ? ', paired' : ''}.`,
    `Texture: ${tex.label} (${tex.summary.toLowerCase().replace(/\.$/, '')}).`,
  ]
  let answer: FlopAnswer
  let closeCall: FlopAnswer | null = null
  let favours: FlopSpot['favours'] = 'even'
  let reason: string
  if (maxSuit === 3) {
    if (acesOrKings) { answer = 'small'; closeCall = 'check'; favours = 'you'; reason = 'On a high monotone board you have more of the top flushes, but flush-draw equity is shared: small bets, with plenty of checks.' }
    else { answer = 'check'; closeCall = 'small'; favours = 'villain'; reason = 'On a low monotone board the caller has flushes and flush draws as often as you: check most hands.' }
  } else if (paired) {
    answer = 'small'; favours = high >= 6 ? 'you' : 'even'
    reason = 'Paired boards are static: few draws, few strong hands. A small bet with a wide range works, because he rarely has a hand that hits.'
    if (high <= 5) closeCall = 'check'
  } else if (tex.label === 'dry') {
    if (high >= 10) { answer = 'small'; favours = 'you'; reason = 'A high, dry board favours the raiser: you hold more aces, kings and overpairs. Bet small and often; a small size needs few bluffs and gets calls from worse hands.' }
    else if (high >= 7) { answer = 'small'; closeCall = 'check'; favours = 'even'; reason = 'A middle, dry board is fairly even. A small bet is fine with a wide range, and mixing in checks is also right.' }
    else { answer = 'check'; closeCall = 'small'; favours = 'villain'; reason = 'A low, dry board has few draws but the caller has many of the small pairs and straights. You have less advantage: check more and bet selectively.' }
  } else if (broadway) {
    answer = 'big'; closeCall = 'small'; favours = 'you'
    reason = 'A connected board with high cards gives you the nut advantage (sets, top pairs, strong draws) and many draws exist, so bet bigger to charge them and check your weak hands.'
  } else {
    answer = 'check'; closeCall = 'big'; favours = 'villain'
    reason = 'A low, connected board favours the caller: he has more of the straights, two pairs and draws. Check most of your range; when you bet, bet big with strong hands and draws.'
  }
  const explain = `${facts.join(' ')} ${reason} Answer: ${ANSWER_TEXT[answer]}. Rule-of-thumb model of solver tendencies (not solver output): check exact frequencies in a solver before relying on them.`
  return { board, boardText: cardsToString(board), texture: tex.label, facts, favours, answer, closeCall, explain }
}

export function makeFlopSpot(rng: Rng): FlopSpot {
  const deck = shuffle(fullDeck(), rng)
  return evaluateFlop([deck[0]!, deck[1]!, deck[2]!])
}

// ---------------------------------------------------------------- 3. equity estimation

export interface EquityGuess {
  cls: string
  villain: string
  options: number[] // equity percentages
  answer: number // index
  value: number
  explain: string
}

export function makeEquityGuess(rng: Rng, exact: Record<string, number>): EquityGuess {
  const cls = HAND_RANKING[Math.floor(rng() * HAND_RANKING.length)]!
  const vsRange = rng() < 0.5
  let value: number
  let villain: string
  if (vsRange) {
    const pct = [15, 25, 40][Math.floor(rng() * 3)]!
    villain = `the top ${pct}% of hands`
    value = equityVsCombos(classCombos(cls)[0]!, [], rangeToCombos(topPercentRange(pct)), 3000, rng) * 100
  } else {
    villain = 'a random hand'
    value = exact[cls]! * 100
  }
  const v = Math.round(value)
  const opts = new Set<number>([v])
  let g = 0
  while (opts.size < 4 && g++ < 60) {
    const d = (3 + Math.floor(rng() * 4)) * (rng() < 0.5 ? -1 : 1) * (1 + Math.floor(rng() * 2))
    const c = v + d
    if (c > 5 && c < 95 && [...opts].every((o) => Math.abs(o - c) >= 3)) opts.add(c)
  }
  const options = [...opts].sort((a, b) => a - b)
  return {
    cls, villain, options, answer: options.indexOf(v), value,
    explain: vsRange
      ? `${cls} wins about ${value.toFixed(0)}% against ${villain} (simulated, ±1). A tighter range lowers every hand's equity: vs a random hand ${cls} has ${(exact[cls]! * 100).toFixed(0)}%.`
      : `${cls} wins about ${value.toFixed(0)}% against a random hand. Rule of thumb: pairs 50 + 3 × (rank − 2); other hands 20 + 2 × high + low, +3 suited, +3 ace-high, +1 within two ranks.`,
  }
}

// ---------------------------------------------------------------- 4. daily plan

export interface PlanBlock {
  id: string
  title: string
  minutes: number
  what: string
  why: string
  go?: 'memo' | 'table' | 'study' | 'course' | 'train'
}

export interface PlanInput {
  minutes: number // total, 30 / 60 / 90
  weakDrill: string | null // label of the weakest drill category
  focusLeak: string | null // title of the leak to work on
  nextLesson: string | null
}

export function dailyPlan(i: PlanInput): PlanBlock[] {
  const play = Math.max(15, Math.round(i.minutes * 0.5))
  const hands = Math.round(play * 2.5)
  const blocks: PlanBlock[] = [
    {
      id: 'warm', title: 'Warm-up', minutes: 8,
      what: `Quiz: 20 questions in Know by heart${i.weakDrill ? `, starting with your weakest area (${i.weakDrill})` : ''}. Then one Preflop mix drill round (10 hands).`,
      why: 'Prime the numbers (price, outs, ranges) before you play so they are fast when it counts.', go: 'memo',
    },
    {
      id: 'play', title: 'Focused play', minutes: play,
      what: `About ${hands} hands against one opponent type${i.focusLeak ? `, with one goal: ${i.focusLeak}` : ', with one goal you choose before you start'}. Open the 10-point checklist on every hand that is not obvious.`,
      why: 'One goal per session beats trying to fix everything. Use the checklist before big decisions, not after.', go: 'table',
    },
    {
      id: 'review', title: 'Review', minutes: Math.max(10, Math.round(i.minutes * 0.25)),
      what: 'Study → Biggest losses: take your 3 costliest decisions and go through the PROFIT steps. Write what you would do differently.',
      why: 'Reviewing mistakes is where the learning happens; one hand studied well is worth ten played quickly.', go: 'study',
    },
    {
      id: 'lesson', title: 'One lesson', minutes: 10,
      what: i.nextLesson ? `Course: ${i.nextLesson}. Answer the self-check before you read the answer.` : 'Course: pick a lesson to revise and answer its self-check.',
      why: 'A short, regular dose of theory builds concepts in layers.', go: 'course',
    },
    {
      id: 'trainer', title: 'Flop trainer', minutes: 7,
      what: '10 flops in the Flop trainer: decide bet small / bet big / check, then compare with the range numbers.',
      why: 'Solver-era study is pattern recognition: which boards favour whom, and what size follows.', go: 'train',
    },
    {
      id: 'cool', title: 'Cool-down', minutes: 5,
      what: 'Write one rule you learned today in a sentence ("On dry boards I bet small and often"). Choose tomorrow\'s focus.',
      why: 'Writing it down fixes it in memory and gives you tomorrow\'s starting point.',
    },
  ]
  return blocks
}
