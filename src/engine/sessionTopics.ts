import type { SessionTopic } from './sessions'
import { BET_SIZING } from './sessionBet'
import { alpha, bluffShare, mdf, requiredEquity } from './calc'

const p0 = (x: number): string => `${(x * 100).toFixed(0)}%`

const POT_ODDS: SessionTopic = {
  id: 'pot-odds',
  title: 'Pot odds, equity and outs',
  blurb: 'Decide calls and folds with numbers: price, outs, the rule of 4 and 2, implied odds.',
  level: 'Core',
  format: 'both',
  steps: [
    {
      id: 'price', kind: 'calc', title: 'The price of a call', minutes: 8,
      text: ['Every call is a bet: you risk the call amount to win what is already in the pot. The share of the final pot that you pay is the equity you need.'],
      formula: 'Equity needed = call ÷ (pot + call), where the pot already includes his bet',
      table: {
        head: ['He bets', 'Pot before', 'You call', 'Equity needed'],
        rows: [['1/3 pot', '30', '10', p0(requiredEquity(40, 10))], ['1/2 pot', '40', '20', p0(requiredEquity(60, 20))], ['2/3 pot', '60', '40', p0(requiredEquity(100, 40))], ['pot', '50', '50', p0(requiredEquity(100, 50))]],
      },
      example: { title: 'Do it yourself', lines: ['Pot 60, he bets 40. The pot is now 100, you pay 40.', 'Needed equity = 40 ÷ (100 + 40) = 29%.', 'If your hand wins more than 29% of the time against his range, calling makes money.'] },
      takeaway: 'Needed equity = call ÷ (pot after his bet + call). Half-pot: 25%. Pot: 33%.',
    },
    {
      id: 'outs', kind: 'learn', title: 'Counting outs', minutes: 8,
      text: ['An out is a card that makes your hand the best. Count only clean outs, ones that do not also make a better hand for him.'],
      table: {
        head: ['Draw', 'Outs', 'Flop to river', 'Turn to river'],
        rows: [['Flush draw', '9', '35%', '19.5%'], ['Open-ended straight', '8', '31.5%', '17%'], ['Gutshot', '4', '16.5%', '8.7%'], ['Two overcards', '6', '24%', '13%'], ['Flush draw + open-ended', '15', '54%', '33%']],
      },
      formula: 'Rule of 4 and 2: outs × 4 on the flop (two cards to come), outs × 2 on the turn',
      points: ['The rule of 4 overstates with many outs (above 8). For 15 outs use about 3.5 × 15 = 52%.', 'Discount outs that may give him a better hand (for example a flush card that pairs the board).'],
      takeaway: 'Outs × 4 on the flop, × 2 on the turn. Flush draw ≈ 36%, open-ender ≈ 32%, gutshot ≈ 16%.',
    },
    {
      id: 'compare', kind: 'calc', title: 'Compare price and equity', minutes: 8,
      text: ['Now put the two together: the call is good if your equity is higher than the price.'],
      example: {
        title: 'Flush draw facing a half-pot bet on the flop',
        lines: ['Pot 40, he bets 20 (pot now 60). Price: 20 ÷ 80 = 25%.', 'Flush draw: 9 outs × 4 = 36%.', '36% > 25%, so calling is profitable even without implied odds.', 'On the turn with one card to come: 9 × 2 = 18% < 25%, so the same call needs implied odds.'],
      },
      points: ['Equity is against his range, not one hand. Narrow the range using his betting.', 'A raise by you can win with fold equity as well, which adds to the draw\'s value.'],
      takeaway: 'Call when equity is above the price. Check turn and river separately: the price changes as the cards come.',
      go: { tab: 'learn', label: 'Open the pot-odds calculator' },
    },
    {
      id: 'implied', kind: 'learn', title: 'Implied and reverse implied odds', minutes: 8,
      text: ['If you hit, you may win more on later streets. That extra money is the implied odds. If you hit and still lose to a better hand, that is reverse implied odds.'],
      formula: 'Extra needed = (call ÷ equity) − (pot + call)',
      example: { title: 'Gutshot on the flop', lines: ['Pot 60 after his bet, you call 20. Equity 16%.', 'Break-even total win = 20 ÷ 0.16 = 125; pot + call is 80, so you need about 45 more on later streets.', 'Against a deep opponent who pays off, that can be fine; against a short stack, fold.'] },
      points: ['Good implied odds: deep stacks, disguised hands (small flush, set), opponent who calls.', 'Bad: shallow stacks, obvious draws, hands that win only a small pot (low pairs, weak flush draws on paired boards).'],
      takeaway: 'Implied odds need depth and a payer. Dominated hands and weak flushes have reverse implied odds.',
    },
    {
      id: 'quiz', kind: 'quiz', title: 'Check yourself', minutes: 8,
      text: ['Four questions.'],
      quiz: [
        { q: 'Pot 80, he bets 40. How much equity do you need to call?', options: ['25%', '29%', '33%', '40%'], answer: 0, why: 'The pot is 120 after his bet and you call 40: 40 ÷ (120 + 40) = 25%.' },
        { q: 'Flush draw on the flop, how much equity (rule of 4)?', options: ['18%', '27%', '36%', '45%'], answer: 2, why: '9 outs × 4 = 36%.' },
        { q: 'You have a gutshot on the turn. Roughly what equity?', options: ['4%', '8%', '16%', '24%'], answer: 1, why: '4 outs × 2 = 8% for one card to come.' },
        { q: 'Which hand has the best implied odds?', options: ['Top pair, short stacks', 'Small suited connector, deep stacks, loose opponent', 'Ace-high, shallow', 'Bottom pair, paired board'], answer: 1, why: 'Hidden strength, depth and a payer.' },
      ],
      takeaway: 'Pot odds: call ÷ (pot after bet + call).',
    },
    {
      id: 'play', kind: 'practice', title: 'Play it', minutes: 20,
      text: ['Play about 20 hands. Every time you face a bet, work out price and equity before you click.'],
      takeaway: 'Price first, equity second, then decide.',
      go: { tab: 'table', label: 'Open the table' },
    },
  ],
}

