// Starts the game server and the web dev server together: `npm run dev`.
import { spawn } from 'node:child_process'
const isWin = process.platform === 'win32'
const run = (cmd, args) => spawn(isWin ? `${cmd}.cmd` : cmd, args, { stdio: 'inherit', shell: isWin })
const server = run('npx', ['tsx', 'server/index.ts'])
const web = run('npx', ['vite'])
const stop = () => { server.kill(); web.kill() }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
server.on('exit', (c) => { if (c) console.error('Game server stopped with code', c); web.kill() })
web.on('exit', () => server.kill())
