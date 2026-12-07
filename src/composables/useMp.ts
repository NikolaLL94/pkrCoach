import { computed, ref, shallowRef } from 'vue'
import type { Action } from '../engine/game'
import type { ClientMsg, RoomView, ServerMsg, SessionData } from '../engine/mp'

type Status = 'idle' | 'connecting' | 'open' | 'closed'
const SAVE_KEY = 'hu-mp-room'

const status = ref<Status>('idle')
const view = shallowRef<RoomView | null>(null)
const session = shallowRef<SessionData | null>(null)
const error = ref('')
let ws: WebSocket | null = null
let retry = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined
let wantOpen = false
const queue: ClientMsg[] = []

const load = (): { code: string; token: string } | null => {
  try {
    return JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? 'null')
  } catch {
    return null
  }
}
const save = (v: { code: string; token: string } | null) => {
  try {
    if (v) sessionStorage.setItem(SAVE_KEY, JSON.stringify(v))
    else sessionStorage.removeItem(SAVE_KEY)
  } catch { /* private mode */ }
}

function url(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
}

function open(): void {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return
  wantOpen = true
  status.value = 'connecting'
  const sock = new WebSocket(url())
  ws = sock
  sock.onopen = () => {
    retry = 0
    status.value = 'open'
    error.value = ''
    const saved = load()
    if (saved && !view.value) sock.send(JSON.stringify({ t: 'rejoin', ...saved }))
    for (const m of queue.splice(0)) sock.send(JSON.stringify(m))
  }
  sock.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as ServerMsg
    if (m.t === 'joined') save({ code: m.code, token: m.token })
    else if (m.t === 'view') view.value = m.view
    else if (m.t === 'session') session.value = m.session
    else if (m.t === 'error') {
      error.value = m.message
      if (m.message.startsWith('Could not rejoin')) save(null)
    }
  }
  sock.onclose = () => {
    if (ws !== sock) return
    status.value = 'closed'
    if (wantOpen && load() && !session.value) {
      retry++
      retryTimer = setTimeout(open, Math.min(8000, 500 * 2 ** retry))
    }
  }
  sock.onerror = () => {
    error.value = 'Could not reach the game server. Start it with "npm run dev" (starts the app and the server together) or "npm run server" in a second terminal, then try again. You can also practise against the computer offline on the Table tab.'
  }
}

function send(m: ClientMsg): void {
  error.value = ''
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
  else {
    queue.push(m)
    open()
  }
}

function reset(): void {
  save(null)
  view.value = null
  session.value = null
  error.value = ''
  wantOpen = false
  clearTimeout(retryTimer)
  ws?.close()
  ws = null
  status.value = 'idle'
}

export function useMp() {
  return {
    status, view, session, error,
    inRoom: computed(() => !!view.value),
    connect: open,
    create: (name: string, depthBB: number, bot: string | null) => send({ t: 'create', name, depthBB, bot }),
    join: (code: string, name: string) => send({ t: 'join', code, name }),
    act: (action: Action) => send({ t: 'action', action }),
    ready: () => send({ t: 'ready' }),
    end: () => send({ t: 'end' }),
    leave: () => {
      if (ws && ws.readyState === WebSocket.OPEN && !session.value) ws.send(JSON.stringify({ t: 'leave' }))
      reset()
    },
    reset,
    /** Try to resume a room after a page refresh. */
    resume: () => {
      if (load()) open()
    },
    hasSaved: () => !!load(),
  }
}
