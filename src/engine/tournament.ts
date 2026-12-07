// Tournament logic for the heads-up match format: blind levels, M-ratio, stack zones, prize equity and
// the (often misunderstood) relationship between ICM and chip EV when only two players are left.
import { blindCostPerHand, handsToBlindOut, icmRequiredEquity, mRatio } from './calc'
import type { HowToStep } from './howto'

export interface PrizeSplit {
  id: 'wta' | '70-30' | '60-40'
  label: string
  prizes: [number, number] // percent of the prize pool for 1st and 2nd
}

export const PRIZE_SPLITS: PrizeSplit[] = [
  { id: 'wta', label: 'Winner takes all (100 / 0)', prizes: [100, 0] },
  { id: '70-30', label: '70 / 30', prizes: [70, 30] },
  { id: '60-40', label: '60 / 40', prizes: [60, 40] },
]

export function prizesFor(id: string): [number, number] {
  return (PRIZE_SPLITS.find((p) => p.id === id) ?? PRIZE_SPLITS[0]!).prizes
}

export interface TournamentCtx {
  level: number // 1-based
  levels: number
  handsPerLevel: number
  handsLeftInLevel: number // including the current hand
  sb: number
  bb: number
  nextSb: number | null
  nextBb: number | null
  heroChips: number // at the start of this hand
  villainChips: number
  startBB: number // starting stack in big blinds (at level 1)
  prizes: [number, number]
  handsPlayed: number
}

/** Tournament equity (percent of the prize pool) heads-up: linear in the chip share. */
export function tournamentEquityHU(heroChips: number, villainChips: number, prizes: [number, number]): number {
  const total = heroChips + villainChips
  if (total <= 0) return 0
  const share = heroChips / total
  return prizes[1] + (prizes[0] - prizes[1]) * share
}

export type ZoneId = 'deep' | 'medium' | 'short' | 'push' | 'desperate'

export interface Zone {
  id: ZoneId
  label: string
  advice: string
}

/** Stack zones by effective stack in big blinds (heads-up). */
export function zoneOf(effBB: number): Zone {
  if (effBB > 40) {
    return {
      id: 'deep',
      label: 'Deep (over 40bb)',
      advice: 'Full poker: position, postflop skill and sizing decide the match. Open the button almost always, defend the big blind widely, and avoid committing your stack with one pair.',
    }
  }
  if (effBB > 20) {
    return {
      id: 'medium',
      label: 'Medium (20-40bb)',
      advice: 'Stacks are shrinking: 3-bet or fold more and call less, because calling out of position leaves awkward stack-to-pot ratios. Single-raised pots can still be played, but one pair is often worth a stack.',
    }
  }
  if (effBB > 10) {
    return {
      id: 'short',
      label: 'Short (10-20bb)',
      advice: 'Mostly shove or fold: re-shove over small raises, open-shove the button with a wide range, and call shoves with the price in mind. Minimum raises and limps are mostly mistakes.',
    }
  }
  if (effBB > 5) {
    return {
      id: 'push',
      label: 'Push/fold (5-10bb)',
      advice: 'Pure push/fold. Shove far more than feels natural (about 60% of hands from the button at 10bb), and call shoves wide because the price is good.',
    }
  }
  return {
    id: 'desperate',
    label: 'Desperate (under 5bb)',
    advice: 'Almost any hand is a shove from the button and a call in the big blind. Waiting costs more than the worst hand loses.',
  }
}

export function chipShare(heroChips: number, villainChips: number): number {
  const total = heroChips + villainChips
  return total > 0 ? heroChips / total : 0.5
}

export interface DecisionNumbers {
  bb: number
  effBB: number
  isButton: boolean
  /** chips already put in this hand by each player, before the decision */
  invHero: number
  invVillain: number
  /** chips hero must add to call (0 when not facing a bet) */
  toCall: number
}

const f1 = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1))
const pc0 = (x: number): string => `${(x * 100).toFixed(0)}%`

