// The 10 things to consider before every play, grouped into six easy questions,
// each linked to its PROFIT letter and filled with live numbers from the coach's analysis.
import type { Analysis } from './coach'
import type { DecisionKey, HowToStep } from './howto'

export interface CheckItem {
  n: number
  group: string
  key: DecisionKey
  title: string
  ask: string
  why: string
  how: string
}

export const CHECKLIST: CheckItem[] = [
  { n: 1, group: 'Where am I?', key: 'P', title: 'Position', ask: 'Who acts last on the later streets?',
    why: 'The player who acts last sees what the opponent does first. In position you realise more of your equity, bluff more cheaply and get free cards; out of position you realise roughly 10% less.',
    how: 'Heads-up: the button (small blind) acts first preflop but LAST on the flop, turn and river. The big blind is the opposite. Out of position, tighten marginal hands and favour bet-or-fold lines.' },
  { n: 2, group: 'Where am I?', key: 'P', title: 'Stack depth and SPR', ask: 'How deep are we and how much is behind the pot?',
    why: 'Depth decides which hands can stack off. Under about 20bb it is push/fold; at 100bb one pair rarely wants all the chips; at 200bb+ only the strongest hands do.',
    how: 'Effective stack = the smaller of the two stacks. SPR = effective stack behind ÷ pot. SPR under 3: top pair is a stack-off. SPR 4-8: strong hands and draws. Over 10: play for nutted hands.' },
  { n: 3, group: 'What did he do?', key: 'R', title: 'The line so far', ask: 'What story has he told with every action?',
    why: 'Every action removes hands from his range. A check-call says "medium strength or draw", a raise says "strong or bluff". Real information is in the sequence, not just the last bet.',
    how: 'Replay the hand street by street: preflop action, flop action, and so on. For each action ask which hands he would play this way and which he would not.' },
  { n: 4, group: 'What did he do?', key: 'R', title: "Villain's range", ask: 'What share of all hands does that story leave him?',
    why: 'You play against a range, never a single hand. A narrow range (top 10%) makes medium hands weak; a wide range (60%+) makes them strong.',
    how: 'Start from his preflop range (an open is about 70-80% of hands, a 3-bet 10-15%) and cut it at every action. 100% = any two cards, 50% = best half, 10% = pairs 77+ and the best aces.' },
  { n: 5, group: 'What do I have?', key: 'R', title: 'Hand strength in my own range', ask: 'Is my hand strong, medium, a draw, or air for the line I took?',
    why: 'The same hand plays differently as the nuts, a bluff-catcher or a bluff. The top of your range bets for value, the middle protects itself or calls, the bottom (with blockers) is where bluffs come from.',
    how: 'Bucket it: value (beats most of what calls) / showdown (beats bluffs only) / draw (needs to improve) / air. Value bets, check-calls with showdown hands, semi-bluff with draws, bluff with air that has blockers.' },
  { n: 6, group: 'What do I have?', key: 'R', title: 'Board texture and draws', ask: 'Is the board dry, medium or wet, and who does it favour?',
    why: 'Wet boards (connected, two-tone) make draws strong, so big bets charge them and hands lose value fast. Dry boards let the preflop aggressor bet small with a whole range.',
    how: 'Count flush draws (two of a suit), straight draws (connected ranks) and pairs. The more there are, the bigger and faster you bet your strong hands. Count your outs: flush draw 9, open-ended 8, gutshot 4.' },
  { n: 7, group: 'What are the numbers?', key: 'O', title: 'Equity against the price', ask: 'Is my equity bigger than the equity I need?',
    why: 'Calling is profitable only when your chance of winning beats the price. Pot size is already built into the price, so a big pot never justifies a bad call.',
    how: 'Needed equity = call ÷ (pot + call). Half pot = 25%, 2/3 pot = 29%, pot = 33%. Your equity: outs x4 on the flop (x2 on the turn), or the share of his range you beat. When you bet, villain must fold at least bet ÷ (pot + bet) for a pure bluff to work.' },
  { n: 8, group: 'Who is this?', key: 'I', title: 'Opponent tendencies', ask: 'How does this player deviate from balanced?',
    why: 'Against players who fold too much you bluff more; against players who call too much you value bet thinner and bluff less. A deviation beats any balanced play.',
    how: 'Look at his stats: fold to c-bet over 50% = bet every flop; VPIP very high = call down lighter; raises rarely = give his raises full credit.' },
  { n: 9, group: 'Who is this?', key: 'F', title: 'Format and the value of chips', ask: 'Are chips worth the same, or do blinds / prizes change things?',
    why: 'In a cash game a chip is a chip, so maximise expected chips. In a tournament, stack zone and blind pressure change which hands go in; heads-up prize equity is linear in chips, so ICM does not change the price, but the blind clock and short stack still do.',
    how: 'Cash: use chip EV only. Tournament: effective stack in big blinds (above 40 deep, 20-40 medium, 10-20 shove-or-3bet, under 10 push/fold) and M = stack ÷ (SB + BB).' },
  { n: 10, group: 'What do I do?', key: 'T', title: 'Action, size and next street', ask: 'Which action has the best EV, what size, and what do I do on the next card?',
    why: 'A decision is not complete until you know your plan for the next street. Planning ahead stops you from betting hands you will have to fold and from missing value.',
    how: 'Compare EV of fold / call / raise sizes. Size by texture and range (small on dry, big on wet). Then write the if-then: "if he calls and a blank comes I bet again; if he raises I fold".' },
]

