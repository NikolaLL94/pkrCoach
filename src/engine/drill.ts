// Drill mode: short multiple-choice questions on the numbers and ranges worth knowing by heart.
// Categories you miss come back more often (a simple Leitner box per category).
import type { Rng } from './cards'
import { alpha, mdf, mRatio, requiredEquityFromFraction, ruleOfFourAndTwo, spr } from './calc'
import { BASELINE, chartFor } from './rangeCharts'
import { classAtPct } from './ranges'
import { zoneOf } from './tournament'
import { geometricFraction } from './calc'
import { evaluateSpot } from './icmTrainer'
import { HAND_EQUITY } from './rankings'
import { makeEquityGuess } from './training'

export interface DrillState {
  box: number
  due: number
  seen: number
  right: number
}
export type DrillMap = Record<string, DrillState>

export interface Question {
  cat: string
  catLabel: string
  prompt: string
  options: string[]
  answer: number // index into options
  explain: string
}

const FRACTIONS: [number, string][] = [[0.25, '1/4 pot'], [1 / 3, '1/3 pot'], [0.5, '1/2 pot'], [2 / 3, '2/3 pot'], [0.75, '3/4 pot'], [1, 'a pot-size bet'], [1.5, '1.5x pot'], [2, '2x pot']]
const DRAWS: [string, number][] = [['a flush draw', 9], ['an open-ended straight draw', 8], ['a gutshot', 4], ['two overcards', 6], ['a flush draw plus a gutshot', 12], ['a set draw (pair, want trips)', 2]]

export type Format = 'both' | 'cash' | 'tour'
export type FormatFilter = 'all' | 'cash' | 'tour'

export const CATEGORIES: { id: string; label: string; format: Format }[] = [
  { id: 'price', label: 'Price of a bet', format: 'both' },
  { id: 'outs', label: 'Outs to equity', format: 'both' },
  { id: 'alpha', label: 'Bluff break-even', format: 'both' },
  { id: 'mdf', label: 'Defence frequency', format: 'both' },
  { id: 'spr', label: 'SPR', format: 'both' },
  { id: 'eq-guess', label: 'Hand equity', format: 'both' },
  { id: 'spr-commit', label: 'SPR: commit or not', format: 'cash' },
  { id: 'geo', label: 'Geometric bet size', format: 'cash' },
  { id: 'pf-bb', label: 'Big blind vs a 2.5bb open', format: 'both' },
  { id: 'pf-btn', label: 'Button open', format: 'cash' },
  { id: 'pf-3bet', label: 'Facing a 3-bet', format: 'cash' },
  { id: 'mratio', label: 'M-ratio', format: 'tour' },
  { id: 'tour-zone', label: 'Stack zones', format: 'tour' },
  { id: 'tour-push', label: 'Push or fold (button)', format: 'tour' },
  { id: 'tour-call', label: 'Call a shove (big blind)', format: 'tour' },
  { id: 'tour-icm', label: 'ICM vs chip EV', format: 'tour' },
]

const pickOf = <T>(rng: Rng, xs: T[]): T => xs[Math.floor(rng() * xs.length)]!

function numericOptions(rng: Rng, correct: number, step: number, fmt: (n: number) => string): { options: string[]; answer: number } {
  const set = new Set<number>([correct])
  let guard = 0
  while (set.size < 4 && guard++ < 50) {
    const d = (1 + Math.floor(rng() * 4)) * step * (rng() < 0.5 ? -1 : 1)
    const v = correct + d
    if (v > 0) set.add(v)
  }
  const vals = [...set].sort((a, b) => a - b)
  return { options: vals.map(fmt), answer: vals.indexOf(correct) }
}

function actionFor(spot: 'bb-vs-open' | 'btn-open' | 'btn-vs-3bet', cls: string): 'Raise' | 'Call' | 'Fold' {
  const chart = chartFor(BASELINE, spot)
  for (const row of chart.rows) for (const c of row) if (c.cls === cls) return c.raise >= 0.5 ? 'Raise' : c.call >= 0.5 ? 'Call' : 'Fold'
  return 'Fold'
}

