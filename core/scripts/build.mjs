// Builds one or more themes into dist/<theme>/ (upload the contents of that folder to public_html/).
//
//   node core/scripts/build.mjs                 build every theme in themes/
//   node core/scripts/build.mjs meridian        build one theme
//   node core/scripts/build.mjs meridian --watch   rebuild on every change in core/ or the theme
//
// Lookup order: a file in themes/<theme>/ wins over the same file in core/ (partials, icons, public files).
//
// Template syntax (pages, partials and core/layouts/base.html):
//   ---front matter---   title, description, path, preload, noindex, bodyClass
//   {{> name}}           insert partials/name.html (rendered with the same data)
//   {{icon name [size] [class="x"]}}   inline Lucide icon from icons/name.svg (default 24px)
//   {{current /path}}    prints aria-current="page" when the page being built is /path
//   {{key}}              value from the page front matter or site.json, HTML-escaped
//   {{{key}}}            the same value, inserted raw (only for HTML the build itself produces)

import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const core = path.join(kit, 'core')
const themesDir = path.join(kit, 'themes')
const read = file => fs.readFileSync(file, 'utf8')
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 10)
const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const allThemes = () => fs.readdirSync(themesDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(themesDir, entry.name, 'theme.json')))
  .map(entry => entry.name)
  .sort()

function parsePage(file) {
  const text = read(file)
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) throw new Error(`${file}: missing front matter`)
  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    const i = line.indexOf(':')
    if (i > 0) data[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { data, body: text.slice(match[0].length) }
}

function copyDir(from, to) {
  if (!fs.existsSync(from)) return
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name)
    const b = path.join(to, entry.name)
    if (entry.isDirectory()) copyDir(a, b)
    else fs.copyFileSync(a, b)
  }
}

function fingerprint(file, ext) {
  const name = `main.${hash(read(file))}.${ext}`
  fs.renameSync(file, path.join(path.dirname(file), name))
  return `/assets/${ext}/${name}`
}

// A PHP expression that evaluates to the given JSON value (single-quoted, so nothing is interpolated).
const phpValue = value => `json_decode('${JSON.stringify(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', true)`