export const GROUPS = ['Where am I?', 'What did he do?', 'What do I have?', 'What are the numbers?', 'Who is this?', 'What do I do?']

const pc = (x: number): string => `${(x * 100).toFixed(0)}%`
const first = (t: string): string => (t.split(/(?<=\.)\s/)[0] ?? t).trim()

function find(steps: HowToStep[], re: RegExp): HowToStep | undefined {
  return steps.find((s) => re.test(s.title))
}

/** One-line live value for each of the ten items (null when this spot has nothing to say). */
export function liveValues(a: Analysis | null): Record<number, string | null> {
  const out: Record<number, string | null> = {}
  for (const c of CHECKLIST) out[c.n] = null
  if (!a) return out
  const all: HowToStep[] = [...(a.extra ?? []), ...a.pro, ...a.howTo]
  const spot = find(a.extra ?? [], /spot and the story/i)
  if (spot) {
    out[1] = spot.text.startsWith('You are on the button') ? 'In position on later streets (button).' : 'Out of position on later streets (big blind).'
    const story = /The story: (.*?) Always start here/s.exec(spot.text)
    if (story) out[3] = story[1]!
  }
  out[2] = `${a.effBB.toFixed(0)}bb effective, pot ${a.potBB.toFixed(1)}bb${a.toCallBB > 0 ? `, ${a.toCallBB.toFixed(1)}bb to call` : ''}.`
  const spr = find(all, /stack-to-pot/i)
  if (spr) out[2] += ' ' + first(spr.text)
  if (a.rangePct !== null) out[4] = `About the top ${a.rangePct.toFixed(0)}% of hands (~${Math.round((a.rangePct / 100) * 1326)} of 1,326 combos).`
  const bucket = find(a.pro, /own range/i)
  if (bucket) out[5] = first(bucket.text)
  const tex = find(a.pro, /texture/i)
  if (tex) out[6] = first(tex.text)
  if (a.equity !== null) out[7] = a.required !== null ? `Equity ${pc(a.equity)} vs ${pc(a.required)} needed: ${a.equity >= a.required ? 'price is right' : 'price is wrong'}.` : `Equity ${pc(a.equity)} against his range.`
  const exploit = a.pro.find((s) => s.sec === 'I')
  if (exploit) out[8] = first(exploit.text)
  const fmt = (a.extra ?? []).find((s) => s.sec === 'F')
  if (fmt) out[9] = fmt.title === 'Format: cash game' ? 'Cash game: maximise chip EV.' : first(fmt.text)
  const best = a.options.find((o) => o.key === a.recommendedKey)
  if (best) out[10] = `${best.label}${best.ev !== null ? ` (${best.ev >= 0 ? '+' : ''}${best.ev.toFixed(2)}bb)` : ''}.`
  return out
}
