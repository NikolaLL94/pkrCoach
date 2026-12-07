// The decision framework: PROFIT. Six questions to ask, in order, on every decision.
//   P Position & stacks   R Range   O Odds & math   F Format   I Insight on opponent   T Tactics
import type { Analysis } from './coach'
import type { DecisionKey, HowToStep } from './howto'

export const ORDER: DecisionKey[] = ['P', 'R', 'O', 'F', 'I', 'T']

export interface DecisionStep {
  key: DecisionKey
  name: string
  letterWord: string
  ask: string
  tip: string
  takeaway: string
  items: HowToStep[]
}

export const META: Record<DecisionKey, { name: string; ask: string; tip: string }> = {
  P: { name: 'Position & stacks', ask: 'Who acts last, how deep are we, and what happened so far?', tip: 'In position = more equity realised. Short stacks = push/fold; deep = play for position and SPR.' },
  R: { name: 'Range', ask: 'What hands would villain play like this, and where does my hand sit?', tip: 'Think in ranges, not hands. Each bet narrows his range; ask what he has, not what I fear.' },
  O: { name: 'Odds & math', ask: 'What is my equity and what price am I getting?', tip: 'Call ÷ (pot + call) is the equity you need. Half pot = 25%, pot = 33%. Outs x4 flop, x2 turn.' },
  F: { name: 'Format', ask: 'Cash or tournament? Do chips, blinds or prizes change the answer?', tip: 'Cash: chip EV only. Tournament: stack zone, blind clock and ICM (HU: prize equity is linear in chips).' },
  I: { name: 'Insight on opponent', ask: 'How does this player deviate from balanced, and how do I exploit it?', tip: 'Fold too much → bluff more. Call too much → value bet thinner, bluff less.' },
  T: { name: 'Tactics', ask: 'Which action and size, and what is the plan for the next street?', tip: 'Pick the line with the best EV, size for the board, then plan the if-then for the next card.' },
}

const LETTERS: Record<DecisionKey, string> = { P: 'Position', R: 'Range', O: 'Odds', F: 'Format', I: 'Insight', T: 'Tactics' }

const p0 = (x: number): string => `${(x * 100).toFixed(0)}%`

function takeaway(key: DecisionKey, a: Analysis): string {
  switch (key) {
    case 'P':
      return `${a.effBB.toFixed(0)}bb deep, pot ${a.potBB.toFixed(1)}bb${a.toCallBB > 0 ? `, ${a.toCallBB.toFixed(1)}bb to call` : ''}.`
    case 'R':
      return a.rangePct !== null ? `Villain: about the top ${a.rangePct.toFixed(0)}% of hands.` : 'Compare your hand with the reference range for this spot.'
    case 'O':
      if (a.equity !== null && a.required !== null) return `Equity ${p0(a.equity)} vs ${p0(a.required)} needed → ${a.equity >= a.required ? 'price is right' : 'price is wrong'}.`
      if (a.equity !== null) return `Equity ${p0(a.equity)} against his range.`
      return 'Preflop: the range chart replaces the equity calculation.'
    case 'F':
      return 'Check whether chips = money (cash) or stack zone / ICM matters (tournament).'
    case 'I':
      return 'Adjust the baseline to this opponent type.'
    case 'T': {
      const best = a.options.find((o) => o.key === a.recommendedKey)
      return best ? `Best: ${best.label}.` : 'Choose the highest-EV action.'
    }
  }
}

/** Group every explanation step of an analysis into the six PROFIT sections (always returns all six). */
export function buildSteps(a: Analysis): DecisionStep[] {
  const all: HowToStep[] = [...(a.extra ?? []), ...a.howTo, ...a.pro]
  return ORDER.map((key) => ({
    key,
    name: META[key].name,
    letterWord: LETTERS[key],
    ask: META[key].ask,
    tip: META[key].tip,
    takeaway: takeaway(key, a),
    items: all.filter((s) => s.sec === key),
  }))
}
