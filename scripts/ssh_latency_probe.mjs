#!/usr/bin/env bun
/**
 * Measure SSH keystroke RTT through SelfOS backend WebSocket.
 * Usage: bun scripts/ssh_latency_probe.mjs [apiBase] [sshHost] [sshPort]
 */
const apiBase = process.argv[2] ?? 'http://127.0.0.1:8070'
const sshHost = process.argv[3] ?? '127.0.0.1'
const sshPort = Number(process.argv[4] ?? 2222)
const needle = `SELFOS_LAT_${Date.now()}`

function wsUrl(sessionId) {
  const u = new URL(apiBase)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.pathname = `/ws/ssh/${sessionId}`
  u.search = ''
  return u.toString()
}

function decodeBinary(buf) {
  const bytes = new Uint8Array(buf)
  if (bytes.length === 0) return ''
  // [tag, ...payload]
  const start = bytes[0] === 0 || bytes[0] === 1 ? 1 : 0
  return new TextDecoder().decode(bytes.subarray(start))
}

const createRes = await fetch(`${apiBase}/api/v1/ssh-sessions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    label: 'latency-probe',
    host: sshHost,
    port: sshPort,
    username: 'root',
    password: 'root',
  }),
})
if (!createRes.ok) {
  console.error('create session failed', createRes.status, await createRes.text())
  process.exit(1)
}
const session = await createRes.json()
console.log('session', session.id, 'status', session.status)

const ws = new WebSocket(wsUrl(session.id))
ws.binaryType = 'arraybuffer'

let combined = ''
let connected = false
const samples = []

const waitConnected = new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('connect timeout')), 15_000)
  ws.addEventListener('open', () => console.log('ws open', wsUrl(session.id)))
  ws.addEventListener('error', (e) => reject(e.error ?? new Error('ws error')))
  ws.addEventListener('message', (ev) => {
    if (ev.data instanceof ArrayBuffer) {
      combined += decodeBinary(ev.data)
      return
    }
    let msg
    try {
      msg = JSON.parse(String(ev.data))
    } catch {
      return
    }
    if (msg.type === 'connected') {
      connected = true
      clearTimeout(t)
      resolve()
    }
    if (msg.type === 'error') {
      clearTimeout(t)
      reject(new Error(msg.message))
    }
    if (msg.type === 'stdout' || msg.type === 'stderr') {
      // base64 fallback
      const bin = atob(msg.data)
      combined += bin
    }
  })
})

await waitConnected
console.log('ssh connected')

// drain prompt a bit
await Bun.sleep(300)

async function measureOnce(i) {
  const token = `${needle}_${i}`
  const cmd = `echo ${token}\n`
  const start = performance.now()
  combined = ''
  ws.send(new TextEncoder().encode(cmd))

  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (combined.includes(token)) {
      const ms = performance.now() - start
      samples.push(ms)
      return ms
    }
    await Bun.sleep(2)
  }
  throw new Error(`timeout waiting for ${token}, got: ${JSON.stringify(combined.slice(-200))}`)
}

for (let i = 0; i < 10; i++) {
  const ms = await measureOnce(i)
  console.log(`sample ${i + 1}: ${ms.toFixed(1)} ms`)
  await Bun.sleep(50)
}

samples.sort((a, b) => a - b)
const avg = samples.reduce((a, b) => a + b, 0) / samples.length
const p50 = samples[Math.floor(samples.length / 2)]
const p95 = samples[Math.floor(samples.length * 0.95)]
console.log(
  JSON.stringify(
    {
      samples: samples.map((s) => Number(s.toFixed(1))),
      avg_ms: Number(avg.toFixed(1)),
      p50_ms: Number(p50.toFixed(1)),
      p95_ms: Number(p95.toFixed(1)),
      min_ms: Number(samples[0].toFixed(1)),
      max_ms: Number(samples[samples.length - 1].toFixed(1)),
    },
    null,
    2,
  ),
)

ws.close()
await fetch(`${apiBase}/api/v1/ssh-sessions/${session.id}`, { method: 'DELETE' }).catch(() => {})
process.exit(0)
