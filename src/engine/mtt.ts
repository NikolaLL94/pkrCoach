// Real-world tournament tools: payout structures, stage strategy, antes, N-player ICM with bubble
// factors, bounty (PKO) maths, and results analytics (ROI, ITM, variance).
import { icmEquities, icmRequiredEquity } from './calc'
import type { Rng } from './cards'
import type { HowToStep } from './howto'

// ---------------------------------------------------------------- payouts

/** A typical payout curve: the i-th place gets weight 1 / i^k (k ≈ 1.1 flat, 1.5 top-heavy). Returns % of the prize pool. */
export function payoutStructure(players: number, paidPct = 15, steepness = 1.3): number[] {
  const paid = Math.max(1, Math.min(players, Math.round((players * paidPct) / 100)))
  const w = Array.from({ length: paid }, (_, i) => 1 / Math.pow(i + 1, steepness))
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map((x) => (x / sum) * 100)
}

// ---------------------------------------------------------------- stages

export type StageId = 'early' | 'middle' | 'bubble' | 'itm' | 'final-table' | 'heads-up'

export interface Stage {
  id: StageId
  label: string
  icm: 'none' | 'low' | 'high' | 'extreme'
  summary: string
}

export function stageOf(players: number, paid: number, field: number): Stage {
  if (players <= 2) return { id: 'heads-up', label: 'Heads-up', icm: 'none', summary: 'Two players left: prize equity is linear in chips, so play chip EV and aggression.' }
  if (players <= 9 && players <= paid) return { id: 'final-table', label: 'Final table', icm: 'extreme', summary: 'Every elimination moves everyone up the pay ladder: ICM pressure is at its highest, and it varies a lot by stack.' }
  if (players <= paid) return { id: 'itm', label: 'In the money', icm: 'high', summary: 'The bubble has burst. Pay jumps now matter, but the pressure is lower than at the bubble.' }
  if (players <= paid + Math.max(2, Math.ceil(paid * 0.1))) return { id: 'bubble', label: 'Bubble', icm: 'extreme', summary: 'Everyone wants to cash, so short stacks fold and big stacks attack: the biggest ICM effect of the tournament.' }
  if (players / field > 0.6) return { id: 'early', label: 'Early stage', icm: 'none', summary: 'Chips are worth the same as money (ICM does not apply yet) and stacks are deep: play for value and position.' }
  return { id: 'middle', label: 'Middle stage', icm: 'low', summary: 'Blinds and antes start to bite; stealing and defending matter, and ICM is still small.' }
}

export interface StageInput {
  players: number
  paid: number
  field: number
  stack: number
  avgStack: number
  sb: number
  bb: number
  ante: number
  bigBlindAnte: boolean
}

/** Chips posted each orbit: small blind + big blind + antes (or a big-blind ante, which equals one big blind). */
export function orbitCost(i: Pick<StageInput, 'sb' | 'bb' | 'ante' | 'players' | 'bigBlindAnte'>): number {
  return i.sb + i.bb + (i.bigBlindAnte ? i.bb : i.ante * i.players)
}

export function mWithAntes(i: StageInput): number {
  const c = orbitCost(i)
  return c > 0 ? i.stack / c : 0
}

const f1 = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1))

