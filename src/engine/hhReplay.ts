// Turns a CoinPoker-style hand history into step-by-step replays (every street, with stacks, bets and the
// pot after each action) and grades each of your hands. The grade combines the preflop rule-of-thumb
// flags from hhReview with a few postflop checks, so it is a guide, not solver output.
import { parseCard } from './cards'
import { categoryOf, evaluate } from './evaluator'
import { analyseHistory, positionsOf, splitHands } from './hhReview'
import type { HandFlag, Label, Review } from './hhReview'

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown'
export type Grade = 'wrong' | 'medium' | 'ok' | 'good'
export interface ReplayStep {
  street: Street
  actor: string | null
  isHero: boolean
  kind: 'ante' | 'blind' | 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin' | 'return' | 'board' | 'show' | 'muck' | 'win'
  text: string
  pot: number
  board: string[]
  stacks: Record<string, number>
  bets: Record<string, number>
  folded: string[]
  shown: Record<string, string[]>
  /** Coaching notes attached to this step (only on your decisions). */
  notes: { good: boolean; text: string }[]
}
export interface ReplaySeat { name: string; seat: number; pos: Label | null; stack: number; isHero: boolean }
export interface ReplayHand {
  id: string
  time: string
  tourney: string
  bb: number
  hero: string
  seats: ReplaySeat[]
  heroCards: string[]
  steps: ReplayStep[]
  board: string[]
  resultChips: number
  resultBB: number
  stackBB: number
  pos: Label | null
  grade: Grade
  flags: HandFlag[]
  sawFlop: boolean
  showdown: boolean
}

const num = (s: string): number => parseFloat(s.replace(/,/g, '')) || 0
const cardsIn = (s: string): string[] => (s.match(/[2-9TJQKA][shdc]/g) ?? [])
const bbText = (chips: number, bb: number): string => { const v = chips / (bb || 1); const r = Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1); return `${r}bb` }
const rank = (g: Grade): number => ({ wrong: 0, medium: 1, ok: 2, good: 3 })[g]

