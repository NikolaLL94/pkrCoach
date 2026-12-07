// Opponent profiling from your own hand history: what he does, what it means, and what his bet sizes reveal.
import { evaluate, categoryOf } from './evaluator'
import type { HandRecord } from './record'
import { VILLAIN, HERO } from './record'
import type { Seat } from './game'

export interface Freq {
  n: number
  d: number
  pct: number | null
}
const fq = (n: number, d: number): Freq => ({ n, d, pct: d > 0 ? (n / d) * 100 : null })

export interface VillainStats {
  hands: number
  vpip: Freq
  pfr: Freq
  threeBet: Freq
  foldToOpen: Freq // villain in the big blind folds to your raise
  cbet: Freq
  foldToCbet: Freq
  foldToTurnBet: Freq
  foldToRiverBet: Freq
  wtsd: Freq
  /** (bets + raises) ÷ calls after the flop */
  af: number | null
}

export function villainStats(records: HandRecord[]): VillainStats {
  let vpipN = 0, pfrN = 0, tbN = 0, tbD = 0, ftoN = 0, ftoD = 0, cbN = 0, cbD = 0, fcN = 0, fcD = 0
  let ftN = 0, ftD = 0, frN = 0, frD = 0, wtsdN = 0, wtsdD = 0, aggr = 0, calls = 0
  for (const r of records) {
    const pre = r.actions.filter((a) => a.street === 'preflop')
    const v = (a: { seat: Seat }) => a.seat === VILLAIN
    if (pre.some((a) => v(a) && (a.type === 'call' || a.type === 'raise'))) vpipN++
    if (pre.some((a) => v(a) && a.type === 'raise')) pfrN++
    // facing a first raise (hero opened): fold-to-open and 3-bet
    const firstRaise = pre.findIndex((a) => a.type === 'raise')
    if (firstRaise >= 0 && pre[firstRaise]!.seat === HERO) {
      const resp = pre.slice(firstRaise + 1).find(v)
      if (resp) {
        ftoD++
        tbD++
        if (resp.type === 'fold') ftoN++
        if (resp.type === 'raise') tbN++
      }
    }
    const lastRaiser = [...pre].reverse().find((a) => a.type === 'raise')?.seat
    const flopSeen = r.actions.some((a) => a.street === 'flop')
    // c-bet: villain was the last aggressor and bet the flop first
    const flop = r.actions.filter((a) => a.street === 'flop')
    if (lastRaiser === VILLAIN && flop.length) {
      const first = flop.find((a) => a.seat === VILLAIN && a.toCallBefore === 0)
      if (first) {
        cbD++
        if (first.isBet) cbN++
      }
    }
    // fold to your c-bet
    if (lastRaiser === HERO) {
      const hb = flop.findIndex((a) => a.seat === HERO && a.isBet)
      if (hb >= 0) {
        const resp = flop.slice(hb + 1).find(v)
        if (resp) {
          fcD++
          if (resp.type === 'fold') fcN++
        }
      }
    }
    for (const st of ['turn', 'river'] as const) {
      const acts = r.actions.filter((a) => a.street === st)
      const hb = acts.findIndex((a) => a.seat === HERO && (a.isBet || a.type === 'raise'))
      if (hb >= 0) {
        const resp = acts.slice(hb + 1).find(v)
        if (resp) {
          if (st === 'turn') { ftD++; if (resp.type === 'fold') ftN++ }
          else { frD++; if (resp.type === 'fold') frN++ }
        }
      }
    }
    for (const a of r.actions) {
      if (a.street === 'preflop' || !v(a)) continue
      if (a.type === 'raise') aggr++
      else if (a.type === 'call') calls++
    }
    const sawFlop = flopSeen && !pre.some((a) => v(a) && a.type === 'fold')
    if (sawFlop) {
      wtsdD++
      if (r.showdown) wtsdN++
    }
  }
  return {
    hands: records.length,
    vpip: fq(vpipN, records.length),
    pfr: fq(pfrN, records.length),
    threeBet: fq(tbN, tbD),
    foldToOpen: fq(ftoN, ftoD),
    cbet: fq(cbN, cbD),
    foldToCbet: fq(fcN, fcD),
    foldToTurnBet: fq(ftN, ftD),
    foldToRiverBet: fq(frN, frD),
    wtsd: fq(wtsdN, wtsdD),
    af: calls > 0 ? aggr / calls : null,
  }
}

export type Archetype = 'unknown' | 'nit' | 'reg' | 'lag' | 'station' | 'maniac' | 'rec'

export interface Profile {
  type: Archetype
  label: string
  confidence: 'low' | 'medium' | 'high'
  reasons: string[]
  exploits: string[]
}

