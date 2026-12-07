// Poker math you can do at the table. Pure functions, no state. All amounts are in the same unit (e.g. bb).

/** Equity needed to call: call ÷ (pot after your call). `pot` already includes the bet you face. */
export function requiredEquity(pot: number, call: number): number {
  return call / (pot + call)
}

/** Same thing from a bet expressed as a fraction of the pot BEFORE the bet: f ÷ (1 + 2f). */
export function requiredEquityFromFraction(f: number): number {
  return f / (1 + 2 * f)
}

/** Pot odds as "x to 1": pot (incl. the bet) ÷ call. */
export function potOddsRatio(pot: number, call: number): number {
  return pot / call
}

/** Minimum defence frequency: how often you must continue so a pure bluff cannot profit. = pot ÷ (pot + bet). */
export function mdf(potBefore: number, bet: number): number {
  return potBefore / (potBefore + bet)
}

/** Alpha: how often a bluff must work to break even = bet ÷ (pot + bet). */
export function alpha(potBefore: number, bet: number): number {
  return bet / (potBefore + bet)
}

/** Share of a betting range that can be bluffs so the caller is indifferent: f ÷ (1 + 2f). */
export function bluffShare(f: number): number {
  return f / (1 + 2 * f)
}

/** Chance to hit at least one of `outs` with `cards` cards still to come from `unseen` unknown cards. */
export function hitChance(outs: number, unseen: number, cards: 1 | 2): number {
  if (cards === 1) return outs / unseen
  return 1 - ((unseen - outs) / unseen) * ((unseen - 1 - outs) / (unseen - 1))
}

/** The "rule of 4 and 2" shortcut, with the usual correction for large draws. */
export function ruleOfFourAndTwo(outs: number, cards: 1 | 2): number {
  if (cards === 1) return outs * 2
  return outs * 4 - Math.max(0, outs - 8)
}

/** EV (same unit) of calling: equity × (pot after the call) − call. */
export function evCall(equity: number, pot: number, call: number): number {
  return equity * (pot + call) - call
}

/** EV of a bet: fold% × pot + (1 − fold%) × (equity when called × (pot + 2×bet) − bet). */
export function evBet(foldPct: number, equityWhenCalled: number, pot: number, bet: number): number {
  return foldPct * pot + (1 - foldPct) * (equityWhenCalled * (pot + 2 * bet) - bet)
}

/** Stack-to-pot ratio. */
export function spr(effectiveStack: number, pot: number): number {
  return effectiveStack / pot
}

/**
 * Geometric bet size (as a fraction of the pot) that puts the stacks in by the river
 * when you bet the same fraction on each of `streets` remaining streets.
 * Each bet of f×pot, when called, multiplies the pot by (1 + 2f).
 */
export function geometricFraction(sprNow: number, streets: number): number {
  if (streets <= 0 || sprNow <= 0) return 0
  return (Math.pow(1 + 2 * sprNow, 1 / streets) - 1) / 2
}

/** Fraction of the pot to bet so that the pot after being called is `m` times the pot now: (m − 1) ÷ 2. */
export function betFractionForPotMultiple(m: number): number {
  return (m - 1) / 2
}

/** Implied odds: extra amount you must win on later streets for a call to break even. */
export function impliedOddsNeeded(pot: number, call: number, equity: number): number {
  // equity × (pot + call + extra) = call  =>  extra = call/equity − pot − call
  if (equity <= 0) return Infinity
  return Math.max(0, call / equity - pot - call)
}

export const OUTS_REFERENCE: { draw: string; outs: number }[] = [
  { draw: 'Flush draw (4 to a flush)', outs: 9 },
  { draw: 'Open-ended straight draw', outs: 8 },
  { draw: 'Flush draw + gutshot', outs: 12 },
  { draw: 'Flush draw + open-ended', outs: 15 },
  { draw: 'Gutshot straight draw', outs: 4 },
  { draw: 'Two overcards', outs: 6 },
  { draw: 'One overcard', outs: 3 },
  { draw: 'Pair to trips or two pair (set draw)', outs: 2 },
  { draw: 'Two pair to full house', outs: 4 },
  { draw: 'Backdoor flush draw (needs two running cards)', outs: 1.5 },
]

