// Temporary, device-subnet-only relay for local WeChat development.
import nacl from 'tweetnacl'
import { randomBytes } from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import fs from 'node:fs'
import net from 'node:net'

const [address, config, portArg] = process.argv.slice(2)
const port = Number(portArg || 18088)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('预览端口无效')
const nic = Object.values(os.networkInterfaces()).flat().find(n => !n.internal && n.address === address)
if (!nic || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) throw Error('请选择本机无线局域网地址')
const subnet = new net.BlockList()
subnet.addSubnet(address, Math.max(24, Number(nic.cidr.split('/')[1])))
const pair = nacl.box.keyPair()
const base = '/wx-' + randomBytes(20).toString('hex')
const seen = new Map()
// Permit only routes used by the mini program. Backend guest authorization still applies.
const routes = {
  GET: [
    /^\/(ai\/status|catalog|recipes\/\d+|recommendation-preferences|plans\/entries)$/,
    /^\/plaza\/(home|filters|recipes|cooking-index|favorites)$/,
    /^\/nutrition\/(complete-recipes|recipes\/\d+)$/,
    /^\/energy\/(history|calibrations\/(current|history))$/,
    /^\/recipe-studio\/(library\/\d+|recipes(\/\d+(\/versions(\/\d+)?)?)?)$/
  ],
  POST: [
    /^\/(plan-sessions|plans\/entries(\/batch)?|banquet|food-recognition|wellness\/advice)$/,
    /^\/(recommendations|recommendation-preferences\/preview|recipes\/\d+\/substitutions)$/,
    /^\/ai\/(workbench|meal-suggestions|pantry-draft)$/,
    /^\/(energy\/estimate|nutrition\/summary|energy\/calibrations\/(review|reset|[a-f0-9-]{36}\/decision))$/,
    /^\/recipe-studio\/(generate|refine|import|nutrition|recipes|recipes\/\d+\/share)$/
  ],
  PUT: [/^\/(recommendation-preferences|energy\/profile|plaza\/favorites\/\d+|recipe-studio\/recipes\/\d+)$/],
  DELETE: [/^\/(plans\/entries\/[a-f0-9-]{36}|plaza\/favorites\/\d+|recipe-studio\/recipes\/\d+(\/share)?)$/]
}
const maxEnvelope = 8 * 1024 * 1024 // 4 MiB photo, base64 in JSON and again after sealing
const b64 = bytes => Buffer.from(bytes).toString('base64')
const decode = str => Buffer.from(str, 'base64')
async function forward(message) {
  const { path, method, data, header } = message
  if (typeof method !== 'string' || !Object.hasOwn(routes, method) ||
      typeof path !== 'string' || path.length > 8192 || /[\r\n#]/.test(path)) return { statusCode:403 }
  const pathname = path.split('?')[0]
  if (!routes[method].some(rule => rule.test(pathname))) return { statusCode:403 }
  const photo = pathname === '/food-recognition' || pathname === '/recipe-studio/import'
  const body = method === 'POST' || method === 'PUT' ? JSON.stringify(data) : undefined
  if (!photo && body && Buffer.byteLength(body) > 1024 * 1024) return { statusCode:413 }
  const headers = { 'Content-Type':'application/json' }
  for (const name of ['Authorization','X-Shiguang-AI-Key','X-Shiguang-Features']) {
    if (typeof header?.[name] === 'string') headers[name] = header[name]
  }
  const response = await fetch('http://127.0.0.1:8085/api' + path, {
    method, headers, redirect:'error', signal:AbortSignal.timeout(photo ? 135000 : 90000), body
  })
  const text = await response.text()
  if (!text) return { statusCode:response.status, data:null }
  try { return { statusCode:response.status, data:JSON.parse(text) } }
  catch { return { statusCode:response.ok ? 502 : response.status } }
}
let active = 0
const server = http.createServer(async (req,res) => {
  if (!subnet.check(req.socket.remoteAddress) || !req.url.startsWith(base + '/')) return res.writeHead(403).end()
  if (active >= 16) return res.writeHead(429).end()
  active++
  try {
    const path = req.url.slice(base.length)
    if (req.method === 'GET' && /^\/static\/[\w/-]+\.(jpg|png|jpeg|webp)$/.test(path)) {
      const image = await fetch('http://127.0.0.1:8085'+path, {redirect:'error', signal:AbortSignal.timeout(15000)})
      const buffer = Buffer.from(await image.arrayBuffer())
      res.writeHead(image.status, {'Content-Type':image.headers.get('content-type') || 'application/octet-stream'})
      return res.end(buffer)
    }
    if (req.method !== 'POST' || path !== '/api/sealed') return res.writeHead(403).end()
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      if ((size += chunk.length) > maxEnvelope) return res.writeHead(413).end()
      chunks.push(chunk)
    }
    const payload = JSON.parse(Buffer.concat(chunks).toString())
    const client = decode(payload.client)
    const bytes = nacl.box.open(decode(payload.body), decode(payload.nonce), client, pair.secretKey)
    if (!bytes) return res.writeHead(400).end()
    const message = JSON.parse(Buffer.from(bytes).toString())
    const now = Date.now()
    for (const [key,expires] of seen) {
      if (expires >= now) break
      seen.delete(key)
    }
    if (!Number.isFinite(message.time) || Math.abs(message.time-now)>300000 || seen.has(b64(client))) return res.writeHead(409).end()
    seen.set(b64(client),now+610000)
    const result = await forward(message).catch(error => ({statusCode:error.name === 'TimeoutError' ? 504 : 502}))
    const nonce = randomBytes(24)
    const body = nacl.box(Buffer.from(JSON.stringify(result)), nonce, client, pair.secretKey)
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify({nonce:b64(nonce),body:b64(body)}))
  } catch (error) {
    if (!res.headersSent && !res.destroyed) res.writeHead(error.name === 'TimeoutError' ? 504 : 400).end()
  }
  finally { active-- }
})
server.listen(port,address,()=>{
  fs.writeFileSync(config,JSON.stringify({root:'http://'+address+':'+port+base+'/api', publicKey:b64(pair.publicKey)}),{flag:'wx'})
  console.log('Phone preview ready for two hours',process.pid)
  setTimeout(()=>server.close(),7200000)
})