export function stageSteps(i: StageInput): HowToStep[] {
  const st = stageOf(i.players, i.paid, i.field)
  const cost = orbitCost(i)
  const m = mWithAntes(i)
  const bbs = i.bb > 0 ? i.stack / i.bb : 0
  const rel = i.avgStack > 0 ? i.stack / i.avgStack : 1
  const steps: HowToStep[] = []
  steps.push({
    title: `Stage: ${st.label}`,
    text: `${i.players} of ${i.field} players left, ${i.paid} paid. ${st.summary} ICM pressure: ${st.icm}.`,
  })
  steps.push({
    title: 'Your stack in three numbers',
    text:
      `1) Big blinds: ${f1(i.stack)} ÷ ${f1(i.bb)} = ${f1(bbs)}bb. ` +
      `2) M-ratio: ${f1(i.stack)} ÷ ${f1(cost)} per orbit (small blind + big blind${i.bigBlindAnte ? ' + big-blind ante' : i.ante ? ` + ${f1(i.ante)} ante × ${i.players} players` : ''}) = ${f1(m)}. ` +
      `3) Relative to average: ${f1(i.stack)} ÷ ${f1(i.avgStack)} = ${rel.toFixed(2)}x. ` +
      `Antes matter: the same stack has a lower M with antes, which is why short stacks need to start moving earlier than the big-blind count suggests.`,
  })
  let zone: string
  if (m > 20) zone = 'M above 20 (green): play a normal game, you have time to wait for good spots.'
  else if (m > 10) zone = 'M 10-20 (yellow): widen your stealing range and avoid speculative hands that need deep stacks; look for 3-bet shoves.'
  else if (m > 6) zone = 'M 6-10 (orange): re-shove over opens and open-shove or raise-fold; limp-calls and small raises waste your fold equity.'
  else if (m > 1) zone = 'M under 6 (red): all-in or fold. You need the first hand with any real equity, so shoot before the blinds shrink your fold equity further.'
  else zone = 'M under 1 (dead): you are one blind away from being out. Shove any two cards.'
  steps.push({ title: 'M-zone (Harrington)', text: zone })
  const rel2 =
    rel > 1.5
      ? 'You are a big stack: you cover most opponents, so you can put them to difficult decisions. Open wide, 3-bet the medium stacks that cannot call, and avoid confrontations with the other big stacks (you have the least to gain from them).'
      : rel < 0.6
        ? 'You are a short stack: your fold equity is your main asset, so pick a spot and shove before you get too short. Avoid calling raises with hands that are only marginal.'
        : 'You are a medium stack: you are the most squeezed. Big stacks will pressure you, so choose spots, tighten against the big stack who covers you and attack the other mediums.'
  steps.push({ title: `Relative stack: ${rel.toFixed(2)}x average`, text: rel2 })
  const icmAdvice: Record<string, string> = {
    none: 'No ICM adjustment: use chip EV. Prefer to play pots in position and extract value; avoid unnecessary all-in coin flips since stacks are deep and skill edges grow postflop.',
    low: 'Almost chip EV, but start to value survival slightly against the shortest stacks. Stealing blinds and antes is worth more as they grow.',
    high: 'Pay jumps are real: avoid marginal all-ins against stacks that cover you, call tighter than pot odds say, and shove wider against players who are tight because of ICM.',
    extreme: 'Maximum pressure: the required equity for a call is much higher than the pot-odds price (see the bubble factor). Big stacks should raise relentlessly; medium stacks fold more; short stacks shove only where the fold equity justifies the risk.',
  }
  steps.push({ title: 'ICM adjustment', text: icmAdvice[st.icm]! })
  return steps
}

// ---------------------------------------------------------------- ICM for N players

export const MAX_ICM_PLAYERS = 9

export interface BubbleRow {
  villain: number
  effective: number
  now: number // prize equity if you do nothing
  win: number
  lose: number
  bubbleFactor: number
  requiredEquity: number // all-in for the effective stack, no dead money
  riskPremium: number // required equity minus the 50% chip-EV price
}

export interface IcmResult {
  equities: number[]
  chipShare: number[]
  /** how many prize-percent points each player is over/under their chip share */
  rows: BubbleRow[]
}

