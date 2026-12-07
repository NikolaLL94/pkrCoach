import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import type { ClientMsg, RoomView, ServerMsg, SessionData } from '../src/engine/mp'
import { analyseSeat, replay } from '../src/engine/mp'
import { mulberry32 } from '../src/engine/cards'
import { startServer } from './index'
import type { RunningServer } from './index'

let srv: RunningServer
beforeAll(async () => {
  srv = await startServer({ port: 0, staticDir: null, botDelay: [0, 5] })
})
afterAll(async () => {
  await srv.close()
})

class Client {
  ws: WebSocket
  msgs: ServerMsg[] = []
  view: RoomView | null = null
  session: SessionData | null = null
  seat = -1
  code = ''
  token = ''
  constructor(port: number) {
    this.ws = new WebSocket(`ws://localhost:${port}/ws`)
    this.ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMsg
      this.msgs.push(m)
      if (m.t === 'view') this.view = m.view
      if (m.t === 'session') this.session = m.session
      if (m.t === 'joined') Object.assign(this, { seat: m.seat, code: m.code, token: m.token })
    })
  }
  open() { return new Promise<void>((r) => this.ws.once('open', () => r())) }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)) }
  async until(f: () => boolean, ms = 8000) {
    const t = Date.now()
    while (!f()) {
      if (Date.now() - t > ms) throw new Error('timeout waiting; last msgs ' + JSON.stringify(this.msgs.slice(-2)).slice(0, 300))
      await new Promise((r) => setTimeout(r, 10))
    }
  }
  lastError() { return [...this.msgs].reverse().find((m) => m.t === 'error') }
}
const connect = async () => { const c = new Client(srv.port); await c.open(); return c }

describe('two human players', () => {
  it('hides the opponent cards, enforces turns, and returns both hands after the session', async () => {
    const a = await connect()
    const b = await connect()
    a.send({ t: 'create', name: 'Alice', depthBB: 50, bot: null })
    await a.until(() => !!a.code && !!a.view)
    expect(a.view!.waiting).toBe(true)
    b.send({ t: 'join', code: a.code.toLowerCase(), name: 'Bob' })
    await a.until(() => !!a.view?.hand && !!b.view?.hand)

    // privacy: each sees only their own hole cards, and no deck is on the wire
    expect(a.view!.hand!.players[a.seat]!.hole).not.toBeNull()
    expect(a.view!.hand!.players[1 - a.seat]!.hole).toBeNull()
    expect(b.view!.hand!.players[a.seat]!.hole).toBeNull()
    expect(JSON.stringify(a.msgs)).not.toContain('"deck"')
    expect(a.view!.names).toEqual(['Alice', 'Bob'])

    // out-of-turn and illegal actions are rejected without changing the hand
    const toAct = a.view!.hand!.toAct!
    const waiter = toAct === a.seat ? b : a
    const actor = toAct === a.seat ? a : b
    waiter.send({ t: 'action', action: { type: 'fold' } })
    await waiter.until(() => waiter.lastError()?.t === 'error')
    expect(a.view!.hand!.actions.length).toBe(0)
    actor.send({ t: 'action', action: { type: 'check' } }) // facing the blind: illegal for the button
    await actor.until(() => actor.lastError()?.t === 'error')

    // play three hands by folding, then end the session
    for (let i = 0; i < 3; i++) {
      await a.until(() => !!a.view?.hand && !a.view.hand.finished && !!a.view.legal || !!b.view?.legal)
      const p = a.view!.legal ? a : b
      p.send({ t: 'action', action: { type: 'fold' } })
      await a.until(() => a.view!.hand!.finished && b.view!.hand!.finished && a.view!.handsPlayed === i + 1)
      a.send({ t: 'ready' })
      b.send({ t: 'ready' })
      if (i < 2) await a.until(() => a.view!.hand!.handNo === i + 2 && !a.view!.hand!.finished)
    }
    a.send({ t: 'end' })
    await a.until(() => !!a.session && !!b.session)
    expect(a.session!.hands.length).toBe(3)
    expect(b.session!.you).toBe(1 - a.session!.you)
    for (const h of a.session!.hands) {
      expect(h.hole[0]).toHaveLength(2)
      expect(h.hole[1]).toHaveLength(2)
      expect(h.net[0] + h.net[1]).toBe(0)
      // replaying the recorded actions reproduces the result
      expect(replay(h).final.result!.net).toEqual(h.net)
    }
    // chips: each fold loses the blind that player posted
    expect(a.view!.net[0] + a.view!.net[1]).toBe(0)
    a.ws.close(); b.ws.close()
  })

  it('lets a disconnected player rejoin with their token', async () => {
    const a = await connect()
    const b = await connect()
    a.send({ t: 'create', name: 'A', depthBB: 30, bot: null })
    await a.until(() => !!a.code)
    b.send({ t: 'join', code: a.code, name: 'B' })
    await b.until(() => !!b.view?.hand)
    const hole = b.view!.hand!.players[1].hole
    b.ws.close()
    await a.until(() => a.view!.online[1] === false)
    const b2 = await connect()
    b2.send({ t: 'rejoin', code: a.code, token: b.token })
    await b2.until(() => !!b2.view?.hand)
    expect(b2.seat).toBe(1)
    expect(b2.view!.hand!.players[1].hole).toEqual(hole)
    const bad = await connect()
    bad.send({ t: 'rejoin', code: a.code, token: 'WRONG' })
    await bad.until(() => bad.lastError()?.t === 'error')
    for (const c of [a, b2, bad]) c.ws.close()
  })

  it('rejects bad input', async () => {
    const a = await connect()
    a.send({ t: 'create', name: 'X', depthBB: 5, bot: null })
    await a.until(() => !!a.lastError())
    a.send({ t: 'join', code: 'ZZZZZ', name: 'Y' })
    await a.until(() => a.msgs.filter((m) => m.t === 'error').length >= 2)
    a.ws.send('not json')
    await a.until(() => a.msgs.filter((m) => m.t === 'error').length >= 3)
    a.ws.close()
  })
})