const PREFLOP: SessionTopic = {
  id: 'preflop',
  title: 'Heads-up preflop',
  blurb: 'Button opens, big blind defends, 3-bets and 4-bets, and which hands to include.',
  level: 'Core',
  format: 'both',
  steps: [
    {
      id: 'positions', kind: 'learn', title: 'Two seats, two jobs', minutes: 8,
      text: ['Heads-up, the button is also the small blind. It acts first before the flop and last after it. That position advantage is why the button raises most hands.', 'The big blind already has money in, so it gets a good price to call and defends a lot.'],
      points: ['Button: raise about 70% of hands (most hands are profitable here).', 'Big blind: defend about 60% (call or 3-bet).', 'Limping is rare; it is mostly a mixed option.'],
      takeaway: 'Button opens wide, big blind defends wide, because of position and price.',
    },
    {
      id: 'open', kind: 'learn', title: 'Opening and sizing', minutes: 8,
      text: ['A standard open is 2 to 2.5 big blinds. A smaller raise risks less and the opponent still has to defend a lot; larger raises fit when the opponent calls too much.'],
      formula: 'Price for the BB at a 2.5bb open: the pot is 3.5, the call is 1.5 → needs 1.5 ÷ (3.5 + 1.5) = 30% equity',
      points: ['At a 2bb open: the pot is 3, call 1 → 1 ÷ 4 = 25%.', 'Hands that win about 30% or more against the opening range can defend, before counting position and playability.'],
      takeaway: 'Open 2-2.5bb. The big blind needs only about 25-30%, which is why it defends wide.',
      go: { tab: 'table', label: 'See the range viewer (press G at the table)' },
    },
    {
      id: 'defend', kind: 'learn', title: 'Defending the big blind', minutes: 8,
      text: ['Calling or 3-betting? Use suited and connected hands to call (they realise equity), and use strong hands plus a few blockers to 3-bet.'],
      points: ['3-bet value: pairs and strong aces.', '3-bet bluffs: suited aces (A5s) that block ace combos and have equity when called.', 'Call: suited and connected hands, middle pairs, offsuit broadways.', 'Fold: weak offsuit hands that are dominated.'],
      takeaway: 'Call with playable hands, 3-bet with value plus blockers, fold dominated junk.',
    },
    {
      id: 'fourbet', kind: 'learn', title: '3-bets and 4-bets', minutes: 8,
      text: ['When the big blind 3-bets, the button has three choices: fold, call or 4-bet. The 4-bet range is polarised: the strongest hands and a few bluffs with blockers.'],
      points: ['4-bet value: AA, KK, QQ, AK.', '4-bet bluffs: hands with an ace blocker such as A5s.', 'Call: the middle of the range, playable hands in position.', 'Size 4-bets about 2.2-2.5 times the 3-bet when in position.'],
      takeaway: 'Respond to a 3-bet with a polarised 4-bet range and call with the middle.',
    },
    {
      id: 'quiz', kind: 'quiz', title: 'Check yourself', minutes: 8,
      text: ['Three questions.'],
      quiz: [
        { q: 'Why does the button open so many hands heads-up?', options: ['It has to', 'Position, plus only one opponent to beat', 'Because blinds are small', 'It is random'], answer: 1, why: 'Acting last and facing one player makes most hands profitable.' },
        { q: 'Which is the better 3-bet bluff?', options: ['72o', 'A5s', 'K9o', 'T2o'], answer: 1, why: 'A5s blocks aces and has equity when called.' },
        { q: 'A 2.5bb open: how much equity does the big blind need to call?', options: ['15%', '30%', '40%', '50%'], answer: 1, why: 'The pot is 3.5 and the call is 1.5: 1.5 ÷ 5 = 30%.' },
      ],
      takeaway: 'BB needs about 30% against a 2.5bb open, 25% against 2bb.',
    },
    {
      id: 'play', kind: 'practice', title: 'Play it', minutes: 20,
      text: ['Play 30 hands, focusing on preflop only. Use the Train tab Preflop frequencies first for a 10-minute warm-up.'],
      takeaway: 'Warm up on frequencies, then play with one preflop goal.',
      go: { tab: 'train', label: 'Open Train' },
    },
  ],
}

