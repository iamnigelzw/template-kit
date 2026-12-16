// Local preview of dist/<theme>/ that behaves like a cPanel server: clean URLs, the 404 page, a mock
// /contact.php, and the security headers from the built .htaccess (so CSP problems show up locally).
//   node core/scripts/serve.mjs [theme] [port]     default: the first theme, port 4173
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { builtBase } from './lib.mjs'

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const args = process.argv.slice(2)
const port = Number(args.find(arg => /^\d+$/.test(arg)) ?? 4173)
const built = fs.existsSync(path.join(kit, 'dist')) ? fs.readdirSync(path.join(kit, 'dist')).sort() : []
const theme = args.find(arg => !/^\d+$/.test(arg)) ?? built[0]
const dist = path.join(kit, 'dist', theme ?? '')
if (!theme || !fs.existsSync(path.join(dist, 'index.html'))) {
  console.error(`dist/${theme ?? '<theme>'}/ is not built. Run \`pnpm build ${theme ?? ''}\` first.`)
  process.exit(1)
}
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8' }

// Pull `Header always set Name "value"` lines out of .htaccess (HSTS is HTTPS-only, so skipped).
// A subfolder build (--base=/uni) is previewed at http://localhost:4173/uni/, as it will be served
const base = builtBase(dist)
const headers = {}
for (const [, name, value] of fs.readFileSync(path.join(dist, '.htaccess'), 'utf8').matchAll(/^\s*Header always set ([\w-]+) "([^"]*)"/gm)) {
  if (name !== 'Strict-Transport-Security') headers[name] = value.replace(/; upgrade-insecure-requests/, '')
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (base) {
    if (url.pathname === '/') { res.writeHead(302, { Location: `${base}/` }); return res.end() }
    if (url.pathname !== base && !url.pathname.startsWith(`${base}/`)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(`Outside ${base}/: this build only serves that subfolder.`) }
    url.pathname = url.pathname.slice(base.length) || '/'
  }
  // There is no PHP locally: answer the contact form like contact.php would, without sending mail.
  if (url.pathname === '/contact.php' && req.method === 'POST') {
    let size = 0
    req.on('data', chunk => { size += chunk.length })
    req.on('end', () => {
      console.log(`[contact.php mock] received ${size} bytes; no email sent`)
      if ((req.headers.accept ?? '').includes('application/json')) {
        res.writeHead(200, { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ ok: true, message: 'Thanks, your message has been sent. We will reply by email. (Local preview: nothing was sent.)' }))
      } else {
        res.writeHead(303, { Location: `${base}/message-sent` })
        res.end()
      }
    })
    return
  }
  let rel = decodeURIComponent(url.pathname)
  if (rel.endsWith('/') && rel !== '/') { res.writeHead(301, { Location: base + rel.slice(0, -1) }); return res.end() }
  if (rel === '/') rel = '/index.html'
  let file = path.join(dist, rel)
  if (!file.startsWith(dist)) { res.writeHead(400); return res.end() }
  if (!path.extname(file) && fs.existsSync(`${file}.html`)) file = `${file}.html`
  let status = 200
  // dist/ is wiped at the start of each rebuild: answer 503 until it's back
  if (!fs.existsSync(path.join(dist, '404.html'))) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '1' }); return res.end('Rebuilding, refresh in a moment.') }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory() || path.basename(file).startsWith('.') || file.endsWith('.php')) { file = path.join(dist, '404.html'); status = 404 }
  res.writeHead(status, { ...headers, 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' })
  // A file can vanish mid-rebuild (pnpm dev): end the response instead of crashing the preview
  fs.createReadStream(file).on('error', () => { res.end() }).pipe(res)
}).on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try: pnpm serve ${theme} ${port + 1}` : error.message)
  process.exit(1)
}).listen(port, () => console.log(`Previewing dist/${theme}/ at http://localhost:${port}${base}/`))