describe('practice room against a bot', () => {
  it('plays hands with the bot and produces an analysable session', async () => {
    const c = await connect()
    c.send({ t: 'create', name: 'Hero', depthBB: 40, bot: 'reg' })
    await c.until(() => !!c.view?.hand)
    expect(c.view!.bot).toBe(true)
    for (let i = 0; i < 4; i++) {
      await c.until(() => !!c.view && c.view.hand!.handNo === i + 1 && (c.view.hand!.finished || !!c.view.legal))
      while (!c.view!.hand!.finished) {
        const la = c.view!.legal
        if (la) c.send({ t: 'action', action: la.canCheck ? { type: 'check' } : la.canCall ? { type: 'call' } : { type: 'fold' } })
        await new Promise((r) => setTimeout(r, 30))
        await c.until(() => c.view!.hand!.finished || !!c.view!.legal)
      }
      await c.until(() => c.view!.ready[1])
      c.send({ t: 'ready' })
      await c.until(() => c.view!.hand!.handNo === i + 2 || i === 3, 6000)
    }
    c.send({ t: 'end' })
    await c.until(() => !!c.session)
    const hands = c.session!.hands
    expect(hands.length).toBeGreaterThanOrEqual(4)
    const res = await analyseSeat(hands, c.session!.you, mulberry32(7))
    expect(res.records.length).toBe(hands.length)
    expect(res.decisions).toBeGreaterThan(0)
    for (const r of res.records) {
      expect(r.hole[0]).toHaveLength(2)
      expect(r.heroNet).toBe(hands.find((h) => `${h.id}-p${c.session!.you}` === r.id)!.net[c.session!.you])
    }
    c.ws.close()
  }, 120000)
})

// ---------------------------------------------------------------- hardening
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const get = (port: number, p: string, method = 'GET') =>
  new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = http.request({ host: 'localhost', port, path: p, method, agent: false }, (res) => {
      let body = ''
      res.on('data', (d) => (body += d))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })

