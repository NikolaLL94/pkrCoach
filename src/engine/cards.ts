// Cards are integers 0..51. rank = c % 13 (0 = deuce ... 12 = ace), suit = floor(c / 13).
export type Card = number
export type Rng = () => number

export const RANK_CHARS = '23456789TJQKA'
export const SUIT_CHARS = 'cdhs'
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠']

export function rankOf(c: Card): number {
  return c % 13
}

export function suitOf(c: Card): number {
  return Math.floor(c / 13)
}

export function makeCard(rank: number, suit: number): Card {
  return suit * 13 + rank
}

export function cardToString(c: Card): string {
  return RANK_CHARS[rankOf(c)]! + SUIT_CHARS[suitOf(c)]!
}

export function cardsToString(cards: readonly Card[]): string {
  return cards.map(cardToString).join(' ')
}

export function parseCard(s: string): Card {
  const r = RANK_CHARS.indexOf(s[0]!.toUpperCase())
  const su = SUIT_CHARS.indexOf(s[1]!.toLowerCase())
  if (r < 0 || su < 0) throw new Error(`Bad card: ${s}`)
  return makeCard(r, su)
}

export function parseCards(s: string): Card[] {
  const clean = s.replace(/\s+/g, '')
  const out: Card[] = []
  for (let i = 0; i < clean.length; i += 2) out.push(parseCard(clean.slice(i, i + 2)))
  return out
}

export function fullDeck(): Card[] {
  return Array.from({ length: 52 }, (_, i) => i)
}

export function shuffle(deck: Card[], rng: Rng): Card[] {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = deck[i]!
    deck[i] = deck[j]!
    deck[j] = t
  }
  return deck
}

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 'AKs', 'AKo', 'QQ' — higher rank first. */
export function handClassOf(a: Card, b: Card): string {
  let ra = rankOf(a)
  let rb = rankOf(b)
  if (ra < rb) {
    const t = ra
    ra = rb
    rb = t
  }
  if (ra === rb) return RANK_CHARS[ra]! + RANK_CHARS[rb]!
  const suited = suitOf(a) === suitOf(b)
  return RANK_CHARS[ra]! + RANK_CHARS[rb]! + (suited ? 's' : 'o')
}
