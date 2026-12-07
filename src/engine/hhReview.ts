// Hand-history review: parses a pasted/uploaded hand history (CoinPoker-style text) and turns the
// hero's preflop decisions into plain-language coaching findings. Runs entirely in the browser.
// The checks are rule-of-thumb flags (position ranges, short-stack shoves, pot odds), not solver output.
import { HAND_EQUITY } from './rankings'
import { rangeStartPct } from './ranges'
import { RFI, pushPctFor } from './sixmax'
import type { Pos } from './sixmax'

export type Label = 'UTG' | 'MP' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB'
export interface HandInfo {
  id: string
  time: string
  tourney: string
  bb: number
  stackBB: number
  pos: Label | null
  cards: string | null
  cls: string | null
  facing: 'unopened' | 'limped' | 'raised' | 'reraised' | 'none'
  first: 'fold' | 'check' | 'call' | 'raise' | 'allin' | 'none'
  needed: number | null // equity needed to call
  calledAfterRaising: boolean
  voluntary: boolean
  raised: boolean
  limped: boolean
}
export interface HandFlag { hand: string; id: string; good: boolean; severity?: 'big' | 'medium' | 'small'; title: string; note: string }
export interface Example { hand: string; time: string; stackBB: number; pos: string; cards: string; note: string }
export interface Finding {
  id: string
  severity: 'big' | 'medium' | 'small'
  title: string
  why: string
  fix: string
  learn: { tab: string; label: string }
  count: number
  examples: Example[]
}
export interface Strength { title: string; count: number; examples: Example[] }
export interface TourStat { name: string; hands: number; vpip: number; pfr: number; limps: number; start: string; end: string; startBB: number; endBB: number }
export interface Review {
  hero: string | null
  hands: number
  heroHands: number
  awayHands: number
  activeHands: number
  vpip: number
  pfr: number
  limps: number
  tourneys: TourStat[]
  findings: Finding[]
  strengths: Strength[]
  warnings: string[]
  /** Every rule-of-thumb flag, by hand id, so a hand can be graded and replayed. */
  flags: HandFlag[]
}

const num = (s: string): number => parseFloat(s.replace(/,/g, '')) || 0
const RK = '23456789TJQKA'

export function classOf(cards: string): string | null {
  const m = cards.trim().split(/\s+/)
  if (m.length !== 2) return null
  const a = m[0]!, b = m[1]!
  let r1 = a[0]!, r2 = b[0]!
  if (RK.indexOf(r1) < 0 || RK.indexOf(r2) < 0) return null
  if (RK.indexOf(r1) < RK.indexOf(r2)) [r1, r2] = [r2, r1]
  return r1 === r2 ? r1 + r2 : r1 + r2 + (a[1] === b[1] ? 's' : 'o')
}

