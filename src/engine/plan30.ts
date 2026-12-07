// A 30-day plan: about an hour a day. Each day has a few tasks and a scored checkpoint of edge-case scenarios.
import type { ScenarioTag } from './scenarios'

export type TaskKind = 'session' | 'go' | 'play'
export interface PlanTask { id: string; kind: TaskKind; label: string; minutes: number; topic?: string; tab?: string }
export interface PlanDay {
  day: number
  week: number
  title: string
  goal: string
  tasks: PlanTask[]
  check: { tags: ScenarioTag[]; n: number; pass: number; weak?: boolean; label: string }
}

export const WEEKS = [
  { n: 1, title: 'Maths and preflop', blurb: 'The numbers every decision uses, and heads-up preflop.' },
  { n: 2, title: 'Postflop play', blurb: 'Flop and turn plans, bet sizing in practice, first edge cases.' },
  { n: 3, title: 'Bluffs, reads and modern play', blurb: 'Bluffing, bluff-catching, opponent profiles and solver-era ideas.' },
  { n: 4, title: 'Tournaments and integration', blurb: 'M, ICM, push/fold, then putting it all together.' },
]

let n = 0
const id = (): string => `t${++n}`
const session = (topic: string, label: string, minutes = 60): PlanTask => ({ id: id(), kind: 'session', topic, label, minutes })
const go = (tab: string, label: string, minutes: number): PlanTask => ({ id: id(), kind: 'go', tab, label, minutes })
const play = (label: string, minutes: number): PlanTask => ({ id: id(), kind: 'play', tab: 'table', label, minutes })
const day = (d: number, title: string, goal: string, tasks: PlanTask[], tags: ScenarioTag[], count: number, label = 'Checkpoint', pass = 70, weak = false): PlanDay =>
  ({ day: d, week: Math.min(4, Math.ceil(d / 7)), title, goal, tasks, check: { tags, n: count, pass, weak, label } })

