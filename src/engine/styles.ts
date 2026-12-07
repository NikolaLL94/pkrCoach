export interface StyleParams {
  id: string
  name: string
  blurb: string
  exploit: string // how to beat it (shown by the coach)
  open: number // % of hands the button open-raises
  limp: number // extra % of hands the button limps (beyond open)
  defend: number // % of hands the BB continues with vs an open (call or 3-bet)
  threeBet: number // % of hands 3-bet vs an open
  fourBet: number // % of hands 4-bet vs a 3-bet
  callThreeBet: number // % of hands continuing vs a 3-bet
  cbet: number // flop c-bet frequency as preflop aggressor
  bluff: number // bluff tendency 0..1
  valueThreshold: number // equity needed to bet for value
  callMargin: number // added to required equity when calling (negative = calls wide)
  raiseFreq: number // postflop raise tendency 0..1
  sizeMult: number // bet size multiplier
  shoveScale: number // scales push/call-off ranges at short stacks
}

export const STYLES: StyleParams[] = [
  {
    id: 'reg',
    name: 'Solid reg',
    blurb: 'Balanced and aggressive. Hard to exploit; mixes value and bluffs.',
    exploit: 'No big leaks. Play fundamentals: position, bet sizing, and pot-odds discipline.',
    open: 72, limp: 0, defend: 56, threeBet: 12, fourBet: 7, callThreeBet: 32,
    cbet: 0.62, bluff: 0.3, valueThreshold: 0.62, callMargin: 0.02, raiseFreq: 0.15, sizeMult: 1, shoveScale: 1,
  },
  {
    id: 'nit',
    name: 'Nit',
    blurb: 'Tight and passive. Rarely bluffs, folds too much.',
    exploit: 'Steal relentlessly and fold to its aggression. Its bets are almost always value.',
    open: 46, limp: 0, defend: 38, threeBet: 6, fourBet: 4, callThreeBet: 17,
    cbet: 0.45, bluff: 0.07, valueThreshold: 0.68, callMargin: 0.08, raiseFreq: 0.06, sizeMult: 0.9, shoveScale: 0.75,
  },
  {
    id: 'lag',
    name: 'LAG',
    blurb: 'Loose-aggressive. Opens wide, 3-bets a lot, fires many barrels.',
    exploit: 'Widen your calling ranges, 4-bet light for value, and let it bluff into your strong hands.',
    open: 90, limp: 0, defend: 70, threeBet: 19, fourBet: 10, callThreeBet: 46,
    cbet: 0.76, bluff: 0.46, valueThreshold: 0.58, callMargin: -0.01, raiseFreq: 0.25, sizeMult: 1.1, shoveScale: 1.2,
  },
  {
    id: 'station',
    name: 'Calling station',
    blurb: 'Calls far too much, rarely raises, rarely bluffs.',
    exploit: 'Value bet thin and big. Almost never bluff. Fold to its rare raises.',
    open: 58, limp: 25, defend: 82, threeBet: 5, fourBet: 3, callThreeBet: 52,
    cbet: 0.3, bluff: 0.04, valueThreshold: 0.6, callMargin: -0.1, raiseFreq: 0.03, sizeMult: 0.8, shoveScale: 1.3,
  },
  {
    id: 'maniac',
    name: 'Maniac',
    blurb: 'Hyper-aggressive. Bets and raises nearly everything, often oversized.',
    exploit: 'Call down lighter with medium-strength hands, check-call and trap, avoid bluffing.',
    open: 100, limp: 0, defend: 86, threeBet: 31, fourBet: 16, callThreeBet: 56,
    cbet: 0.9, bluff: 0.66, valueThreshold: 0.52, callMargin: -0.03, raiseFreq: 0.4, sizeMult: 1.35, shoveScale: 1.5,
  },
  {
    id: 'rec',
    name: 'Weak-tight rec',
    blurb: 'Overfolds to aggression and 3-bets, but calls pre with mediocre hands.',
    exploit: 'Barrel and 3-bet for fold equity. Bluff more, and give it credit when it finally bets big.',
    open: 54, limp: 10, defend: 46, threeBet: 6, fourBet: 3, callThreeBet: 20,
    cbet: 0.55, bluff: 0.1, valueThreshold: 0.66, callMargin: 0.06, raiseFreq: 0.05, sizeMult: 0.9, shoveScale: 0.8,
  },
]

export function getStyle(id: string): StyleParams {
  return STYLES.find((s) => s.id === id) ?? STYLES[0]!
}
