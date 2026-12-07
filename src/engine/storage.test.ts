// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { reactive, ref } from 'vue'
import { mulberry32, parseCards } from './cards'
import { applyAction, newHand } from './game'
import { analyzeDecision } from './coach'
import type { Analysis } from './coach'
import { buildRecord } from './record'
import { clearHands, loadAllHands, saveHand } from './storage'

describe('storage', () => {
  it('saves and reloads a hand record even when it holds Vue reactive proxies', async () => {
    await clearHands()
    const rng = mulberry32(8)
    let s = newHand({ handNo: 1, button: 0, stacks: [10000, 10000], sb: 50, bb: 100, rng })
    const h = parseCards('AhKh')
    s.players[0].hole = [h[0]!, h[1]!]
    const analyses = ref<Analysis[]>([])
    const act = { type: 'raise' as const, to: 250 }
    analyses.value = [...analyses.value, analyzeDecision(s, act, rng)]
    s = applyAction(s, act)
    s = applyAction(s, { type: 'fold' })
    expect(s.finished).toBe(true)
    // exactly what the game controller does: analyses come out of a ref (reactive proxies)
    const rec = reactive(buildRecord(s, { gameMode: 'cash', styleId: 'reg' }, analyses.value, rng))
    await saveHand(rec as never)
    const back = await loadAllHands()
    expect(back.length).toBe(1)
    expect(back[0]!.analyses[0]!.howTo.length).toBeGreaterThan(0)
    expect(back[0]!.heroNetBB).toBe(1)
  })
})