export const PLAN: PlanDay[] = [
  day(1, 'Pot odds, equity and outs', 'Know the price of a call and your chance of improving.', [session('pot-odds', 'Session: Pot odds, equity and outs'), go('train', 'Train → Equity sense: 10 hands', 10)], ['odds'], 6),
  day(2, 'Heads-up preflop', 'Understand the two seats and why both defend wide.', [session('preflop', 'Session: Heads-up preflop')], ['preflop'], 6),
  day(3, 'Preflop in practice', 'Turn the ranges into habits.', [go('train', 'Train → Preflop frequencies: 15 hands', 15), play('Play 40 hands. Goal: every preflop decision matches the range.', 30), go('ranges', 'Ranges → paint the button open range from memory', 15)], ['preflop'], 6),
  day(4, 'Bet sizing', 'Name the job of every bet and choose the size.', [session('bet-sizing', 'Session: Bet sizing', 68)], ['sizing'], 6),
  day(5, 'Apply bet sizing', 'Use the sizing rules in real hands.', [play('Play 40 hands. Say the job (value, bluff, protection) before every bet.', 30), go('study', 'Study → review 3 hands with the PROFIT steps', 15)], ['sizing'], 6),
  day(6, 'Numbers by heart', 'Memorise the tables you will use every session.', [go('memo', 'Know by heart → pot odds, MDF and bluff-share tables', 20), go('learn', 'Poker math → hand strength explorer: 5 hands', 15)], ['odds', 'sizing'], 8),
  day(7, 'Week 1 test', 'Check the week and review your biggest losses.', [go('study', 'Study → biggest losses of the week', 20)], ['odds', 'preflop', 'sizing'], 15, 'Week 1 test'),
  day(8, 'Continuation bets', 'When to bet the flop, with what size, and when to check.', [session('cbet', 'Session: Continuation bets and board texture')], ['cbet'], 6),
  day(9, 'Flop trainer', 'Read twenty boards quickly.', [go('train', 'Train → Flop trainer: 20 boards', 20), play('Play 30 hands. Before each flop: high or low, wet or dry, plan.', 25)], ['cbet'], 6),
  day(10, 'Range and nut advantage', 'Understand why the plans work.', [go('course', 'Course → flop strategy module', 25), go('study', 'Study → biggest losses', 10)], ['cbet', 'sizing'], 6),
  day(11, 'Turns and rivers', 'Plan the later streets on the flop.', [go('course', 'Course → turn and river module', 25), play('Play 30 hands. On the flop, plan the river size.', 25)], ['sizing', 'bluff'], 6),
  day(12, 'Edge cases I', 'Practise unusual situations: rules, short stacks and odd boards.', [go('scenarios', 'Scenarios → review answers you missed', 10)], ['rules', 'sizing', 'cbet'], 10, 'Edge-case set'),
  day(13, 'Play and review', 'Volume with a review.', [play('Play 50 hands with one postflop goal.', 40), go('study', 'Study → review your top mistakes', 15)], ['cbet', 'sizing'], 6),
  day(14, 'Week 2 test', 'Check postflop and the maths.', [go('study', 'Study → trends', 10)], ['cbet', 'sizing', 'odds', 'rules'], 15, 'Week 2 test'),
  day(15, 'Bluffing and bluff-catching', 'How many bluffs, which hands, when to call.', [session('bluffing', 'Session: Bluffing and bluff-catching')], ['bluff'], 6),
  day(16, 'Bluff-catching drills', 'Defend the right amount.', [go('memo', 'Know by heart → MDF table', 10), play('Play 40 hands. On each river bet, count value and bluff combinations.', 35)], ['bluff', 'odds'], 6),
  day(17, 'Theory: GTO and exploits', 'Know when to balance and when to deviate.', [go('course', 'Course → GTO principles and exploitative poker modules', 30)], ['exploit'], 6),
  day(18, 'Opponent profiles', 'Spot and punish habits.', [play('Play 50 hands against three different opponent styles.', 40), go('study', 'Study → Opponents tab', 10)], ['exploit'], 6),
  day(19, 'Modern play', 'Frequencies, small bets and solver-era ideas.', [go('course', 'Course → Modern play module', 20), go('train', 'Train → preflop frequencies and flop trainer: 10 each', 20)], ['preflop', 'cbet'], 6),
  day(20, '3-bets and 4-bets', 'Handle pressure preflop.', [go('ranges', 'Ranges → paint the big-blind defend and 3-bet spots', 15), play('Play 40 hands. Count your 3-bet and 4-bet decisions.', 35)], ['preflop', 'exploit'], 8),
  day(21, 'Week 3 test', 'Check bluffing, exploits and preflop.', [go('study', 'Study → focus leak', 10)], ['bluff', 'exploit', 'preflop', 'cbet'], 15, 'Week 3 test'),
  day(22, 'Tournament stacks, M and ICM', 'Know your zone and why chips differ in value.', [session('tournament', 'Session: Tournament stacks, M and ICM')], ['tourney'], 6),
  day(23, 'Push/fold and ICM', 'Practise short-stack decisions.', [go('labs', 'Labs → ICM trainer: 10 spots', 25), go('labs', 'Labs → push/fold charts', 10)], ['tourney'], 6),
  day(24, 'Stage coach and bubble', 'Adjust to the stage of the tournament.', [go('labs', 'Labs → MTT lab, stage coach', 20)], ['tourney', 'odds'], 6),
  day(25, 'PKO and variance', 'Bounties and realistic expectations.', [go('labs', 'Labs → PKO calculator and variance', 20)], ['tourney'], 6),
  day(26, 'Edge cases II', 'Harder unusual situations from every topic.', [go('scenarios', 'Scenarios → all topics', 10)], [], 12, 'Edge-case set'),
  day(27, 'Leak day', 'Fix your biggest leak.', [go('study', 'Study → Focus: pick your top leak', 15), play('Play 60 hands. Goal: only the leak.', 45)], [], 8),
  day(28, 'Mock session', 'Play like a real session, with one goal.', [play('Play 90 hands with one goal.', 60), go('study', 'Study → session review', 15)], [], 6),
  day(29, 'Weak-spot review', 'Retake what you missed.', [go('scenarios', 'Scenarios → weak spots', 10)], [], 12, 'Weak-spot review', 70, true),
  day(30, 'Final exam', 'Show what you have learned.', [go('study', 'Study → compare with day 1', 10)], [], 20, 'Final exam', 80),
]

export const dayTaskMinutes = (d: PlanDay): number => d.tasks.reduce((a, t) => a + t.minutes, 0) + 10
export const currentDay = (startDate: string | null, now = new Date()): number => {
  if (!startDate) return 0
  const ms = now.getTime() - new Date(startDate + 'T00:00:00').getTime()
  return Math.min(30, Math.max(1, Math.floor(ms / 86400000) + 1))
}
