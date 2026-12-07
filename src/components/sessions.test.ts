// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SessionsView from './SessionsView.vue'
import { sessionTopics, topicMinutes } from '../engine/sessions'

describe('session content', () => {
  it('every topic is about an hour with valid quizzes', () => {
    for (const t of sessionTopics()) {
      expect(topicMinutes(t), t.id).toBeGreaterThanOrEqual(50)
      expect(topicMinutes(t), t.id).toBeLessThanOrEqual(75)
      expect(new Set(t.steps.map((s) => s.id)).size).toBe(t.steps.length)
      for (const s of t.steps) for (const q of s.quiz ?? []) {
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(q.options.length)
      }
    }
  })
  it('bet-sizing numbers are right', () => {
    const t = sessionTopics().find((x) => x.id === 'bet-sizing')!
    const rows = t.steps.find((s) => s.id === 'math')!.table!.rows
    const pot = rows.find((r) => r[0].startsWith('100%'))!
    expect(pot.slice(1)).toEqual(['33%', '33%', '50%', '50%'])
    const half = rows.find((r) => r[0] === '50%')!
    expect(half.slice(1)).toEqual(['25%', '25%', '67%', '33%'])
    const spr = t.steps.find((s) => s.id === 'spr')!.table!.rows[0]!
    expect(spr[2]).toBe('68% of the pot')
  })
})

describe('SessionsView', () => {
  it('starts a session, answers a quiz, and finishes', async () => {
    const w = mount(SessionsView)
    expect(w.findAll('.topic').length).toBe(sessionTopics().length)
    await w.find('.topic button.primary').trigger('click')
    expect(w.text()).toContain('Why size is a decision')
    for (let i = 0; i < 12; i++) {
      const q = w.findAll('.q')
      for (const block of q) await block.find('.opts button').trigger('click')
      const nxt = w.find('.nav button.primary')
      if (!nxt.exists()) break
      await nxt.trigger('click')
      if (w.find('.done-screen').exists()) break
    }
    expect(w.find('.done-screen').exists()).toBe(true)
    expect(w.text()).toContain('Your cheat sheet')
  })
})