export function buildTheme(theme) {
  const started = Date.now()
  const themeDir = path.join(themesDir, theme)
  if (!fs.existsSync(path.join(themeDir, 'theme.json'))) throw new Error(`Unknown theme "${theme}" (themes: ${allThemes().join(', ')})`)
  const meta = JSON.parse(read(path.join(themeDir, 'theme.json')))
  const site = JSON.parse(read(path.join(themeDir, 'site.json')))
  const dist = path.join(kit, 'dist', theme)
  const find = (...parts) => [path.join(themeDir, ...parts), path.join(core, ...parts)].find(file => fs.existsSync(file))

  fs.rmSync(dist, { recursive: true, force: true })
  copyDir(path.join(core, 'public'), dist)
  copyDir(path.join(themeDir, 'public'), dist)

  // Fonts: self-hosted from @fontsource packages listed in theme.json
  const fontDir = path.join(dist, 'assets', 'fonts')
  fs.mkdirSync(fontDir, { recursive: true })
  const fontPreloads = []
  for (const font of meta.fonts ?? []) {
    const from = path.join(kit, 'node_modules', ...font.package.split('/'), 'files', font.file)
    if (!fs.existsSync(from)) throw new Error(`Font file not found: ${font.package}/files/${font.file} (run pnpm install, or add the package)`)
    fs.copyFileSync(from, path.join(fontDir, font.file))
    if (font.preload !== false) fontPreloads.push(`<link rel="preload" href="/assets/fonts/${font.file}" as="font" type="font/woff2" crossorigin>`)
  }

  // CSS: the theme's main.css through the Tailwind CLI (scans the theme and core for utilities, minifies)
  const cssOut = path.join(dist, 'assets', 'css', 'main.css')
  execFileSync(process.execPath, [path.join(kit, 'node_modules', '@tailwindcss', 'cli', 'dist', 'index.mjs'), '-i', path.join(themeDir, 'css', 'main.css'), '-o', cssOut, '--minify'], { cwd: kit, stdio: ['ignore', 'ignore', 'pipe'] })
  const css = fingerprint(cssOut, 'css')

  // JS: core behaviour, then the theme's own file if it has one
  const jsOut = path.join(dist, 'assets', 'js', 'main.js')
  fs.mkdirSync(path.dirname(jsOut), { recursive: true })
  const scripts = [path.join(core, 'js', 'core.js'), path.join(themeDir, 'js', 'theme.js')].filter(file => fs.existsSync(file))
  fs.writeFileSync(jsOut, scripts.map(read).join('\n'))
  const js = fingerprint(jsOut, 'js')

  const iconCache = new Map()
  const icon = args => {
    const [, name, size = '24', cls = ''] = args.match(/^([a-z0-9-]+)(?:\s+(\d+))?(?:\s+class="([^"]*)")?$/) ?? []
    if (!name) throw new Error(`Bad icon tag: {{icon ${args}}}`)
    if (!iconCache.has(name)) {
      const file = find('icons', `${name}.svg`)
      if (!file) throw new Error(`Unknown icon "${name}" (add icons/${name}.svg from lucide.dev)`)
      iconCache.set(name, read(file).trim())
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-${name}${cls ? ` ${cls}` : ''}" aria-hidden="true" focusable="false">${iconCache.get(name)}</svg>`
  }

  const render = (template, data, depth = 0) => {
    if (depth > 10) throw new Error('Partials nested too deeply')
    let out = template.replace(/\{\{>\s*([a-z0-9-]+)\s*\}\}/g, (_, name) => {
      const file = find('partials', `${name}.html`)
      if (!file) throw new Error(`Unknown partial "${name}"`)
      return render(read(file).trim(), data, depth + 1)
    })
    out = out.replace(/\{\{icon\s+([^}]+?)\s*\}\}/g, (_, args) => icon(args))
    out = out.replace(/\{\{current\s+(\/[^}\s]*)\s*\}\}/g, (_, route) => (data.path === route || (route !== '/' && data.path?.startsWith(`${route}/`)) ? ' aria-current="page"' : ''))
    out = out.replace(/\{\{\{\s*([a-zA-Z0-9_]+)\s*\}\}\}/g, (_, key) => {
      if (!(key in data)) throw new Error(`Unknown variable {{{${key}}}}`)
      return data[key]
    })
    out = out.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
      if (!(key in data) || typeof data[key] === 'object') throw new Error(`Unknown variable {{${key}}}`)
      return escapeHtml(data[key])
    })
    return out
  }

  // Favicons and social image: only link what the theme actually ships
  const has = file => fs.existsSync(path.join(dist, file))
  const iconTags = [
    has('favicon.ico') && '<link rel="icon" href="/favicon.ico" sizes="32x32">',
    has('favicon.svg') && '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    has('apple-touch-icon.png') && '<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">',
    '<link rel="manifest" href="/manifest.webmanifest">',
  ].filter(Boolean).join('\n  ')
  const ogImage = site.ogImage && has(site.ogImage) ? site.ogImage : ''

  const topics = site.contact?.topics ?? []
  const topicOptions = topics.map(topic => `<option>${escapeHtml(topic)}</option>`).join('')

  const layout = read(path.join(core, 'layouts', 'base.html'))
  const sitemap = []
  let pageCount = 0
  const pagesDir = path.join(themeDir, 'pages')
  for (const file of fs.readdirSync(pagesDir).filter(name => name.endsWith('.html'))) {
    const { data: page, body } = parsePage(path.join(pagesDir, file))
    const pageUrl = page.path ? `${site.url}${page.path === '/' ? '' : page.path}` : site.url
    const data = {
      lang: 'en',
      locale: 'en_US',
      bodyClass: '',
      colorScheme: 'light',
      themeColor: '#ffffff',
      ...site,
      ...page,
      year: String(new Date().getFullYear()),
      css,
      js,
      pageUrl,
      ogTitle: page.path === '/' ? (site.ogTitle ?? page.title) : page.title,
      iconTags,
      fontPreloads: fontPreloads.join('\n  '),
      topicOptions,
      canonicalTag: page.path && !page.noindex ? `<link rel="canonical" href="${escapeHtml(pageUrl)}">` : '',
      robotsTag: page.noindex ? '<meta name="robots" content="noindex">' : '',
      ogImageTags: ogImage ? [
        `<meta property="og:image" content="${escapeHtml(site.url + ogImage)}">`,
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        `<meta property="og:image:alt" content="${escapeHtml(site.ogImageAlt ?? site.name)}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        `<meta name="twitter:image" content="${escapeHtml(site.url + ogImage)}">`,
      ].join('\n  ') : '<meta name="twitter:card" content="summary">',
      preloadImage: page.preload ? `<link rel="preload" href="${escapeHtml(page.preload)}" as="image" fetchpriority="high">` : '',
      jsonLd: page.path === '/' ? `<script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': site.schemaType ?? 'Organization',
        name: site.name,
        legalName: site.legalName,
        url: site.url,
        logo: has('app-icon-512.png') ? `${site.url}/app-icon-512.png` : undefined,
        email: site.email,
        telephone: site.phone,
        address: site.locality ? { '@type': 'PostalAddress', streetAddress: site.street, addressLocality: site.locality, addressCountry: site.country } : undefined,
        sameAs: site.social ? Object.values(site.social) : undefined,
      }).replace(/</g, '\\u003c')}</script>` : '',
    }
    data.content = render(body, data)
    const html = render(layout, data)
    const leftover = html.match(/\{\{[^}]*\}\}/)
    if (leftover) throw new Error(`${file}: unresolved template tag ${leftover[0]}`)
    fs.writeFileSync(path.join(dist, file), html)
    pageCount++
    if (page.path && !page.noindex) sitemap.push(page)
  }

  // Generated files that depend on site.json
  const today = new Date().toISOString().slice(0, 10)
  const order = page => (page.path === '/' ? '' : page.path)
  sitemap.sort((a, b) => order(a).localeCompare(order(b)))
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map(page => `  <url><loc>${site.url}${page.path === '/' ? '' : page.path}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`)
  fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`)
  const expires = new Date(Date.now() + 365 * 864e5).toISOString().replace(/\.\d+Z$/, '.000Z')
  fs.mkdirSync(path.join(dist, '.well-known'), { recursive: true })
  fs.writeFileSync(path.join(dist, '.well-known', 'security.txt'), `# Report security issues with this website.\nContact: mailto:${site.email}\nExpires: ${expires}\nPreferred-Languages: en\nCanonical: ${site.url}/.well-known/security.txt\n`)
  fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), `${JSON.stringify({
    name: site.name,
    short_name: site.shortName ?? site.name,
    description: site.description,
    start_url: '/',
    display: 'browser',
    background_color: site.backgroundColor ?? '#ffffff',
    theme_color: site.themeColor ?? '#000000',
    icons: [
      has('favicon.svg') && { src: '/favicon.svg', type: 'image/svg+xml', sizes: 'any' },
      has('app-icon-512.png') && { src: '/app-icon-512.png', type: 'image/png', sizes: '512x512' },
      has('apple-touch-icon.png') && { src: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' },
    ].filter(Boolean),
  }, null, 2)}\n`)

  // Contact form handler: inject this site's settings into contact.php
  const php = path.join(dist, 'contact.php')
  if (fs.existsSync(php)) {
    const host = new URL(site.url).hostname.replace(/^www\./, '')
    const settings = {
      site: site.name,
      to: site.email,
      from: site.contact?.from ?? `no-reply@${host}`,
      hosts: [host, `www.${host}`],
      topics,
      contactPage: site.contact?.page ?? '/contact',
      rate_limit: site.contact?.rateLimit ?? 5,
    }
    const source = read(php)
    if (!source.includes('/*SITE_SETTINGS*/')) throw new Error('contact.php: missing /*SITE_SETTINGS*/ marker')
    fs.writeFileSync(php, source.replace('/*SITE_SETTINGS*/ []', phpValue(settings)))
  }

  console.log(`[${theme}] built ${pageCount} pages into dist/${theme}/ in ${Date.now() - started} ms`)
}

// Run as a script (not when imported by package.mjs)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const watch = process.argv.includes('--watch')
  const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  const themes = requested.length ? requested : watch ? allThemes().slice(0, 1) : allThemes()
  const buildAll = () => { for (const theme of themes) buildTheme(theme) }

  try {
    buildAll()
  } catch (error) {
    console.error(`Build failed: ${error.stderr ? String(error.stderr) : error.message}`)
    if (!watch) process.exit(1)
  }

  if (watch) {
    let timer
    const rebuild = () => { clearTimeout(timer); timer = setTimeout(() => { try { buildAll() } catch (error) { console.error(`Build failed: ${error.stderr ? String(error.stderr) : error.message}`) } }, 120) }
    fs.watch(core, { recursive: true }, rebuild)
    for (const theme of themes) fs.watch(path.join(themesDir, theme), { recursive: true }, rebuild)
    console.log(`Watching core/ and themes/${themes.join(', themes/')}/. Run \`pnpm serve ${themes[0]}\` in another terminal to preview.`)
  }
}
