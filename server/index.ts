// Authoritative heads-up game server. It owns the deck and the rules, so a player can never see the
// opponent's cards or send an illegal action. One process also serves the built web app (dist/).
import { randomInt } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'
import { chooseAction } from '../src/engine/ai'
import type { Action, HandState, Seat } from '../src/engine/game'
import { applyAction, legalActions, newHand, other } from '../src/engine/game'
import type { ClientMsg, RawHand, RoomView, ServerMsg } from '../src/engine/mp'
import { legalFor, publicView, rawFromState } from '../src/engine/mp'
import { getStyle, STYLES } from '../src/engine/styles'

const BB = 100
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const MAX_ROOMS = 500
const IDLE_MS = 2 * 60 * 60 * 1000
const secureRng = () => randomInt(0, 2 ** 31) / 2 ** 31

interface SeatInfo { name: string; token: string; ws: WebSocket | null; bot: boolean }
interface Room {
  code: string
  depthBB: number
  seats: [SeatInfo | null, SeatInfo | null]
  botStyle: string | null
  hand: HandState | null
  handNo: number
  button: Seat
  history: RawHand[]
  ready: [boolean, boolean]
  over: boolean
  net: [number, number]
  last: number
  ownerIp: string
  timer: ReturnType<typeof setTimeout> | null
}

const clean = (s: unknown, max: number): string => String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, max)

export interface ServerOptions {
  port?: number
  staticDir?: string | null
  botDelay?: [number, number]
  /** Browser Origins allowed to open a websocket. Default: only the site's own host (blocks cross-site hijacking). */
  allowedOrigins?: string[] | null
  /** Trust X-Forwarded-For (set this only when running behind your own reverse proxy). */
  trustProxy?: boolean
  maxConnsPerIp?: number
  maxRoomsPerIp?: number
  /** Sustained messages per second allowed per connection (burst is 3x). */
  msgsPerSec?: number
}

export interface RunningServer { port: number; close: () => Promise<void>; rooms: Map<string, Room> }

