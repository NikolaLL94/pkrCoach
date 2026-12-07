// End-of-session report for the practice tables: results, stats, preflop review (via the hand-history
// reviewer) and a few postflop checks. The checks are rules of thumb, not solver output.
import { cardsToString, cardToString } from './cards'
import { categoryOf, evaluate } from './evaluator'
import { analyseHistory, classOf } from './hhReview'
import type { Example, Finding, Strength } from './hhReview'
import type { Analysis } from './coach'
import { LEAK_INFO } from './stats'
import { seatPos, toHandText } from './table'
import type { TState } from './table'

export interface SessionHand { state: TState; hero: number; analyses?: Analysis[] }
export interface CoachSummary {
  decisions: number
  counts: Record<string, number>
  evLostBB: number
  evLostPer100: number
  accuracy: number
  worst: { hand: number; street: string; cards: string; chosen: string; best: string; loss: number; verdict: string }[]
}
export interface PosResult { pos: string; hands: number; bb: number }
export interface TableReport {
  hands: number
  resultBB: number
  bb100: number
  stats: { vpip: number; pfr: number; threeBet: number; cbet: number; wtsd: number; wsd: number }
  byPos: PosResult[]
  biggestLosses: { id: number; bb: number; cards: string; board: string; note: string }[]
  findings: Finding[]
  strengths: Strength[]
  coach: CoachSummary | null
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)
const ONE_PAIR = 1

