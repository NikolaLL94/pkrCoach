import type { HandRecord } from './record'
import { HERO } from './record'

export interface Pct {
  n: number
  d: number
  pct: number | null
}

export interface LeakRow {
  tag: string
  count: number
  evLossBB: number
}

export interface Stats {
  hands: number
  netBB: number
  bb100: number
  evBB100: number // all-in-equity adjusted
  showdownBB: number
  nonShowdownBB: number
  vpip: Pct
  pfr: Pct
  threeBet: Pct
  foldTo3Bet: Pct
  cbet: Pct
  foldToCbet: Pct
  foldToTurnBet: Pct
  foldToRiverBet: Pct
  riverCallWin: Pct // river calls that won at showdown (bluff-catching success)
  wtsd: Pct
  wsd: Pct
  af: number | null
  btn: { hands: number; bb100: number }
  bbPos: { hands: number; bb100: number }
  evLossTotalBB: number
  evLossPer100: number
  verdicts: Record<string, number>
  leaks: LeakRow[]
}

const pct = (n: number, d: number): Pct => ({ n, d, pct: d > 0 ? (n / d) * 100 : null })

export const LEAK_INFO: Record<string, { title: string; fix: string }> = {
  overfold: { title: 'Overfolding postflop', fix: 'You fold hands that had the equity to continue. Compare your equity with the pot odds before folding, and defend more often against small bets.' },
  'bad-call': { title: 'Calling without the equity', fix: 'You call bets without enough equity. Count the price: a pot-size bet needs 33%, half-pot 25%. Fold more marginal bluff-catchers, especially on the river.' },
  'passive-vs-bet': { title: 'Too passive facing bets', fix: 'Raising had a higher estimated EV than calling. Raise your strong hands and good draws for value and fold equity.' },
  'missed-value': { title: 'Missing value bets', fix: 'You check strong hands. Bet for value on every street when worse hands can call.' },
  'missed-bet': { title: 'Missing profitable bets', fix: 'Betting beat checking more often than you do it. Take initiative, especially in position.' },
  'unprofitable-bluff': { title: 'Bluffs that don\'t get through', fix: 'Pick better bluffs: hands with blockers or backdoor equity, and avoid bluffing into ranges that rarely fold.' },
  'thin-bet': { title: 'Betting too thin', fix: 'You bet medium hands that only get called by better. Check back to control the pot size.' },
  'bet-sizing': { title: 'Bet sizing', fix: 'A different size had a higher estimated EV. Size up with strong hands on wet boards, down with weaker/thin value hands.' },
  'overfold-preflop': { title: 'Folding too much preflop', fix: 'You fold hands that should defend. Heads-up, the BB defends a wide range against small opens.' },
  'overfold-btn': { title: 'Folding the button', fix: 'Heads-up the button should almost never fold. Open (or at worst limp) nearly every hand.' },
  'loose-call': { title: 'Calling preflop too loose', fix: 'You call with hands far below the defending range. Fold the bottom of your range, particularly against 3-bets and larger opens.' },
  'loose-aggression': { title: 'Loose preflop aggression', fix: 'Your 3-bets/4-bets include weak hands with little reason to be there. Keep bluff raises to hands with blockers or good playability.' },
  'passive-preflop': { title: 'Passive with strong hands preflop', fix: 'Raise your strong hands for value rather than checking or calling.' },
  'limp-strong': { title: 'Limping strong hands', fix: 'Raise your strong hands rather than limping to build the pot.' },
  'oversized-open': { title: 'Oversized opens', fix: 'Heads-up, 2-3bb opens are standard; bigger sizes risk more for little gain.' },
  'limp-short-stack': { title: 'Limping at short stacks', fix: 'Below ~10bb most hands should shove or fold.' },
  'push-fold-overfold': { title: 'Folding in push/fold spots', fix: 'You fold hands that are profitable shoves or calls at short stacks. Review the push/fold charts for your depth.' },
  'push-fold-bad-call': { title: 'Bad calls vs shoves', fix: 'You call all-ins with hands that lack the equity vs the shoving range.' },
  'push-fold-bad-shove': { title: 'Bad shoves', fix: 'You shove hands that lose EV against the calling range at that depth.' },
}