export async function startServer(opts: ServerOptions = {}): Promise<RunningServer> {
  const rooms = new Map<string, Room>()
  const connsByIp = new Map<string, number>()
  const maxConns = opts.maxConnsPerIp ?? 10
  const maxRoomsPerIp = opts.maxRoomsPerIp ?? 5
  const rate = opts.msgsPerSec ?? 8
  const ipOf = (req: http.IncomingMessage): string => {
    if (opts.trustProxy) {
      const xf = req.headers['x-forwarded-for']
      const first = (Array.isArray(xf) ? xf[0] : xf)?.split(',')[0]?.trim()
      if (first) return first
    }
    return req.socket.remoteAddress ?? 'unknown'
  }
  const delay = opts.botDelay ?? [600, 1200]
  const staticDir = opts.staticDir === undefined ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist') : opts.staticDir

  // ------------------------------------------------------------ static files
  const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' }
  const HEADERS = {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  }
  const handle = (req: http.IncomingMessage, res: http.ServerResponse): void => {
    const url = new URL(req.url ?? '/', 'http://x')
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true }))
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end()
      return
    }
    if (!staticDir || !fs.existsSync(staticDir)) {
      res.writeHead(404).end('Not found')
      return
    }
    let rel: string
    try {
      rel = decodeURIComponent(url.pathname)
    } catch {
      res.writeHead(400).end('Bad request')
      return
    }
    if (rel.includes('\0')) {
      res.writeHead(400).end('Bad request')
      return
    }
    let file = path.resolve(staticDir, '.' + path.sep + rel)
    const within = path.relative(staticDir, file)
    if (within.startsWith('..') || path.isAbsolute(within)) {
      res.writeHead(403).end('Forbidden')
      return
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(staticDir, 'index.html')
    if (!fs.existsSync(file)) {
      res.writeHead(404, HEADERS).end('Not found')
      return
    }
    const ext = path.extname(file)
    res.writeHead(200, { ...HEADERS, 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' })
    if (req.method === 'HEAD') res.end()
    else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res)
  }
  const server = http.createServer((req, res) => {
    try {
      handle(req, res)
    } catch {
      if (!res.headersSent) res.writeHead(400)
      res.end()
    }
  })
  server.on('clientError', (_e, socket) => socket.destroy())

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 })
  const originOk = (req: http.IncomingMessage): boolean => {
    const origin = req.headers.origin
    if (!origin) return true // non-browser clients (tests, tools); browsers always send one
    if (opts.allowedOrigins) return opts.allowedOrigins.includes(origin)
    try {
      return new URL(origin).host === req.headers.host
    } catch {
      return false
    }
  }
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    try {
      const ip = ipOf(req)
      if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws' || !originOk(req)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
        socket.destroy()
        return
      }
      if ((connsByIp.get(ip) ?? 0) >= maxConns) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n')
        socket.destroy()
        return
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        connsByIp.set(ip, (connsByIp.get(ip) ?? 0) + 1)
        ws.once('close', () => {
          const n = (connsByIp.get(ip) ?? 1) - 1
          if (n <= 0) connsByIp.delete(ip)
          else connsByIp.set(ip, n)
        })
        wss.emit('connection', ws, req, ip)
      })
    } catch {
      socket.destroy()
    }
  })

  // ------------------------------------------------------------ helpers
  const send = (ws: WebSocket | null, m: ServerMsg) => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
  }
  const seatOf = (room: Room, ws: WebSocket): Seat | null => (room.seats[0]?.ws === ws ? 0 : room.seats[1]?.ws === ws ? 1 : null)

  function view(room: Room, seat: Seat): RoomView {
    const h = room.hand
    return {
      code: room.code, you: seat,
      names: [room.seats[0]?.name ?? '-', room.seats[1]?.name ?? 'Waiting for opponent'],
      online: [!!room.seats[0] && (room.seats[0].bot || !!room.seats[0].ws), !!room.seats[1] && (room.seats[1].bot || !!room.seats[1].ws)],
      bot: !!room.botStyle, depthBB: room.depthBB, handsPlayed: room.history.length,
      hand: h ? publicView(h, seat) : null, legal: h ? legalFor(h, seat) : null,
      ready: [room.ready[0], room.ready[1]], over: room.over, net: [room.net[0], room.net[1]],
      waiting: !room.seats[1],
    }
  }
  function broadcast(room: Room) {
    room.last = Date.now()
    for (const i of [0, 1] as Seat[]) send(room.seats[i]?.ws ?? null, { t: 'view', view: view(room, i) })
  }
  const newCode = (): string => {
    for (;;) {
      const c = Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')
      if (!rooms.has(c)) return c
    }
  }
  const token = () => Array.from({ length: 24 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')

  function deal(room: Room) {
    if (room.over || !room.seats[0] || !room.seats[1]) return
    room.handNo++
    room.button = room.handNo === 1 ? (randomInt(2) as Seat) : other(room.button)
    room.ready = [false, false]
    room.hand = newHand({ handNo: room.handNo, button: room.button, stacks: [room.depthBB * BB, room.depthBB * BB], sb: BB / 2, bb: BB, rng: secureRng })
    afterChange(room)
  }

  function afterChange(room: Room) {
    const h = room.hand!
    if (h.finished) {
      room.history.push(rawFromState(h))
      room.net = [room.net[0] + h.result!.net[0], room.net[1] + h.result!.net[1]]
      room.ready = [!!room.seats[0]?.bot, !!room.seats[1]?.bot]
      if (room.ready[0] && room.ready[1]) scheduleDeal(room)
    }
    broadcast(room)
    if (!h.finished && h.toAct !== null && room.seats[h.toAct]?.bot) scheduleBot(room)
  }

  function scheduleDeal(room: Room) {
    clearTimeout(room.timer ?? undefined)
    room.timer = setTimeout(() => deal(room), 2500)
  }

  function scheduleBot(room: Room) {
    clearTimeout(room.timer ?? undefined)
    const wait = delay[0] + Math.random() * (delay[1] - delay[0])
    room.timer = setTimeout(() => {
      const h = room.hand
      if (!h || h.finished || h.toAct === null || !room.seats[h.toAct]?.bot || room.over) return
      let act: Action
      try {
        act = chooseAction(h, h.toAct, getStyle(room.botStyle!), secureRng)
      } catch {
        const la = legalActions(h)!
        act = la.canCheck ? { type: 'check' } : { type: 'fold' }
      }
      room.hand = applyAction(h, act)
      afterChange(room)
    }, wait)
  }

  function endSession(room: Room) {
    if (room.over) return
    room.over = true
    clearTimeout(room.timer ?? undefined)
    for (const i of [0, 1] as Seat[]) {
      send(room.seats[i]?.ws ?? null, { t: 'session', session: { you: i, names: [room.seats[0]?.name ?? '-', room.seats[1]?.name ?? '-'], hands: room.history } })
      send(room.seats[i]?.ws ?? null, { t: 'view', view: view(room, i) })
    }
  }

  // ------------------------------------------------------------ connections
  wss.on('error', () => {})
  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, ip: string) => {
    let room: Room | null = null
    let bad = 0
    let tokens = rate * 3
    let refilled = Date.now()
    const live = { alive: true }
    ws.on('error', () => {}) // a malformed or oversized frame must never take the server down
    ws.on('pong', () => { live.alive = true })
    const fail = (message: string) => {
      send(ws, { t: 'error', message })
      if (/not found|Could not rejoin|full/i.test(message) && ++bad > 8) ws.close(1008, 'Too many failed attempts')
    }

    ws.on('message', (raw) => {
      const now = Date.now()
      tokens = Math.min(rate * 3, tokens + ((now - refilled) / 1000) * rate)
      refilled = now
      if (tokens < 1) {
        ws.close(1008, 'Too many messages')
        return
      }
      tokens--
      let m: ClientMsg
      try {
        m = JSON.parse(raw.toString()) as ClientMsg
        if (!m || typeof m !== 'object' || typeof m.t !== 'string') return fail('Bad message')
      } catch {
        return fail('Bad message')
      }
      try {
        switch (m.t) {
          case 'create': {
            if (room) return fail('Already in a room')
            if (rooms.size >= MAX_ROOMS) return fail('Server is full, try again later')
            if ([...rooms.values()].filter((x) => x.ownerIp === ip && !x.over).length >= maxRoomsPerIp) return fail('Too many open rooms from your network')
            const depth = Math.round(Number(m.depthBB))
            if (!(depth >= 10 && depth <= 250)) return fail('Depth must be between 10 and 250 big blinds')
            const style = m.bot ? (STYLES.find((s) => s.id === m.bot)?.id ?? null) : null
            if (m.bot && !style) return fail('Unknown bot style')
            const r: Room = { code: newCode(), depthBB: depth, seats: [{ name: clean(m.name, 20) || 'Player 1', token: token(), ws, bot: false }, null], botStyle: style, hand: null, handNo: 0, button: 0, history: [], ready: [false, false], over: false, net: [0, 0], last: Date.now(), ownerIp: ip, timer: null }
            if (style) r.seats[1] = { name: `Bot (${getStyle(style).name})`, token: '', ws: null, bot: true }
            rooms.set(r.code, r)
            room = r
            send(ws, { t: 'joined', code: r.code, token: r.seats[0]!.token, seat: 0 })
            if (style) deal(r)
            else broadcast(r)
            return
          }
          case 'join': {
            if (room) return fail('Already in a room')
            const r = rooms.get(String(m.code).toUpperCase().trim())
            if (!r || r.over) return fail('Room not found')
            if (r.seats[1]) return fail('Room is full')
            r.seats[1] = { name: clean(m.name, 20) || 'Player 2', token: token(), ws, bot: false }
            room = r
            send(ws, { t: 'joined', code: r.code, token: r.seats[1].token, seat: 1 })
            deal(r)
            return
          }
          case 'rejoin': {
            const r = rooms.get(String(m.code).toUpperCase().trim())
            const seat = r ? ([0, 1] as Seat[]).find((i) => r.seats[i] && !r.seats[i]!.bot && r.seats[i]!.token === m.token) : undefined
            if (!r || seat === undefined) return fail('Could not rejoin: room expired')
            if (r.seats[seat]!.ws && r.seats[seat]!.ws !== ws) r.seats[seat]!.ws!.close()
            r.seats[seat]!.ws = ws
            room = r
            send(ws, { t: 'joined', code: r.code, token: m.token, seat })
            if (r.over) send(ws, { t: 'session', session: { you: seat, names: [r.seats[0]?.name ?? '-', r.seats[1]?.name ?? '-'], hands: r.history } })
            broadcast(r)
            return
          }
        }
        if (!room) return fail('Not in a room')
        const seat = seatOf(room, ws)
        if (seat === null) return fail('Not seated')
        switch (m.t) {
          case 'action': {
            const h = room.hand
            if (!h || h.finished || room.over) return fail('No hand in progress')
            if (h.toAct !== seat) return fail('Not your turn')
            const a = m.action
            if (!a || !['fold', 'check', 'call', 'raise'].includes(a.type)) return fail('Bad action')
            const act: Action = a.type === 'raise' ? { type: 'raise', to: Number.isFinite(a.to) ? Number(a.to) : undefined } : { type: a.type }
            room.hand = applyAction(h, act) // throws on an illegal action
            afterChange(room)
            return
          }
          case 'ready': {
            if (!room.hand?.finished || room.over) return
            room.ready[seat] = true
            if (room.ready[0] && room.ready[1]) deal(room)
            else broadcast(room)
            return
          }
          case 'end':
          case 'leave':
            endSession(room)
            if (m.t === 'leave') {
              room.seats[seat]!.ws = null
              room = null
            }
            return
        }
      } catch (e) {
        fail(e instanceof Error ? e.message : 'Error')
      }
    })
    const beat = setInterval(() => {
      if (!live.alive) return ws.terminate()
      live.alive = false
      ws.ping()
    }, 30_000)
    ws.on('close', () => {
      clearInterval(beat)
      if (!room) return
      const seat = seatOf(room, ws)
      if (seat !== null) {
        room.seats[seat]!.ws = null
        broadcast(room)
      }
    })
  })

  const sweep = setInterval(() => {
    for (const [c, r] of rooms) if (Date.now() - r.last > IDLE_MS) {
      clearTimeout(r.timer ?? undefined)
      rooms.delete(c)
    }
  }, 60_000)
  sweep.unref()

  await new Promise<void>((resolve) => server.listen(opts.port ?? 0, resolve))
  const port = (server.address() as { port: number }).port
  return {
    port, rooms,
    close: () => new Promise<void>((resolve) => {
      clearInterval(sweep)
      for (const r of rooms.values()) clearTimeout(r.timer ?? undefined)
      for (const c of wss.clients) c.terminate()
      wss.close()
      server.close(() => resolve())
    }),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8787)
  const list = process.env.ALLOWED_ORIGINS?.split(',').map((x) => x.trim()).filter(Boolean)
  void startServer({ port, allowedOrigins: list?.length ? list : null, trustProxy: process.env.TRUST_PROXY === '1' }).then((s) => {
    console.log(`Heads-up server on http://localhost:${s.port} (websocket at /ws)`)
    const stop = () => void s.close().then(() => process.exit(0))
    process.on('SIGTERM', stop)
    process.on('SIGINT', stop)
  })
}
