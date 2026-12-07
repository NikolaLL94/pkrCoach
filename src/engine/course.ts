// The course: seven modules, each lesson with why, how to work it out, a rule to remember,
// a self-check question and a pointer to where to practise. Numbers come from the app's own charts and calculators.
import { alpha, bluffShare, evBet, mdf, requiredEquity, requiredEquityFromFraction } from './calc'
import { BASELINE, chartFor } from './rangeCharts'

export type GoTab = 'table' | 'stats' | 'study' | 'history' | 'learn' | 'memo' | 'labs' | 'train'

export interface Lesson {
  id: string
  title: string
  summary: string
  why: string
  how: string
  rule: string
  check: { q: string; a: string }
  practice: string
  go?: GoTab
}

export interface Module {
  id: string
  n: number
  title: string
  blurb: string
  lessons: Lesson[]
}

const r0 = (x: number): string => x.toFixed(0)
const r1 = (x: number): string => x.toFixed(1)
const p0 = (x: number): string => `${(x * 100).toFixed(0)}%`

export function courseModules(): Module[] {
  const open = chartFor(BASELINE, 'btn-open').pct
  const bb = chartFor(BASELINE, 'bb-vs-open').pct
  const v3 = chartFor(BASELINE, 'btn-vs-3bet').pct
  const v4 = chartFor(BASELINE, 'bb-vs-4bet').pct
  const need30 = requiredEquity(3.5, 1.5)
  const potBet = evBet(0.4, 0.35, 10, 7)

  return [
    // ------------------------------------------------------------------ 1
    {
      id: 'preflop', n: 1, title: 'Preflop strategy',
      blurb: 'Heads-up, every hand is played from one of two seats. The button (small blind) acts first before the flop and last after it; the big blind does the opposite.',
      lessons: [
        {
          id: 'pf-open', title: 'Button opening ranges',
          summary: `Open about ${r0(open.raise)}% of hands from the button.`,
          why: 'Folding the button costs a sure 0.5bb. Position means you realise more of your equity on every later street, so almost any hand earns more than −0.5bb. A raise also forces the big blind to guess, and your opponent plays out of position when he calls.',
          how: `A raise to 2.5bb risks 2.0bb more to win the 1.5bb in the pot, so a pure bluff needs him to fold 2.0 ÷ (1.5 + 2.0) = 57%. The big blind defends about ${r0(bb.call + bb.raise)}%, so the open does not profit from folds alone: the rest comes from hands that have equity and from playing in position. That is why the bottom of the range is "worth it" even though it loses when called.`,
          rule: 'Button: raise or fold, and fold very little. Fold costs 0.5bb.',
          check: { q: 'What does folding on the button cost, and what does that tell you about opening?', a: '0.5bb, the small blind. Any hand that earns more than −0.5bb in the long run should open, which is nearly every hand.' },
          practice: 'Range viewer (G key at the table): "Button opens". Grade yourself in the Know by heart quiz, category "Button open".', go: 'memo',
        },
        {
          id: 'pf-limp', title: 'Small blind (button) limping strategy',
          summary: 'Limping is a minor, mixed option; most of your range should raise.',
          why: 'A limp keeps the pot small and gives the big blind a free look, but it caps your range: the big blind can raise to isolate and you often fold or play a bloated pot out of position of the initiative. In rake-free solver solutions the button mixes some limps with hands that gain little from raising; in raked online games raising or folding is simpler and usually better.',
          how: 'Compare outcomes. Limp: you complete the small blind (0.5bb more) and the big blind can simply check and see a flop for free, or raise to about 3.5bb, so you must put 2.5bb more into a 7bb pot, which needs 2.5 ÷ 7 = 36% equity. Raise to 2.5bb: he must pay 1.5bb into a 5bb pot (30% equity) to see a flop, and you win the pot outright whenever he folds. A limp gives up that fold equity and hands him a free flop, so it is only right with hands that dislike facing a re-raise, or against an opponent who never punishes limps.',
          rule: 'Raise by default. Limp only as a deliberate exception, not a habit.',
          check: { q: 'Why does a limp give the big blind a better price than a raise?', a: 'A limp lets him see the flop for free (or raise a capped range). A raise makes him pay 1.5bb into a 5bb pot, a 30% equity price, and often folds him out.' },
          practice: 'Settings: play against the Weak-tight rec style (limps often) and note how raising its limps isolates it.', go: 'table',
        },
        {
          id: 'pf-bb', title: 'Big blind calling ranges',
          summary: `Defend about ${r0(bb.call + bb.raise)}% of hands: call ${r0(bb.call)}% and 3-bet ${r0(bb.raise)}%.`,
          why: 'You already have 1bb in and the button risks only a small raise, so the price is excellent. If you fold too much the button profits with any two cards. You must still respect that you are out of position, so you defend with hands that can make a hand or draw and realise their equity, and fold the worst offsuit hands.',
          how: `Required equity to call a 2.5bb open: you pay 1.5bb into a pot of 3.5bb, so 1.5 ÷ (3.5 + 1.5) = ${p0(need30)}. Minimum defence frequency is pot ÷ (pot + his bet): 1.5 ÷ (1.5 + 2.0) = 43%. Practical defence is higher (about ${r0(bb.call + bb.raise)}%) because the price is better than the formula suggests and position matters little preflop. Out of position you realise roughly 10% less equity, so prefer suited and connected hands to weak offsuit ones.`,
          rule: 'Big blind defends more than the minimum, but chooses suited and connected hands first.',
          check: { q: `What equity does the big blind need to call a 2.5bb open?`, a: `${p0(need30)}: call 1.5bb to win a pot of 3.5bb + 1.5bb.` },
          practice: 'Know by heart → Quiz → "Big blind vs a 2.5bb open".', go: 'memo',
        },
        {
          id: 'pf-3bet', title: '3-bet and 4-bet ranges',
          summary: `3-bet about ${r0(bb.raise)}% as the big blind; the button 4-bets about ${r0(v3.raise)}% and calls about ${r0(v3.call)}%.`,
          why: 'A 3-bet builds the pot with your best hands and punishes opens that are too wide. A balanced 3-bet range holds value hands and bluffs that block his continuing hands (an ace or a king) or have good equity when called (suited connectors). Without bluffs your 3-bet is easy to fold to; without value it loses money when called.',
          how: `A 3-bet to 9bb as the big blind risks 8bb more to win the 3.5bb already in the pot, so a pure bluff needs him to fold 8 ÷ (3.5 + 8) = 70% of the time. He cannot fold that often, so bluffs must also have equity. At the button, facing a 3-bet, call with hands that play well and fold the rest: about ${r0(v3.call)}% call and ${r0(v3.raise)}% 4-bet. After the 4-bet, the big blind continues ${r0(v4.raise + v4.call)}% (5-bet or call) and gives up the weakest 3-bet bluffs. These are approximate baselines, not solver output.`,
          rule: '3-bet value + blockers; 4-bet the top and a few bluffs; call with what plays well.',
          check: { q: 'Why do 3-bet bluffs need equity, not just folds?', a: 'They would need about 70% folds to break even on folds alone. He will not fold that much, so the hand must win often enough when called.' },
          practice: 'Range viewer: "Big blind vs open", "Button vs 3-bet", "Big blind vs 4-bet" spots; Know by heart quiz "Facing a 3-bet".', go: 'memo',
        },
        {
          id: 'pf-adjust', title: 'Adjustments against different opponents',
          summary: 'The baseline is the starting point; deviate by what he does.',
          why: 'Equilibrium ranges assume the best opponent. Most opponents have leaks, and the biggest gain comes from moving away from the baseline in the direction of his mistake: bluff someone who folds too much, value bet someone who calls too much.',
          how: 'Compare his frequencies to the baseline numbers. Opens more than 85% → defend and 3-bet wider. Defends less than 50% → open every hand and c-bet a lot. 3-bets more than 16% → 4-bet and call more. Limps often → raise to isolate. Limit the shift until you have 50+ hands of evidence, then move about half of the way to the full exploit.',
          rule: 'He folds too much → attack. He calls too much → value bet. Nothing unusual → baseline.',
          check: { q: 'He folds to your 2.5bb opens 70% of the time. What do you do?', a: 'Open every hand on the button; a pure bluff only needs 57% folds, so any two cards profit.' },
          practice: 'Study tab → Opponents: the profile shows his numbers and the adjustments for this style.', go: 'study',
        },
      ],
    },
    // ------------------------------------------------------------------ 2
    {
      id: 'postflop', n: 2, title: 'Postflop fundamentals',
      blurb: 'Before betting, ask three questions: who has more equity, who has more nuts, and what does the board do to both ranges?',
      lessons: [
        {
          id: 'pf-range-adv', title: 'Range advantage',
          summary: 'Whose whole range has more equity on this board?',
          why: 'If your range has higher average equity, you can bet more often and for smaller sizes because you win more of the pot overall. If his has, you check more and defend.',
          how: 'Compare range-vs-range equity: 50% is even, above 52-55% is an advantage. Quick guide: the preflop raiser has more high cards and pairs, so high boards (A-K-Q) favour the raiser; the caller has more low and connected cards, so low connected boards (7-6-5) favour the caller.',
          rule: 'Range advantage decides how OFTEN you bet.',
          check: { q: 'A K-7-2 rainbow board after you raised preflop. Who has the range advantage?', a: 'You (the raiser): more kings, pairs and aces than a caller who has many small hands.' },
          practice: 'Coach panel → Pro-level view shows range-vs-range equity on every postflop decision.', go: 'table',
        },
        {
          id: 'pf-nut-adv', title: 'Nut advantage',
          summary: 'Who has more of the very strongest hands?',
          why: 'Nut advantage decides whether big bets are credible. If only you can have the nuts, you can bet large because he cannot call comfortably; if he has the nuts as often as you, large bets lose their power.',
          how: 'Count combinations of the top hands (sets, straights, flushes) in each range. Example: on 7-6-5 the caller has far more 87s, 98s, 76s, 65s, and sets; the raiser does not, so the raiser cannot bet big and should check more. On A-K-4 the raiser has AA, KK, AK; the caller has few of them, so the raiser can bet big.',
          rule: 'Range advantage = how often. Nut advantage = how big.',
          check: { q: 'You have the range advantage but he has the nut advantage. What do you do?', a: 'Bet small and often, or check: you have more equity overall but cannot threaten his strongest hands with large bets.' },
          practice: 'Know by heart → Boards and sizing.', go: 'memo',
        },
        {
          id: 'pf-texture', title: 'Board textures',
          summary: 'Dry, semi-wet or wet; static or dynamic.',
          why: 'The board decides how fast equities change. On a dry board (K♠7♦2♣) the best hand now is usually the best hand on the river, so you can bet small. On a wet board (J♥T♥8♣) draws are everywhere and equities swing every card, so you bet big with value and fold or check weaker hands.',
          how: 'Count flush draws (two of one suit = possible, three = monotone), straight connectivity (ranks within a gap of 4), and pairing (paired boards reduce combinations of the best hands). Then ask whose range connects better. Static boards: bet small with a wide range. Dynamic boards: polarise, bet big, check more.',
          rule: 'Dry: small and often. Wet: big or check.',
          check: { q: 'Why is a small bet right on a dry board?', a: 'There are few draws to charge, and you want worse hands to call; a small bet gets calls from pairs and weak hands.' },
          practice: 'The coach shows the texture word (dry / semi-wet / wet) on every postflop spot.', go: 'table',
        },
        {
          id: 'pf-cbet', title: 'Continuation-betting strategies',
          summary: 'Bet your range advantage, check where you are weak.',
          why: 'A c-bet wins pots when he misses, and it uses your preflop initiative. But betting every board loses money on boards that favour the caller. Choose by board and hand type: value, protection, or bluffs with equity.',
          how: `Frequency: bet the whole range small on dry high-card boards (about 1/3 pot), mix bets and checks on medium boards, check more on low connected boards. Bluff share: if you bet 1/3 pot, ${p0(bluffShare(1 / 3))} of your bets can be bluffs; for half pot ${p0(bluffShare(0.5))}. With 10 value hands at 1/3 pot, that supports about ${r1((10 * bluffShare(1 / 3)) / (1 - bluffShare(1 / 3)))} bluffs. Pick bluffs with backdoor draws or overcards.`,
          rule: 'Bet the board that favours you; bluff with hands that have outs.',
          check: { q: 'You bet 1/2 pot with 12 value combinations. About how many bluffs does that support?', a: `${r1((12 * bluffShare(0.5)) / (1 - bluffShare(0.5)))}: bluffs make up 25% of the betting range, so bluffs = value × 0.25 ÷ 0.75 = value ÷ 3.` },
          practice: 'Table: when you are the preflop raiser, compare your c-bet with the coach hint.', go: 'table',
        },
        {
          id: 'pf-xr', title: 'Check-raising',
          summary: 'The out-of-position player\'s main weapon.',
          why: 'Out of position you check often, so your checking range must include strong hands or he can bet freely. A check-raise punishes his bets, protects your checks and takes equity from draws. A balanced check-raise mixes strong hands with draws (flush draws, open-enders, gutshots with backdoors).',
          how: `Frequency: about 8-15% of the time you check and face a bet. Size: roughly 3x his bet. Break-even for a bluff check-raise: raise ÷ (pot + bet + raise). Example: pot 6, he bets 2, you raise to 6: 6 ÷ (6 + 2 + 6) = ${p0(6 / 14)} folds needed, but the draw has equity if he calls. Use hands that block his strong hands or have outs.`,
          rule: 'Check-raise with the nuts and with draws; check-call the middle.',
          check: { q: 'Which hands are the best check-raise bluffs?', a: 'Draws with outs (flush draws, open-ended draws, gutshots with overcards): they win by folds or by hitting.' },
          practice: 'Coach: raise options appear when facing a bet with draws; read the "mixed play" line.', go: 'table',
        },
        {
          id: 'pf-size', title: 'Bet sizing',
          summary: 'Size is a tool: it sets the price he pays and the bluffs you can afford.',
          why: 'Small bets get lots of calls and need few bluffs; large bets get fewer calls and need bluffs to balance, and they put maximum pressure on bluff-catchers. Size should follow the board, your range and your goal: value, protection or bluff.',
          how: `Sizes as fractions of the pot and what they imply: 1/3 pot needs ${p0(requiredEquityFromFraction(1 / 3))} equity to call and bluffs make up ${p0(bluffShare(1 / 3))}; 1/2 pot ${p0(requiredEquityFromFraction(0.5))} and ${p0(bluffShare(0.5))}; 2/3 pot ${p0(requiredEquityFromFraction(2 / 3))} and ${p0(bluffShare(2 / 3))}; pot ${p0(requiredEquityFromFraction(1))} and ${p0(bluffShare(1))}. Value rule: choose the largest size that worse hands still call. Geometric rule: if you want the stacks in by the river, bet the same fraction on each street.`,
          rule: 'Small with a wide range, big with a polarised range.',
          check: { q: 'You bet pot. What share of your bets may be bluffs, and what equity does he need to call?', a: `${p0(bluffShare(1))} bluffs, ${p0(requiredEquityFromFraction(1))} equity.` },
          practice: 'Poker math → pot odds / bluff calculator; Know by heart → price table.', go: 'learn',
        },
      ],
    },
    // ------------------------------------------------------------------ 3
    {
      id: 'gto', n: 3, title: 'GTO and solver understanding',
      blurb: 'Heads-up is a two-player zero-sum game, so equilibrium (GTO) strategy exists and solvers compute it exactly. Use it as a baseline, not as a script.',
      lessons: [
        {
          id: 'gto-principles', title: 'GTO principles',
          summary: 'A strategy that cannot be exploited, because you can lose to no strategy in the long run.',
          why: 'In a two-player zero-sum game, an equilibrium strategy guarantees at least break-even against any opponent. It is a defensive baseline: you will not lose to a perfect opponent, but you will not beat a weak one by as much as a deliberate exploit.',
          how: 'Think in ranges and frequencies, not hands. Each action must have the right mix of strong hands and bluffs so that no single response beats you. The tools are the formulas you already know: pot odds, MDF, bluff share.',
          rule: 'GTO is the defence. Exploiting is the offence. Start with the first, move to the second.',
          check: { q: 'Why is GTO useful if it does not maximise profit against a weak player?', a: 'It guarantees you cannot be exploited, and it is the reference from which you measure and size your exploits.' },
          practice: 'Settings → opponent "Solid reg" plays near the baseline.', go: 'table',
        },
        {
          id: 'gto-mixed', title: 'Mixed strategies',
          summary: 'Some hands are played with a frequency, e.g. 60% bet / 40% check.',
          why: 'When two actions have the same expected value for a hand, the equilibrium uses both. Predictable play is exploitable: if you always bet your bluffs and never check them, he can fold to every bet.',
          how: 'Use a randomiser: the seconds on a clock (0-59), the suits of your cards, or the last digit of the pot. For 40% bet, bet when the seconds are 0-23. The coach shows mixed frequencies in the Pro view when two options are close; when one is clearly better, play it every time.',
          rule: 'Close EV: mix. Big gap: pure.',
          check: { q: 'When do you play a hand with a pure action instead of mixing?', a: 'When one action is clearly better in EV; mixing is only right when two actions are nearly equal.' },
          practice: 'Coach → Pro-level view → "Mixed strategy" line on close spots.', go: 'table',
        },
        {
          id: 'gto-eq', title: 'Equilibrium',
          summary: 'No player can improve by changing only his own strategy.',
          why: 'This is a Nash equilibrium. Solvers find it by playing the game against themselves millions of times and adjusting (counterfactual regret minimisation), until each side\'s strategy is a best response to the other.',
          how: 'You cannot compute it by hand for a whole game, but you can check parts: after the solver strategy is set, test one deviation (always call, always fold) and confirm it earns no more. Our baseline charts are rough approximations of those outputs.',
          rule: 'At equilibrium, any deviation earns the same or less.',
          check: { q: 'What does it mean if you find a deviation that earns more?', a: 'The opponent\'s strategy is not an equilibrium: he is exploitable, and that deviation is your exploit.' },
          practice: 'Know by heart → Bluffing and defending.', go: 'memo',
        },
        {
          id: 'gto-indiff', title: 'Indifference',
          summary: 'A balanced bettor makes the caller indifferent between calling and folding.',
          why: 'This is how mixed strategies are built: you choose bluff and value frequencies so his call has exactly zero EV. Then he cannot gain by calling more or less, and neither can you by changing your mix.',
          how: 'Pot 10, you bet 10 (pot size) with 2 value hands for every bluff. He calls 10 to win 20: EV = (1/3 × 20) − (2/3 × 10) = 6.67 − 6.67 = 0. So the bluff share is bet ÷ (pot + 2 × bet) = 10 ÷ 30 = 33%. For half pot: 25%. The same logic gives his defence frequency: he must continue pot ÷ (pot + bet) of the time or your bluffs profit.',
          rule: 'Bluff share = bet ÷ (pot + 2 bet). Defend = pot ÷ (pot + bet).',
          check: { q: 'You bet 2/3 pot. What bluff share makes him indifferent?', a: `${p0(bluffShare(2 / 3))}: 0.67 ÷ (1 + 1.33).` },
          practice: 'Poker math → bluff / MDF calculator.', go: 'learn',
        },
        {
          id: 'gto-exploitability', title: 'Exploitability',
          summary: 'How much a perfect opponent would win against your strategy.',
          why: 'Every deviation from equilibrium is exploitable by a perfect opponent, and every deviation by him is exploitable by you. Human players deviate a lot: the average micro-stakes player loses more to his own leaks than to any clever exploit.',
          how: 'Exploitability is measured in bb/100 or percent of pot. Example: if he folds 60% of the time to a half-pot bet and the equilibrium is about 33%, you gain 27 percentage points of folds on every pure bluff. When you exploit him, you leave yourself open to a counter-exploit, so deviate only as far as the evidence supports.',
          rule: 'Exploit in proportion to your confidence.',
          check: { q: 'What is the risk of exploiting too aggressively?', a: 'You become exploitable yourself if he adjusts, or if your read was wrong.' },
          practice: 'Study → Opponents.', go: 'study',
        },
        {
          id: 'gto-output', title: 'Understanding solver outputs',
          summary: 'Read patterns, not individual hands.',
          why: 'A solver gives a frequency for every hand on every board. The value is in the patterns: which hands bet, which check, which sizes, and why. Memorising single results is fragile; understanding the reasons transfers to new boards.',
          how: 'Look at: (1) the overall strategy: how often does the range bet, and what size? (2) Which hands bet big and which small? (3) Which bluffs does it choose (blockers? backdoors?)? (4) How does the strategy change when the board changes? Then compare with the checklist: range advantage, nut advantage, texture, blockers.',
          rule: 'Learn the reason behind every pattern, then test it on new boards.',
          check: { q: 'What should you do after seeing a solver output?', a: 'Find the reason (range/nut advantage, blockers, texture) and test it on another board.' },
          practice: 'Know by heart → Boards and sizing; Study tab → your costliest hands.', go: 'study',
        },
      ],
    },
    // ------------------------------------------------------------------ 4
    {
      id: 'math', n: 4, title: 'Poker mathematics',
      blurb: 'Six formulas cover almost every decision. Learn them until they are automatic, then use the calculators to check yourself.',
      lessons: [
        {
          id: 'm-odds', title: 'Pot odds',
          summary: 'Equity needed = call ÷ (pot + call).',
          why: 'Pot odds tell you the price of a call. If your chance of winning is higher than the price, calling makes money in the long run.',
          how: `Pot 10, he bets 5: the pot is 15, you pay 5 to win 20, so ${p0(requiredEquity(15, 5))}. Shortcuts for a bet as a fraction of the pot: 1/3 → ${p0(requiredEquityFromFraction(1 / 3))}, 1/2 → ${p0(requiredEquityFromFraction(0.5))}, 2/3 → ${p0(requiredEquityFromFraction(2 / 3))}, pot → ${p0(requiredEquityFromFraction(1))}.`,
          rule: 'Half pot = 25%. Pot = 33%.',
          check: { q: 'Pot 20, he bets 15. What equity do you need?', a: `15 ÷ (20 + 15 + 15) = ${p0(requiredEquity(35, 15))}.` },
          practice: 'Know by heart quiz: "Price of a bet".', go: 'memo',
        },
        {
          id: 'm-eq', title: 'Equity calculations',
          summary: 'Count outs, then use the rule of 4 and 2.',
          why: 'Equity is your share of the pot if all cards were dealt out. Quick estimates let you check the price at the table without software.',
          how: 'Outs × 4 on the flop (two cards to come), outs × 2 on the turn. For big draws (over 8 outs) subtract one point for each out above 8. Example: flush draw (9 outs) on the flop: 9 × 4 − 1 = 35% (exact 35%). Against a range: count the share of his hands you beat, or use the coach\'s simulation.',
          rule: 'Outs × 4 on the flop, × 2 on the turn.',
          check: { q: '8 outs on the turn. Equity?', a: '8 × 2 = 16%.' },
          practice: 'Poker math → outs calculator; quiz "Outs to equity".', go: 'learn',
        },
        {
          id: 'm-ev', title: 'Expected value (EV)',
          summary: 'EV = probability × result, summed over all outcomes.',
          why: 'EV is the average result of a decision if you could repeat it forever. You choose the line with the highest EV and ignore how any single hand turns out.',
          how: 'Call: EV = equity × (pot after call) − call. Fold: 0. Bet: EV = fold% × pot + (1 − fold%) × (equity × (pot + 2 × bet) − bet). Compare every option and pick the highest. The coach prints this for each option, so you can check by hand.',
          rule: 'Take the line with the highest EV, not the one that wins most often.',
          check: { q: 'Is a call with 30% equity into a pot where you need 33% profitable?', a: 'No: EV = 0.30 × (pot after call) − call is negative.' },
          practice: 'Coach → "How to work it out" on any decision.', go: 'table',
        },
        {
          id: 'm-mdf', title: 'Minimum defence frequency (MDF)',
          summary: 'How often you must continue so a pure bluff does not profit.',
          why: 'If you fold more than the bettor\'s break-even rate, any bluff makes money. MDF protects your range, not any single hand.',
          how: `MDF = pot ÷ (pot + bet). Half pot: 1 ÷ 1.5 = ${p0(mdf(1, 0.5))}. Pot: ${p0(mdf(1, 1))}. 2x pot: ${p0(mdf(1, 2))}. The bettor's break-even for a bluff is alpha = bet ÷ (pot + bet): half pot ${p0(alpha(1, 0.5))}. MDF + alpha = 100%. Use MDF to decide how many hands in your range must call; practical defence also depends on his bluff frequency.`,
          rule: 'Half pot: defend 67%. Pot: 50%.',
          check: { q: 'He bets 2x pot. How often must you continue?', a: `${p0(mdf(1, 2))}.` },
          practice: 'Quiz: "Defence frequency".', go: 'memo',
        },
        {
          id: 'm-fe', title: 'Fold equity',
          summary: 'Your bet gains value from the times he folds.',
          why: 'Fold equity is why aggression wins: a bet has two ways to profit (he folds, or you win when called). A semi-bluff with a draw has both, so draws are good bluffs.',
          how: `EV(bet) = fold% × pot + (1 − fold%) × (equity × (pot + 2 × bet) − bet). Example: pot 10, bet 7, he folds 40%, you have 35% when called: 0.4 × 10 + 0.6 × (0.35 × 24 − 7) = 4 + 0.6 × 1.4 = ${potBet.toFixed(2)}. A pure bluff has equity 0, so EV = fold% × pot − (1 − fold%) × bet and is positive only above the break-even fold rate.`,
          rule: 'Bet = folds + equity when called.',
          check: { q: 'Why are draws good bluffs?', a: 'They profit when he folds and they still have equity when he calls.' },
          practice: 'Poker math → EV calculator.', go: 'learn',
        },
        {
          id: 'm-risk', title: 'Risk/reward calculations',
          summary: 'Risk ÷ (risk + reward) is the chance you must win.',
          why: 'Every decision risks some chips to win some chips. Comparing risk and reward gives the break-even probability for any bet, call or bluff, and shows when a play is worth it regardless of the hand.',
          how: 'Break-even = risk ÷ (risk + reward). Bluff 7 to win 10: 7 ÷ 17 = 41%. Call 5 to win 15: 5 ÷ 20 = 25%. Bankroll level: risk of ruin = exp(−2 × win rate × bankroll ÷ variance); see the Cash lab for numbers. Tournament level: use the bubble factor (Labs → Real tournaments).',
          rule: 'Risk ÷ (risk + reward).',
          check: { q: 'You risk 20 to win 30. What chance do you need?', a: '20 ÷ 50 = 40%.' },
          practice: 'Labs → Cash lab (bankroll) and Real tournaments (ICM).', go: 'labs',
        },
      ],
    },
    // ------------------------------------------------------------------ 5
    {
      id: 'advanced', n: 5, title: 'Advanced postflop',
      blurb: 'Later streets reward planning: ranges get narrower, bets get bigger and every bluff needs a reason.',
      lessons: [
        {
          id: 'a-streets', title: 'Turn and river strategies',
          summary: 'Ranges polarise as the hand goes on.',
          why: 'After the flop your range has already been filtered by betting. On the turn and river, medium-strength hands prefer to check and call, and the betting range separates into very strong hands and bluffs. Equity realisation also changes: on the river there are no draws left, so every hand either has showdown value or it does not.',
          how: 'On each street ask: what does my range look like now? Which hands bet for value? Which have showdown value and should check? Which are bluffs? On the turn, continue with value, strong draws and hands with good barrel cards. On the river, bet value where worse hands call and bluff only with hands that have no showdown value and good blockers. Check back hands that win at showdown but would not be called by worse.',
          rule: 'River: bet value or bluff, check the middle.',
          check: { q: 'Which hands should check back on the river?', a: 'Hands with showdown value that worse hands would not call: betting turns them into a bluff.' },
          practice: 'Coach on turn / river spots: "If-then plan" step.', go: 'table',
        },
        {
          id: 'a-polar', title: 'Polarised vs linear ranges',
          summary: 'Polarised = nuts and bluffs. Linear (merged) = a wide span of strong hands.',
          why: 'A polarised range bets large because only the very strong hands and the bluffs are in it; a linear range bets small because it includes medium hands that want calls. Which one you use depends on your nut advantage.',
          how: 'Polarised: big bets (2/3 pot or more), no middle hands; fits boards where you have the nuts and he does not. Linear: small bets (1/3 pot), many hands; fits boards where you have the range advantage but not the nuts. Rule of thumb: if you can bet big and he still has to call with bluff-catchers, you are polarised; if you want many worse hands to call, you are linear.',
          rule: 'Big bet → polarised. Small bet → linear.',
          check: { q: 'What does a pot-size bet say about your range?', a: 'It is polarised: very strong hands and bluffs, with few medium hands.' },
          practice: 'Know by heart → bet-size price table.', go: 'memo',
        },
        {
          id: 'a-bluffsel', title: 'Bluff selection',
          summary: 'Bluff with hands that cannot win otherwise and that have a reason to bluff.',
          why: 'Every bluff gives up the chance of winning at showdown, so pick hands that do not have it. Good bluffs also remove cards he would call with and keep cards he would fold.',
          how: 'On the flop and turn: choose draws (flush draws, open-enders, gutshots) and backdoor draws first, then overcards. On the river: choose hands with no showdown value that block his calling hands (e.g. an ace of the flush suit when the flush is possible). Do not bluff with hands that win at showdown. Count bluffs against value using the share for your size (1/3 for pot, 1/4 for half-pot).',
          rule: 'Bluff with equity on early streets, blockers on the river.',
          check: { q: 'Which hands make the best river bluffs?', a: 'Missed draws with no showdown value that block his strong calling hands.' },
          practice: 'Coach: bluff options on river spots.', go: 'table',
        },
        {
          id: 'a-catch', title: 'Bluff-catching',
          summary: 'Call with hands that beat his bluffs and lose to few of his value hands.',
          why: 'You cannot fold too much (MDF), but you do not need to call with everything. Choose the best bluff-catchers: those that block his value hands and do not block his bluffs.',
          how: `Bluff-catch when your equity against his betting range beats the price: pot-size bet needs ${p0(requiredEquityFromFraction(1))}; half-pot ${p0(requiredEquityFromFraction(0.5))}. Choose by blockers: holding a card that makes his value combinations less likely makes your call better; holding a card he would bluff with makes it worse. Adjust for the population: if he under-bluffs the river, fold more bluff-catchers.`,
          rule: 'Call with hands that block value, fold hands that block bluffs.',
          check: { q: 'You hold an ace of spades on a four-spade board and he bets. Is it a good call?', a: 'It blocks the nut flush, so he has fewer value hands; yes, if you have enough equity for the price.' },
          practice: 'Coach: "Hand bucket" step on calling spots.', go: 'table',
        },
        {
          id: 'a-blockers', title: 'Blockers and unblockers',
          summary: 'The cards you hold remove combinations from his range.',
          why: 'Cards in your hand cannot be in his, so they change how likely he is to have specific hands. This decides which bluffs and calls are best.',
          how: 'Count combinations. AA has 6 combinations; if you hold one ace, only 3 remain: 50% fewer. AK has 16; if you hold one ace, 12 remain: 25% fewer. A blocker removes his strong hands (good for bluffing) or his weak hands (good for calling). An unblocker is a hand that does not remove the hands you want him to fold: bluff with hands that leave his folding hands in his range.',
          rule: 'Blockers to the nuts: bluff. Unblockers to his bluffs: call.',
          check: { q: 'You hold K♥ and the board has K♠. How many KK combinations are left?', a: '1. The K♠ is on the board and you hold the K♥, so only K♦K♣ is left.' },
          practice: 'Coach → Pro-level view → "Blockers".', go: 'table',
        },
        {
          id: 'a-triple', title: 'Triple-barrel strategies',
          summary: 'Bet flop, turn and river only with a credible story.',
          why: 'Each barrel costs more chips, and a villain who calls twice has a stronger range. A triple barrel is profitable when your range includes enough value hands to make the bluff believable and you have the right bluff hands.',
          how: 'Example: pot 10, you bet 6 and are called (pot 22), bet 14 and are called (pot 50), then bet 35 on the river. You have put in 55 chips to win the original 10 plus his calls, and the river bet alone needs 35 ÷ (50 + 35) = 41% folds. Check three things: (1) does your line include the strong hands (do you bet these hands the same way?), (2) does the river card help your range or hurt his, (3) does your hand have blockers and no showdown value. Barrel cards that complete draws, improve your range, or are overcards to the board. Stop on cards that help him.',
          rule: 'Triple-barrel when the story is believable and the hand has blockers.',
          check: { q: 'When should you give up on the river?', a: 'When the card helps his range, or your hand has showdown value and no blockers.' },
          practice: 'Study → costliest hands: look for river bluffs.', go: 'study',
        },
      ],
    },
    // ------------------------------------------------------------------ 6
    {
      id: 'reading', n: 6, title: 'Hand reading',
      blurb: 'Hand reading is range tracking: start wide, remove hands at every action, and test the story.',
      lessons: [
        {
          id: 'r-construct', title: 'Range construction',
          summary: 'Start from the preflop range and remove what does not fit.',
          why: 'You cannot guess one hand; you can narrow a range. A good estimate of the range beats a lucky guess.',
          how: `Count combinations: pairs 6, suited hands 4, offsuit hands 12; total 1,326. His opening range is about the best ${r0(open.raise)}% of hands (${Math.round((open.raise / 100) * 1326)} combos). After a call, remove the very top (he would 3-bet them) and the very bottom (he would fold them). Keep a list of what you removed and why.`,
          rule: 'Wide first, then cut at every action.',
          check: { q: 'How many combinations are there in AKs and AKo?', a: 'AKs 4, AKo 12: 16 in total.' },
          practice: 'Coach → "Villain\'s likely hands" shows the estimated range percent and the narrowing trace.', go: 'table',
        },
        {
          id: 'r-narrow', title: 'Range narrowing across streets',
          summary: 'Each action splits his range into continue and give-up.',
          why: 'If he calls the flop he will have a pair or better, a draw, or a hand with showdown value; if he then checks the turn his range lacks the strongest hands (he would bet them), and so on.',
          how: 'Track the proportion: preflop range 100 combos → calls flop with 55 → calls turn with 35 → checks river with 30. At each step ask: which hands would act differently? The story must be consistent. A story that needs too many strong hands is unlikely; if the line makes sense only as a bluff, he is probably bluffing.',
          rule: 'Every action removes hands.',
          check: { q: 'He check-calls flop and turn, then bets the river. What hands does that story contain?', a: 'Mostly one pair or better, a draw that arrived, or a bluff; very few weak hands that gave up.' },
          practice: 'The coach prints the range narrowing step by step.', go: 'table',
        },
        {
          id: 'r-tend', title: 'Villain tendencies',
          summary: 'Use his stats to bend the range up or down.',
          why: 'Two players with the same line can have very different ranges. A maniac raises with many bluffs; a nit raises with only the nuts.',
          how: 'Useful stats and a rough guide to the samples they need: VPIP / PFR (about 50 hands), 3-bet (about 100 opportunities), fold to c-bet (about 40 opportunities), went to showdown (about 100 hands), aggression factor. Compare each to the baseline and note the direction. Prefer behaviours that are repeated over single hands.',
          rule: 'Stats move the range; one hand does not.',
          check: { q: 'He has raised the river twice in 30 hands. Is that a read?', a: 'Not yet: the sample is tiny. Note it and gather more.' },
          practice: 'Study → Opponents shows his measured frequencies.', go: 'study',
        },
        {
          id: 'r-pop', title: 'Recognising population leaks',
          summary: 'Most players at your stakes make the same mistakes.',
          why: 'Population tendencies give you a starting read before you have any sample on the opponent, and they tell you where the money is. Treat them as hypotheses and test them against your own data.',
          how: 'Commonly observed at micro stakes (verify with your own database): too passive on the river and under-bluffing (so fold bluff-catchers to big river raises), folding too much to 3-bets and to c-bets (so bluff more), calling too wide preflop (so value bet thin), predictable sizing. For each, ask: what is the correct frequency? what is the population frequency? which side of the gap do I play?',
          rule: 'Assume the leak, then check it.',
          check: { q: 'How do you confirm a population leak?', a: 'Measure the frequency in your own hands and compare it to the equilibrium figure.' },
          practice: 'Stats tab: your fold-to-c-bet and showdown numbers.', go: 'stats',
        },
      ],
    },
    // ------------------------------------------------------------------ 7
    {
      id: 'exploit', n: 7, title: 'Exploitative poker',
      blurb: 'Find the biggest gap between his frequency and the equilibrium frequency, then move your play in that direction.',
      lessons: [
        {
          id: 'e-find', title: 'Identifying opponents\' mistakes',
          summary: 'Compare his numbers with the break-even number for your bet.',
          why: 'A mistake is a frequency that is too high or too low. It only matters if it is far enough from the break-even point to change what you do.',
          how: `For each bet size compute the break-even fold rate (alpha): half pot ${p0(alpha(1, 0.5))}, pot ${p0(alpha(1, 1))}. If he folds more than that, any bluff profits; less, bluffs lose. Mirror: he must defend MDF of the time; if he defends less, bluff; if he defends more, value bet thin. Measure his fold-to-c-bet, fold-to-turn-bet and fold-to-river-bet and place each against these thresholds.`,
          rule: 'Fold rate vs alpha tells you whether to bluff.',
          check: { q: 'He folds 50% to half-pot bets. Does a pure bluff profit?', a: `Yes: he folds more than ${p0(alpha(1, 0.5))}.` },
          practice: 'Study → Opponents.', go: 'study',
        },
        {
          id: 'e-adjust', title: 'Adjusting frequencies',
          summary: 'Move your bluff and value frequencies, not just individual decisions.',
          why: 'Exploits work on ranges. If he overfolds, increase the bluff share; if he overcalls, remove bluffs and add thin value.',
          how: 'Opponent folds too often → bluff more, bet smaller (the break-even is lower), continue barrels. Opponent calls too often → bet more for value with smaller edges and larger sizes, bluff less. Move half of the distance to the maximal exploit unless the sample is large. Review after 100 hands: did his frequency change?',
          rule: 'Half-way first, then adjust as the sample grows.',
          check: { q: 'He never folds. What should your bluff frequency be?', a: 'Close to zero: bet your value hands and give up with air.' },
          practice: 'Settings: switch the opponent to "Calling station" to practise.', go: 'table',
        },
        {
          id: 'e-fold-call', title: 'Overfolding and overcalling tendencies',
          summary: 'Overfolders give you cheap bluffs; overcallers give you thin value.',
          why: 'These two leaks account for most of the profit at lower stakes. They lead to opposite adjustments.',
          how: `Overfold: he folds 60% to a half-pot bet, so EV of a pure bluff of 5 into 10 = 0.6 × 10 − 0.4 × 5 = 4 per bluff (alpha is ${p0(alpha(1, 0.5))}). Overcall: he calls 70% when you bet, so each thin value bet with 55% equity against his calling range earns 0.55 × (pot + 2 × bet) − bet per bet. Find the extra value by lowering your value threshold.`,
          rule: 'Overfolder → bluff. Overcaller → value.',
          check: { q: 'Which opponent do you bluff, and which do you value bet?', a: 'Bluff the overfolder; value bet the overcaller.' },
          practice: 'Table → Solid reg vs Calling station: see the difference.', go: 'table',
        },
        {
          id: 'e-size', title: 'Exploiting sizing tells',
          summary: 'Bet sizes often reveal hand strength.',
          why: 'Many players use one size for strong hands and another for weak hands or bluffs. If you spot the pattern you can fold or call correctly in spots a balanced player cannot.',
          how: 'Group his showdown bets by size (small, medium, large) and see what he held. If big bets are two pair or better most of the time, fold bluff-catchers to big bets and call small ones. If big bets are bluffs, do the opposite. Look at timing too if available. You need 30 or more showdowns per size before you trust it, and remember you only see hands that reached showdown.',
          rule: 'Group by size, then check what he showed.',
          check: { q: 'Why do you need many samples?', a: 'A few showdowns can be a coincidence, and only showdown hands are visible.' },
          practice: 'Study → Opponents → bet size table.', go: 'study',
        },
        {
          id: 'e-profile', title: 'Player profiling',
          summary: 'Put the opponent into a type, then use its plan.',
          why: 'A profile organises many numbers into a plan: how to play preflop, which streets to bluff, which to value bet. It also helps when you have little data.',
          how: 'Look at VPIP and PFR first, then aggression, then fold-to-c-bet and showdown. Heads-up norms are much higher than full ring: a regular opens 70-85%, so a 50% opener is a nit and a 95% caller is a station. Update the type as the sample grows and re-check after 100 hands.',
          rule: 'Type → plan. Update as the sample grows.',
          check: { q: 'Why can you not use 6-max VPIP numbers heads-up?', a: 'Heads-up players must play most hands; normal HU numbers are 70-85%.' },
          practice: 'Study → Opponents: the classifier labels the opponent and suggests the plan.', go: 'study',
        },
      ],
    },
    // ------------------------------------------------------------------ 8
    {
      id: 'modern', n: 8, title: 'Modern play (solver era)',
      blurb: 'What today\'s strong players do differently: they think in frequencies, simple size sets and board patterns, and they study in a routine.',
      lessons: [
        {
          id: 'mod-small', title: 'Small bets, high frequency',
          summary: 'Position plus range advantage means betting small with much of your range.',
          why: 'In many solver solutions the raiser in position bets small (about 1/3 pot or less) with a large share of the range on high, dry and paired boards. A small bet needs few bluffs, gets called by many worse hands and denies equity cheaply, so it earns more than the old habit of betting big or checking.',
          how: `Bluff share for a 1/3-pot bet is only ${p0(bluffShare(1 / 3))}, so a wide range can bet without many bluffs, and the opponent must defend ${p0(mdf(1, 1 / 3))} of the time. Compare with a pot bet: ${p0(bluffShare(1))} bluffs and ${p0(mdf(1, 1))} defence. Use the Flop trainer to see which boards allow it and which do not.`,
          rule: 'High and dry: small and often. Low and connected: check more.',
          check: { q: 'Why can you bet 1/3 pot with a very wide range?', a: `A small bet needs only ${p0(bluffShare(1 / 3))} bluffs to be balanced, and your range advantage means most hands are ahead or have equity.` },
          practice: 'Train → Flop trainer.', go: 'train',
        },
        {
          id: 'mod-bb', title: 'Defend wide, and 3-bet with a reason',
          summary: 'The big blind gets a great price, so it defends a lot, but out of position the defence is selective.',
          why: 'Modern big-blind strategies defend far more than older "tight" advice, because the price is only about 30% equity. But out of position you realise less equity, so the defending range prefers suited and connected hands, and the 3-bet range mixes value with blockers and equity instead of random hands.',
          how: `Defend about ${r0(bb.call + bb.raise)}% (call ${r0(bb.call)}%, 3-bet ${r0(bb.raise)}%). The call needs ${p0(need30)}; hands with 35-45% equity that make hands or draws are calls, hands that are dominated (weak offsuit) fold. Check each hand with the preflop frequencies trainer: many hands are partial mixes.`,
          rule: 'Defend wide, choose suited and connected, 3-bet value plus blockers.',
          check: { q: 'Why does a modern big blind defend so wide?', a: `The price is only ${p0(need30)} and the button\'s range is wide.` },
          practice: 'Train → Preflop frequencies.', go: 'train',
        },
        {
          id: 'mod-probe', title: 'Capped ranges and probe bets',
          summary: 'If the raiser checks back, his range loses its strongest hands, so the caller attacks.',
          why: 'When the button checks back the flop, hands that would have bet (strong hands and many bluffs) are mostly missing from his range. The big blind can then bet the turn (a probe bet) with a wide range because the button is "capped" and cannot easily have the nuts.',
          how: 'Ask on the turn after a flop check-through: which hands did he check? Which would he have bet? If the strong hands are gone, bet your value and your best bluffs (draws, blockers), often with a medium size. If he checked a lot of strong hands (a trap), slow down.',
          rule: 'Check-back flop → probe turn.',
          check: { q: 'What does a flop check-back say about the button\'s range?', a: 'It is capped: strong hands and many bluffs would usually bet, so those are less likely.' },
          practice: 'Table → watch the coach\'s "range narrowing" on turn decisions.', go: 'table',
        },
        {
          id: 'mod-study', title: 'Study spot by spot',
          summary: 'Pick a situation, learn its pattern, test it, then play it.',
          why: 'Strong players do not memorise random solver screens. They choose one spot (for example "button vs big blind, single-raised pot, K-7-2 rainbow"), learn the pattern (frequency, size, which hands) and the reason, then test themselves and play it.',
          how: 'Cycle: (1) pick a spot from your Biggest losses; (2) work out the range advantage, nut advantage and texture; (3) decide frequency and size; (4) run 10 similar boards in the Flop trainer; (5) play 100 hands with that spot as the goal; (6) review again. Keep a one-line rule for each spot.',
          rule: 'One spot, one pattern, one rule.',
          check: { q: 'Why learn the reason behind a solver result?', a: 'The reason (range or nut advantage, blockers, texture) transfers to new boards; the single result does not.' },
          practice: 'Study → Biggest losses, then Train → Flop trainer.', go: 'study',
        },
        {
          id: 'mod-routine', title: 'The warm-up, session, review routine',
          summary: 'A short fixed routine beats long unfocused sessions.',
          why: 'Learning sticks when you prime it (warm-up), apply it with a single goal (focused play), correct it (review) and fix it in words (cool-down). Long sessions without a goal mostly repeat your habits, good and bad.',
          how: 'Use the Daily plan: about 8 minutes of drills, a focused block of hands with one goal, 3 hands reviewed with the PROFIT steps, one course lesson and a one-sentence rule. Stop the session when you notice tilt or fatigue; the mistakes cost more than the hands earn.',
          rule: 'One goal, one review, one written rule.',
          check: { q: 'What should you decide before the session starts?', a: 'The single goal for the session, so every decision is practice for it.' },
          practice: 'Train → Daily plan.', go: 'train',
        },
      ],
    },
  ]
}

export function allLessons(): Lesson[] {
  return courseModules().flatMap((m) => m.lessons)
}
