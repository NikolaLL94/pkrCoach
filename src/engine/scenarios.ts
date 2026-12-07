// Edge-case scenarios: an unusual situation, a multiple-choice answer (radio or checkboxes),
// the correct decision, why, and how to work it out yourself. Missed ones come back first.

export type ScenarioTag = 'odds' | 'rules' | 'preflop' | 'sizing' | 'cbet' | 'bluff' | 'exploit' | 'tourney'
export type ScenarioKind = 'edge' | 'calc' | 'concept'

export interface Scenario {
  id: string
  tag: ScenarioTag
  kind: ScenarioKind
  title: string
  setup: string[]
  question: string
  options: { t: string; ok: boolean }[]
  why: string
  how: string[]
}

export const TAG_LABEL: Record<ScenarioTag, string> = {
  odds: 'Pot odds and EV', rules: 'Rules and showdowns', preflop: 'Preflop', sizing: 'Bet sizing', cbet: 'Flop and turn',
  bluff: 'Bluffing and calling', exploit: 'Exploits', tourney: 'Tournaments',
}

type Row = [string, boolean]
const S = (id: string, tag: ScenarioTag, kind: ScenarioKind, title: string, setup: string[], question: string, opts: Row[], why: string, how: string[]): Scenario =>
  ({ id, tag, kind, title, setup, question, options: opts.map(([t, ok]) => ({ t, ok })), why, how })