export function buildTableReport(hands: SessionHand[]): TableReport {
  const stats = { vp: 0, pf: 0, tb: 0, tbOpp: 0, cb: 0, cbOpp: 0, sawFlop: 0, sd: 0, sdWon: 0 }
  const byPos = new Map<string, { hands: number; chips: number }>()
  const buckets: Record<string, Example[]> = {}
  const add = (id: string, e: Example) => { (buckets[id] ??= []).push(e) }
  const losses: TableReport['biggestLosses'] = []
  let net = 0
  const texts: string[] = []

  for (const { state: s, hero } of hands) {
    const me = s.players[hero]!
    const bb = s.bb
    const res = s.result
    if (!res) continue
    const chips = res.net[hero]!
    net += chips
    const pos = seatPos(s, hero)
    const pr = byPos.get(pos) ?? { hands: 0, chips: 0 }
    pr.hands++; pr.chips += chips
    byPos.set(pos, pr)
    texts.push(toHandText(s, hero))
    const mine = s.actions.filter((a) => a.seat === hero)
    const pre = mine.filter((a) => a.street === 'preflop')
    const raisesBeforeMe = (idx: number) => s.actions.slice(0, idx).filter((a) => a.street === 'preflop' && a.type === 'raise').length
    const anyRaise = s.actions.some((a) => a.street === 'preflop' && a.type === 'raise')
    const isBB = hero === s.bbSeat
    if (pre.some((a) => a.type === 'raise') || pre.some((a) => a.type === 'call' && (!isBB || anyRaise))) stats.vp++
    if (pre.some((a) => a.type === 'raise')) stats.pf++
    const firstPre = s.actions.findIndex((a) => a.seat === hero && a.street === 'preflop')
    if (firstPre >= 0 && raisesBeforeMe(firstPre) === 1) { stats.tbOpp++; if (s.actions[firstPre]!.type === 'raise') stats.tb++ }
    const lastPreRaiser = [...s.actions].reverse().find((a) => a.street === 'preflop' && a.type === 'raise')?.seat
    const flopActs = mine.filter((a) => a.street === 'flop')
    const sawFlop = s.board.length >= 3 && !me.folded || flopActs.length > 0
    if (sawFlop) stats.sawFlop++
    if (lastPreRaiser === hero && flopActs.length && flopActs[0]!.toCallBefore === 0) {
      stats.cbOpp++
      if (flopActs[0]!.type === 'raise') stats.cb++
    }
    if (res.showdown.includes(hero)) { stats.sd++; if (res.payouts[hero]! > 0) stats.sdWon++ }

    // postflop checks
    const cardsTxt = cardsToString(me.hole)
    const cls = classOf(cardsTxt)
    const base = { hand: String(s.id), time: '', stackBB: Math.round((me.startStack / bb) * 10) / 10, pos, cards: cardsTxt }
    for (const a of mine) {
      if (a.street === 'preflop') continue
      const n = a.street === 'flop' ? 3 : a.street === 'turn' ? 4 : 5
      const board = s.board.slice(0, n)
      if (board.length < n) continue
      const sc = evaluate([...me.hole, ...board])
      const cat = categoryOf(sc)
      const boardCat = categoryOf(evaluate(board))
      const potSize = Math.max(1, a.potBefore)
      const frac = a.toCallBefore / Math.max(1, potSize - a.toCallBefore)
      const onePair = cat === ONE_PAIR && boardCat < ONE_PAIR
      const weak = cat === 0 || (cat === ONE_PAIR && boardCat >= ONE_PAIR)
      if (a.type === 'call' && a.street === 'river' && a.toCallBefore > 0 && frac >= 0.6 && (onePair || weak))
        add('riverPayoff', { ...base, note: `called a ${Math.round(frac * 100)}% pot river bet with ${weak ? 'a weak hand' : 'one pair'} on ${board.map(cardToString).join(' ')}` })
      if (a.type === 'fold' && a.toCallBefore > 0 && frac <= 0.4 && (cat >= 2 || (onePair && a.street === 'flop')))
        add('overFold', { ...base, note: `folded ${cat >= 2 ? 'two pair or better' : 'a pair'} to a ${Math.round(frac * 100)}% pot bet on the ${a.street}` })
      if (a.type === 'check' && a.toCallBefore === 0 && cat >= 3 && cat > boardCat && a.street !== 'flop' && s.actions.filter((x) => x.street === a.street && x.seat !== hero && x.type === 'raise').length === 0 && res.showdown.length >= 2)
        add('slowPlay', { ...base, note: `checked a ${['', '', '', 'set', 'straight', 'flush', 'full house', 'quads', 'straight flush'][cat] || 'strong hand'} on the ${a.street}` })
    }
    void cls
    if (chips < -bb * 20) losses.push({ id: s.id, bb: Math.round((chips / bb) * 10) / 10, cards: cardsTxt, board: s.board.map(cardToString).join(' '), note: res.showdown.includes(hero) ? `lost at showdown with ${res.handNames[hero]}` : 'folded after putting chips in' })
  }

  const ex = analyseHistory(texts.join('\n\n'), 'Hero')
  const META: Record<string, Omit<Finding, 'count' | 'examples' | 'id'>> = {
    riverPayoff: { severity: 'big', title: 'Paying off big river bets with weak hands', why: 'At micro stakes a big river bet is usually value. One pair and weaker hands lose to most of what bets that size.', fix: 'Against a big river bet, call mainly with hands that beat the value range (two pair or better), and fold one pair unless the line makes no sense.', learn: { tab: 'sessions', label: 'Practise bet sizing and river decisions' } },
    overFold: { severity: 'medium', title: 'Folding to small bets with a decent hand', why: 'A small bet only needs a small share of equity to call. Folding pairs and better to a third of the pot gives up a lot of chips.', fix: 'Compute the price first. If it is under about 25%, continue with pairs and draws.', learn: { tab: 'learn', label: 'Poker math: pot odds' } },
    slowPlay: { severity: 'small', title: 'Checking strong hands on later streets', why: 'Checking a set or better on the turn or river, when no one has bet, often leaves value behind against players who call too much.', fix: 'Bet for value, usually around half to two-thirds of the pot. Keep checks for the rare cases you want to trap.', learn: { tab: 'sessions', label: 'Bet sizing session' } },
  }
  const post: Finding[] = []
  for (const id of ['riverPayoff', 'overFold', 'slowPlay']) {
    const l = buckets[id]
    if (l?.length) post.push({ id, ...META[id]!, count: l.length, examples: l.slice(0, 6) })
  }
  // ---- live coach data: verdict counts, EV lost and leak tags
  const all: { a: Analysis; hand: number; bb: number }[] = []
  for (const h of hands) for (const a of h.analyses ?? []) all.push({ a, hand: h.state.id, bb: h.state.bb })
  const counts: Record<string, number> = {}
  const tagEx: Record<string, Example[]> = {}
  let lost = 0
  for (const { a, hand } of all) {
    counts[a.verdict] = (counts[a.verdict] ?? 0) + 1
    lost += a.evLossBB ?? 0
    for (const t of a.tags) (tagEx[t] ??= []).push({ hand: String(hand), time: '', stackBB: Math.round(a.effBB), pos: a.street, cards: cardsToString(a.hole), note: a.headline })
  }
  const coachFindings: Finding[] = []
  for (const [t, l] of Object.entries(tagEx)) {
    const info = LEAK_INFO[t]
    if (!info || l.length < 2) continue
    if (findingsHave(ex.findings, t)) continue
    coachFindings.push({ id: 'coach-' + t, severity: l.length >= 5 ? 'big' : l.length >= 3 ? 'medium' : 'small', title: info.title, why: 'The live coach flagged this decision pattern in your session.', fix: info.fix, learn: { tab: 'learn', label: 'Study the fix' }, count: l.length, examples: l.slice(0, 6) })
  }
  const coach: CoachSummary | null = all.length
    ? {
        decisions: all.length, counts, evLostBB: Math.round(lost * 10) / 10,
        evLostPer100: hands.length ? Math.round((lost / hands.length) * 100 * 10) / 10 : 0,
        accuracy: Math.round(((all.length - all.filter((x) => ['inaccuracy', 'mistake', 'blunder'].includes(x.a.verdict)).length) / all.length) * 100),
        worst: all.filter((x) => (x.a.evLossBB ?? 0) > 0.05 || x.a.verdict === 'mistake' || x.a.verdict === 'blunder')
          .sort((p, q) => (q.a.evLossBB ?? 0) - (p.a.evLossBB ?? 0)).slice(0, 5)
          .map((x) => ({ hand: x.hand, street: x.a.street, cards: cardsToString(x.a.hole), chosen: x.a.options.find((o) => o.key === x.a.chosenKey)?.label ?? x.a.chosenKey, best: x.a.options.find((o) => o.key === x.a.recommendedKey)?.label ?? x.a.recommendedKey, loss: Math.round((x.a.evLossBB ?? 0) * 100) / 100, verdict: x.a.verdict })),
      }
    : null
  const order = { big: 0, medium: 1, small: 2 } as const
  const findings = [...ex.findings.filter((f) => f.id !== 'away'), ...post, ...coachFindings].sort((a, b) => order[a.severity] - order[b.severity] || b.count - a.count)
  const n = hands.length
  return {
    hands: n,
    resultBB: Math.round((net / (hands[0]?.state.bb || 100)) * 10) / 10,
    bb100: n ? Math.round(((net / (hands[0]?.state.bb || 100)) / n) * 100 * 10) / 10 : 0,
    stats: { vpip: pct(stats.vp, n), pfr: pct(stats.pf, n), threeBet: pct(stats.tb, stats.tbOpp), cbet: pct(stats.cb, stats.cbOpp), wtsd: pct(stats.sd, stats.sawFlop), wsd: pct(stats.sdWon, stats.sd) },
    byPos: [...byPos.entries()].map(([pos, v]) => ({ pos, hands: v.hands, bb: Math.round((v.chips / (hands[0]?.state.bb || 100)) * 10) / 10 })),
    biggestLosses: losses.sort((a, b) => a.bb - b.bb).slice(0, 5),
    findings,
    strengths: ex.strengths,
    coach,
  }
}

// Avoid listing a leak twice when the hand-history review already reports a similar one.
const SIMILAR: Record<string, string[]> = { 'loose-call': ['weakCallThreeBet', 'limp'], 'oversized-open': ['bigOpen'], 'overfold-preflop': ['foldedPremium'] }
function findingsHave(fs: Finding[], tag: string): boolean { return (SIMILAR[tag] ?? []).some((id) => fs.some((f) => f.id === id)) }