export function parseReplay(block: string, hero: string): ReplayHand | null {
  const L = block.split(/\r?\n/)
  const head = /Hand #(\d+): .*?\(([\d.,]+)\/([\d.,]+)(?:\/([\d.,]+))?\)\s*(.*)$/.exec(L[0] ?? '')
  if (!head) return null
  const bb = num(head[3]!)
  const tour = /Tournament '([^']*)' '(\d+)'/.exec(L[1] ?? '')
  const seatRows: { name: string; seat: number; stack: number }[] = []
  let holeAt = -1
  let heroCards: string[] = []
  for (let i = 0; i < L.length; i++) {
    const l = L[i]!
    if (holeAt < 0) {
      const s = /^Seat (\d+): (\S+) \(([\d.,]+) in chips\)/.exec(l)
      if (s && !seatRows.some((r) => r.name === s[2])) seatRows.push({ seat: +s[1]!, name: s[2]!, stack: num(s[3]!) })
    }
    if (l.startsWith('*** HOLE CARDS')) holeAt = i
    const d = /^Dealt to (\S+) \[(.+?)\]/.exec(l)
    if (d && d[1] === hero) heroCards = cardsIn(d[2]!)
  }
  if (holeAt < 0 || heroCards.length !== 2 || !seatRows.some((r) => r.name === hero)) return null
  seatRows.sort((a, b) => a.seat - b.seat)

  const stacks: Record<string, number> = Object.fromEntries(seatRows.map((r) => [r.name, r.stack]))
  const start = { ...stacks }
  let bets: Record<string, number> = {}
  let pot = 0
  let board: string[] = []
  let street: Street = 'preflop'
  let bbName: string | null = null
  const folded = new Set<string>()
  const shown: Record<string, string[]> = {}
  const steps: ReplayStep[] = []
  const flagsFor = (): ReplayStep['notes'] => []
  const push = (actor: string | null, kind: ReplayStep['kind'], text: string) => {
    steps.push({ street, actor, isHero: actor === hero, kind, text, pot, board: [...board], stacks: { ...stacks }, bets: { ...bets }, folded: [...folded], shown: { ...shown }, notes: flagsFor() })
  }
  const put = (name: string, chips: number) => { const c = Math.min(chips, stacks[name] ?? 0); stacks[name] = (stacks[name] ?? 0) - c; bets[name] = (bets[name] ?? 0) + c; pot += c; return c }

  // ---- decisions for the postflop checks
  const decisions: { stepIndex: number; street: Street; type: string; toCall: number; potBefore: number; board: string[] }[] = []
  let seenFlop = false
  let heroShowdown = false

  for (let i = 1; i < L.length; i++) {
    const l = L[i]!
    if (l.startsWith('*** SUMMARY')) break
    let m: RegExpExecArray | null
    if ((m = /^(\S+): posts (ante|small blind|big blind) ([\d.,]+)/.exec(l))) {
      const name = m[1]!
      if (m[2] === 'ante') { const c = Math.min(num(m[3]!), stacks[name] ?? 0); stacks[name] = (stacks[name] ?? 0) - c; pot += c }
      else { put(name, num(m[3]!)); if (m[2] === 'big blind') bbName = name }
      if (m[2] !== 'ante') push(name, 'blind', `${name} posts the ${m[2]} (${bbText(num(m[3]!), bb)})`)
      continue
    }
    if (l.startsWith('*** HOLE CARDS')) { push(null, 'board', `Cards are dealt. You hold ${heroCards.join(' ')}.`); continue }
    if ((m = /^\*\*\* (FLOP|TURN|RIVER) \*\*\* (.*)$/.exec(l))) {
      const all = [...m[2]!.matchAll(/\[([^\]]*)\]/g)].map((x) => cardsIn(x[1]!))
      board = m[1] === 'FLOP' ? (all[0] ?? []) : [...board, ...(all[all.length - 1] ?? [])]
      bets = {}
      street = m[1]!.toLowerCase() as Street
      if (street === 'flop') seenFlop = true
      push(null, 'board', `${m[1]![0]}${m[1]!.slice(1).toLowerCase()}: ${board.join(' ')}`)
      continue
    }
    if (l.startsWith('*** SHOWDOWN')) { street = 'showdown'; bets = {}; continue }
    if ((m = /^(\S+): RETURN ([\d.,]+)/.exec(l))) {
      const name = m[1]!, n = num(m[2]!)
      stacks[name] = (stacks[name] ?? 0) + n; pot -= n; bets[name] = Math.max(0, (bets[name] ?? 0) - n)
      push(name, 'return', `${name} gets ${bbText(n, bb)} back (uncalled bet)`)
      continue
    }
    if ((m = /^(\S+): shows \[(.+?)\](?: \((.*)\))?/.exec(l))) {
      shown[m[1]!] = cardsIn(m[2]!)
      if (m[1] === hero) heroShowdown = true
      push(m[1]!, 'show', `${m[1]} shows ${cardsIn(m[2]!).join(' ')}${m[3] ? ` (${m[3].toLowerCase()})` : ''}`)
      continue
    }
    if ((m = /^(\S+): mucks hand/.exec(l))) { push(m[1]!, 'muck', `${m[1]} mucks`); continue }
    if ((m = /^(\S+) collected ([\d.,]+) from pot/.exec(l))) {
      const n = num(m[2]!)
      stacks[m[1]!] = (stacks[m[1]!] ?? 0) + n; pot = Math.max(0, pot - n); bets = {}
      push(m[1]!, 'win', `${m[1]} wins ${bbText(n, bb)}`)
      continue
    }
    if ((m = /^(\S+): (folds|checks|calls|raises|ALLIN|bets)\s*([\d.,]*)(?: to ([\d.,]+))?/.exec(l))) {
      const name = m[1]!, act = m[2]!
      if (!(name in stacks)) continue
      const had = bets[name] ?? 0
      const top = Math.max(0, ...Object.values(bets))
      const potBefore = pot
      const toCall = Math.max(0, top - had)
      let kind: ReplayStep['kind'] = 'fold'
      let text = ''
      if (act === 'folds') { folded.add(name); text = `${name} folds` }
      else if (act === 'checks') { kind = 'check'; text = `${name} checks` }
      else if (act === 'calls') { kind = 'call'; const c = put(name, num(m[3]!)); text = `${name} calls ${bbText(c, bb)}` }
      else if (act === 'raises' || act === 'bets') {
        kind = act === 'bets' ? 'bet' : 'raise'
        const to = num(m[4] ?? m[3]!)
        put(name, to - had)
        text = act === 'bets' ? `${name} bets ${bbText(to, bb)}` : `${name} raises to ${bbText(to, bb)}`
      } else {
        const c = put(name, num(m[3]!))
        const total = (bets[name] ?? 0)
        kind = total > top ? 'allin' : 'call'
        text = `${name} is all-in for ${bbText(c, bb)}${kind === 'call' ? ' (call)' : ''}`
      }
      if (name === hero && street !== 'showdown') decisions.push({ stepIndex: steps.length, street, type: kind === 'allin' ? 'raise' : kind, toCall, potBefore, board: [...board] })
      push(name, kind, text)
      if (name === hero && act === 'folds') { /* hero folded: later steps still show the rest of the hand */ }
    }
  }
  if (!steps.length) return null

  const resultChips = (stacks[hero] ?? 0) - (start[hero] ?? 0)
  const names = seatRows.map((r) => r.name)
  const pos = positionsOf(names, bbName)
  const seats: ReplaySeat[] = seatRows.map((r) => ({ name: r.name, seat: r.seat, pos: pos[r.name] ?? null, stack: r.stack, isHero: r.name === hero }))
  return {
    id: head[1]!, time: head[5] ?? '', tourney: tour ? `${tour[1]!} (#${tour[2]!})` : 'Cash game', bb, hero, seats, heroCards, steps, board,
    resultChips, resultBB: bb ? Math.round((resultChips / bb) * 10) / 10 : 0, stackBB: bb ? (start[hero] ?? 0) / bb : 0,
    pos: pos[hero] ?? null, grade: 'ok', flags: [], sawFlop: seenFlop && !folded.has(hero) || decisions.some((d) => d.street !== 'preflop'), showdown: heroShowdown,
    ...{ _decisions: decisions },
  } as ReplayHand
}