export const SCENARIOS: Scenario[] = [
  // ---------------------------------------------------------------- odds
  S('odds-overbet', 'odds', 'calc', 'Facing an overbet', ['River. The pot is 100. Villain bets 150, more than the pot.'], 'How much equity do you need to call?',
    [['25%', false], ['37.5%', true], ['43%', false], ['60%', false]],
    'You pay 150 to win 250 (the pot plus his bet), so the pot after your call is 400 and your share is 150 of it.',
    ['Needed equity = call ÷ (pot + his bet + call)', '= 150 ÷ (100 + 150 + 150) = 150 ÷ 400 = 37.5%']),
  S('odds-bb-3x', 'odds', 'calc', 'Big blind against a 3bb open', ['Heads-up, blinds 0.5/1. The button raises to 3bb.'], 'What equity does the big blind need to call?',
    [['25%', false], ['33%', true], ['40%', false], ['50%', false]],
    'You already have 1bb in. The pot is 3 + 1 = 4 and you add 2 more.',
    ['Pot before you call = 3 + 1 = 4', 'Needed equity = 2 ÷ (4 + 2) = 33%']),
  S('odds-ev-bluff', 'odds', 'calc', 'EV of a bluff', ['River, pot 100. You bet 50 with a hand that never wins when called. You think he folds 40% of the time.'], 'What is the expected value of the bet?',
    [['-10', false], ['0', false], ['+10', true], ['+40', false]],
    'When he folds you win the pot (100); when he calls you lose your 50.',
    ['EV = fold% × pot − (1 − fold%) × bet', '= 0.40 × 100 − 0.60 × 50 = 40 − 30 = +10', 'Break-even fold% = 50 ÷ 150 = 33%']),
  S('odds-mdf', 'odds', 'calc', 'How often must you defend?', ['River, pot 100. Villain bets half pot (50).'], 'To stop his bluffs from profiting automatically, what share of your range must continue?',
    [['50%', false], ['67%', true], ['75%', false], ['33%', false]],
    'MDF (minimum defence frequency) is the pot divided by the pot plus his bet.',
    ['MDF = pot ÷ (pot + bet) = 100 ÷ 150 = 67%', 'A pot-size bet gives 50%, a 1/3 pot bet gives 75%']),
  S('odds-15outs', 'odds', 'calc', 'Combo draw on the flop', ['Flop. You hold a flush draw plus an open-ended straight draw: 15 outs. Two cards to come.'], 'About how much equity do you have against a made hand?',
    [['30%', false], ['45%', false], ['54%', true], ['75%', false]],
    'The rule of 4 would say 60%, but it overstates with many outs. The real number is about 54%.',
    ['Quick rule of 4: 15 × 4 = 60%', 'Correct for large draws by subtracting (outs − 8): 60 − 7 = 53%', 'Exact: 1 − (32 ÷ 47 × 31 ÷ 46) = 54%']),
  S('odds-shallow-flush', 'odds', 'edge', 'Flush draw, but no money behind', ['Turn, pot 100. Villain bets 50 and has only 10 left behind. You hold a flush draw (9 outs).'], 'What is the best decision?',
    [['Call, you are getting good implied odds', false], ['Fold: the price is 25%, you have about 20%, and there is no money left to win', true], ['Call and plan to bluff the river', false], ['Raise to 150', false]],
    'You need 25% to call 50 into 150, and one card gives you 9 ÷ 46 = 20%. The extra needed from later streets is about 55, but he only has 10 left to lose.',
    ['Price = 50 ÷ (150 + 50) = 25%', 'Equity = 9 ÷ 46 = 19.6%', 'Extra needed = call ÷ equity − (pot + call) = 50 ÷ 0.196 − 200 = 55', 'Most he can still pay: 10. 10 < 55, so fold.']),

  // ---------------------------------------------------------------- rules
  S('rules-short-call', 'rules', 'edge', 'Short all-in call', ['River, you bet 100 into a pot of 100. Villain has only 40 left and calls all-in.'], 'How much of your bet is returned to you?',
    [['0', false], ['40', false], ['60', true], ['100', false]],
    'Only the amount he can match is in play. The uncalled part of your bet goes back to you.',
    ['Returned = your bet − his call = 100 − 40 = 60', 'The pot you play for = 100 + 40 + 40 = 180']),
  S('rules-royal-board', 'rules', 'edge', 'The board plays', ['River board: A♠ K♠ Q♠ J♠ 10♠. You hold 2♥ 2♦. Villain holds 9♦ 8♦.'], 'What happens?',
    [['You win with a pair of twos', false], ['Villain wins with the higher card', false], ['The pot is split: both play the royal flush on the board', true], ['Everyone folds and re-deals', false]],
    'The best five cards are all on the board, and no hole card can improve on a royal flush. Each player plays the board.',
    ['Make the best five-card hand from board + hole cards.', 'Both best hands equal A-K-Q-J-10 of spades, so the pot is split.']),
  S('rules-kicker', 'rules', 'edge', 'Third kicker decides', ['River board: K♠ K♦ 8♣ 4♥ 2♦. You hold A♣ Q♣. Villain holds A♦ J♦.'], 'Who wins?',
    [['Split pot, both have kings with an ace', false], ['You win: your queen is the second kicker that beats his jack', true], ['Villain wins on the diamonds', false], ['It depends on the suits', false]],
    'Both hold a pair of kings (from the board) with an ace kicker. The next card decides: your queen beats his jack. The 8 is the same for both but does not matter.',
    ['Your five: K K A Q 8', 'His five: K K A J 8', 'Compare card by card: K, K, A tie, then Q beats J. Suits never decide a hand.']),

  // ---------------------------------------------------------------- preflop
  S('pre-minraise', 'preflop', 'edge', 'The min-raise', ['Heads-up. The button min-raises to 2bb. You are in the big blind with K♣ 7♦.'], 'What is the best plan?',
    [['Fold: offsuit king-seven is weak', false], ['Call: the price is only 25% and the hand has enough equity', true], ['Shove 100bb', false], ['3-bet to 15bb', false]],
    'The call costs 1bb into a pot of 3bb, so you need only 25% equity. K7o has well over that against a wide button range.',
    ['Price = 1 ÷ (3 + 1) = 25%', 'K7o has roughly 40% against a wide range', 'It will play out of position, so expect to realise a little less, but there is still a good margin.']),
  S('pre-3bet-folder', 'preflop', 'edge', 'He folds to every 3-bet', ['Over 60 hands you notice the button folds to 90% of your 3-bets.'], 'Which adjustments are right? Select all that apply.',
    [['3-bet more bluffs, such as suited aces and suited connectors', true], ['Use a smaller 3-bet size, because he folds anyway', true], ['Call more with your strongest hands to trap him', false], ['Stop 3-betting for value', false]],
    'If he folds too often, 3-betting is a free win more often, so add bluffs. A smaller size risks less for the same fold rate. Keep value-betting your strong hands: the strongest hands still want to get money in.',
    ['A 3-bet to 7bb risks 6 more to win the 3.5bb already in the pot, so a pure bluff breaks even at 6 ÷ 9.5 = 63% folds.', 'At 90% folds a pure bluff makes 0.9 × 3.5 − 0.1 × 6 = +2.55bb, so even weak hands profit.']),
  S('pre-limp-raise', 'preflop', 'edge', 'The button limps', ['Heads-up. The button just calls the big blind (limps). You are in the big blind with K♠ Q♠.'], 'What is the best play?',
    [['Check, you want to see a cheap flop', false], ['Raise to about 3bb for value and to take the initiative', true], ['Raise to 20bb', false], ['Fold', false]],
    'A limp usually shows a weaker range and caps it. A suited broadway hand is far ahead of it, so build the pot with a raise.',
    ['Pot is 2bb; a raise to 3bb risks 2 more to win a pot where you have a strong hand against a capped range.', 'A very big raise gets fewer calls from the hands you beat.']),
  S('pre-3bettor', 'preflop', 'edge', 'He 3-bets far too much', ['The big blind 3-bets about 40% of the time. You are the button with 100bb.'], 'Which adjustments help? Select all that apply.',
    [['4-bet light with blockers such as A5s', true], ['Call more 3-bets in position with playable hands', true], ['Fold most hands to every 3-bet', false], ['Stop opening the button', false]],
    'A 40% 3-betting range has many weak hands, so 4-bet bluffs fold them and playable hands can call in position. Folding too much lets him win every time.',
    ['A 40% range is mostly weak hands, so much of it must fold to a 4-bet or he gives up money.', 'Playable hands also do well when called in position, so you do not need to fold them.']),

  // ---------------------------------------------------------------- sizing
  S('size-air-dry', 'sizing', 'concept', 'Ace-high on a dry board', ['You raised the button, the big blind called and checked. Flop: K♠ 7♦ 2♣. You hold A♥ Q♦.'], 'What is the best plan?',
    [['Bet small, about 1/3 pot', true], ['Bet pot', false], ['Shove', false], ['Check every time, ace-high is too weak', false]],
    'You have the range advantage on a high, dry board. A small bet needs few folds to profit (25%) and your hand has overcards and some equity.',
    ['Break-even fold% = 33 ÷ 133 = 25%', 'Bigger bets need more folds: pot needs 50%.']),
  S('size-station-nuts', 'sizing', 'edge', 'Nuts against a calling station', ['River, pot 100. You have the nuts. Villain has called every bet for 50 hands and rarely raises.'], 'What size?',
    [['Check, to induce a bluff', false], ['A small bet of about 1/3 pot', false], ['A large bet, 3/4 pot or more', true], ['A min-bet', false]],
    'He does not fold, so a larger bet earns more from the same calls. Checking wastes the money he would have paid.',
    ['Compare: 33 × (his call frequency) with 75 × (his call frequency).', 'If he calls 60% either way, EV = 20 vs 45.']),
  S('size-small-cbet', 'sizing', 'concept', 'When do small c-bets work?', ['You are the preflop raiser and want to choose a small flop bet.'], 'Which of these favour a SMALL bet? Select all that apply.',
    [['Dry, high board such as K♠ 7♦ 2♣', true], ['Paired board such as 8♥ 8♣ 3♦', true], ['You are in position', true], ['Wet, connected board such as 9♥ 8♥ 7♣', false], ['The opponent is a calling station', false]],
    'Small bets work where you have the range advantage and few draws need charging. Wet boards want bigger bets with value and draws, and calling stations should be bet bigger for value.',
    ['Ask: who has the stronger range? Are there draws to charge? Does he fold too much or too little?']),
  S('size-spr15', 'sizing', 'edge', 'Very low SPR', ['Flop. Pot 60, effective stacks 90 (SPR 1.5). You hold top pair, top kicker. Villain checks.'], 'What is the plan?',
    [['Check and call a bet', false], ['Bet small and fold to a raise', false], ['Bet and be willing to get all-in', true], ['Check-fold', false]],
    'With SPR under 2, top pair is strong enough to commit. Folding after betting throws away your equity.',
    ['SPR = 90 ÷ 60 = 1.5', 'A bet of about 2/3 pot (40) leaves 50 behind in a pot of 140, so you are effectively committed.']),

  // ---------------------------------------------------------------- cbet / flop & turn
  S('cbet-mono', 'cbet', 'edge', 'Monotone flop, no flush card', ['You raised the button and the big blind called. Flop: K♠ 8♠ 3♠. You hold A♦ Q♦ (no spade).'], 'What is the best plan?',
    [['Check back most of the time', true], ['Bet pot', false], ['Bet small every time', false], ['Shove', false]],
    'The caller has many more flushes and flush draws. With no spade you have little equity, so you mostly check and keep the pot small.',
    ['Count: he has 3 spade cards in many hands; you have none.', 'Without a flush draw or blocker, a bet has little equity when called.']),
  S('cbet-checkraise', 'cbet', 'edge', 'Check-raise on a wet board', ['Flop J♥ T♥ 8♣. You hold K♦ K♣ and bet 1/3 pot. Villain check-raises to 3x your bet.'], 'What is the best response?',
    [['Fold: overpairs lose on wet boards', false], ['Call: you still have a strong hand and many draws are drawing at you', true], ['Fold unless you have a heart', false], ['Always shove', false]],
    'An overpair is far ahead of the draws and worse made hands he can raise with. Calling keeps his bluffs in and lets you reassess the turn.',
    ['Check-raise ranges contain both strong hands and draws.', 'Kings beat all draws that have no pair and most one-pair hands, so folding gives up too much.']),
  S('cbet-probe', 'cbet', 'concept', 'The button checks back', ['Heads-up. The button raised, you defended in the big blind and checked the flop; the button checked back. The turn is a blank.'], 'What does this suggest?',
    [['His range is capped: strong hands would bet, so you can bet with a wide range', true], ['He must have a monster, so check again', false], ['Fold everything', false], ['Bet only the nuts', false]],
    'When a player checks back the flop, the hands that would have bet (strong hands and many bluffs) are less likely. This makes his range weaker, so a probe bet works.',
    ['Ask: which hands would he have bet on the flop? Those are mostly removed from his range.']),

  // ---------------------------------------------------------------- bluff
  S('bluff-nobluffer', 'bluff', 'edge', 'He never bluffs the river', ['River, pot 100. Villain bets 100. Your notes: in 40 hands, he has never shown a bluff on the river. You hold second pair.'], 'What is the best decision?',
    [['Call, the pot odds say 33% is enough', false], ['Fold: his range is almost all value', true], ['Raise all-in', false], ['Call because MDF says you must defend half', false]],
    'MDF assumes a balanced opponent. If he almost never bluffs, your bluff-catcher beats nothing, so fold.',
    ['Needed equity = 100 ÷ 300 = 33%', 'If he bluffs 5% of the time, your equity is about 5%.']),
  S('bluff-candidates', 'bluff', 'concept', 'Choosing river bluffs', ['River. You missed your draws and the board has a possible flush. Which hands are good river bluffs? Select all that apply.'], 'Which hands make good bluffs?',
    [['A busted flush draw holding the ace of the flush suit', true], ['Top pair with a weak kicker', false], ['A busted straight draw with no showdown value', true], ['Pocket aces', false], ['Second pair', false]],
    'Good bluffs have no showdown value and ideally block his calling hands. Hands with showdown value should check; the best hands bet for value.',
    ['Question 1: does it win at showdown? If yes, check.', 'Question 2: does it block his calls? If yes, bluff.']),
  S('bluff-same-size', 'bluff', 'concept', 'Why the same size?', ['You choose a river size for both your value bets and bluffs.'], 'Why should they be the same size?',
    [['So the opponent cannot tell which is which', true], ['Because bigger bets always win', false], ['Because it is easier to count', false], ['Because the rules require it', false]],
    'If bluffs use a different size, a good opponent learns the pattern and adjusts: calling the small ones and folding the big ones.',
    ['Different sizes tell a story. Equal sizes keep him guessing.']),

  // ---------------------------------------------------------------- exploit
  S('exp-overfolder', 'exploit', 'edge', 'He folds to river bets', ['Over 50 hands, villain folds to 70% of your river bets. You hold a missed draw.'], 'What is the best use of that information?',
    [['Bluff more, with a small to medium size', true], ['Bluff less', false], ['Only bet the nuts', false], ['Check every time', false]],
    'He overfolds, so bluffs profit; a smaller size needs fewer folds and risks less.',
    ['Break-even for a half-pot bluff = 33%; he folds 70%.', 'EV = 0.7 × 100 − 0.3 × 50 = +55 on a pot of 100.']),
  S('exp-station', 'exploit', 'concept', 'Playing a calling station', ['Villain calls too much on every street.'], 'Which adjustments are right? Select all that apply.',
    [['Bet thin value hands more often', true], ['Bluff less', true], ['Bluff more', false], ['Slowplay your strong hands', false]],
    'A player who calls too much pays off value hands and ignores bluffs. Slowplaying gives him free cards.',
    ['More calls: value hands earn more. More calls: bluffs earn less.']),
  S('exp-checkraiser', 'exploit', 'edge', 'He check-raises everything', ['Every time you c-bet small, villain check-raises. It has happened four times in a row.'], 'What is a sensible adjustment?',
    [['Keep betting the same, and stop calling', false], ['Bet your strong hands and continue with strong hands and draws; check back weak hands and stop bluffing small bets', true], ['Always shove over it', false], ['Stop betting entirely', false]],
    'You do not want to c-bet bluffs into a player who raises. Keep betting for value, call or raise with strong hands, and check back weak hands.',
    ['Raise frequency high → your bluffs lose money.', 'Your strong hands win extra from his bluff-raises.']),
  S('exp-unknown', 'exploit', 'concept', 'An opponent you do not know', ['It is a new opponent and you have no reads.'], 'What is best?',
    [['Use baseline sizes and ranges, and watch what he does with medium-strength hands', true], ['Assume he is a bluffer and call everything', false], ['Assume he never bluffs and fold', false], ['Play only premium hands', false]],
    'Without information, balanced baseline play loses little. Collect evidence, then adjust.',
    ['Track: how often does he fold, call and raise in key spots?']),

  // ---------------------------------------------------------------- tourney
  S('tour-m-red', 'tourney', 'calc', 'Which zone are you in?', ['Blinds 300/600, antes total 150, you have 4,200 chips.'], 'What is your M and your plan?',
    [['M = 4: red zone, push or fold', true], ['M = 7: raise-or-fold', false], ['M = 14: normal play', false], ['M = 28: speculative hands are fine', false]],
    'Cost of one round = 300 + 600 + 150 = 1,050. Your stack lasts four rounds.',
    ['M = 4,200 ÷ 1,050 = 4.0', 'Red zone is M under about 6: raising and folding loses too much, so shove or fold.']),
  S('tour-bubble-bf', 'tourney', 'calc', 'Bubble factor', ['Near the bubble. The bubble factor against this opponent is 1.5. Pot odds alone would need 50%.'], 'About what equity do you need for an all-in call?',
    [['50%', false], ['55%', false], ['60%', true], ['75%', false]],
    'A bubble factor of 1.5 means losing a chip costs 1.5 times what winning one gains. Required equity = BF ÷ (BF + 1).',
    ['1.5 ÷ 2.5 = 60%']),
  S('tour-shove-4bb', 'tourney', 'edge', 'Four big blinds', ['Heads-up, you are on the button with 4bb and hold K♣ 3♦.'], 'What do you do?',
    [['Fold: king-three is too weak', false], ['Limp', false], ['Min-raise', false], ['Shove all-in', true]],
    'With 4bb, folding gives up too much and a small raise commits you anyway. A wide shove has fold equity plus real equity when called.',
    ['A shove wins the 1.5bb in the pot whenever he folds.', 'When called, even K3o has real equity, and a small raise would leave you committed anyway.']),
  S('tour-pko', 'tourney', 'edge', 'A bounty on the table', ['Progressive knockout tournament. Villain shoves and covers you. If you win, you collect his bounty as well.'], 'How should the bounty change your call?',
    [['Call with a wider range: the bounty adds to what you win', true], ['Call tighter: the risk is greater', false], ['It does not change anything', false], ['Always fold', false]],
    'The bounty is extra value you win only if you call and win, so the equity you need falls.',
    ['Required equity = call ÷ (pot + bounty value + call).', 'A bigger prize for the same price means a lower break-even equity.']),
  S('tour-bigstack', 'tourney', 'concept', 'Big stack on the bubble', ['Three players are left, two get paid. You have the big stack; the other two are medium and short.'], 'What does ICM suggest?',
    [['You can put pressure on the others: they must avoid going out', true], ['You should fold more, to protect the lead', false], ['Everyone plays normally', false], ['The short stack should call every shove', false]],
    'Players who risk elimination need extra equity to call, so the big stack can raise more often.',
    ['Bubble factor above 1 for the covered players means they call tighter.']),

  // ---------------------------------------------------------------- more scenarios
  S('pre-bb-suited', 'preflop', 'concept', 'Suited connector in the big blind', ['Heads-up. The button opens to 2.5bb. You are in the big blind with 6♠ 5♠.'], 'What is the best plan?',
    [['Fold: it is a low hand', false], ['Call: the price is 30% and suited connectors realise their equity well', true], ['Shove 100bb', false], ['Always 3-bet to 15bb', false]],
    'The price is low and a suited connector makes flushes, straights and pairs. Even out of position it plays well enough to defend.',
    ['Price = 1.5 ÷ (3.5 + 1.5) = 30%', 'Suited hands gain about 3-4 points of equity and connected hands play well on many flops.']),
  S('pre-station-open', 'preflop', 'edge', 'He calls every raise', ['You are on the button against a player who defends almost everything from the big blind.'], 'What is the best adjustment to your open sizes?',
    [['Open larger (3-4bb) with strong hands, since he will call anyway', true], ['Limp', false], ['Min-raise everything', false], ['Shove every hand', false]],
    'If he rarely folds, a bigger raise just builds a bigger pot while you are ahead. Keep playable hands in your range but expect to win at showdown, not through folds.',
    ['A raise only wins the blinds when he folds; if he does not fold, size for value instead.']),
  S('size-semi-bluff', 'sizing', 'concept', 'A big draw on a wet board', ['Flop J♥ 9♥ 3♣, you are on the button and the big blind checks. You hold K♥ Q♥ (flush draw, gutshot, overcards).'], 'What is the best size?',
    [['Check', false], ['About 1/3 pot', false], ['About 2/3 pot', true], ['Shove 100bb', false]],
    'On a wet board a bigger bet makes his weak pairs and draws pay, and your hand has a lot of equity when called. This is a semi-bluff with plenty of backup.',
    ['Equity: flush draw 9 outs + gutshot 3-4 extra + overcards ≈ 50% against a pair.', 'A 2/3 pot bet needs only 40% folds, and you win a lot when called.']),
  S('size-thin-river', 'sizing', 'concept', 'Thin value on the river', ['River. You hold top pair with a medium kicker. Villain checks. He rarely raises and calls with worse pairs and ace-high.'], 'What is the best size?',
    [['Check', false], ['About 1/3 pot, so worse hands call', true], ['Pot', false], ['Overbet 2x pot', false]],
    'Only hands that are worse than yours pay, and they will call a small bet. A bigger bet makes those hands fold and leaves only better ones.',
    ['Ask: what worse hands call? If they call small and fold big, bet small.']),
  S('cbet-paired', 'cbet', 'concept', 'Paired flop', ['You raised the button; the big blind called and checks. Flop: 8♥ 8♣ 3♦. You hold A♦ 5♣.'], 'What is the best plan?',
    [['Check every time', false], ['Bet small, about 1/3 pot', true], ['Bet pot', false], ['Shove', false]],
    'Paired boards rarely improve either hand, and the raiser has the stronger range. A small bet at high frequency takes the pot often.',
    ['Pure-bluff break-even for a 1/3 pot bet: 25% folds.', 'Few hands have a flop pair, so he often has nothing.']),
  S('cbet-lowconn', 'cbet', 'concept', 'Low connected flop', ['You raised the button; the big blind called. Flop: 6♥ 5♦ 4♣.'], 'Who has more strong hands on this board, and what follows?',
    [['The big blind does, so the raiser should check more and bet more selectively', true], ['The raiser does, so bet pot with everything', false], ['Nobody, so always bet small', false], ['It never matters', false]],
    'The caller has hands like 76, 87, 55 and 44 in his range, which the raiser opens less often. The range advantage shrinks, so checks increase.',
    ['Count combinations: the caller holds many connected and low hands, the raiser holds more high cards.']),
  S('cbet-ace-turn', 'cbet', 'concept', 'An ace on the turn', ['You raised the button and c-bet K♥ 7♦ 2♣; the big blind called. The turn is the A♠.'], 'What does the ace do?',
    [['It favours the raiser: more of your range has an ace or king, so keep betting', true], ['It helps the caller more, so check', false], ['It changes nothing', false], ['It means you must shove', false]],
    'The raiser holds every ace and king combination, while the caller has fewer of them, so the ace helps you more. Keep betting with value and bluffs.',
    ['Count combinations: you open all aces and kings; the big blind folds or 3-bets some of his.']),
  S('bluff-showdown', 'bluff', 'concept', 'Bluffing with showdown value', ['River, you are out of position and the pot is 100. You hold second pair, which often wins at showdown. You are considering a big bluff.'], 'What is the better plan?',
    [['Check, and call a small bet: the hand has showdown value', true], ['Bluff big, you can never win otherwise', false], ['Shove', false], ['Fold to anything', false]],
    'Hands that win sometimes at showdown are bad bluffs. Better bluffs have no showdown value and block his calls.',
    ['A bluff turns a hand that wins sometimes into one that wins only when he folds.']),
  S('bluff-ratio', 'bluff', 'calc', 'Balancing a pot-size bet', ['River. You will bet the pot with 6 value combinations.'], 'How many bluff combinations keep him indifferent?',
    [['1', false], ['3', true], ['6', false], ['12', false]],
    'A pot-size bet gives him 2-to-1, so he needs 33% equity. One bluff for every two value hands makes his call break even.',
    ['Bluff share = bet ÷ (pot + 2 × bet) = 1 ÷ 3 = 33%', 'Bluffs = value ÷ 2 = 3 (3 bluffs + 6 value = 9, 3 ÷ 9 = 33%).']),
  S('bluff-indiff', 'bluff', 'calc', 'Is the call worth it?', ['River, pot 100. Villain bets 50. His range is 12 value combinations and 4 bluff combinations. Your hand beats only bluffs.'], 'What is the value of calling?',
    [['Clearly profitable', false], ['Clearly losing', false], ['About zero: you win 25% of the time and need 25%', true], ['Always raise', false]],
    'You need 25% to call 50 into 150. You win only against the bluffs: 4 of 16 combinations = 25%.',
    ['Price = 50 ÷ (150 + 50) = 25%', 'Your equity = 4 ÷ (12 + 4) = 25%', 'Equal, so the EV is zero.']),
  S('exp-limper', 'exploit', 'edge', 'He limps too much', ['The button limps (just calls) most hands. You are in the big blind.'], 'What is the best exploit?',
    [['Raise more often, and bigger, to isolate his weak range', true], ['Check every hand', false], ['Fold weak hands', false], ['Only raise the nuts', false]],
    'A limping range is weak and capped, so raising wins the pot often and gets value from the hands that call.',
    ['He has put in only 1bb; a raise to 3-4bb forces him to defend a wide, weak range.']),
  S('exp-nutraiser', 'exploit', 'edge', 'He only raises with strong hands', ['Over 80 hands villain has raised your bets only with strong hands.'], 'What is the best adjustment?',
    [['Fold most hands (including one pair) to his raises, and bet thin value more freely', true], ['Call every raise', false], ['Re-raise bluff', false], ['Stop betting', false]],
    'If a raise means strength, your middle hands lose a lot by calling. Without raises to fear, you can bet more thin value.',
    ['Raise frequency low → his raising range is mostly value.']),
  S('tour-bb-call', 'tourney', 'calc', 'Calling a short shove', ['Heads-up. The button shoves 6bb. You posted the big blind (1bb) and have more than 6bb.'], 'What equity do you need to call?',
    [['25%', false], ['33%', false], ['42%', true], ['50%', false]],
    'You add 5 more to a pot of 6 + 1 = 7.',
    ['Needed equity = 5 ÷ (7 + 5) = 42%', 'Against a wide shoving range, many hands have that.']),
  S('rules-minraise', 'rules', 'edge', 'The minimum legal raise', ['Villain bets 50 into a pot of 100 (no one has raised yet).'], 'What is the smallest legal raise?',
    [['To 60', false], ['To 100', true], ['To 150', false], ['Any amount above 50', false]],
    'A raise must be at least as large as the previous bet or raise, so you must raise by at least 50, making the total 100.',
    ['Min raise total = his bet + a raise of at least his bet = 50 + 50 = 100.']),
  S('rules-straight', 'rules', 'edge', 'A higher straight', ['River board: 9♣ 8♦ 7♠ 6♥ 2♦. You hold 5♣ 5♦. Villain holds T♣ 3♠.'], 'Who wins?',
    [['You, with a pair of fives and a straight', false], ['Villain: his straight is higher (6-10 against 5-9)', true], ['Split pot', false], ['You, because you have more cards', false]],
    'Both players make a straight using the board. Villain\'s straight runs to the ten, yours to the nine, so the higher one wins.',
    ['Your best: 5-6-7-8-9 (nine-high).', 'His best: 6-7-8-9-T (ten-high). A pair does not beat a straight.']),
  S('rules-show-order', 'rules', 'edge', 'Who shows first?', ['River. You bet and villain calls. No one raised.'], 'Who must show their hand first at showdown?',
    [['You, the last player to bet or raise', true], ['The player in position', false], ['The player with the better hand', false], ['Whoever wants to', false]],
    'The last aggressor shows first. If there was no bet on the river, the first player to act shows first.',
    ['Order: last bettor or raiser, then the caller.']),
]

export interface ScenarioStat { seen: number; right: number; last: boolean }

export function gradeScenario(sc: Scenario, picked: number[]): boolean {
  const want = new Set(sc.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0))
  return picked.length === want.size && picked.every((i) => want.has(i))
}
export const isMulti = (sc: Scenario): boolean => sc.options.filter((o) => o.ok).length > 1

/** Choose `n` scenarios, preferring ones never seen, then ones last missed; `weak` puts missed ones first. */
export function pickScenarios(tags: ScenarioTag[], n: number, stats: Record<string, ScenarioStat>, rng: () => number, weak = false): Scenario[] {
  const pool = SCENARIOS.filter((s) => !tags.length || tags.includes(s.tag))
  const score = (s: Scenario): number => {
    const st = stats[s.id]
    // unseen first, then last-missed, then last-correct; weak mode puts last-missed first of all
    const base = !st ? 0 : st.last ? 2 : 1
    return (weak ? (st && !st.last ? -1 : base + 1) : base) + rng() * 0.9
  }
  return [...pool].sort((a, b) => score(a) - score(b)).slice(0, n).sort(() => rng() - 0.5)
}
