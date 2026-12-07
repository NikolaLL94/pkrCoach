// Micro-stakes (6-max NL2–NL50 cash and low buy-in tournaments) game plan.
// These are broad population tendencies seen in typical micro-stakes pools. Treat them as hypotheses:
// confirm with your own database or HUD before relying on one against a specific opponent.

export interface Leak {
  title: string // what they do
  why: string // why it is a mistake
  fix: string // what you do about it
  check?: string // how to confirm it with numbers
}

export const CASH_LEAKS: Leak[] = [
  { title: 'They call too much before and after the flop', why: 'Calling stations let weak hands see cheap flops and then keep paying with any pair or draw.', fix: 'Bet your good hands for value on three streets, size up (about 2/3 pot or more), and stop bluffing someone who never folds.', check: 'High VPIP with a low fold-to-flop-bet.' },
  { title: 'They limp, and call raises with weak hands', why: 'Limpers have weak, capped ranges and are happy to see a flop out of position.', fix: 'Isolate: raise to about 4bb plus 1bb per limper with good hands, especially in position.', check: 'Limp more than 10% of hands.' },
  { title: 'Big river bets and raises are mostly value', why: 'Micro players rarely bluff the river with a big size. A river raise is usually two pair or better.', fix: 'Fold one pair and weak two pair to big river raises. Save your hero calls for the cases where the story makes no sense.', check: 'Low river aggression factor, low went-to-showdown wins when betting big.' },
  { title: 'They almost never 3-bet light', why: 'Their 3-bet range is often just AA to QQ and AK.', fix: 'Respect early-position 3-bets. Fold hands like JJ and AQ against a very tight 3-better. 3-bet wider for value against loose callers, bluff much less.', check: '3-bet under 4% over 100 or more hands.' },
  { title: 'They fold too much to continued pressure', why: 'Many players call the flop with one pair and give up on the turn or river.', fix: 'Choose good turn barrel cards (overcards, flush and straight completions) after a called flop bet when they have shown weakness.', check: 'High fold-to-turn-cbet.' },
  { title: 'They defend blinds poorly or too loosely', why: 'Some fold too often to steals, others call everything.', fix: 'Steal wide against folders from the cutoff, button and small blind. Against callers, open normally and win by playing good hands in position.', check: 'Fold-to-steal above 75% or below 55%.' },
  { title: 'They overvalue top pair and any ace', why: 'They stack off with one pair when you have a set, two pair or better.', fix: 'Build big pots only with strong hands. Control the pot with medium hands, and value bet thinly on the river.', check: 'Showdown hands include many weak top pairs.' },
]

export const CASH_PLAN: { title: string; points: string[] }[] = [
  { title: 'Preflop', points: ['Open the baseline range for your position (see the Ranges tab). Do not play more hands than the chart out of position.', 'Defend the big blind with the chart, but fold the weakest offsuit hands against early positions.', '3-bet for value with the top of your range. Bluff with suited aces and suited connectors only against opponents who fold.'] },
  { title: 'Flop', points: ['In position, c-bet small (1/3 pot) on dry boards with your range advantage, bigger on wet boards with value and draws.', 'Check back weak showdown hands. Do not bluff stations.', 'Out of position, check more and raise with strong hands and good draws.'] },
  { title: 'Turn and river', points: ['Bet again with strong hands and good bluffs (hands that have little showdown value and block calls).', 'Count the combinations: more value than bluffs for a big bet, so bluff less than you think against passive players.', 'When facing a big bet, fold one pair if the line tells a strong story. Call with strong bluff-catchers only against opponents who bluff.'] },
]

export const CASH_STATS: { stat: string; target: string; note: string }[] = [
  { stat: 'VPIP / PFR', target: '22 / 18 (a good starting range: 20–25 / 16–20)', note: 'The gap should be small. A big gap means you call too much.' },
  { stat: '3-bet', target: '6–9%', note: 'More against loose openers, less against tight ones.' },
  { stat: 'Fold to 3-bet', target: '50–60%', note: 'Fold more against tight 3-bettors.' },
  { stat: 'Flop c-bet', target: '55–70%', note: 'Lower against stations on wet boards.' },
  { stat: 'Went to showdown', target: '25–30%', note: 'Much higher usually means you call too much.' },
  { stat: 'Won money at showdown', target: '50% or more', note: 'Below 48% means you pay off too often.' },
]

export const MTT_LEAKS: Leak[] = [
  { title: 'They play too loose and too passive early', why: 'With deep stacks there is little pressure, so weak ranges see many flops.', fix: 'Play a solid, position-aware game. Avoid big pots with one pair. Win with value bets and good hands in position.' },
  { title: 'They shove and call off without a plan at short stacks', why: 'Many do not know push or fold ranges and do not adjust to their position.', fix: 'Learn push/fold by position under about 15bb (see Ranges, Tournament). Shove wider from the button and small blind, tighter from early seats.' },
  { title: 'They ignore ICM near pay jumps', why: 'Chips lost cost more than chips won is worth near the bubble and at final tables.', fix: 'Call all-ins tighter than raw pot odds suggest when you are not a short stack. Use the ICM trainer in Labs. Pressure medium stacks who are scared to bust.' },
  { title: 'They fold too much to 3-bet shoves at 15–25bb', why: 'They are reluctant to risk their tournament life.', fix: 'Re-shove over opens with a wide, well-chosen range (hands with blockers and decent equity) when the opener is not a calling station.' },
  { title: 'They pay too much for knockouts in bounty events (PKO)', why: 'Some call too wide because of the bounty, and some ignore it entirely.', fix: 'Use the PKO calculator in Labs. When you cover the opponent, call wider; when you do not, stay with normal ranges.' },
]

export const MTT_PLAN: { title: string; points: string[] }[] = [
  { title: 'Early (deep, 60bb or more)', points: ['Same fundamentals as cash: positions, ranges, value bets. Avoid risking your stack with marginal hands.', 'Survival matters: you cannot win a tournament in the first hour, but you can lose it.'] },
  { title: 'Middle (15–40bb)', points: ['This is where stealing and re-stealing happen. Open the range for your position, keep 3-bet shoves ready, and avoid calling raises out of position.', 'Use the antes: the pot is bigger, so stealing is more valuable.'] },
  { title: 'Short (under 15bb)', points: ['Shove or fold, by position. Use the chart and adjust to the number of players left to act.', 'Do not wait for a premium hand: blinds and antes erode the stack faster than waiting pays.'] },
  { title: 'Bubble and final table', points: ['Apply ICM: your chips are worth less than a simple count says, so avoid marginal calls.', 'Use your stack: big stacks pressure the medium stacks, and medium stacks avoid the big stack.'] },
]

export const MTT_STATS: { stat: string; target: string; note: string }[] = [
  { stat: 'Bankroll', target: '100+ buy-ins', note: 'Tournaments have huge variance. Fewer than that risks going broke even if you are a winner.' },
  { stat: 'Reg-to-final-table', target: 'Track it', note: 'Review key spots, not only results.' },
  { stat: 'Short stack shoves', target: 'Review them', note: 'These decisions are the easiest to learn and fix.' },
]

export const COMMON_ERRORS: string[] = [
  'Playing too many hands out of position (the small blind and early seats are where most beginners leak).',
  'Calling a river bet "to see what they have" without a reason.',
  'Treating top pair as a reason to stack off.',
  'Chasing losses by moving up in stakes or playing tilted.',
  'Reading results instead of decisions: a loss with a correct decision is fine, a win with a poor decision is a leak.',
]
