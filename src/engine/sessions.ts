// Guided training sessions: pick a topic, work through about an hour of short steps
// (explain, worked numbers, quiz, table practice) and finish with a one-page cheat sheet.
import { SESSION_TOPICS } from './sessionTopics'

export type StepKind = 'learn' | 'calc' | 'quiz' | 'practice'

export interface QuizQ {
  q: string
  options: string[]
  answer: number
  why: string
}

export interface SessionStep {
  id: string
  kind: StepKind
  title: string
  minutes: number
  text: string[]
  points?: string[]
  formula?: string
  example?: { title: string; lines: string[] }
  table?: { head: string[]; rows: string[][] }
  quiz?: QuizQ[]
  takeaway?: string
  go?: { tab: string; label: string }
}

export interface SessionTopic {
  id: string
  title: string
  blurb: string
  level: 'Core' | 'Intermediate' | 'Advanced'
  format: 'both' | 'cash' | 'tournament'
  steps: SessionStep[]
}

export const sessionTopics = (): SessionTopic[] => SESSION_TOPICS
export const topicMinutes = (t: SessionTopic): number => t.steps.reduce((a, s) => a + s.minutes, 0)
export const topicById = (id: string): SessionTopic | undefined => SESSION_TOPICS.find((t) => t.id === id)

/** The one-page summary shown at the end of a session: every step's takeaway, in order. */
export const cheatSheet = (t: SessionTopic): string[] => t.steps.map((s) => s.takeaway).filter((x): x is string => !!x)

export function quizScore(t: SessionTopic, answers: Record<string, number>): { right: number; total: number } {
  let right = 0
  let total = 0
  for (const s of t.steps)
    s.quiz?.forEach((q, i) => {
      total++
      if (answers[`${s.id}:${i}`] === q.answer) right++
    })
  return { right, total }
}