const CBET: SessionTopic = {
  id: 'cbet',
  title: 'Continuation bets and board texture',
  blurb: 'When to bet the flop as the raiser, with what size, and when to check.',
  level: 'Intermediate',
  format: 'both',
  steps: [
    {
      id: 'idea', kind: 'learn', title: 'What a c-bet is for', minutes: 7,
      text: ['The raiser bets the flop because the caller\'s range misses often. A c-bet earns money from folds, from worse hands that call and from denying equity.'],
      formula: 'EV of a bluff = fold% × pot − (1 − fold%) × bet (ignoring equity when called)',
      example: { title: 'Break-even', lines: ['Bet 1/3 pot: he must fold only 25% for a pure bluff to break even.', `A pot-size bluff needs ${p0(alpha(100, 100))} folds.`] },
      takeaway: 'A small c-bet needs few folds. That is why it can be used often.',
    },
    {
      id: 'texture', kind: 'learn', title: 'Reading the board', minutes: 10,
      text: ['Three questions: how high is the board, how connected, and how many cards share a suit?'],
      points: ['High and dry (A♠ 7♦ 2♣): raiser advantage, small bet, high frequency.', 'Middle and connected (9♥ 8♥ 6♣): the caller connects, so check more or bet bigger with value and draws.', 'Low and paired: mostly small bets.', 'Monotone: check more, size small with the strongest hands and flush blockers.'],
      takeaway: 'High and dry: bet small often. Wet and middle: be selective.',
      go: { tab: 'train', label: 'Flop trainer' },
    },
    {
      id: 'which', kind: 'learn', title: 'Which hands bet', minutes: 10,
      text: ['Bet strong hands for value, hands with equity (draws, backdoors) as semi-bluffs, and some hands with blockers as bluffs. Check hands that can win at showdown but cannot stand a raise.'],
      points: ['Top pair+, strong draws: bet.', 'Middle pair and weak showdown hands: often check.', 'Air with no equity: give up on bad boards, bluff with backdoors on good ones.'],
      takeaway: 'Bet value, bet equity, check showdown value.',
    },
    {
      id: 'turn', kind: 'learn', title: 'After the flop: barrels', minutes: 10,
      text: ['Continue betting the turn when the card helps your range or when the opponent is capped. Slow down when the card helps the caller or you have used up your bluffs.'],
      points: ['Good turns for the raiser: overcards, aces and kings.', 'Bad turns: cards that complete draws.', 'Double barrel with equity and blockers.'],
      takeaway: 'Barrel when your range improves or his is capped.',
    },
    {
      id: 'quiz', kind: 'quiz', title: 'Check yourself', minutes: 7,
      text: ['Three questions.'],
      quiz: [
        { q: 'Which board is best for a small c-bet at high frequency?', options: ['9♥ 8♥ 7♣', 'K♠ 7♦ 2♣', '5♥ 4♥ 3♥', '6♠ 5♦ 4♣'], answer: 1, why: 'High and dry: the raiser has the advantage.' },
        { q: 'How often must he fold to a 1/3 pot bluff for it to break even?', options: ['25%', '33%', '50%', '67%'], answer: 0, why: '33 ÷ (100 + 33) = 25%.' },
        { q: 'Middle pair with no draw on a wet board: usually?', options: ['Bet big', 'Check', 'Shove', 'Bluff-raise'], answer: 1, why: 'It has showdown value but cannot stand a raise.' },
      ],
      takeaway: 'Break-even fold% = bet ÷ (pot + bet).',
    },
    {
      id: 'play', kind: 'practice', title: 'Play it', minutes: 16,
      text: ['Play 25 hands. On every flop, say: high or low, wet or dry, and your plan.'],
      takeaway: 'Read the board before the hand.',
      go: { tab: 'table', label: 'Open the table' },
    },
  ],
}