describe('hardening', () => {
  let dir = ''
  let hs: RunningServer
  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hu-static-'))
    fs.mkdirSync(path.join(dir, 'public'))
    fs.writeFileSync(path.join(dir, 'public', 'index.html'), '<!doctype html><title>app</title>')
    fs.writeFileSync(path.join(dir, 'secret-outside.txt'), 'x')
    fs.writeFileSync(path.join(dir, 'public', 'a.js'), 'console.log(1)')
    hs = await startServer({ port: 0, staticDir: path.join(dir, 'public'), botDelay: [0, 5], msgsPerSec: 5, maxConnsPerIp: 4, maxRoomsPerIp: 2 })
  })
  afterAll(async () => {
    await hs.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const alive = async () => (await get(hs.port, '/health')).status === 200

  it('survives a malformed URL escape (used to crash the process)', async () => {
    expect((await get(hs.port, '/%')).status).toBe(400)
    expect((await get(hs.port, '/%E0%A4%A')).status).toBe(400)
    expect(await alive()).toBe(true)
  })
  it('does not serve files outside the static folder', async () => {
    for (const p of ['/../secret-outside.txt', '/%2e%2e/secret-outside.txt', '/..%2fsecret-outside.txt', '/a/../../secret-outside.txt']) {
      const r = await get(hs.port, p)
      expect(r.body, p).not.toBe('x')
    }
    expect((await get(hs.port, '/a.js')).body).toBe('console.log(1)')
  })
  it('sets security headers and rejects non-GET methods', async () => {
    const r = await get(hs.port, '/a.js')
    expect(r.headers['content-security-policy']).toContain("default-src 'self'")
    expect(r.headers['x-content-type-options']).toBe('nosniff')
    expect((await get(hs.port, '/a.js', 'POST')).status).toBe(405)
  })
  it('survives an oversized websocket frame (used to crash the process)', async () => {
    const w = new WebSocket(`ws://localhost:${hs.port}/ws`)
    w.on('error', () => {})
    await new Promise<void>((r) => w.once('open', () => r()))
    w.send('x'.repeat(20000))
    await new Promise((r) => setTimeout(r, 300))
    expect(await alive()).toBe(true)
  })
  it('disconnects a client that floods messages', async () => {
    const c = await new Promise<WebSocket>((r) => { const w = new WebSocket(`ws://localhost:${hs.port}/ws`); w.on('error', () => {}); w.once('open', () => r(w)) })
    const closed = new Promise<number>((r) => c.once('close', (code) => r(code)))
    for (let i = 0; i < 60; i++) c.send('{"t":"ready"}')
    expect(await closed).toBe(1008)
  })
  it('limits connections and open rooms per address', async () => {
    const socks: WebSocket[] = []
    for (let i = 0; i < 4; i++) {
      const w = new WebSocket(`ws://localhost:${hs.port}/ws`)
      w.on('error', () => {})
      await new Promise<void>((r) => w.once('open', () => r()))
      socks.push(w)
    }
    const fifth = new WebSocket(`ws://localhost:${hs.port}/ws`)
    const refused = await new Promise<boolean>((r) => { fifth.on('error', () => r(true)); fifth.once('open', () => r(false)) })
    expect(refused).toBe(true)
    // two rooms allowed, the third is refused
    const msgs: ServerMsg[] = []
    socks[0]!.on('message', (d) => msgs.push(JSON.parse(d.toString())))
    // one socket can only hold one room, so use separate sockets
    for (const s of socks.slice(1, 4)) s.on('message', (d) => msgs.push(JSON.parse(d.toString())))
    socks[0]!.send(JSON.stringify({ t: 'create', name: 'a', depthBB: 20, bot: null }))
    socks[1]!.send(JSON.stringify({ t: 'create', name: 'b', depthBB: 20, bot: null }))
    socks[2]!.send(JSON.stringify({ t: 'create', name: 'c', depthBB: 20, bot: null }))
    await new Promise((r) => setTimeout(r, 400))
    expect(msgs.filter((m) => m.t === 'error' && /Too many open rooms/.test(m.message)).length).toBe(1)
    for (const s of socks) s.close()
  })
  it('rejects websocket connections from other websites', async () => {
    const w = new WebSocket(`ws://localhost:${hs.port}/ws`, { headers: { origin: 'https://evil.example' } })
    const refused = await new Promise<boolean>((r) => { w.on('error', () => r(true)); w.once('open', () => r(false)) })
    expect(refused).toBe(true)
    const ok = new WebSocket(`ws://localhost:${hs.port}/ws`, { headers: { origin: `http://localhost:${hs.port}` } })
    const opened = await new Promise<boolean>((r) => { ok.on('error', () => r(false)); ok.once('open', () => r(true)) })
    expect(opened).toBe(true)
    ok.close()
  })
})