const LABELS: Record<number, Label[]> = {
  7: ['UTG', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  5: ['UTG', 'CO', 'BTN', 'SB', 'BB'],
  4: ['CO', 'BTN', 'SB', 'BB'],
  3: ['BTN', 'SB', 'BB'],
}
const RFI_OF = (l: Label): number => (l === 'MP' ? 18 : RFI[l as Pos] ?? 0)
const PUSH_POS = (l: Label): Pos => (l === 'MP' ? 'HJ' : (l as Pos))

/** Split a text file into hand blocks. */
export function splitHands(text: string): string[] {
  return text.split(/\r?\n(?=\S+ Hand #\d+:)/).map((b) => b.trim()).filter((b) => /Hand #\d+:/.test(b.split('\n')[0] ?? ''))
}

export function parseHand(block: string, heroName?: string): { info: HandInfo; hero: string } | null {
  const L = block.split(/\r?\n/)
  const head = /Hand #(\d+): .*?\(([\d.,]+)\/([\d.,]+)(?:\/([\d.,]+))?\)\s*(.*)$/.exec(L[0] ?? '')
  if (!head) return null
  const tour = /Tournament '([^']*)' '(\d+)'/.exec(L[1] ?? '')
  const bb = num(head[3]!)
  const seats = new Map<string, { seat: number; stack: number }>()
  let hero = heroName ?? null
  let cards: string | null = null
  let holeAt = -1
  for (let i = 0; i < L.length; i++) {
    const l = L[i]!
    const s = /^Seat (\d+): (\S+) \(([\d.,]+) in chips\)/.exec(l)
    if (s && holeAt < 0 && !seats.has(s[2]!)) seats.set(s[2]!, { seat: +s[1]!, stack: num(s[3]!) })
    if (l.startsWith('*** HOLE CARDS')) holeAt = i
    const d = /^Dealt to (\S+) \[(.+?)\]/.exec(l)
    if (d) { if (!hero) hero = d[1]!; if (d[1] === hero) cards = d[2]! }
  }
  if (!hero || holeAt < 0 || !seats.has(hero)) return null
  // blinds and ante
  const committed = new Map<string, number>()
  let pot = 0
  let bbName: string | null = null
  for (let i = 0; i < holeAt; i++) {
    const a = /^(\S+): posts (ante|small blind|big blind) ([\d.,]+)/.exec(L[i]!)
    if (!a) continue
    const amt = num(a[3]!)
    pot += amt
    if (a[2] !== 'ante') committed.set(a[1]!, (committed.get(a[1]!) ?? 0) + amt)
    if (a[2] === 'big blind') bbName = a[1]!
  }
  // positions
  const order = [...seats.entries()].sort((x, y) => x[1].seat - y[1].seat).map((e) => e[0])
  let pos: Label | null = null
  const labels = LABELS[order.length]
  if (bbName && labels) {
    const bi = order.indexOf(bbName)
    const rotated = [...order.slice(bi + 1), ...order.slice(0, bi + 1)]
    pos = labels[rotated.indexOf(hero)] ?? null
  }
  let currentBet = [...committed.values()].reduce((m, v) => Math.max(m, v), 0)
  let raises = 0
  let limpers = 0
  let first: HandInfo['first'] = 'none'
  let facing: HandInfo['facing'] = 'none'
  let needed: number | null = null
  let heroRaised = false
  let calledAfterRaising = false
  let voluntary = false
  let heroLimped = false
  const stack = seats.get(hero)!.stack
  for (let i = holeAt + 1; i < L.length; i++) {
    const l = L[i]!
    if (l.startsWith('*** FLOP') || l.startsWith('*** SHOWDOWN') || l.startsWith('*** SUMMARY')) break
    const m = /^(\S+): (folds|checks|calls|raises|ALLIN|bets)\s*([\d.,]*)(?: to ([\d.,]+))?/.exec(l)
    if (!m) continue
    const who = m[1]!, act = m[2]!
    const mine = who === hero
    const had = committed.get(who) ?? 0
    if (mine && first === 'none') {
      facing = raises === 0 ? (limpers === 0 ? 'unopened' : 'limped') : raises === 1 ? 'raised' : 'reraised'
      const toCall = Math.max(0, currentBet - had)
      if (toCall > 0) needed = toCall / (pot + Math.min(toCall, stack - had))
    }
    let kind: 'fold' | 'check' | 'call' | 'raise' | 'allin' = 'fold'
    let total = had
    if (act === 'folds') kind = 'fold'
    else if (act === 'checks') kind = 'check'
    else if (act === 'calls') { kind = 'call'; total = had + num(m[3]!) }
    else if (act === 'raises' || act === 'bets') { kind = 'raise'; total = num(m[4] ?? m[3]!) }
    else { total = had + num(m[3]!); kind = total > currentBet ? 'allin' : 'call' }
    if (kind === 'call' || kind === 'raise' || kind === 'allin') { pot += total - had; committed.set(who, total) }
    const isRaise = (kind === 'raise' || kind === 'allin') && total > currentBet
    if (kind === 'call' && raises === 0 && total <= currentBet && who !== bbName && currentBet <= bb) limpers++
    if (mine) {
      if (first === 'none') first = kind
      if (kind === 'call' || kind === 'raise' || kind === 'allin') voluntary = true
      if (kind === 'call' && raises === 0 && pos !== 'BB' && pos !== 'SB') heroLimped = true
      if (kind === 'call' && heroRaised && raises >= 2) calledAfterRaising = true
      if (isRaise) heroRaised = true
    }
    if (isRaise) { raises++; currentBet = total }
  }
  const cls = cards ? classOf(cards) : null
  return {
    hero,
    info: {
      id: head[1]!, time: head[5] ?? '', tourney: tour ? `${tour[1]!} (#${tour[2]!})` : 'Cash game', bb,
      stackBB: bb ? stack / bb : 0, pos, cards, cls, facing, first, needed, calledAfterRaising,
      voluntary, raised: heroRaised, limped: heroLimped,
    },
  }
}

const pctOf = (cls: string | null): number => (cls ? rangeStartPct(cls) : 100)
const fmtPos = (p: Label | null) => p ?? '?'

export function analyseHistory(text: string, heroName?: string): Review {
  const blocks = splitHands(text)
  const hands: HandInfo[] = []
  let hero: string | null = heroName ?? null
  const warnings: string[] = []
  for (const b of blocks) {
    const r = parseHand(b, hero ?? undefined)
    if (r) { hero = r.hero; hands.push(r.info) }
  }
  if (!blocks.length) warnings.push('No hands found. Paste a CoinPoker-style hand history (lines starting with "CoinPoker Hand #").')
  else if (!hands.length) warnings.push('Hands were found, but none with your hole cards.')

  // away detection: runs of hands with no voluntary action
  const away = new Set<number>()
  let runStart = 0
  const flushRun = (end: number) => { if (end - runStart >= 15) for (let k = runStart; k < end; k++) away.add(k) }
  hands.forEach((h, i) => {
    if (i > 0 && h.tourney !== hands[i - 1]!.tourney) { flushRun(i); runStart = i }
    if (h.voluntary) { flushRun(i); runStart = i + 1 }
  })
  flushRun(hands.length)
  // runs must be within one tournament
  const awayByTour = new Map<string, number[]>()
  for (const i of away) awayByTour.set(hands[i]!.tourney, [...(awayByTour.get(hands[i]!.tourney) ?? []), i])

  const ex = (h: HandInfo, note: string): Example => ({ hand: h.id, time: h.time, stackBB: Math.round(h.stackBB * 10) / 10, pos: fmtPos(h.pos), cards: h.cards ?? '', note })
  const buckets: Record<string, Example[]> = {}
  const rawFlags: { hand: string; id: string; good: boolean; note: string }[] = []
  const add = (id: string, e: Example) => { (buckets[id] ??= []).push(e); rawFlags.push({ hand: e.hand, id, good: false, note: e.note }) }
  const good: Record<string, Example[]> = {}
  const addGood = (id: string, e: Example) => { (good[id] ??= []).push(e); rawFlags.push({ hand: e.hand, id, good: true, note: e.note }) }

  hands.forEach((h, i) => {
    if (away.has(i) || !h.cls || !h.pos) return
    const p = pctOf(h.cls)
    const open = h.facing === 'unopened' || h.facing === 'limped'
    const notBlind = h.pos !== 'BB' && h.pos !== 'SB'
    const eq = HAND_EQUITY[h.cls] ?? 0
    if (open && notBlind && h.first === 'call') add('openLimp', ex(h, `limped ${h.cls}; a raise or a fold is better`))
    if (open && h.pos !== 'BB' && h.first === 'fold' && h.stackBB <= 12) {
      const lim = pushPctFor(PUSH_POS(h.pos), Math.max(3, h.stackBB))
      if (p <= lim * 0.85) add('missedShove', ex(h, `${h.cls} is inside a ${Math.round(lim)}% shove range at this depth`))
    }
    if (open && notBlind && h.first === 'fold' && h.stackBB > 15) {
      const rfi = RFI_OF(h.pos)
      if (p <= rfi * 0.6) add('missedOpen', ex(h, `${h.cls} is well inside a ${rfi}% open from ${h.pos}`))
    }
    if (h.facing === 'unopened' && h.first === 'raise' && h.stackBB > 15 && notBlind) {
      const rfi = RFI_OF(h.pos)
      if (p > rfi * 1.3) add('looseOpen', ex(h, `${h.cls} is outside a ${rfi}% range from ${h.pos}`))
    }
    if (h.facing === 'raised' && h.first === 'fold' && h.needed !== null && eq >= h.needed + 0.32)
      add('priceFold', ex(h, `folded ${h.cls} needing only ${(h.needed * 100).toFixed(0)}% equity to call`))
    if ((h.facing === 'raised' || h.facing === 'reraised') && h.first === 'fold' && h.stackBB >= 15 && p <= 5.5)
      add('foldedPremium', ex(h, `folded ${h.cls}, a top-5% hand, facing a raise`))
    if (h.calledAfterRaising && p > 14) add('weakCallThreeBet', ex(h, `called a re-raise with ${h.cls} after opening`))
    // strengths
    if (h.facing === 'limped' && h.first === 'raise' && p <= 15) addGood('iso', ex(h, `raised ${h.cls} over a limper`))
    if (open && h.stackBB <= 12 && (h.first === 'allin' || h.first === 'raise') && h.pos !== 'BB') {
      const lim = pushPctFor(PUSH_POS(h.pos), Math.max(3, h.stackBB))
      if (p <= lim) addGood('shove', ex(h, `shoved ${h.cls} in range`))
    }
    if ((h.facing === 'raised') && (h.first === 'raise' || h.first === 'allin') && p <= 6) addGood('premium', ex(h, `re-raised ${h.cls}`))
    if (open && h.pos === 'BB' && (h.first === 'raise') && p <= 15) addGood('iso', ex(h, `raised ${h.cls} in the big blind`))
  })

  for (const [tour, idxs] of awayByTour) {
    const strong = idxs.map((i) => hands[i]!).filter((h) => h.cls && (h.cls.length === 2 || pctOf(h.cls) <= 20)).sort((a, b) => pctOf(a.cls) - pctOf(b.cls))
    for (const h of strong.slice(0, 5)) add('away', ex(h, `folded ${h.cls} (${tour})`))
    buckets['awayCount'] = [...(buckets['awayCount'] ?? []), ...idxs.map((i) => ex(hands[i]!, ''))]
  }

  const META: Record<string, Omit<Finding, 'count' | 'examples' | 'id'>> = {
    away: { severity: 'big', title: 'No voluntary action for a long stretch (away or auto-fold?)', why: 'The file shows 15 or more hands in a row where you never raised, called or shoved, including strong hands. In a tournament the blinds and antes then take your whole stack.', fix: 'If you were away, make sure you are seated and active, since a sit-out folds every hand. If you were present, play your short-stack shove range: under about 10bb with nobody ahead of you, shove any pair, any ace and most broadways.', learn: { tab: 'ranges', label: 'Practise tournament shoves' } },
    missedShove: { severity: 'big', title: 'Folding hands that should be shoved', why: 'At short stacks the ante and blinds cost more each orbit than a shove risks. Folding a hand that is inside the shove range gives up the best spot you will get.', fix: 'Learn the shove range for each seat and stack size. Shove it when nobody has entered the pot.', learn: { tab: 'ranges', label: 'Tournament: push or fold' } },
    priceFold: { severity: 'big', title: 'Folding with a great price', why: 'When the call is small compared with the pot, you only need a small share of the equity. Most hands have far more than that against a raiser.', fix: 'Count the price first: call ÷ (pot + call). If it is under about 20%, nearly every non-trash hand should continue, usually by calling.', learn: { tab: 'learn', label: 'Poker math: pot odds' } },
    foldedPremium: { severity: 'big', title: 'Folding a premium hand to a raise', why: 'Pairs from JJ up and AK/AQ are among your best hands. Folding them to a normal open gives up the biggest edges you get.', fix: 'Re-raise (3-bet) for value, or at least call in position. Save folds for extreme situations like a very tight re-raise.', learn: { tab: 'ranges', label: 'Cash 6-max: 3-betting' } },
    openLimp: { severity: 'medium', title: 'Open-limping', why: 'A limp gives the big blind a cheap flop and gives up the initiative. You also get raised and have to fold or call out of position.', fix: 'Pick a side: raise with hands in your range for that seat, fold the rest. Only the small blind completing is fine.', learn: { tab: 'ranges', label: 'Opening ranges by seat' } },
    looseOpen: { severity: 'medium', title: 'Opening too loose from early seats', why: 'From early seats many players act behind you, so weak offsuit hands get dominated when someone re-raises or calls.', fix: 'Open only the range for the seat, and widen as you get closer to the button.', learn: { tab: 'ranges', label: 'Cash 6-max: first to act' } },
    weakCallThreeBet: { severity: 'medium', title: 'Calling a re-raise with a weak hand', why: 'After you open and get re-raised, you often play a big pot out of position with a hand that is dominated by the re-raiser.', fix: 'Continue only with the top of your range: re-raise or call with the strong hands, fold the rest.', learn: { tab: 'ranges', label: 'Facing a 3-bet' } },
    missedOpen: { severity: 'small', title: 'Skipping easy opens', why: 'Late-position opens are where the profit is. Folding hands that are well inside the range gives up small edges.', fix: 'Raise your full range from the cutoff and button, especially when the blinds fold often.', learn: { tab: 'ranges', label: 'Opening ranges by seat' } },
  }
  const order = ['away', 'missedShove', 'priceFold', 'foldedPremium', 'openLimp', 'looseOpen', 'weakCallThreeBet', 'missedOpen']
  const findings: Finding[] = []
  for (const id of order) {
    const list = buckets[id]
    if (!list?.length) continue
    const meta = META[id]!
    const count = id === 'away' ? (buckets['awayCount']?.length ?? list.length) : list.length
    findings.push({ id, ...meta, count, examples: list.slice(0, 6) })
  }
  const GOOD: Record<string, string> = {
    iso: 'Raising strong hands over limpers and in the big blind',
    shove: 'Short-stack shoves that were inside the range',
    premium: 'Re-raising strong hands when raised',
  }
  const strengths: Strength[] = Object.entries(good).map(([id, list]) => ({ title: GOOD[id] ?? id, count: list.length, examples: list.slice(0, 4) }))

  const flags: HandFlag[] = rawFlags.map((f) => ({ ...f, severity: f.good ? undefined : META[f.id]?.severity, title: f.good ? (GOOD[f.id] ?? f.id) : (META[f.id]?.title ?? f.id) }))

  // stats
  const byTour = new Map<string, HandInfo[]>()
  for (const h of hands) byTour.set(h.tourney, [...(byTour.get(h.tourney) ?? []), h])
  const tourneys: TourStat[] = [...byTour.entries()].map(([name, hs]) => ({
    name, hands: hs.length, vpip: hs.filter((h) => h.voluntary).length, pfr: hs.filter((h) => h.raised).length, limps: hs.filter((h) => h.limped).length,
    start: hs[0]!.time, end: hs[hs.length - 1]!.time, startBB: Math.round(hs[0]!.stackBB), endBB: Math.round(hs[hs.length - 1]!.stackBB),
  }))
  const heroHands = hands.length
  const active = hands.filter((_, i) => !away.has(i))
  return {
    hero, hands: blocks.length, heroHands, awayHands: away.size, activeHands: active.length,
    vpip: active.filter((h) => h.voluntary).length, pfr: active.filter((h) => h.raised).length, limps: active.filter((h) => h.limped).length,
    tourneys, findings, strengths, warnings, flags,
  }
}

/** Position labels for every player, given the seat order (clockwise) and who posted the big blind. */
export function positionsOf(seatOrder: string[], bbName: string | null): Record<string, Label> {
  const labels = LABELS[seatOrder.length]
  const out: Record<string, Label> = {}
  if (!bbName || !labels) return out
  const bi = seatOrder.indexOf(bbName)
  if (bi < 0) return out
  const rotated = [...seatOrder.slice(bi + 1), ...seatOrder.slice(0, bi + 1)]
  rotated.forEach((n, i) => { const l = labels[i]; if (l) out[n] = l })
  return out
}