function handQuestion(rng: Rng, cat: 'pf-bb' | 'pf-btn' | 'pf-3bet'): Question {
  const spot = cat === 'pf-bb' ? 'bb-vs-open' : cat === 'pf-btn' ? 'btn-open' : 'btn-vs-3bet'
  // sample hands around the interesting part of the ranking
  const cls = classAtPct(rng() * (cat === 'pf-btn' ? 40 : 50) + (cat === 'pf-btn' ? 60 : 3))
  const ans = actionFor(spot, cls)
  const labels = cat === 'pf-bb' ? ['3-bet', 'Call', 'Fold'] : cat === 'pf-btn' ? ['Raise', 'Fold'] : ['4-bet', 'Call', 'Fold']
  const word = (a: string) => (a === 'Raise' ? labels[0]! : a)
  const correct = labels.indexOf(word(ans))
  const chart = chartFor(BASELINE, spot)
  const where = cat === 'pf-btn' ? 'You are on the button, first to act.' : cat === 'pf-bb' ? 'You are in the big blind, button opens to 2.5bb.' : 'You opened on the button and the big blind 3-bets.'
  return {
    cat, catLabel: CATEGORIES.find((c) => c.id === cat)!.label,
    prompt: `${where} 100bb deep. What do you do with ${cls}?`,
    options: labels,
    answer: correct >= 0 ? correct : labels.length - 1,
    explain: `Baseline: ${chart.bands.map((b) => `${b.label.toLowerCase()} top ${b.hi.toFixed(0)}%`).join(', ')}. ${cls} is in the top ${chart.rows.flat().find((c) => c.cls === cls)!.endPct.toFixed(0)}% of hands, so: ${ans === 'Raise' ? labels[0] : ans}.`.replace('  ', ' '),
  }
}

