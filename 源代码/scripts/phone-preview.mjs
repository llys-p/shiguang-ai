import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { fileURLToPath } from 'node:url'

const address = process.argv[2]
const port = Number(process.argv[3] || 8081)
const apiPort = Number(process.argv[4] || 8080)
const localAddresses = Object.values(os.networkInterfaces()).flat().filter(Boolean).map(item => item.address)
if (net.isIP(address) !== 4 || !localAddresses.includes(address) || !Number.isInteger(port) || port < 1024 || port > 65535 ||
    !Number.isInteger(apiPort) || apiPort < 1024 || apiPort > 65535) {
  throw new Error('请输入本机局域网 IPv4 地址、预览端口和后端端口。')
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../frontend/dist/build/h5')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }

http.createServer((req, res) => {
  let pathname
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname) }
  catch { res.writeHead(400).end(); return }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    const upstream = http.request({ hostname: '127.0.0.1', port: apiPort, path: req.url,
      method: req.method, headers: { ...req.headers, host: `127.0.0.1:${apiPort}` } }, response => {
      res.writeHead(response.statusCode || 502, response.headers)
      response.pipe(res)
    })
    upstream.on('error', () => res.writeHead(502).end('Local API unavailable'))
    req.pipe(upstream)
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return }
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404).end(); return }
    res.writeHead(200, { 'content-type': (types[path.extname(file).toLowerCase()] || 'application/octet-stream') +
      (['.html', '.js', '.css', '.json'].includes(path.extname(file).toLowerCase()) ? '; charset=utf-8' : ''),
      'cache-control': 'no-store' })
    if (req.method === 'HEAD') { res.end(); return }
    fs.createReadStream(file).pipe(res)
  })
}).listen(port, address, () => {
  process.stdout.write(`手机浏览器打开 http://${address}:${port}/index.html\n保持此窗口与本机后端运行。\n`)
})