export function leakTitle(tag: string): string {
  return LEAK_INFO[tag]?.title ?? tag
}

export function computeStats(records: HandRecord[]): Stats {
  const s: Stats = {
    hands: records.length,
    netBB: 0,
    bb100: 0,
    evBB100: 0,
    showdownBB: 0,
    nonShowdownBB: 0,
    vpip: pct(0, 0),
    pfr: pct(0, 0),
    threeBet: pct(0, 0),
    foldTo3Bet: pct(0, 0),
    cbet: pct(0, 0),
    foldToCbet: pct(0, 0),
    foldToTurnBet: pct(0, 0),
    foldToRiverBet: pct(0, 0),
    riverCallWin: pct(0, 0),
    wtsd: pct(0, 0),
    wsd: pct(0, 0),
    af: null,
    btn: { hands: 0, bb100: 0 },
    bbPos: { hands: 0, bb100: 0 },
    evLossTotalBB: 0,
    evLossPer100: 0,
    verdicts: {},
    leaks: [],
  }
  let evNet = 0
  let vpipN = 0, pfrN = 0
  let tbN = 0, tbD = 0, f3N = 0, f3D = 0
  let cbN = 0, cbD = 0, fcN = 0, fcD = 0
  let ftN = 0, ftD = 0, frN = 0, frD = 0, rcN = 0, rcD = 0
  let sawFlop = 0, wtsdN = 0, wsdN = 0
  let aggr = 0, calls = 0
  let btnNet = 0, bbNet = 0
  const leaks = new Map<string, LeakRow>()

  for (const r of records) {
    s.netBB += r.heroNetBB
    evNet += r.heroAllInEVBB ?? r.heroNetBB
    if (r.showdown) s.showdownBB += r.heroNetBB
    else s.nonShowdownBB += r.heroNetBB
    if (r.button === HERO) {
      s.btn.hands++
      btnNet += r.heroNetBB
    } else {
      s.bbPos.hands++
      bbNet += r.heroNetBB
    }

    const pre = r.actions.filter((a) => a.street === 'preflop')
    const heroPre = pre.filter((a) => a.seat === HERO)
    if (heroPre.some((a) => a.type === 'raise' || (a.type === 'call' && a.amount > 0))) vpipN++
    if (heroPre.some((a) => a.type === 'raise')) pfrN++

    let raises = 0
    let heroRaised = false
    let lastRaiser: number | null = null
    for (const a of pre) {
      if (a.seat === HERO) {
        if (raises === 1 && a.type !== 'check') {
          tbD++
          if (a.type === 'raise') tbN++
        }
        if (raises === 2 && heroRaised) {
          f3D++
          if (a.type === 'fold') f3N++
        }
        if (a.type === 'raise') heroRaised = true
      }
      if (a.type === 'raise') {
        raises++
        lastRaiser = a.seat
      }
    }

    const flopActs = r.actions.filter((a) => a.street === 'flop')
    const heroFolded = r.actions.some((a) => a.seat === HERO && a.type === 'fold' && a.street === 'preflop')
    const sawFlopHand = r.board.length >= 3 && !heroFolded
    if (sawFlopHand) {
      sawFlop++
      if (r.showdown) {
        wtsdN++
        if (r.heroNet > 0) wsdN++
      }
    }
    if (lastRaiser === HERO) {
      const first = flopActs.find((a) => a.seat === HERO)
      if (first && first.toCallBefore === 0) {
        cbD++
        if (first.type === 'raise') cbN++
      }
    } else if (lastRaiser !== null) {
      const vBet = flopActs.findIndex((a) => a.seat !== HERO && a.type === 'raise' && a.isBet)
      if (vBet >= 0) {
        const resp = flopActs.slice(vBet + 1).find((a) => a.seat === HERO)
        if (resp) {
          fcD++
          if (resp.type === 'fold') fcN++
        }
      }
    }

    // response to the first villain bet on the turn and on the river
    for (const street of ['turn', 'river'] as const) {
      const acts = r.actions.filter((a) => a.street === street)
      const vBet = acts.findIndex((a) => a.seat !== HERO && a.type === 'raise' && a.isBet)
      if (vBet < 0) continue
      const resp = acts.slice(vBet + 1).find((a) => a.seat === HERO)
      if (!resp) continue
      if (street === 'turn') {
        ftD++
        if (resp.type === 'fold') ftN++
      } else {
        frD++
        if (resp.type === 'fold') frN++
      }
    }
    if (r.actions.some((a) => a.seat === HERO && a.street === 'river' && a.type === 'call' && a.amount > 0)) {
      rcD++
      if (r.heroNet > 0) rcN++
    }

    for (const a of r.actions) {
      if (a.seat !== HERO || a.street === 'preflop') continue
      if (a.type === 'raise') aggr++
      else if (a.type === 'call') calls++
    }

    for (const an of r.analyses) {
      s.verdicts[an.verdict] = (s.verdicts[an.verdict] ?? 0) + 1
      if (['inaccuracy', 'mistake', 'blunder'].includes(an.verdict)) {
        for (const t of an.tags) {
          const row = leaks.get(t) ?? { tag: t, count: 0, evLossBB: 0 }
          row.count++
          row.evLossBB += an.evLossBB ?? 0
          leaks.set(t, row)
        }
      }
    }
    s.evLossTotalBB += r.evLossBB
  }

  const n = Math.max(1, records.length)
  s.bb100 = (s.netBB / n) * 100
  s.evBB100 = (evNet / n) * 100
  s.btn.bb100 = s.btn.hands ? (btnNet / s.btn.hands) * 100 : 0
  s.bbPos.bb100 = s.bbPos.hands ? (bbNet / s.bbPos.hands) * 100 : 0
  s.vpip = pct(vpipN, records.length)
  s.pfr = pct(pfrN, records.length)
  s.threeBet = pct(tbN, tbD)
  s.foldTo3Bet = pct(f3N, f3D)
  s.cbet = pct(cbN, cbD)
  s.foldToCbet = pct(fcN, fcD)
  s.foldToTurnBet = pct(ftN, ftD)
  s.foldToRiverBet = pct(frN, frD)
  s.riverCallWin = pct(rcN, rcD)
  s.wtsd = pct(wtsdN, sawFlop)
  s.wsd = pct(wsdN, wtsdN)
  s.af = calls > 0 ? aggr / calls : aggr > 0 ? Infinity : null
  s.evLossPer100 = (s.evLossTotalBB / n) * 100
  s.leaks = [...leaks.values()].sort((a, b) => b.evLossBB - a.evLossBB || b.count - a.count)
  return s
}

export const DEPTH_BUCKETS: { id: string; label: string; min: number; max: number }[] = [
  { id: 'all', label: 'Any depth', min: 0, max: Infinity },
  { id: 'short', label: 'Short (up to 20bb)', min: 0, max: 20 },
  { id: 'mid', label: 'Medium (21-50bb)', min: 20.0001, max: 50 },
  { id: 'std', label: 'Standard (51-120bb)', min: 50.0001, max: 120 },
  { id: 'deep', label: 'Deep (over 120bb)', min: 120.0001, max: Infinity },
]

export function depthOf(r: HandRecord): number {
  return Math.min(r.startStacks[0], r.startStacks[1]) / r.bb
}

export function filterByDepth(records: HandRecord[], bucketId: string): HandRecord[] {
  const b = DEPTH_BUCKETS.find((x) => x.id === bucketId)
  if (!b || b.id === 'all') return records
  return records.filter((r) => {
    const d = depthOf(r)
    return d >= b.min && d <= b.max
  })
}