const TIPS: Record<Archetype, { label: string; exploits: string[] }> = {
  unknown: { label: 'Not enough data', exploits: ['Play the baseline ranges and watch what he does.'] },
  nit: { label: 'Tight and passive-aggressive (nit)', exploits: ['Steal relentlessly: open every button hand and c-bet most flops.', 'Believe his aggression and fold bluff-catchers to his big bets.', 'Do not pay off when he raises late streets.'] },
  reg: { label: 'Solid regular', exploits: ['No big leak: play baseline ranges and win with better decisions.', 'Look for small deviations in his fold-to-c-bet and river frequencies.'] },
  lag: { label: 'Loose-aggressive', exploits: ['Defend wider and 4-bet more: many of his 3-bets are bluffs.', 'Call down lighter with medium-strength hands.', 'Let him bluff; check-call more than you raise.'] },
  station: { label: 'Calling station', exploits: ['Value bet thin and large; do not bluff.', 'Skip bluff-catching worries: he rarely has a bluff on the river.', 'Raise preflop for value, widen your value range.'] },
  maniac: { label: 'Maniac', exploits: ['Call down with showdown-value hands and let him bluff.', 'Trap with strong hands and do not fold top pair easily.', 'Avoid bluffing: he does not fold enough.'] },
  rec: { label: 'Weak-tight recreational player', exploits: ['Bluff more: he folds too often to pressure.', 'Respect raises, but steal blinds and c-bet any board.', 'Value bet normally; he calls with pairs and draws.'] },
}

export function classify(s: VillainStats): Profile {
  const n = s.hands
  const confidence = n < 30 ? 'low' : n < 100 ? 'medium' : 'high'
  if (n < 15 || s.vpip.pct === null) return { type: 'unknown', label: TIPS.unknown.label, confidence: 'low', reasons: [`Only ${n} hands: play at least 30 to start reading.`], exploits: TIPS.unknown.exploits }
  const vpip = s.vpip.pct
  const pfr = s.pfr.pct ?? 0
  const af = s.af ?? 1
  const fc = s.foldToCbet.pct
  const wtsd = s.wtsd.pct
  const reasons: string[] = [`VPIP ${vpip.toFixed(0)}% / PFR ${pfr.toFixed(0)}%${s.af !== null ? `, aggression factor ${af.toFixed(1)}` : ''}${fc !== null ? `, folds to c-bets ${fc.toFixed(0)}%` : ''}${wtsd !== null ? `, goes to showdown ${wtsd.toFixed(0)}%` : ''}.`]
  let type: Archetype
  if (vpip < 62 && pfr < 50) type = 'nit'
  else if (vpip > 88 && af >= 2.2) type = 'maniac'
  else if (vpip > 85 && af < 1.2 && pfr < 55) type = 'station'
  else if (pfr > 78 || (af >= 2 && vpip > 80)) type = 'lag'
  else if (fc !== null && fc > 58 && af < 1.5) type = 'rec'
  else if (wtsd !== null && wtsd > 38 && af < 1.3) type = 'station'
  else type = 'reg'
  reasons.push('These are heads-up thresholds: HU players play far more hands than at full ring, so compare against 70-85% VPIP, not 20%.')
  return { type, label: TIPS[type].label, confidence, reasons, exploits: TIPS[type].exploits }
}

// ---------------------------------------------------------------- sizing tells

export interface SizeBucket {
  id: 'small' | 'medium' | 'large'
  label: string
  bets: number // showdown bets seen
  strong: number // two pair or better
  pair: number
  air: number // high card
}

/** What did villain have when he bet small, medium or large? Only hands that reached showdown are visible. */
export function sizingTells(records: HandRecord[]): SizeBucket[] {
  const b: SizeBucket[] = [
    { id: 'small', label: 'Small (up to 40% of pot)', bets: 0, strong: 0, pair: 0, air: 0 },
    { id: 'medium', label: 'Medium (41-80%)', bets: 0, strong: 0, pair: 0, air: 0 },
    { id: 'large', label: 'Large (over 80%)', bets: 0, strong: 0, pair: 0, air: 0 },
  ]
  for (const r of records) {
    if (!r.showdown) continue
    const cat = categoryOf(evaluate([...r.hole[VILLAIN], ...r.board]))
    for (const a of r.actions) {
      if (a.seat !== VILLAIN || a.street === 'preflop' || !a.isBet || a.potBefore <= 0) continue
      const f = a.amount / a.potBefore
      const bucket = f <= 0.4 ? b[0]! : f <= 0.8 ? b[1]! : b[2]!
      bucket.bets++
      if (cat >= 2) bucket.strong++
      else if (cat === 1) bucket.pair++
      else bucket.air++
    }
  }
  return b
}

export function sizingReading(b: SizeBucket[]): string[] {
  const out: string[] = []
  const total = b.reduce((s, x) => s + x.bets, 0)
  if (total < 30) return [`Only ${total} of his bets reached showdown. You need 30+ per size before a tell is believable, and remember you only see hands that went to showdown.`]
  for (const x of b) {
    if (x.bets < 8) continue
    const strong = (x.strong / x.bets) * 100
    const air = (x.air / x.bets) * 100
    out.push(`${x.label}: ${x.bets} bets, ${strong.toFixed(0)}% two pair or better, ${((x.pair / x.bets) * 100).toFixed(0)}% one pair, ${air.toFixed(0)}% no pair.`)
  }
  const l = b[2]!
  const s = b[0]!
  if (l.bets >= 8 && s.bets >= 8) {
    const ls = l.strong / l.bets
    const ss = s.strong / s.bets
    if (ls > ss + 0.2) out.push('Tell: his large bets are much stronger than his small bets. Fold bluff-catchers to big bets and call small ones more.')
    else if (ls < ss - 0.2) out.push('Tell: his large bets are weaker than his small bets (polarised to bluffs). Call big bets more often with bluff-catchers.')
    else out.push('No clear size tell yet: his sizes do not separate strong from weak hands in this sample.')
  }
  return out
}