/** The "F" (format) section: cash vs tournament thinking, with this match's numbers. */
export function formatSteps(t: TournamentCtx | null, d: DecisionNumbers): HowToStep[] {
  if (!t) {
    return [
      {
        sec: 'F',
        title: 'Format: cash game',
        text:
          'In this cash-game format every hand starts with the same stacks, you cannot be eliminated, and a chip is worth exactly the same whether you are winning or losing. ' +
          'So the goal is simply to maximise expected big blinds per hand (chip EV): take every profitable spot, and let variance be a bankroll issue rather than a decision issue. ' +
          'Switch to the tournament format in Settings to practise stack-size and blind-level decisions.',
      },
    ]
  }
  const steps: HowToStep[] = []
  const { bb } = t
  const heroBB = t.heroChips / bb
  const vilBB = t.villainChips / bb
  const eff = Math.min(heroBB, vilBB)
  const share = chipShare(t.heroChips, t.villainChips)
  const te = tournamentEquityHU(t.heroChips, t.villainChips, t.prizes)
  const zone = zoneOf(eff)

  // 1. where are we in the tournament
  steps.push({
    sec: 'F',
    title: 'Tournament status',
    text:
      `Level ${t.level} of ${t.levels}, blinds ${t.sb}/${t.bb}. ${t.handsLeftInLevel} hand${t.handsLeftInLevel === 1 ? '' : 's'} left at this level` +
      `${t.nextBb ? `, then blinds go to ${t.nextSb}/${t.nextBb}` : ' (this is the last level)'}. ` +
      `You have ${f1(heroBB)}bb, villain has ${f1(vilBB)}bb, so the effective stack is ${f1(eff)}bb and you hold ${pc0(share)} of the chips. ` +
      `Heads-up, your chance of winning the match is roughly your chip share (${pc0(share)}), so your prize equity is about ${te.toFixed(0)}% of the pool ` +
      `(${t.prizes[1]}% + (${t.prizes[0]}% − ${t.prizes[1]}%) × ${share.toFixed(2)}).`,
  })

  // 2. M-ratio, blind pressure, projection
  const m = mRatio(Math.min(t.heroChips, t.villainChips), t.sb, t.bb)
  const mHero = mRatio(t.heroChips, t.sb, t.bb)
  const cost = blindCostPerHand(t.sb, t.bb)
  const hands = handsToBlindOut(t.heroChips, t.sb, t.bb)
  let projection = ''
  if (t.nextBb) {
    const next = t.heroChips / t.nextBb
    projection = ` At the next level the same chips are only ${f1(next)}bb (${f1(heroBB)}bb → ${f1(next)}bb), so ${next < 20 ? 'expect to be in shove-or-fold territory; build chips now if you can' : 'your strategy will not change much yet'}.`
  }
  steps.push({
    sec: 'F',
    title: 'Blind pressure: M-ratio and the clock',
    text:
      `M-ratio = stack ÷ (small blind + big blind): yours is ${f1(mHero)} (${f1(t.heroChips)} ÷ ${t.sb + t.bb}); the shorter stack's is ${f1(m)}. ` +
      `Heads-up the blinds cost you on average (${t.sb} + ${t.bb}) ÷ 2 = ${f1(cost)} chips per hand, so folding every hand would blind you out in about ${hands.toFixed(0)} hands.` +
      projection,
  })

  // 3. stack zone strategy
  const role = share > 0.6 ? 'You are the chip leader' : share < 0.4 ? 'You are the short stack' : 'Stacks are close'
  const roleText =
    share > 0.6
      ? ' As leader, every raise that wins the pot costs villain blinds he cannot afford; apply pressure with raises and shoves, but remember the effective stack is his stack, so your extra chips never add risk to a single hand.'
      : share < 0.4
        ? ' As the short stack you have less time: look for spots to double up with shoves, because waiting only lets the blinds do the work. The all-in price is the same as for the leader, so do not call off worse than the odds require.'
        : ' With stacks this close, play the zone strategy and pick up blinds in position.'
  steps.push({
    sec: 'F',
    title: `Stack zone: ${zone.label}`,
    text: `${role}. ${zone.advice}${roleText}`,
  })

  // 4. ICM vs chip EV
  let proof = ''
  if (d.toCall > 0) {
    const stackH = t.heroChips
    const teFold = tournamentEquityHU(stackH - d.invHero, t.villainChips + d.invHero, t.prizes)
    const teLose = tournamentEquityHU(stackH - d.invHero - d.toCall, t.villainChips + d.invHero + d.toCall, t.prizes)
    const teWin = tournamentEquityHU(stackH + d.invVillain, t.villainChips - d.invVillain, t.prizes)
    const need = icmRequiredEquity(teWin, teLose, teFold)
    const potAfter = d.invHero + d.invVillain + d.toCall // pot once you have called
    const chipReq = d.toCall / potAfter
    proof =
      ` Check with this decision: folding keeps ${teFold.toFixed(1)}% of the prize pool, winning would make it ${teWin.toFixed(1)}% and losing ${teLose.toFixed(1)}%. ` +
      `Required equity = (${teFold.toFixed(1)} − ${teLose.toFixed(1)}) ÷ (${teWin.toFixed(1)} − ${teLose.toFixed(1)}) = ${pc0(need)}, ` +
      `the same as the ordinary pot-odds price of ${pc0(chipReq)} (treating this call as the last action).`
  }
  steps.push({
    sec: 'F',
    title: 'ICM: why heads-up is chip EV',
    text:
      'ICM (the independent chip model) converts chips into prize money, and it matters because a lost chip hurts more than a won chip helps when several prizes are left. ' +
      'With only two players, prize equity is a straight line in your chips (second prize plus the gap to first prize × your chip share), so a chip is always worth the same and there is no ICM pressure: ' +
      'decide by chip EV exactly as in a cash game (call when your equity beats the pot odds, shove when the EV is positive).' +
      proof +
      ' ICM pressure appears with three or more players (bubbles, final tables, satellites): see the ICM calculator on the Poker math tab.',
  })
  return steps
}