interface Decision { stepIndex: number; street: Street; type: string; toCall: number; potBefore: number; board: string[] }
/** Postflop rule-of-thumb checks on the hero's own decisions (same rules as the practice-table report). */
function postflopFlags(h: ReplayHand, decisions: Decision[]): { stepIndex: number; flag: HandFlag }[] {
  const out: { stepIndex: number; flag: HandFlag }[] = []
  const hole = h.heroCards.map(parseCard)
  for (const d of decisions) {
    if (d.street === 'preflop' || d.board.length < 3) continue
    let cat = 0, boardCat = 0
    try { cat = categoryOf(evaluate([...hole, ...d.board.map(parseCard)])); boardCat = categoryOf(evaluate(d.board.map(parseCard))) } catch { continue }
    const frac = d.toCall / Math.max(1, d.potBefore - d.toCall)
    const onePair = cat === 1 && boardCat < 1
    const weak = cat === 0 || (cat === 1 && boardCat >= 1)
    const mk = (id: string, good: boolean, title: string, note: string, severity?: HandFlag['severity']): void => { out.push({ stepIndex: d.stepIndex, flag: { hand: h.id, id, good, severity, title, note } }) }
    const potPct = Math.round(frac * 100)
    if (d.type === 'call' && d.street === 'river' && d.toCall > 0 && frac >= 0.6 && (onePair || weak))
      mk('riverPayoff', false, 'Paying off big river bets with weak hands', `Called a ${potPct}% pot river bet with ${weak ? 'a weak hand' : 'one pair'}. At micro stakes a big river bet is usually value.`, 'big')
    if (d.type === 'fold' && d.toCall > 0 && frac <= 0.4 && (cat >= 2 || (onePair && d.street === 'flop')))
      mk('overFold', false, 'Folding to small bets with a decent hand', `Folded a made hand to a ${potPct}% pot bet. A small bet needs only about ${Math.round((frac / (1 + 2 * frac)) * 100)}% equity to call.`, 'medium')
    if (d.type === 'fold' && d.street === 'river' && d.toCall > 0 && frac >= 0.6 && (onePair || weak))
      mk('riverDiscipline', true, 'Folding weak hands to big river bets', `Folded ${weak ? 'a weak hand' : 'one pair'} to a ${potPct}% pot river bet. Good discipline.`)
    if ((d.type === 'bet' || d.type === 'raise') && d.toCall === 0 && cat >= 2 && d.street !== 'flop')
      mk('valueBet', true, 'Betting strong hands for value', `Bet a strong hand (${['high card', 'pair', 'two pair', 'trips', 'straight', 'flush', 'full house', 'quads', 'straight flush'][cat] ?? 'made hand'}) on the ${d.street}.`)
  }
  return out
}

export interface ReplaySet { hero: string | null; hands: ReplayHand[]; review: Review }
export function buildReplays(text: string, heroName?: string): ReplaySet {
  const review = analyseHistory(text, heroName)
  const hero = review.hero
  const hands: ReplayHand[] = []
  if (hero) {
    for (const b of splitHands(text)) {
      const h = parseReplay(b, hero)
      if (!h) continue
      const dec = (h as unknown as { _decisions: Decision[] })._decisions
      delete (h as unknown as { _decisions?: Decision[] })._decisions
      const pre = review.flags.filter((f) => f.hand === h.id)
      const post = postflopFlags(h, dec)
      h.flags = [...pre, ...post.map((p) => p.flag)]
      // preflop notes go on the hero's first action, postflop notes on the exact decision
      const firstHero = h.steps.findIndex((s) => s.isHero && ['fold', 'check', 'call', 'raise', 'bet', 'allin'].includes(s.kind) && s.street === 'preflop')
      if (firstHero >= 0) for (const f of pre) h.steps[firstHero]!.notes.push({ good: f.good, text: f.note })
      for (const p of post) h.steps[p.stepIndex]?.notes.push({ good: p.flag.good, text: p.flag.note })
      const bad = h.flags.filter((f) => !f.good)
      h.grade = bad.some((f) => f.severity === 'big') ? 'wrong' : bad.length ? 'medium' : h.flags.some((f) => f.good) ? 'good' : 'ok'
      hands.push(h)
    }
  }
  return { hero, hands, review }
}
export { rank as gradeRank }