/** Prize equity for every player plus the bubble factor and required equity for `hero` calling an equal-stakes all-in against each other player. */
export function icmAnalysis(stacks: number[], prizes: number[], hero = 0): IcmResult {
  const n = stacks.length
  if (n < 2 || n > MAX_ICM_PLAYERS) throw new Error(`ICM needs 2-${MAX_ICM_PLAYERS} players`)
  const pr = prizes.slice(0, n)
  const total = stacks.reduce((a, b) => a + b, 0)
  const equities = icmEquities(stacks, pr)
  const rows: BubbleRow[] = []
  for (let j = 0; j < n; j++) {
    if (j === hero) continue
    const e = Math.min(stacks[hero]!, stacks[j]!)
    const w = stacks.slice()
    w[hero]! += e
    w[j]! -= e
    const l = stacks.slice()
    l[hero]! -= e
    l[j]! += e
    const win = icmEquities(w, pr)[hero]!
    const lose = icmEquities(l, pr)[hero]!
    const now = equities[hero]!
    const req = icmRequiredEquity(win, lose, now)
    const gain = win - now
    rows.push({ villain: j, effective: e, now, win, lose, bubbleFactor: gain > 0 ? (now - lose) / gain : Infinity, requiredEquity: req, riskPremium: req - 0.5 })
  }
  return { equities, chipShare: stacks.map((s) => s / total), rows }
}

// ---------------------------------------------------------------- bounties (PKO)

/**
 * Equity needed to call an all-in in a bounty tournament.
 * `bountyChips` is the bounty you collect for the knockout, expressed in chips.
 * (Progressive knockout: half the bounty is paid in cash and half is added to your own bounty, so use roughly half the villain's bounty as cash.)
 */
export function pkoRequiredEquity(call: number, potAfterCall: number, bountyChips: number): number {
  return call / (potAfterCall + bountyChips)
}

/** Convert a bounty in money into chips: chips per prize-pool dollar × bounty. `prizePoolShare` = fraction of each buy-in that goes to the prize pool (0.5 in a 50% PKO). */
export function bountyInChips(bountyMoney: number, buyIn: number, startingChips: number, prizePoolShare = 0.5): number {
  const chipValue = (buyIn * prizePoolShare) / startingChips
  return chipValue > 0 ? bountyMoney / chipValue : 0
}

// ---------------------------------------------------------------- results tracker

export interface TourneyEntry {
  id: string
  ts: number
  name: string
  buyIn: number
  fee: number
  players: number
  finish: number // 1 = winner
  prize: number // total money won incl. bounties; 0 if nothing
  note?: string
}

export interface TourneyStats {
  n: number
  invested: number
  returned: number
  profit: number
  roi: number | null // %
  roiLo: number | null
  roiHi: number | null
  itm: number | null // %
  finalTables: number | null // % of entries finishing in the top 9
  avgFinishPct: number | null // average finish as % of field (lower is better)
  abi: number | null
  bestCash: number
  wins: number
}

const cost = (e: TourneyEntry): number => e.buyIn + e.fee

export function tourneyStats(entries: TourneyEntry[]): TourneyStats {
  const n = entries.length
  if (!n) return { n: 0, invested: 0, returned: 0, profit: 0, roi: null, roiLo: null, roiHi: null, itm: null, finalTables: null, avgFinishPct: null, abi: null, bestCash: 0, wins: 0 }
  const invested = entries.reduce((s, e) => s + cost(e), 0)
  const returned = entries.reduce((s, e) => s + e.prize, 0)
  const profit = returned - invested
  const roi = (profit / invested) * 100
  // per-tournament return ratio: prize / cost − 1; 95% interval from its standard error
  const r = entries.map((e) => e.prize / cost(e) - 1)
  const mean = r.reduce((a, b) => a + b, 0) / n
  const v = n > 1 ? r.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0
  const se = Math.sqrt(v / n)
  const meanROI = (profit / invested) * 100
  return {
    n,
    invested,
    returned,
    profit,
    roi,
    roiLo: n > 1 ? meanROI - 196 * se : null,
    roiHi: n > 1 ? meanROI + 196 * se : null,
    itm: (entries.filter((e) => e.prize > 0).length / n) * 100,
    finalTables: (entries.filter((e) => e.finish <= 9).length / n) * 100,
    avgFinishPct: (entries.reduce((s, e) => s + e.finish / e.players, 0) / n) * 100,
    abi: invested / n,
    bestCash: Math.max(...entries.map((e) => e.prize)),
    wins: entries.filter((e) => e.finish === 1).length,
  }
}