/** The "T" part of the format: what the stack zone and the blind clock mean for the action you take now. */
export function formatPlan(t: TournamentCtx | null, effBB: number, recommendedKey: string, isButton: boolean): HowToStep[] {
  if (!t) return []
  const zone = zoneOf(effBB)
  const out: HowToStep[] = []
  const rec = recommendedKey
  let plan: string
  switch (zone.id) {
    case 'deep':
      plan = 'Deep stacks: play the normal plan above. Chips are not scarce, so there is no reason to take marginal all-in gambles; keep pots small with medium hands and build them with strong ones.'
      break
    case 'medium':
      plan = `Medium stacks: prefer 3-bet-or-fold to flat-calling out of position. ${rec === 'call' ? 'The call is fine here, but look for a better spot to 3-bet next time.' : 'Keep an eye on the blind clock; at this depth one level can push you into shove territory.'}`
      break
    case 'short':
      plan = `Short stack: ${isButton ? 'open-shove or fold from the button; a small raise only invites a re-shove' : 'against a small raise, re-shove or fold; calling leaves you committed and out of position'}. ${rec === 'raise' || rec === 'shove' ? 'Here the recommended aggressive action matches this plan.' : ''}`.trim()
      break
    case 'push':
      plan = 'Push/fold: every hand is either all-in or fold. Use the shove table in Know by heart and shove a wide range; a fold only makes sense with the weakest hands.'
      break
    default:
      plan = 'Almost any playable hand goes in: waiting costs more than the worst hand loses. Shove from the button with most hands and call with anything reasonable.'
  }
  out.push({ sec: 'T', title: `Format plan (${zone.label})`, text: plan })
  if (t.nextBb && t.handsLeftInLevel <= 2) {
    const m1 = mRatio(t.heroChips, t.sb, t.bb)
    const m2 = mRatio(t.heroChips, t.nextSb ?? t.sb, t.nextBb)
    out.push({
      sec: 'T',
      title: 'Blinds are about to rise',
      text: `Only ${t.handsLeftInLevel} hand${t.handsLeftInLevel === 1 ? '' : 's'} before blinds go to ${t.nextSb}/${t.nextBb}: your M falls from ${f1(m1)} to ${f1(m2)}. Chips you win now buy you time later, so favour taking pots over waiting for the perfect spot.`,
    })
  }
  return out
}