export const BET_REFERENCE: { size: string; fraction: number }[] = [
  { size: '1/4 pot', fraction: 0.25 },
  { size: '1/3 pot', fraction: 1 / 3 },
  { size: '1/2 pot', fraction: 0.5 },
  { size: '2/3 pot', fraction: 2 / 3 },
  { size: '3/4 pot', fraction: 0.75 },
  { size: 'Pot', fraction: 1 },
  { size: '1.5x pot', fraction: 1.5 },
  { size: '2x pot', fraction: 2 },
]

/** Preflop matchups worth memorizing (approximate equities of the first hand). */
export const MATCHUPS: { name: string; example: string; equity: number }[] = [
  { name: 'Pair vs two lower cards', example: 'QQ vs 98', equity: 82 },
  { name: 'Pair vs two overcards', example: '77 vs AK', equity: 55 },
  { name: 'Pair vs one overcard + one undercard', example: '77 vs A5', equity: 70 },
  { name: 'Higher pair vs lower pair', example: 'KK vs 77', equity: 81 },
  { name: 'Dominating: same top card, better kicker', example: 'AK vs AQ', equity: 74 },
  { name: 'Two high cards vs two lower cards', example: 'AQ vs 98', equity: 63 },
  { name: 'Suited connectors vs overpair', example: '87s vs QQ', equity: 21 },
  { name: 'Overpair vs suited connectors (same)', example: 'QQ vs 87s', equity: 79 },
]

// ---------------------------------------------------------------- tournament maths

/**
 * Malmuth-Harville ICM: each player's expected prize, given chip stacks and a payout list
 * (e.g. [50, 30, 20]). A player's chance of finishing first is their share of the chips;
 * the chance of finishing next is their share of the chips that remain once the winner is removed.
 */
export function icmEquities(stacks: number[], prizes: number[]): number[] {
  const n = stacks.length
  const eq = new Array<number>(n).fill(0)
  const rec = (remaining: number[], place: number, prob: number): void => {
    if (place >= prizes.length || remaining.length === 0 || prob <= 0) return
    const sum = remaining.reduce((a, i) => a + stacks[i]!, 0)
    if (sum <= 0) return
    for (const i of remaining) {
      const p = stacks[i]! / sum
      if (p <= 0) continue
      eq[i]! += prob * p * prizes[place]!
      rec(remaining.filter((j) => j !== i), place + 1, prob * p)
    }
  }
  rec(
    stacks.map((_, i) => i),
    0,
    1,
  )
  return eq
}

/**
 * Equity you need to call, once the prizes are taken into account:
 * the call risks (teFold − teLose) to gain (teWin − teFold), so you need (teFold − teLose) ÷ (teWin − teLose).
 */
export function icmRequiredEquity(teWin: number, teLose: number, teFold: number): number {
  const range = teWin - teLose
  return range <= 0 ? 1 : (teFold - teLose) / range
}

/** Bubble factor: how many times more a lost chip hurts than a won chip helps (1 = chip EV). */
export function bubbleFactor(teWin: number, teLose: number, teNow: number): number {
  const gain = teWin - teNow
  return gain <= 0 ? Infinity : (teNow - teLose) / gain
}

/** M-ratio: how many rounds of blinds (and antes) your stack covers. */
export function mRatio(stack: number, sb: number, bb: number, ante = 0, players = 2): number {
  return stack / (sb + bb + ante * players)
}

/** Heads-up the blinds cost you, on average, (sb + bb) / 2 per hand (you are the small blind half the time). */
export function blindCostPerHand(sb: number, bb: number): number {
  return (sb + bb) / 2
}

/** Number of hands before folding every hand blinds you out. */
export function handsToBlindOut(stack: number, sb: number, bb: number): number {
  return stack / blindCostPerHand(sb, bb)
}