const normCdf = (z: number): number => {
  // Abramowitz-Stegun 7.1.26 via erf
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2)
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y)
}

/** Probability of being at a loss after n tournaments, for a given ROI (as a fraction, e.g. 0.2) and the standard deviation of one tournament's return in buy-ins (typically 4-8 for MTTs). */
export function probLossAfter(roiFrac: number, sdBuyIns: number, n: number): number {
  if (n <= 0 || sdBuyIns <= 0) return 0.5
  return normCdf(-(roiFrac * Math.sqrt(n)) / sdBuyIns)
}

/** Number of tournaments you need before the ROI is known within ±margin (fraction), 95% confidence. */
export function tourneysToKnowROI(sdBuyIns: number, margin: number): number {
  return Math.pow((1.96 * sdBuyIns) / margin, 2)
}

export interface Downswing {
  runs: number
  tourneys: number
  medianProfit: number
  p5Profit: number
  p95Profit: number
  probLoss: number
  medianWorstDrawdown: number
  p95WorstDrawdown: number
}

/** Bootstrap: resample your own results (in buy-ins) to see what swings a sample of this size can produce. */
export function bootstrapDownswing(entries: TourneyEntry[], tourneys: number, runs: number, rng: Rng): Downswing | null {
  if (entries.length < 10) return null
  const r = entries.map((e) => e.prize / cost(e) - 1) // result in buy-ins
  const profits: number[] = []
  const draws: number[] = []
  for (let k = 0; k < runs; k++) {
    let cum = 0
    let peak = 0
    let worst = 0
    for (let i = 0; i < tourneys; i++) {
      cum += r[Math.floor(rng() * r.length)]!
      if (cum > peak) peak = cum
      if (peak - cum > worst) worst = peak - cum
    }
    profits.push(cum)
    draws.push(worst)
  }
  profits.sort((a, b) => a - b)
  draws.sort((a, b) => a - b)
  const q = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]!
  return {
    runs,
    tourneys,
    medianProfit: q(profits, 0.5),
    p5Profit: q(profits, 0.05),
    p95Profit: q(profits, 0.95),
    probLoss: profits.filter((x) => x < 0).length / runs,
    medianWorstDrawdown: q(draws, 0.5),
    p95WorstDrawdown: q(draws, 0.95),
  }
}

/** Stacking up the strongest observations into plain coaching lines. */
export function tourneyInsights(s: TourneyStats): string[] {
  const out: string[] = []
  if (s.n < 30) out.push(`Only ${s.n} tournaments recorded: ROI is mostly luck at this sample size. A typical MTT player needs thousands of entries before ROI is reliable.`)
  if (s.roi !== null && s.roiLo !== null && s.roiHi !== null) out.push(`ROI ${s.roi.toFixed(0)}% (95% range ${s.roiLo.toFixed(0)}% to ${s.roiHi.toFixed(0)}%). ${s.roiLo < 0 && s.roiHi > 0 ? 'The range includes zero, so you cannot yet tell a winning player from a break-even one.' : s.roiLo > 0 ? 'Even the low end is positive, so this is probably a real edge.' : 'The whole range is negative: review your game and your stakes.'}`)
  if (s.itm !== null && s.itm < 12) out.push(`In the money in ${s.itm.toFixed(0)}% of entries. Typical regulars cash 15-20% in large fields; a low rate with some big cashes is normal MTT variance, a low rate with no deep runs suggests leaking early chips.`)
  if (s.avgFinishPct !== null) out.push(`Average finish is ${s.avgFinishPct.toFixed(0)}% of the field (50% is average). A good MTT player averages around 40% or lower in the long run.`)
  if (s.finalTables !== null && s.n >= 20) out.push(`Final table in ${s.finalTables.toFixed(1)}% of entries. This depends strongly on field size: a 9-player table of a 1,000-player field is 0.9% by luck alone.`)
  return out
}