export function makeQuestionFor(rng: Rng, cat: string): Question {
  const label = CATEGORIES.find((c) => c.id === cat)?.label ?? cat
  switch (cat) {
    case 'price': {
      const [f, name] = pickOf(rng, FRACTIONS)
      const c = Math.round(requiredEquityFromFraction(f) * 100)
      const o = numericOptions(rng, c, 3, (n) => `${n}%`)
      return { cat, catLabel: label, prompt: `Villain bets ${name}. How much equity do you need to call?`, ...o, explain: `f ÷ (1 + 2f) = ${f.toFixed(2)} ÷ ${(1 + 2 * f).toFixed(2)} = ${c}%. Shortcut: half pot 25%, pot 33%, double pot 40%.` }
    }
    case 'outs': {
      const [name, outs] = pickOf(rng, DRAWS)
      const flop = rng() < 0.5
      const eq = flop ? ruleOfFourAndTwo(outs, 2) : ruleOfFourAndTwo(outs, 1)
      const o = numericOptions(rng, eq, 4, (n) => `${n}%`)
      return { cat, catLabel: label, prompt: `You have ${name} (${outs} outs) on the ${flop ? 'flop, two cards to come' : 'turn, one card to come'}. Roughly how often do you hit?`, ...o, explain: flop ? `Outs × 4${outs > 8 ? ` − ${outs - 8}` : ''} = ${eq}%.` : `Outs × 2 = ${eq}%.` }
    }
    case 'alpha': {
      const [f, name] = pickOf(rng, FRACTIONS.filter((x) => x[0] <= 1))
      const a = Math.round(alpha(1, f) * 100)
      const o = numericOptions(rng, a, 4, (n) => `${n}%`)
      return { cat, catLabel: label, prompt: `You bluff ${name}. How often must he fold for the bluff to break even?`, ...o, explain: `Bet ÷ (pot + bet) = ${f.toFixed(2)} ÷ ${(1 + f).toFixed(2)} = ${a}%.` }
    }
    case 'mdf': {
      const [f, name] = pickOf(rng, FRACTIONS.filter((x) => x[0] <= 1))
      const m = Math.round(mdf(1, f) * 100)
      const o = numericOptions(rng, m, 4, (n) => `${n}%`)
      return { cat, catLabel: label, prompt: `Villain bets ${name}. How often must you continue with your whole range?`, ...o, explain: `Pot ÷ (pot + bet) = 1 ÷ ${(1 + f).toFixed(2)} = ${m}%.` }
    }
    case 'spr': {
      const stack = pickOf(rng, [40, 60, 80, 94, 100, 150])
      const pot = pickOf(rng, [5, 6, 10, 12, 20])
      const v = Math.round(spr(stack, pot))
      const o = numericOptions(rng, v, Math.max(1, Math.round(v / 4)), (n) => String(n))
      return { cat, catLabel: label, prompt: `${stack}bb behind, pot ${pot}bb. What is the SPR (rounded)?`, ...o, explain: `${stack} ÷ ${pot} = ${(stack / pot).toFixed(1)}. Under 3 commit with top pair, over 10 you need a very strong hand.` }
    }
    case 'mratio': {
      const bb = pickOf(rng, [200, 300, 400, 600])
      const sb = bb / 2
      const stack = bb * pickOf(rng, [8, 10, 15, 20, 30])
      const m = Math.round(mRatio(stack, sb, bb))
      const o = numericOptions(rng, m, Math.max(1, Math.round(m / 5)), (n) => String(n))
      return { cat, catLabel: label, prompt: `Blinds ${sb}/${bb}, you have ${stack} chips. What is your M (rounded)?`, ...o, explain: `${stack} ÷ (${sb} + ${bb}) = ${(stack / (sb + bb)).toFixed(1)}.` }
    }
    case 'eq-guess': {
      const g = makeEquityGuess(rng, HAND_EQUITY)
      return { cat, catLabel: label, prompt: `How much equity does ${g.cls} have against ${g.villain}?`, options: g.options.map((o) => `${o}%`), answer: g.answer, explain: g.explain }
    }
    case 'spr-commit': {
      const stack = pickOf(rng, [30, 60, 100, 150])
      const pot = pickOf(rng, [6, 10, 20, 30])
      const sp = stack / pot
      const ans = sp < 3 ? 0 : sp <= 8 ? 1 : 2
      return {
        cat, catLabel: label,
        prompt: `${stack}bb behind, pot ${pot}bb (SPR ${sp.toFixed(1)}). You hold top pair, good kicker. How do you plan the hand?`,
        options: ['Happy to commit the stack', 'Bet for value but be ready to fold to big raises', 'Keep the pot small; one pair is a weak stack-off'],
        answer: ans,
        explain: `SPR = ${stack} ÷ ${pot} = ${sp.toFixed(1)}. Under 3 top pair is a commit; 4-8 you need two pair or better to stack off; over 8 only very strong hands.`,
      }
    }
    case 'geo': {
      const sp = pickOf(rng, [4, 8, 13])
      const streets = pickOf(rng, [2, 3])
      const f = Math.round(geometricFraction(sp, streets) * 100)
      const o = numericOptions(rng, f, 8, (n) => `${n}% pot`)
      return { cat, catLabel: label, prompt: `SPR is ${sp} and you want the stacks in by the river with ${streets} bets. About what fraction of the pot is each bet?`, ...o, explain: `((1 + 2 × ${sp})^(1/${streets}) − 1) ÷ 2 = ${(f / 100).toFixed(2)} of the pot.` }
    }
    case 'tour-zone': {
      const eff = pickOf(rng, [4, 7, 9, 12, 15, 18, 25, 35, 60])
      const labels = ['Deep (over 40bb)', 'Medium (20-40bb)', 'Short (10-20bb)', 'Push/fold (5-10bb)', 'Desperate (under 5bb)']
      const z = zoneOf(eff)
      const ans = labels.findIndex((l) => l === z.label)
      return { cat, catLabel: label, prompt: `Effective stack ${eff}bb in a tournament. Which stack zone is that?`, options: labels, answer: ans, explain: `Zones: over 40 deep, 20-40 medium, 10-20 short, 5-10 push/fold, under 5 desperate (memory: 40-20-10-5). ${z.advice}` }
    }
    case 'tour-push': {
      const depth = pickOf(rng, [8, 10, 12, 15, 18])
      const cls = classAtPct(rng() * 55 + 25)
      const chart = chartFor(BASELINE, 'short-push', depth)
      const inRange = chart.rows.flat().find((c) => c.cls === cls)!.raise >= 0.5
      const pct = chart.pct.raise
      return { cat, catLabel: label, prompt: `Tournament, ${depth}bb effective, you are on the button (small blind) and act first. ${cls}: shove or fold?`, options: ['Shove', 'Fold'], answer: inRange ? 0 : 1, explain: `At ${depth}bb the baseline shoves about the top ${pct.toFixed(0)}% of hands (rule of thumb: 600 ÷ ${depth} = ${(600 / depth).toFixed(0)}%). ${cls} is ${inRange ? 'inside' : 'outside'} that range.` }
    }
    case 'tour-call': {
      const depth = pickOf(rng, [8, 10, 12, 15, 18])
      const cls = classAtPct(rng() * 50 + 10)
      const chart = chartFor(BASELINE, 'short-call', depth)
      const inRange = chart.rows.flat().find((c) => c.cls === cls)!.call >= 0.5
      return { cat, catLabel: label, prompt: `Tournament, ${depth}bb effective. The button shoves all-in and you are in the big blind with ${cls}. Call or fold?`, options: ['Call', 'Fold'], answer: inRange ? 0 : 1, explain: `At ${depth}bb you call about the top ${chart.pct.call.toFixed(0)}% against a shove, because you already have the big blind invested. ${cls} is ${inRange ? 'inside' : 'outside'} that range.` }
    }
    case 'tour-icm': {
      const stacks: [number, number, number] = [pickOf(rng, [8, 10, 12]), pickOf(rng, [10, 14, 18]), pickOf(rng, [12, 20])]
      const spot = evaluateSpot(stacks, [50, 50, 0], classAtPct(30 + rng() * 40), rng)
      return { cat, catLabel: label, prompt: `Three players left, two get paid (50/50/0). Stacks you ${stacks[0]}bb / big blind ${stacks[1]}bb / button ${stacks[2]}bb (button folded). You are the small blind with ${spot.cls}. Push or fold?`, options: ['Push', 'Fold'], answer: spot.best === 'push' ? 0 : 1, explain: spot.explain }
    }
    default:
      return handQuestion(rng, cat as 'pf-bb' | 'pf-btn' | 'pf-3bet')
  }
}

