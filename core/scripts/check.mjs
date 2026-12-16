// Pre-deploy checks on dist/<theme>/. Run after a build; exits 1 on any problem.
//   node core/scripts/check.mjs            check every built theme
//   node core/scripts/check.mjs meridian   check one
//  - every internal link, form action and #anchor resolves to a page and an existing id
//  - every referenced asset exists (HTML, srcset and CSS)
//  - no inline <script>, inline event handlers, style="" or javascript: URLs (the CSP blocks them)
//  - every <img> has alt, every page has one <h1> and a <title>, ids are unique per page
//  - a subfolder build (--base=/uni) has no root URL that escapes the subfolder
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { builtBase } from './lib.mjs'

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const distRoot = path.join(kit, 'dist')
const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const themes = requested.length ? requested : (fs.existsSync(distRoot) ? fs.readdirSync(distRoot, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name) : [])
if (!themes.length) { console.error('Nothing to check: run `pnpm build` first.'); process.exit(1) }

let failed = 0
for (const theme of themes) {
  const dist = path.join(distRoot, theme)
  if (!fs.existsSync(dist)) { console.error(`[${theme}] not built: run \`pnpm build ${theme}\` first.`); failed++; continue }
  const pages = fs.readdirSync(dist).filter(name => name.endsWith('.html'))
  const html = Object.fromEntries(pages.map(name => [name, fs.readFileSync(path.join(dist, name), 'utf8')]))
  const ids = Object.fromEntries(pages.map(name => [name, [...html[name].matchAll(/\sid="([^"]+)"/g)].map(m => m[1])]))
  const problems = []
  const fail = (page, message) => problems.push(`${page}: ${message}`)
  const pageFor = route => (route === '/' ? 'index.html' : `${route.replace(/^\//, '')}.html`)
  // A subfolder build: /uni/about -> /about, and a root URL outside /uni/ is a problem (null)
  const base = builtBase(dist)
  const local = url => (!base || !url.startsWith('/') ? url : url === base || url.startsWith(`${base}/`) ? url.slice(base.length) || '/' : null)

  for (const page of pages) {
    const doc = html[page]
    const dupes = ids[page].filter((id, i, all) => all.indexOf(id) !== i)
    if (dupes.length) fail(page, `duplicate ids: ${[...new Set(dupes)].join(', ')}`)
    if ((doc.match(/<h1[\s>]/g) ?? []).length !== 1) fail(page, 'should have exactly one <h1>')
    if (!/<title>[^<]+<\/title>/.test(doc)) fail(page, 'missing <title>')
    for (const m of doc.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>/g)) fail(page, `inline script: ${m[0]}`)
    for (const m of doc.matchAll(/\s(on[a-z]+)=["']/g)) fail(page, `inline event handler ${m[1]}`)
    if (/\sstyle=["']/.test(doc) || /<style[\s>]/.test(doc)) fail(page, 'inline style (blocked by CSP style-src)')
    if (/javascript:/i.test(doc)) fail(page, 'javascript: URL')
    for (const m of doc.matchAll(/<img\b[^>]*>/g)) if (!/\salt=/.test(m[0])) fail(page, `img without alt: ${m[0]}`)

    for (const [, attr, original] of doc.matchAll(/\s(href|src|action)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:|data:)/.test(original)) continue
      const url = local(original)
      if (url === null) { fail(page, `${attr} ${original} is outside the base ${base}/`); continue }
      const [route, anchor] = url.split('#')
      if (!route) { if (anchor && !ids[page].includes(anchor)) fail(page, `missing #${anchor}`); continue }
      if (path.extname(route)) { if (!fs.existsSync(path.join(dist, route))) fail(page, `missing file ${route}`); continue }
      const target = pageFor(route)
      if (!html[target]) { fail(page, `${attr} to missing page ${route}`); continue }
      if (anchor && !ids[target].includes(anchor)) fail(page, `link to ${url}: no id="${anchor}" on ${route}`)
    }
    for (const [, list] of doc.matchAll(/\s(?:srcset|imagesrcset)="([^"]+)"/g)) {
      for (const original of list.split(',').map(entry => entry.trim().split(/\s+/)[0])) {
        const url = local(original)
        if (url === null) fail(page, `srcset ${original} is outside the base ${base}/`)
        else if (url.startsWith('/') && !fs.existsSync(path.join(dist, url))) fail(page, `missing srcset file ${url}`)
      }
    }
  }

  const cssDir = path.join(dist, 'assets', 'css')
  const css = fs.readdirSync(cssDir).map(name => fs.readFileSync(path.join(cssDir, name), 'utf8')).join('')
  for (const [, original] of css.matchAll(/url\(['"]?(\/[^'")]+)['"]?\)/g)) {
    const url = local(original)
    if (url === null) problems.push(`css: ${original} is outside the base ${base}/`)
    else if (!fs.existsSync(path.join(dist, url))) problems.push(`css: missing ${url}`)
  }

  if (problems.length) {
    console.error(`[${theme}]\n  ${problems.join('\n  ')}\n  ${problems.length} problem(s)`)
    failed++
  } else {
    console.log(`[${theme}] OK: ${pages.length} pages${base ? ` for the subfolder ${base}/` : ''}; links, anchors, assets and CSP rules check out.`)
  }
}
if (failed) process.exit(1)
