// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MemorizeView from './MemorizeView.vue'
import StudyView from './StudyView.vue'
import ChecklistPanel from './ChecklistPanel.vue'

describe('new study views', () => {
  it('Know by heart: lists items, marks mastered, and runs a quiz question', async () => {
    const w = mount(MemorizeView)
    expect(w.text()).toContain('Facing a')
    expect(w.text()).toContain('mastered')
    const tick = w.find('button.tick')
    await tick.trigger('click')
    expect(w.text()).toContain('1/')
    await w.findAll('.modes button')[1]!.trigger('click')
    const opts = w.findAll('.opts button')
    expect(opts.length).toBeGreaterThanOrEqual(2)
    await opts[0]!.trigger('click')
    expect(w.text()).toMatch(/Correct\.|Not quite\./)
    expect(w.find('.fb .primary').exists()).toBe(true)
  })
  it('Study view renders every tab without hands', async () => {
    const w = mount(StudyView)
    expect(w.text()).toContain('costliest')
    for (const b of w.findAll('.modes button')) await b.trigger('click')
    await w.findAll('.modes button').find((x) => x.text() === 'Focus leak')!.trigger('click')
    expect(w.text()).toContain('Choose what to work on')
  })
  it('Checklist expands an item to show why and how', async () => {
    const w = mount(ChecklistPanel, { props: { analysis: null } })
    expect(w.findAll('article.row').length).toBe(10)
    await w.find('button.head').trigger('click')
    expect(w.text()).toContain('Why it matters')
    expect(w.text()).toContain('How to work it out')
  })
})

import LabsView from './LabsView.vue'
describe('Labs', () => {
  it('shows push/fold ranges and runs the ICM trainer, then the cash lab', async () => {
    const w = mount(LabsView)
    expect(w.text()).toContain('Short-stack push/fold')
    await w.find('button.primary').trigger('click')
    expect(w.text()).toContain('Push or fold?')
    await w.findAll('.opts button')[0]!.trigger('click')
    expect(w.text()).toMatch(/Correct\.|Not quite\./)
    await w.findAll('.modes button')[2]!.trigger('click')
    expect(w.text()).toContain('Risk of ruin')
    expect(w.text()).toContain('What does rake cost you?')
  })
})

import MttLab from './MttLab.vue'
describe('MTT lab', () => {
  it('runs the ICM calculator and logs a result', async () => {
    const w = mount(MttLab)
    expect(w.text()).toContain('Advanced concepts')
    await w.find('button.head').trigger('click')
    expect(w.text()).toContain('How to work it out')
    const calc = w.findAll('button.primary').find((b) => b.text() === 'Calculate')!
    await calc.trigger('click')
    expect(w.text()).toContain('Bubble factor')
    expect(w.text()).not.toMatch(/NaN|undefined/)
    const add = w.findAll('button.primary').find((b) => b.text() === 'Add result')!
    await add.trigger('click')
    expect(w.text()).toContain('ROI')
  })
})

import CourseView from './CourseView.vue'
describe('Course', () => {
  it('shows eight modules, opens a lesson, reveals the answer and marks it learned', async () => {
    const w = mount(CourseView)
    expect(w.findAll('nav.mods button').length).toBe(8)
    expect(w.text()).toContain('Button opening ranges')
    await w.find('button.title').trigger('click')
    expect(w.text()).toContain('How to work it out')
    expect(w.text()).toContain('Show answer')
    const show = w.findAll('.check button.link')[0]!
    await show.trigger('click')
    expect(w.find('.ans').exists()).toBe(true)
    await w.find('button.tick').trigger('click')
    expect(w.text()).toContain('1 of ')
    await w.findAll('nav.mods button')[6]!.trigger('click')
    expect(w.text()).toContain('Player profiling')
  })
  it('Opponents tab renders without hands', async () => {
    const w = mount(StudyView)
    const b = w.findAll('.modes button').find((x) => x.text() === 'Opponents')!
    await b.trigger('click')
    expect(w.text()).toContain('Opponent profile')
    expect(w.text()).not.toMatch(/NaN|undefined/)
  })
})
