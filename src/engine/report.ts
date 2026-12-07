// Coach report: turns the raw stats into "what does this mean and what do I fix next".
import type { Stats } from './stats'
import { LEAK_INFO } from './stats'

export type Flag = 'ok' | 'low' | 'high' | 'n/a'

export interface Benchmark {
  id: string
  label: string
  value: number | null
  n: number
  lo: number
  hi: number
  flag: Flag
  meaning: string
  fix: string
}

interface Def {
  id: string
  label: string
  pick: (s: Stats) => { pct: number | null; d: number }
  lo: number
  hi: number
  meaning: string
  low: string
  high: string
}

// Reasonable heads-up reference windows (both seats combined); not solver output.
const DEFS: Def[] = [
  { id: 'vpip', label: 'VPIP', pick: (s) => s.vpip, lo: 75, hi: 92, meaning: 'How often you put chips in preflop. Heads-up you are the button half the time and must play most hands.', low: 'Too tight: the blinds are expensive heads-up. Open nearly every button hand and defend the big blind wide.', high: 'Very loose: you are paying to see too many flops with the worst hands. Fold the bottom 10% out of position.' },
  { id: 'pfr', label: 'PFR', pick: (s) => s.pfr, lo: 55, hi: 78, meaning: 'How often you raise preflop. Aggression wins pots without a showdown.', low: 'Too passive preflop: raise instead of limping or calling, especially on the button.', high: 'Very aggressive: make sure raises have a plan; do not raise hands you fold to a 3-bet every time.' },
  { id: 'threeBet', label: '3-bet', pick: (s) => s.threeBet, lo: 9, hi: 18, meaning: 'How often you re-raise his open. It is your main weapon against wide opens.', low: '3-bet more (value plus suited/blocker bluffs) or he gets to open freely.', high: '3-bet less: too many 3-bets get 4-bet or called by better hands.' },
  { id: 'foldTo3Bet', label: 'Fold to 3-bet', pick: (s) => s.foldTo3Bet, lo: 35, hi: 55, meaning: 'How often you give up after being re-raised. Around 45% (the minimum-defence idea) stops bluff 3-bets from printing.', low: 'You defend too much against 3-bets and pay with weak hands out of position: fold the bottom of your range.', high: 'You fold too much to 3-bets: a good opponent can 3-bet you with anything. Call and 4-bet more.' },
  { id: 'cbet', label: 'C-bet', pick: (s) => s.cbet, lo: 50, hi: 75, meaning: 'How often you bet the flop after raising preflop.', low: 'You check too much: bet small on dry boards with a wide range.', high: 'You bet every flop: check back weak hands on wet boards that favour the big blind.' },
  { id: 'foldToCbet', label: 'Fold to c-bet', pick: (s) => s.foldToCbet, lo: 30, hi: 50, meaning: 'How often you fold to a flop bet. A half-pot bet should be defended about 67%, i.e. fold about 33%.', low: 'You call too much and pay off: raise or fold more often.', high: 'You fold too often: you are giving away every flop bet. Defend with any pair, draw or backdoor.' },
  { id: 'wtsd', label: 'WTSD', pick: (s) => s.wtsd, lo: 27, hi: 38, meaning: 'How often you reach showdown after seeing the flop.', low: 'You fold too much postflop; call down more with bluff-catchers.', high: 'You call too much and go to showdown with weak hands; fold more on later streets.' },
  { id: 'wsd', label: 'W$SD', pick: (s) => s.wsd, lo: 48, hi: 58, meaning: 'How often you win at showdown. Around 50-55% shows a healthy mix of calls.', low: 'You pay off too often: fold your weakest showdown hands.', high: 'You may be too passive: you only show down the nuts and fold winners.' },
]

export interface Report {
  grade: string
  gradeNote: string
  benchmarks: Benchmark[]
  leaks: { tag: string; title: string; count: number; evLossBB: number; fix: string; drill: string }[]
  plan: string[]
}

const DRILL: Record<string, string> = {
  overfold: 'Next 50 hands: before each fold, write the price (call ÷ pot after call) and your equity. Only fold if equity is lower.',
  'bad-call': 'Next 50 hands: on every river call say your bluff-catching hands out loud and count the price first.',
  'missed-value': 'Next 50 hands: with top pair or better, bet unless you can name a reason to check.',
  'overfold-btn': 'Next 50 hands: raise every button hand. No folds, no limps.',
  'overfold-preflop': 'Next 50 hands: defend the big blind with every suited hand and every hand in the top 70%.',
}

export function buildReport(s: Stats): Report {
  const benchmarks: Benchmark[] = DEFS.map((d) => {
    const p = d.pick(s)
    const flag: Flag = p.pct === null || p.d < 20 ? 'n/a' : p.pct < d.lo ? 'low' : p.pct > d.hi ? 'high' : 'ok'
    return {
      id: d.id, label: d.label, value: p.pct, n: p.d, lo: d.lo, hi: d.hi, flag, meaning: d.meaning,
      fix: flag === 'low' ? d.low : flag === 'high' ? d.high : flag === 'ok' ? 'Inside the reference window. Keep it there.' : 'Not enough hands yet (need 20+ samples).',
    }
  })
  const flagged = benchmarks.filter((b) => b.flag === 'low' || b.flag === 'high').length
  const scored = benchmarks.filter((b) => b.flag !== 'n/a').length
  const bad = (s.verdicts.mistake ?? 0) + (s.verdicts.blunder ?? 0)
  let grade = '-'
  let gradeNote = 'Play at least 50 hands for a meaningful grade.'
  if (s.hands >= 50 && scored >= 4) {
    const score = 100 - (flagged / scored) * 45 - Math.min(35, s.evLossPer100 * 3) - Math.min(15, (bad / Math.max(1, s.hands)) * 100)
    grade = score >= 85 ? 'A' : score >= 72 ? 'B' : score >= 58 ? 'C' : score >= 45 ? 'D' : 'E'
    gradeNote = `${flagged} of ${scored} stats outside the reference window, ${s.evLossPer100.toFixed(1)} bb/100 lost to decision errors.`
  }
  const leaks = s.leaks.slice(0, 3).map((l) => ({
    tag: l.tag, title: LEAK_INFO[l.tag]?.title ?? l.tag, count: l.count, evLossBB: l.evLossBB,
    fix: LEAK_INFO[l.tag]?.fix ?? '', drill: DRILL[l.tag] ?? 'Next 50 hands: review each flagged hand and write the one-line rule you broke.',
  }))
  const plan: string[] = []
  if (leaks[0]) plan.push(`Focus leak: ${leaks[0].title}. ${leaks[0].drill}`)
  const worst = benchmarks.filter((b) => b.flag === 'low' || b.flag === 'high')[0]
  if (worst) plan.push(`Adjust ${worst.label} (${worst.value?.toFixed(0)}% vs ${worst.lo}-${worst.hi}%): ${worst.fix}`)
  if (s.btn.hands >= 20 && s.bbPos.hands >= 20 && s.btn.bb100 < s.bbPos.bb100) plan.push('Your button results trail your big-blind results: in position you should win the most. Open wider and apply pressure.')
  plan.push('After the session, open the Hands tab and replay your three biggest EV losses with the PROFIT steps.')
  return { grade, gradeNote, benchmarks, leaks, plan }
}