const BLUFF: SessionTopic = {
  id: 'bluffing',
  title: 'Bluffing and bluff-catching',
  blurb: 'How many bluffs, which hands, when to call a river bet and when to fold.',
  level: 'Advanced',
  format: 'both',
  steps: [
    {
      id: 'math', kind: 'calc', title: 'The numbers behind bluffs', minutes: 8,
      text: ['A bluff must fold the opponent often enough, and a bluff-catcher must call often enough. The two numbers are tied to the bet size.'],
      table: {
        head: ['Bet', 'Bluffs in range', 'He must call (MDF)'],
        rows: [['1/3 pot', p0(bluffShare(1 / 3)), p0(mdf(100, 100 / 3))], ['1/2 pot', p0(bluffShare(0.5)), p0(mdf(100, 50))], ['pot', p0(bluffShare(1)), p0(mdf(100, 100))], ['2x pot', p0(bluffShare(2)), p0(mdf(100, 200))]],
      },
      takeaway: 'Bigger bets: more bluffs allowed, fewer calls needed.',
    },
    {
      id: 'select', kind: 'learn', title: 'Choosing bluffs', minutes: 10,
      text: ['The best bluffs have equity (draws), block the hands he calls with, and cannot win at showdown. Missed draws on the river are natural bluffs.'],
      points: ['Block his calls: holding an ace when the flush is possible removes some of his best hands.', 'Do not bluff with hands that can win at showdown; check them.', 'Do not bluff stations.'],
      takeaway: 'Bluff with blockers and busted draws, not with showdown value.',
    },
    {
      id: 'catch', kind: 'learn', title: 'Bluff-catching', minutes: 10,
      text: ['When he bets, you cannot call everything and cannot fold everything. Call enough to keep him honest, with the best of your bluff-catchers.'],
      example: { title: 'Facing a pot-size river bet', lines: ['MDF = 50%. Defend half of your range that reached the river.', 'Call with your better bluff-catchers (hands that beat bluffs); fold the worst.', 'Against a population that rarely bluffs big, fold more.'] },
      takeaway: 'Defend about the MDF against unknown players; fold more against players who rarely bluff.',
    },
    {
      id: 'read', kind: 'learn', title: 'Reading the line', minutes: 8,
      text: ['Ask what his line represents: does the story make sense with strong hands, and are there many bluffs available?'],
      points: ['Big bet after checks on a missed draw board: plausible bluff.', 'Triple barrel with scary river card: often value.', 'Check-raise on the river: usually strong.'],
      takeaway: 'Count combinations of value and bluffs in his line.',
    },
    {
      id: 'quiz', kind: 'quiz', title: 'Check yourself', minutes: 6,
      text: ['Three questions.'],
      quiz: [
        { q: 'Pot-size bet: what share of the bettor\'s range should be bluffs?', options: ['20%', '33%', '50%', '67%'], answer: 1, why: '100 ÷ 300 = 33%.' },
        { q: 'MDF against a pot-size bet?', options: ['33%', '50%', '67%', '75%'], answer: 1, why: '1 − 100 ÷ 200 = 50%.' },
        { q: 'Best river bluff hand?', options: ['Second pair', 'Missed flush draw with a blocker', 'Top pair', 'Pocket aces'], answer: 1, why: 'No showdown value, has blockers.' },
      ],
      takeaway: 'MDF = pot ÷ (pot + bet).',
    },
    {
      id: 'play', kind: 'practice', title: 'Play it', minutes: 18,
      text: ['Play 25 hands. On each river decision, write down: his value combos, his bluff combos, your price.'],
      takeaway: 'Count combos, then decide.',
      go: { tab: 'table', label: 'Open the table' },
    },
  ],
}

