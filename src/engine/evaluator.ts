// Self-contained 5-7 card hand evaluator. Higher score = better hand.
// score = category << 20 | k0 << 16 | k1 << 12 | k2 << 8 | k3 << 4 | k4
// categories: 0 high card, 1 pair, 2 two pair, 3 trips, 4 straight, 5 flush, 6 full house, 7 quads, 8 straight flush

const CATEGORY_NAMES = [
  'High card',
  'Pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
]

function pack(cat: number, k: number[]): number {
  return (
    (cat << 20) |
    ((k[0] ?? 0) << 16) |
    ((k[1] ?? 0) << 12) |
    ((k[2] ?? 0) << 8) |
    ((k[3] ?? 0) << 4) |
    (k[4] ?? 0)
  )
}

function straightHigh(mask: number): number {
  for (let high = 12; high >= 4; high--) {
    const need = 0x1f << (high - 4)
    if ((mask & need) === need) return high
  }
  if ((mask & 0x100f) === 0x100f) return 3 // wheel A-2-3-4-5
  return -1
}

export function evaluate(cards: readonly number[]): number {
  const rc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  const sc = [0, 0, 0, 0]
  const sm = [0, 0, 0, 0]
  let mask = 0
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i]!
    const r = c % 13
    const s = (c / 13) | 0
    rc[r]!++
    sc[s]!++
    sm[s]! |= 1 << r
    mask |= 1 << r
  }
  let fs = -1
  for (let s = 0; s < 4; s++) if (sc[s]! >= 5) fs = s

  if (fs >= 0) {
    const sh = straightHigh(sm[fs]!)
    if (sh >= 0) return pack(8, [sh])
  }

  let quad = -1
  const trips: number[] = []
  const pairs: number[] = []
  for (let r = 12; r >= 0; r--) {
    const n = rc[r]!
    if (n === 4) quad = r
    else if (n === 3) trips.push(r)
    else if (n === 2) pairs.push(r)
  }

  if (quad >= 0) {
    let kicker = 0
    for (let r = 12; r >= 0; r--) {
      if (r !== quad && rc[r]! > 0) {
        kicker = r
        break
      }
    }
    return pack(7, [quad, kicker])
  }

  if (trips.length >= 1 && (trips.length >= 2 || pairs.length >= 1)) {
    const second = Math.max(trips.length >= 2 ? trips[1]! : -1, pairs.length ? pairs[0]! : -1)
    return pack(6, [trips[0]!, second])
  }

  if (fs >= 0) {
    const ks: number[] = []
    for (let r = 12; r >= 0 && ks.length < 5; r--) if (sm[fs]! & (1 << r)) ks.push(r)
    return pack(5, ks)
  }

  const sh = straightHigh(mask)
  if (sh >= 0) return pack(4, [sh])

  if (trips.length) {
    const ks = [trips[0]!]
    for (let r = 12; r >= 0 && ks.length < 3; r--) if (rc[r]! > 0 && r !== trips[0]) ks.push(r)
    return pack(3, ks)
  }

  if (pairs.length >= 2) {
    const ks = [pairs[0]!, pairs[1]!]
    for (let r = 12; r >= 0; r--) {
      if (rc[r]! > 0 && r !== pairs[0] && r !== pairs[1]) {
        ks.push(r)
        break
      }
    }
    return pack(2, ks)
  }

  if (pairs.length === 1) {
    const ks = [pairs[0]!]
    for (let r = 12; r >= 0 && ks.length < 4; r--) if (rc[r]! > 0 && r !== pairs[0]) ks.push(r)
    return pack(1, ks)
  }

  const ks: number[] = []
  for (let r = 12; r >= 0 && ks.length < 5; r--) if (rc[r]! > 0) ks.push(r)
  return pack(0, ks)
}

export function categoryOf(score: number): number {
  return score >> 20
}

export function categoryName(score: number): string {
  return CATEGORY_NAMES[categoryOf(score)]!
}
