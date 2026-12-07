// Everything worth knowing by heart, in one place. Each item has an id (for the "mastered" tick),
// the thing to remember, a memory hook, and the derivation so you can rebuild it if you forget.
import { BET_REFERENCE, OUTS_REFERENCE, mdf, requiredEquityFromFraction } from './calc'
import { BASELINE, chartFor, cheatSheet, rangeText } from './rangeCharts'
import { callShovePct, pushPct } from './ranges'
import { exploreHand } from './handExplorer'

export interface MemoItem {
  id: string
  title: string
  value: string
  hook: string
  derive: string
}

export interface MemoSection {
  /** Which format the section matters for. */
  format: 'both' | 'cash' | 'tour'
  id: string
  title: string
  blurb: string
  items: MemoItem[]
}

const p0 = (x: number): string => `${Math.round(x * 100)}%`

export function memoSections(): MemoSection[] {
  const sheet = cheatSheet()
  const betItems: MemoItem[] = BET_REFERENCE.filter((b) => [0.33, 0.5, 2 / 3, 0.75, 1, 2].some((f) => Math.abs(f - b.fraction) < 0.02) || b.fraction === 1 / 3).map((b) => ({
    id: `bet-${b.size}`,
    title: `Facing a ${b.size} bet`,
    value: `needs ${p0(requiredEquityFromFraction(b.fraction))} equity; he bluffs at most ${p0(requiredEquityFromFraction(b.fraction))} of his bets; you defend ${p0(mdf(1, b.fraction))}`,
    hook: b.fraction === 0.5 ? 'Half pot = a quarter (25%).' : b.fraction === 1 ? 'Pot = a third (33%).' : b.fraction === 2 ? 'Double pot = 40%.' : 'Bet ÷ (pot + 2 × bet).',
    derive: `f ÷ (1 + 2f) with f = ${b.fraction.toFixed(2)}: ${b.fraction.toFixed(2)} ÷ ${(1 + 2 * b.fraction).toFixed(2)} = ${p0(requiredEquityFromFraction(b.fraction))}. Defence frequency = 1 ÷ (1 + f) = ${p0(mdf(1, b.fraction))}.`,
  }))
  const outs: MemoItem[] = OUTS_REFERENCE.filter((o) => o.outs >= 2).map((o) => ({
    id: `outs-${o.outs}-${o.draw}`,
    title: o.draw,
    value: `${o.outs} outs ≈ ${o.outs * 4 - Math.max(0, o.outs - 8)}% by the river (flop), ${o.outs * 2}% next card`,
    hook: 'Outs x4 on the flop, x2 on the turn. Subtract 1 for every out over 8.',
    derive: `Flop to river: ${o.outs} × 4${o.outs > 8 ? ` − ${o.outs - 8}` : ''} = ${o.outs * 4 - Math.max(0, o.outs - 8)}%. One card to come: ${o.outs} × 2 = ${o.outs * 2}%.`,
  }))
  return [
    {
      format: 'both',
      id: 'price',
      title: 'Price: what equity does a bet ask for?',
      blurb: 'Learn this table first. It tells you instantly whether a call is worth it.',
      items: [
        { id: 'price-formula', title: 'The formula', value: 'Needed equity = call ÷ (pot + call)', hook: 'What I pay ÷ what the pot would be.', derive: 'Pot 10, he bets 5: pot becomes 15, you pay 5 to win 20 total, so 5 ÷ 20 = 25%.' },
        ...betItems,
      ],
    },
    {
      format: 'both',
      id: 'outs',
      title: 'Outs and the rule of 4 and 2',
      blurb: 'Turn a draw into a percentage in two seconds.',
      items: outs,
    },
    {
      format: 'both',
      id: 'equity',
      title: 'Hand strength: equity against a random hand',
      blurb: 'Your anchor numbers. Everything else you can estimate with the formula.',
      items: [
        ...['AA', 'KK', 'QQ', 'JJ', 'TT', '22', 'AKs', 'AKo', 'A2o', '72o'].map((cls) => {
          const e = exploreHand(cls)
          return {
            id: `eqanchor-${cls}`,
            title: cls,
            value: `${e.equity.toFixed(0)}% vs a random hand · better than ${(100 - e.endPct).toFixed(0)}% of hands (top ${e.endPct.toFixed(0)}%)`,
            hook: cls === 'A2o' ? 'Even the worst ace is a favourite and sits in the top third.' : cls === '22' ? 'The smallest pair is a coin flip against a random hand.' : cls === '72o' ? 'The worst hand still wins a third of the time.' : 'Pairs climb about 3 points per rank.',
            derive: `${e.combos} combinations; ${e.stronger.total} combos are stronger (${e.strongerPct.toFixed(1)}%). Formula: ${e.estimate.formula} gives ${e.estimate.value}%.`,
          }
        }),
        { id: 'eq-formula-pair', title: 'Pairs formula', value: '50% + 3 points per rank above a deuce', hook: 'AA = 50 + 36 = 86 (true 85).', derive: 'TT: 50 + 3 × (10 − 2) = 74% (true 75%). Accurate to about ±1.5 points.' },
        { id: 'eq-formula-unpaired', title: 'Unpaired formula', value: '20 + 2 × high + low, +3 suited, +3 if ace-high, +1 if within two ranks', hook: 'Ace = 14, K = 13, Q = 12, J = 11, T = 10.', derive: 'A2o: 20 + 28 + 2 + 3 = 53% (true 55%). Typical error ±2, worst about 4.' },
      ],
    },
    {
      format: 'both',
      id: 'ranges',
      title: 'Your preflop numbers',
      blurb: 'Heads-up, position decides everything. These are your defaults; adjust them against the opponent.',
      items: [
        ...sheet.items.map((it) => ({ id: `range-${it.key}`, title: it.title, value: `${it.value}% of hands`, hook: sheet.mnemonic, derive: it.detail })),
        { id: 'range-short', title: 'Short stacks (10-20bb)', value: sheet.shortRule, hook: 'Shove percentage ≈ 600 ÷ your stack in big blinds.', derive: sheet.shortTable.map((r) => `${r.bb}bb: shove ${r.push}%, call ${r.call}%`).join(' | ') },
        ...[5, 10, 20, 35].map((pct) => ({
          id: `range-top-${pct}`,
          title: `Top ${pct}% of hands`,
          value: rangeText(chartFor({ ...BASELINE, open: pct }, 'btn-open'), 'raise'),
          hook: pct === 5 ? 'Premium: the hands you 4-bet.' : pct === 10 ? 'Strong: the hands you 3-bet for value.' : pct === 20 ? 'Good hands: calling and raising range.' : 'Playable: the edge of a tight range.',
          derive: `${Math.round((pct / 100) * 1326)} of 1,326 combinations: 6 per pair, 4 per suited hand, 12 per offsuit hand. 100% = any two cards, 50% = the best half.`,
        })),
      ],
    },
    {
      format: 'both',
      id: 'bluff',
      title: 'Bluffing and defending',
      blurb: 'The balance that keeps you from being exploited.',
      items: [
        { id: 'alpha', title: 'How often must a bluff work?', value: 'Bet ÷ (pot + bet): half pot 33%, pot 50%', hook: 'The bigger you bet, the more often he must fold.', derive: 'Bet 5 into 10: you risk 5 to win 10, so you need to win 5 ÷ 15 = 33% of the time.' },
        { id: 'mdf', title: 'Minimum defence frequency', value: 'Pot ÷ (pot + bet): half pot 67%, pot 50%', hook: 'Fold more than that and any bluff shows a profit.', derive: 'Facing a half-pot bet you must continue 10 ÷ 15 = 67% of your range.' },
        { id: 'bluffshare', title: 'Bluff to value ratio', value: 'Pot bet: 1 bluff per 2 value; half pot: 1 per 3', hook: 'Value bets outnumber bluffs, more so for small bets.', derive: 'Bluff share = f ÷ (1 + 2f): pot 33%, half pot 25%.' },
      ],
    },
    {
      format: 'both',
      id: 'spr',
      title: 'Stack-to-pot ratio',
      blurb: 'Decides which hands you can stack off with.',
      items: [
        { id: 'spr-formula', title: 'SPR', value: 'Effective stack ÷ pot', hook: 'Under 3 commit with top pair; 4-8 need strong hands; over 10 need the nuts.', derive: '100bb stack, 6bb pot after the flop: 94 ÷ 6 ≈ 16, so one pair is a weak stack-off.' },
        { id: 'geo', title: 'Geometric bet', value: 'SPR 4 over 3 streets ≈ 1/2 pot each; SPR 13 ≈ pot each', hook: 'Equal bets that put the money in by the river.', derive: 'f = ((1 + 2 × SPR)^(1/streets) − 1) ÷ 2.' },
      ],
    },
    {
      format: 'both',
      id: 'texture',
      title: 'Boards and sizing',
      blurb: 'Match the size to the board.',
      items: [
        { id: 'tex-dry', title: 'Dry board (K♠7♦2♣)', value: 'Bet small (1/3 pot) with a wide range', hook: 'Few draws → little to protect against.', derive: 'No flush or straight draws, so a small bet makes a worse hand fold or call.' },
        { id: 'tex-wet', title: 'Wet board (J♥T♥8♣)', value: 'Bet big (2/3 to pot) with strong hands and draws', hook: 'Charge the draws and bet before they hit.', derive: 'Many draws means your equity shrinks fast on bad cards; bet big to deny it.' },
        { id: 'tex-rule', title: 'Who has the range advantage?', value: 'Raiser: high cards (A-K-Q); caller: low connected cards', hook: 'The raiser has more AA-KK-AK; the caller has more 7-6-5.', derive: 'The more a board favours your range, the more often you bet it.' },
      ],
    },
    {
      format: 'cash',
      id: 'bankroll',
      title: 'Bankroll and variance',
      blurb: 'Cash-game money rules.',
      items: [
        { id: 'bk-buyins', title: 'Bankroll rule of thumb', value: '20-30 buy-ins for a regular, 40+ for a heads-up specialist', hook: 'Heads-up swings are bigger than 6-max.', derive: 'Heads-up standard deviation is roughly 100+ bb per 100 hands, so a 100bb buy-in loses often.' },
        { id: 'bk-ror', title: 'Risk of ruin', value: 'exp(−2 × winrate × bankroll ÷ sd²)', hook: 'Doubling the bankroll squares the safety.', derive: 'Winrate 5bb/100, sd 100, bankroll 3,000bb: exp(−2 × 5 × 3000 ÷ 10000) = exp(−3) ≈ 5%.' },
        { id: 'bk-sample', title: 'How many hands to know your winrate?', value: '(1.96 × sd ÷ margin)² × 100 hands', hook: 'To know it within ±5bb/100 at sd 100 you need about 150,000 hands.', derive: '(1.96 × 100 ÷ 5)² = 1,537 blocks of 100 hands.' },
        { id: 'bk-rake', title: 'Rake', value: 'Rake per 100 = flop% × min(pot × rake%, cap); you pay about half', hook: 'Rake is the biggest leak at micro stakes.', derive: '60% flops × 8bb pot × 5% = 0.4bb per flop hand, so 24bb per 100 hands paid by both, 12bb by you.' },
      ],
    },
    {
      format: 'tour',
      id: 'tournament',
      title: 'Tournament numbers',
      blurb: 'Only matter in tournament format.',
      items: [
        { id: 'zones', title: 'Stack zones (effective big blinds)', value: 'Above 40 deep · 20-40 medium · 10-20 shove or 3-bet · 5-10 push/fold · under 5 any decent hand', hook: '40-20-10-5.', derive: 'Effective stack ÷ big blind.' },
        { id: 'mratio', title: 'M-ratio', value: 'Stack ÷ (SB + BB); heads-up the blinds cost (SB + BB) ÷ 2 per hand', hook: 'M is how many rounds of blinds you can survive.', derive: '3,000 chips at 150/300: M = 3,000 ÷ 450 = 6.7.' },
        ...[5, 8, 10, 12, 15, 20].map((bb) => ({
          id: `shove-${bb}`,
          title: `${bb}bb effective, heads-up`,
          value: `Button shoves about ${Math.round(pushPct(bb))}% · big blind calls a shove about ${Math.round(callShovePct(bb))}%`,
          hook: 'Shove % ≈ 600 ÷ stack in bb.',
          derive: `600 ÷ ${bb} = ${(600 / bb).toFixed(0)}% (rule of thumb); the chart value is ${pushPct(bb).toFixed(0)}%.`,
        })),
        { id: 'icm3', title: 'ICM with 3+ players', value: 'Lost chips hurt more than won chips help: call and shove tighter, especially on the bubble', hook: 'Bubble = fold more, unless you cover everyone.', derive: 'Required equity = (now − lose) ÷ (win − lose) in prize equity. Use the ICM bubble trainer in Labs.' },
        { id: 'icm', title: 'ICM heads-up', value: 'Prize equity is linear in chips, so the price is the pot odds', hook: 'ICM matters with 3+ players; heads-up the blinds and stack zone matter instead.', derive: 'Heads-up with prizes 70/30: equity = 30 + 40 × chip share.' },
      ],
    },
  ]
}

export function allMemoItems(): MemoItem[] {
  return memoSections().flatMap((s) => s.items)
}