const TOURNEY: SessionTopic = {
  id: 'tournament',
  title: 'Tournament stacks, M and ICM',
  blurb: 'Short-stack zones, push/fold basics, and why chips are not worth the same near the money.',
  level: 'Intermediate',
  format: 'tournament',
  steps: [
    {
      id: 'm', kind: 'calc', title: 'M-ratio: how many rounds you have', minutes: 8,
      text: ['M tells you how many orbits you can survive paying the blinds and antes. It is the quickest way to find your zone.'],
      formula: 'M = stack ÷ (small blind + big blind + antes)',
      table: { head: ['M', 'Zone', 'Plan'], rows: [['20+', 'Green', 'Normal play, all options'], ['10-20', 'Yellow', 'Fewer speculative hands, look for 3-bets'], ['6-10', 'Orange', 'Raise-or-fold, shove soon'], ['1-6', 'Red', 'Push or fold'], ['< 1', 'Dead', 'Any two cards']] },
      example: { title: 'Do it yourself', lines: ['Blinds 200/400, antes total 100, you have 6,000.', 'Cost per round = 200 + 400 + 100 = 700.', 'M = 6,000 ÷ 700 ≈ 8.6: orange zone.'] },
      takeaway: 'M = stack ÷ cost per round. Under about 10: raise or fold. Under 6: push or fold.',
    },
    {
      id: 'pushfold', kind: 'learn', title: 'Push or fold', minutes: 10,
      text: ['With 10 big blinds or less, shoving beats small raises because folding gives up too much of your stack to the blinds.'],
      points: ['Heads-up, a button shove at 8bb is correct with a very wide range (well over half of hands).', 'The big blind calls with a wide range too because the price is good.', 'Use the Labs push/fold chart for exact numbers.'],
      takeaway: 'Short stacks shove wide because folding costs more than the risk.',
      go: { tab: 'labs', label: 'Open Labs' },
    },
    {
      id: 'icm', kind: 'learn', title: 'ICM: chips are not equal to money', minutes: 12,
      text: ['In a tournament, doubling your chips does not double your prize share. Losing your last chips costs more than winning chips earns, so you need more equity to call all-in.'],
      example: { title: 'Bubble factor', lines: ['If a bubble factor is 1.5, risking a chip loses 1.5 times what winning one gains.', 'Required equity for a call rises from 50% to about 60%.', 'The big stack can pressure medium stacks; medium stacks avoid each other.'] },
      takeaway: 'Near pay jumps: tighten your calls, widen your shoves against tight callers.',
      go: { tab: 'labs', label: 'ICM calculator' },
    },
    {
      id: 'quiz', kind: 'quiz', title: 'Check yourself', minutes: 8,
      text: ['Three questions.'],
      quiz: [
        { q: 'Blinds 100/200, ante 25 x 2 players, stack 3,000. What is M?', options: ['6.5', '8.6', '10', '15'], answer: 1, why: 'Cost per round = 100 + 200 + 50 = 350; 3,000 ÷ 350 ≈ 8.6.' },
        { q: 'Why call tighter near the bubble?', options: ['Chips lose value', 'Losing chips costs more than winning them gains', 'Luck', 'Antes'], answer: 1, why: 'ICM makes risk asymmetric.' },
        { q: 'M of 4 means?', options: ['Green zone', 'Push or fold', 'Normal raise', 'Limp'], answer: 1, why: 'Red zone.' },
      ],
      takeaway: 'Count M first, then pick the plan.',
    },
    {
      id: 'play', kind: 'practice', title: 'Play it', minutes: 22,
      text: ['Open the Labs tournament tools and run five spots, then play hands in tournament mode.'],
      takeaway: 'Practise the shove and call spots at several stack sizes.',
      go: { tab: 'labs', label: 'Open Labs' },
    },
  ],
}

export const SESSION_TOPICS: SessionTopic[] = [BET_SIZING, POT_ODDS, PREFLOP, CBET, BLUFF, TOURNEY]