const weight = (s: DrillState | undefined): number => (s ? 4 / Math.pow(s.box + 1, 2) + (s.seen < 3 ? 1 : 0) : 5)

const allowed = (f: Format, filter: FormatFilter): boolean => filter === 'all' || f === 'both' || f === filter

export function pickCategory(rng: Rng, map: DrillMap, last?: string, filter: FormatFilter = 'all'): string {
  const cands = CATEGORIES.filter((c) => c.id !== last && allowed(c.format, filter))
  const ws = cands.map((c) => weight(map[c.id]))
  const total = ws.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < cands.length; i++) {
    r -= ws[i]!
    if (r <= 0) return cands[i]!.id
  }
  return cands[cands.length - 1]!.id
}

export function grade(map: DrillMap, cat: string, correct: boolean): DrillMap {
  const cur = map[cat] ?? { box: 0, due: 0, seen: 0, right: 0 }
  return { ...map, [cat]: { box: correct ? Math.min(4, cur.box + 1) : 0, due: 0, seen: cur.seen + 1, right: cur.right + (correct ? 1 : 0) } }
}

export function nextQuestion(rng: Rng, map: DrillMap, last?: string, filter: FormatFilter = 'all'): Question {
  return makeQuestionFor(rng, pickCategory(rng, map, last, filter))
}
