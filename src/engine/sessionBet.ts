import type { SessionTopic } from './sessions'
import { alpha, bluffShare, geometricFraction, mdf, requiredEquityFromFraction } from './calc'

const p0 = (x: number): string => `${(x * 100).toFixed(0)}%`
const SIZES: [string, number][] = [['25%', 0.25], ['33%', 1 / 3], ['50%', 0.5], ['66%', 2 / 3], ['75%', 0.75], ['100% (pot)', 1], ['150% (overbet)', 1.5]]

const sizeRows = SIZES.map(([label, f]) => [label, p0(requiredEquityFromFraction(f)), p0(bluffShare(f)), p0(mdf(100, 100 * f)), p0(alpha(100, 100 * f))])
const g1 = geometricFraction(6, 3)
const g2 = geometricFraction(6, 2)
const g3 = geometricFraction(2, 1)
const g4 = geometricFraction(13, 3)

export const BET_SIZING: SessionTopic = {
  id: 'bet-sizing',
  title: 'Bet sizing',
  blurb: 'Why you bet small or big, how to pick the size on every street, and the maths behind it.',
  level: 'Core',
  format: 'both',
  steps: [
    {
      id: 'why', kind: 'learn', title: 'Why size is a decision, not a habit', minutes: 4,
      text: [
        'Most players choose a size by feel: the same bet every time, or whatever "looks right". But every size changes three things at once: how often the opponent can call profitably, how many bluffs you can afford, and how much you win when you are ahead.',
        'A good size is the one that best does the job of that particular bet. This hour gives you a way to decide, in about ten seconds, what the job is and which size fits.',
      ],
      points: ['Size sets the price your opponent gets.', 'Size sets how many bluffs your range can hold.', 'Size sets how much value you collect, and how much you risk.'],
      takeaway: 'Name the job of the bet first (value, bluff or protection), then pick the size that does that job.',
    },
    {
      id: 'jobs', kind: 'learn', title: 'The three jobs of a bet', minutes: 7,
      text: [
        'Every bet has one of three jobs. Ask yourself which one before you choose a number.',
      ],
      points: [
        'Value: you want a worse hand to call. Choose the size that the best worse hands will still call. Ask: "what does he call with, and what is the most he calls?"',
        'Bluff: you want a better hand to fold. Choose the cheapest size that still makes him fold enough. A bigger bluff risks more for the same result.',
        'Protection / denial: you are ahead but a free card could beat you (flush or straight draws, overcards). Bet enough that draws pay a wrong price. Ask: "what price makes his draw a mistake?"',
      ],
      example: {
        title: 'Same hand, different job',
        lines: [
          'You hold A♠ K♦ on K♥ 7♣ 2♦ (rainbow, dry). Opponent can have worse kings, sevens, pocket pairs and ace-high. Job: thin value, so bet small (about 1/3 pot) and let those hands call.',
          'You hold K♥ Q♥ on J♥ 9♥ 3♣. Opponent can have draws and pairs. Job: value plus protection, so bet bigger (about 2/3 pot) to charge the draws.',
        ],
      },
      takeaway: 'Value: the most worse hands call. Bluff: the cheapest size that folds enough. Protection: a price that makes draws wrong.',
    },
    {
      id: 'math', kind: 'calc', title: 'The maths of every size', minutes: 8,
      text: [
        'This table is the foundation of the whole topic. For each bet size (as a percentage of the pot) it shows what your opponent needs and what you can afford. Read across one row at a time.',
      ],
      table: { head: ['Bet size', 'Opponent needs equity', 'Bluffs in your bet', 'He must defend (MDF)', 'You need him to fold'], rows: sizeRows },
      formula: 'Opponent needs = bet ÷ (pot + 2 × bet)\nBluffs in your bet = the same number\nHe must defend = 1 − bet ÷ (pot + bet)',
      example: {
        title: 'Work out a 50% pot bet yourself',
        lines: [
          'Pot is 100, you bet 50. He pays 50 to win 150 (the pot plus your bet).',
          'He needs equity of 50 ÷ 200 = 25%. (50 call, pot after the call is 200.)',
          'A balanced bet range has 25% bluffs and 75% value: for every 3 value bets, 1 bluff.',
          'He must defend 100 ÷ 150 = 67% of his range, or you profit from any bluff.',
        ],
      },
      takeaway: 'Small bets need few bluffs and give a good price. Big bets need many bluffs and ask for a lot of folds. Half pot: 25% bluffs; pot: 33%.',
    },
    {
      id: 'value', kind: 'learn', title: 'Sizing for value', minutes: 7,
      text: [
        'When you bet for value, you are not trying to make him fold. Your goal is to get the most from hands that call. Two things decide the size: how strong your hand is relative to his calling range, and how much he is willing to pay.',
      ],
      points: [
        'Strong hand, and he has many second-best hands (top pair, overpairs, draws): bet bigger. Those hands pay.',
        'Medium hand, and he only continues with better: bet small, or check, to avoid being raised off the pot.',
        'Thin value (a hand that is barely ahead): small bet. A big bet only gets called by better.',
        'Against a calling station, bet bigger for value; he does not fold, so a larger size means more money.',
      ],
      example: {
        title: 'The "most he calls" test',
        lines: [
          'River, pot 100. You have top pair, good kicker. He has about 40% weaker pairs and ace-highs that would call a small bet, and he folds them to a big bet.',
          'Bet 33: called by, say, 40% of his range, and you win 33 each time you are ahead and called.',
          'Bet 100: called by only the strong part, maybe 15% of his range, and most of those beat you.',
          'The smaller bet earns more because more worse hands call.',
        ],
      },
      takeaway: 'Size for value by asking what worse hands call and what the most they will pay is. Thin value goes small.',
    },
    {
      id: 'texture', kind: 'learn', title: 'Board texture, range advantage and size', minutes: 8,
      text: [
        'The same hand wants a different size on different boards. Two ideas drive it: who has the stronger range on this board (range advantage), and how much equity the opponent\'s hands will gain on later streets (how wet the board is).',
      ],
      points: [
        'Dry boards (K♠ 7♦ 2♣): few draws, the raiser has the range advantage. Bet small and often (about 1/3 pot). The opponent has little to fight with and you do not need to charge draws.',
        'Paired boards (8♥ 8♣ 3♦): similar, small size at high frequency, since few hands improve.',
        'Wet boards (J♥ T♥ 8♣): many draws and hands that are close in strength. Bet bigger (about 2/3 pot) with value and good draws, and check more weak hands.',
        'Low connected boards (6♥ 5♦ 4♣): the caller often has more of the range. Raiser checks more, and bets are polarised.',
        'In position you can bet smaller, because you realise your equity more easily. Out of position you need larger bets with strong hands to avoid giving a cheap price.',
      ],
      takeaway: 'Dry and high: small and often. Wet and connected: bigger and more selective. Low connected: check more.',
      go: { tab: 'train', label: 'Practise on the Flop trainer' },
    },
    {
      id: 'spr', kind: 'calc', title: 'Stack depth: SPR and geometric sizing', minutes: 7,
      text: [
        'SPR (stack-to-pot ratio) is the effective stack divided by the pot on the flop. A single-raised pot at 100bb has an SPR of about 15-19; a 3-bet pot about 5-6. It tells you how many bets are left and which hands can play for stacks.',
        'If you want to get all-in by the river, you can plan the sizes in advance. A geometric size is the same fraction of the pot on every street so that the last bet is all-in.',
      ],
      formula: 'Geometric fraction = ((1 + 2 × SPR) ^ (1 ÷ streets) − 1) ÷ 2',
      table: {
        head: ['Situation', 'Streets left', 'Bet each street'],
        rows: [
          ['SPR 6 (a typical 3-bet pot at 100bb)', '3', `${p0(g1)} of the pot`],
          ['SPR 6, but you want it all-in by the turn', '2', `${p0(g2)} of the pot`],
          ['SPR 2 (stacks are shallow)', '1', `${p0(g3)} of the pot (just shove)`],
          ['SPR 13 (deep stacks, 3 streets)', '3', `${p0(g4)} of the pot`],
        ],
      },
      example: {
        title: 'Check one yourself: SPR 6, three streets',
        lines: [
          'Pot 10, stacks 60. Add one bet of 2/3: 6.7. If called, pot 23.3; next bet of 15.6; pot 54.4; last bet 36.3. Total in is about 58.6 of the 60.',
          'So betting about 2/3 pot on each street gets the money in. That is why 2/3 pot is a common size in 3-bet pots at 100bb.',
        ],
      },
      points: ['SPR under 3: top pair and better can commit. Bet to build the pot, or shove.', 'SPR 4-10: plan a size sequence, commit with strong hands only.', 'SPR over 13: be careful with one pair; big pots belong to strong hands and good draws.'],
      takeaway: 'SPR 6 (a 3-bet pot at 100bb): 2/3 pot on three streets gets all-in. A single-raised pot at 100bb is much deeper (SPR near 15-19), so pot-size bets or bigger would be needed to get all-in; lower SPR means committing more easily.',
    },
    {
      id: 'polar', kind: 'learn', title: 'Polarised bets, overbets and the river', minutes: 6,
      text: [
        'A polarised range contains the very strong and the very weak, nothing in the middle. It bets big. A merged (linear) range contains strong and medium hands and bets smaller.',
        'On the river there are no draws left to protect against, so sizing is about two things only: what worse hands call, and how many bluffs you can include.',
      ],
      points: [
        'River with the nuts or close: bet big (75% to pot, sometimes an overbet) if he has strong hands to call with.',
        'River with a medium hand: bet small for thin value, or check and call.',
        'River bluff: use hands that block his calling hands and that are not worth showing down. Use the same size as your value bets.',
        'Overbets (more than pot) work when you have a clear range advantage, many nut hands, and he is capped (has no strong hands).',
      ],
      example: {
        title: 'How many bluffs for a pot-size river bet?',
        lines: [
          'Pot size gives him 2-to-1: he needs 33% equity.',
          'So 1 bluff per 2 value hands (33% bluffs) is balanced. With 6 value hands, bring about 3 bluffs.',
          'With a 33% bet (1/3 pot) you can bring only 20% bluffs: 1 bluff per 4 value hands.',
        ],
      },
      takeaway: 'Big bets are polarised: nuts and bluffs. Bluff share is size ÷ (1 + 2 × size). Use the same size for bluffs and value.',
    },
    {
      id: 'exploit', kind: 'learn', title: 'Adjusting size to the opponent', minutes: 5,
      text: ['The numbers above are the baseline. In practice you change the size according to how the opponent reacts.'],
      points: [
        'He calls too much (station): bet bigger for value, bluff less. Do not bluff him; he does not fold.',
        'He folds too much: bet smaller or bluff more. A small bet with many bluffs prints money.',
        'He raises too much: bet smaller and trap with the strongest hands.',
        'He never raises: bet thinner for value, and fold when he finally does.',
        'Against unknown opponents, stay at the baseline sizes and watch what they do with medium hands.',
      ],
      takeaway: 'Stations: bigger value, fewer bluffs. Folders: more bluffs, smaller sizes.',
    },
    {
      id: 'quiz', kind: 'quiz', title: 'Check yourself', minutes: 8,
      text: ['Five questions. Pick an answer and read the explanation; every one matches a step above.'],
      quiz: [
        { q: 'You bet 1/2 pot. How much equity does the opponent need to call?', options: ['20%', '25%', '33%', '50%'], answer: 1, why: 'Bet ÷ (pot + 2 × bet) = 0.5 ÷ 2 = 25%.' },
        { q: 'On a dry K♠ 7♦ 2♣ flop, you raised pre-flop from the button and the big blind called. Which plan fits best?', options: ['Bet small with a large part of the range', 'Check almost always', 'Bet pot with everything', 'Bet big only with bluffs'], answer: 0, why: 'You have the range advantage and there are few draws to charge, so a small bet at high frequency works.' },
        { q: 'River, pot 100. You bet 100. About what share of your betting range should be bluffs?', options: ['10%', '20%', '33%', '50%'], answer: 2, why: 'Pot-size bet: 100 ÷ 300 = 33% bluffs, or one bluff per two value hands.' },
        { q: 'A calling station is in the hand and you have top pair, good kicker. What is the best change?', options: ['Bet bigger for value', 'Bluff more', 'Check to induce', 'Bet smaller to keep him in'], answer: 0, why: 'He does not fold, so a larger size wins more from the hands that call.' },
        { q: 'SPR is about 6 on the flop and you want to get all-in by the river. Roughly what bet on each street?', options: ['1/3 pot', '1/2 pot', '2/3 pot', 'Pot'], answer: 2, why: 'Geometric: ((1 + 12)^(1/3) − 1) ÷ 2 ≈ 0.68 of the pot.' },
      ],
      takeaway: 'If an answer was wrong, go back to the step it came from and redo the calculation by hand.',
    },
    {
      id: 'play', kind: 'practice', title: 'Play it: one goal for 20 hands', minutes: 8,
      text: [
        'Learning sticks when you apply it immediately. Open the table and play about 20 hands with one goal.',
      ],
      points: [
        'Before each bet, say the job aloud: value, bluff or protection.',
        'Pick the size from the job. If you are unsure, use the Calculator or PROFIT steps.',
        'After the hand, read the coach note for any bet that was marked a mistake and find which step explains it.',
      ],
      takeaway: 'One goal per session: name the job, then choose the size.',
      go: { tab: 'table', label: 'Open the table' },
    },
  ],
}
