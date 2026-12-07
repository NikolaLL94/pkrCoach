import { cardsToString } from './cards'
import { describeAction } from './game'
import type { HandRecord } from './record'
import { HERO } from './record'
import type { Stats } from './stats'
import { leakTitle } from './stats'
import { getStyle } from './styles'

const fmt = (n: number, d = 1) => (n >= 0 ? '+' : '') + n.toFixed(d)

export function handToText(r: HandRecord, opts: { showVillainCards?: boolean } = {}): string {
  const bb = r.bb
  const eff = Math.min(r.startStacks[0], r.startStacks[1]) / bb
  const heroPos = r.button === HERO ? 'BTN/SB' : 'BB'
  const style = getStyle(r.styleId).name
  const lines: string[] = []
  lines.push(
    `Hand #${r.handNo} | ${eff.toFixed(0)}bb effective | Hero ${heroPos} vs ${style} | Hero result ${fmt(r.heroNetBB)}bb`,
  )
  lines.push(`Hero: ${cardsToString(r.hole[0])}${r.showdown || opts.showVillainCards ? `   Villain: ${cardsToString(r.hole[1])}` : '   Villain: (not shown)'}`)
  let street = ''
  let analysisIdx = 0
  const heroAnalyses = [...r.analyses].sort((a, b) => a.actionIndex - b.actionIndex)
  r.actions.forEach((a, i) => {
    if (a.street !== street) {
      street = a.street
      const n = street === 'preflop' ? 0 : street === 'flop' ? 3 : street === 'turn' ? 4 : 5
      const board = n > 0 ? ` [${cardsToString(r.board.slice(0, n))}]` : ''
      lines.push(`${street.toUpperCase()}${board} (pot ${(a.potBefore / bb).toFixed(1)}bb)`)
    }
    lines.push(`  ${a.seat === HERO ? 'Hero' : 'Villain'} ${describeAction(a, bb)}`)
    const an = a.seat === HERO ? heroAnalyses[analysisIdx] : undefined
    if (an && an.actionIndex === i) {
      analysisIdx++
      const ev = an.evLossBB !== null && an.evLossBB > 0.01 ? `, est. EV loss ${an.evLossBB.toFixed(2)}bb` : ''
      const eq = an.equity !== null ? `, equity ${(an.equity * 100).toFixed(0)}%` : ''
      lines.push(`    [coach: ${an.verdict}${ev}${eq}; best: ${an.options.find((o) => o.key === an.recommendedKey)?.label ?? an.recommendedKey}]`)
    }
  })
  return lines.join('\n')
}

export function statsSummary(s: Stats): string {
  const f = (p: { pct: number | null; n: number; d: number }) => (p.pct === null ? 'n/a' : `${p.pct.toFixed(0)}% (${p.n}/${p.d})`)
  return [
    `Hands: ${s.hands} | Net: ${fmt(s.netBB)}bb | ${fmt(s.bb100)} bb/100 (all-in EV adjusted ${fmt(s.evBB100)} bb/100)`,
    `VPIP ${f(s.vpip)} | PFR ${f(s.pfr)} | 3-bet ${f(s.threeBet)} | Fold to 3-bet ${f(s.foldTo3Bet)}`,
    `Fold to turn bet ${f(s.foldToTurnBet)} | Fold to river bet ${f(s.foldToRiverBet)} | River calls won ${f(s.riverCallWin)}`,
    `C-bet flop ${f(s.cbet)} | Fold to c-bet ${f(s.foldToCbet)} | WTSD ${f(s.wtsd)} | W$SD ${f(s.wsd)} | AF ${s.af === null ? 'n/a' : s.af === Infinity ? 'inf' : s.af.toFixed(1)}`,
    `On the button: ${fmt(s.btn.bb100)} bb/100 over ${s.btn.hands} hands | In the BB: ${fmt(s.bbPos.bb100)} bb/100 over ${s.bbPos.hands} hands`,
    `Coach-estimated EV loss: ${s.evLossPer100.toFixed(1)} bb/100`,
    s.leaks.length
      ? 'Detected leaks: ' + s.leaks.slice(0, 6).map((l) => `${leakTitle(l.tag)} (${l.count}x, ${l.evLossBB.toFixed(1)}bb)`).join('; ')
      : 'Detected leaks: none yet',
  ].join('\n')
}

export function buildReviewPrompt(records: HandRecord[], stats: Stats, maxHands = 10): string {
  const worst = [...records]
    .filter((r) => r.analyses.some((a) => ['mistake', 'blunder', 'inaccuracy'].includes(a.verdict)))
    .sort((a, b) => b.evLossBB - a.evLossBB)
    .slice(0, maxHands)
  const styles = [...new Set(records.map((r) => getStyle(r.styleId).name))].join(', ')
  return [
    'You are an experienced heads-up no-limit hold\'em coach. My player profile: ~1 year of microstakes cash games, 8 hours a day, so I know the basics and want to find leaks.',
    `I played against computer opponents (styles: ${styles}). The opponents are bots with fixed tendencies, so also tell me how to exploit them.`,
    'Below are my session stats and the hands the built-in coach flagged. The coach\'s EV numbers are model estimates (range-based equity, simplified fold equity), not solver output, so challenge them where they look wrong.',
    '',
    '== STATS ==',
    statsSummary(stats),
    '',
    '== FLAGGED HANDS ==',
    worst.length ? worst.map((r) => handToText(r)).join('\n\n') : '(no flagged hands yet)',
    '',
    'Please give me:',
    '1. My top 3 leaks, each with the evidence (stats and hand numbers) and what to do instead.',
    '2. A comment on 3 of the hands: what I should have done and why (ranges, board texture, sizing).',
    '3. 3 concrete drills or things to focus on in my next session.',
    'Be direct and specific; keep it under ~600 words.',
  ].join('\n')
}

export async function askClaude(apiKey: string, model: string, prompt: string): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model, max_tokens: 2000, messages: [{ role: 'user', content: prompt }] }),
  })
  if (!res.ok) {
    let detail = ''
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''
    } catch {
      /* ignore */
    }
    throw new Error(`Claude API error ${res.status}${detail ? `: ${detail}` : ''}`)
  }
  const data = (await res.json()) as { content: { type: string; text?: string }[] }
  return data.content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n')
}
