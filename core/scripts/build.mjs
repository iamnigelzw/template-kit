// Builds one or more themes into dist/<theme>/ (upload the contents of that folder to public_html/).
//
//   node core/scripts/build.mjs                    build every theme in themes/ (HTML)
//   node core/scripts/build.mjs meridian           build one theme
//   node core/scripts/build.mjs meridian --watch   rebuild on every change in core/ or the theme
//   node core/scripts/build.mjs meridian --wp      also build the WordPress theme into dist-wp/<theme>/
//   node core/scripts/build.mjs uni --base=uni --url=https://projects.aspiralhost.co   (--base=/uni works too, not in Git Bash)
//                                                  build for a subfolder (upload dist/uni/ into public_html/uni/):
//                                                  every root URL, the .htaccess and contact.php get the /uni prefix.
//                                                  --url replaces site.json's url (canonical, sitemap, schema).
//                                                  Also from the environment: BASE_PATH=/uni SITE_URL=https://...
//                                                  Without --base the build is for the domain root, as before.
//
// Lookup order: a file in themes/<theme>/ wins over the same file in core/ (partials, icons, public files).
//
// Template syntax (pages, partials and core/layouts/base.html):
//   ---front matter---   title, description, path, preload, noindex, bodyClass, sections
//                        preloadSrcset, preloadSizes   responsive preload to match an <img srcset> (optional)
//                        crumb, parent                 short page name and parent path: BreadcrumbList schema
//                        service                       service name: Service schema (provider = the site)
//   sections: a, b, c    the page body is the header, sections/a.html, b.html, c.html in <main>, then the footer
//   {{> name}}           insert partials/name.html (rendered with the same data)
//   {{icon name [size] [class="x"]}}   inline Lucide icon from icons/name.svg (default 24px)
//   {{current /path}}    prints aria-current="page" when the page being built is /path
//   {{key}}              value from the page front matter or site.json, HTML-escaped
//   {{{key}}}            the same value, inserted raw (only for HTML the build itself produces)

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allThemes, baseCss, baseHtml, copyDir, copyFonts, core, createRenderer, escapeHtml, kit, loadSections, loadTheme, normalizeBase, pageSections, parseFrontMatter, read, tailwind, themesDir, tokensCss } from './lib.mjs'
import { buildWpTheme } from './build-wp.mjs'

export { allThemes, kit }
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 10)

function fingerprint(file, ext) {
  const name = `main.${hash(read(file))}.${ext}`
  fs.renameSync(file, path.join(path.dirname(file), name))
  return `/assets/${ext}/${name}`
}

// The .htaccess rules that name a root path, and the same rules for a site in a subfolder.
function baseHtaccess(source, base) {
  const rules = [
    [/^(ErrorDocument \d+ )\//gm, `$1${base}/`, 2],
    [/^(\s*RewriteEngine On)$/gm, `$1\n  RewriteBase ${base}/`, 1],
    [/(%\{THE_REQUEST\} \\s)\/\+/g, `$1${base}/+`, 2],
    [/(RewriteRule \^ )\/%1/g, `$1${base}/%1`, 2],
    [/(RewriteRule \^\(\.\+\)\/\$ )\/\$1/g, `$1${base}/$$1`, 1],
    [/%\{DOCUMENT_ROOT\}\//g, `%{DOCUMENT_ROOT}${base}/`, 1],
  ]
  for (const [pattern, replacement, expected] of rules) {
    const found = source.match(pattern)?.length ?? 0
    if (found !== expected) throw new Error(`.htaccess: expected ${expected} match(es) of ${pattern} for --base, found ${found}`)
    source = source.replace(pattern, replacement)
  }
  return `# Built for the subfolder ${base}/: upload this folder's contents into public_html${base}/\n${source}`
}

// Last change to any of the files, from git (YYYY-MM-DD); today if a file has uncommitted edits; '' without git.
function lastChanged(files) {
  try {
    const opts = { cwd: kit, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    if (execFileSync('git', ['status', '--porcelain', '--', ...files], opts).trim()) return new Date().toISOString().slice(0, 10)
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], opts).trim()
  } catch { return '' }
}

// JSON-LD for one page: the business on the home page, BreadcrumbList and Service where the front matter asks.
function structuredData(site, page, pageUrl, crumbs, logo) {
  const id = `${site.url}/#organization`
  const graph = []
  if (page.path === '/') {
    const hours = site.openingHours ?? []
    graph.push({
      '@type': site.schemaType ?? 'Organization',
      '@id': id,
      name: site.name,
      legalName: site.legalName,
      description: site.description,
      url: site.url,
      logo,
      image: logo,
      email: site.email,
      telephone: site.phone,
      address: site.locality ? {
        '@type': 'PostalAddress', streetAddress: site.street, addressLocality: site.locality,
        addressRegion: site.region, postalCode: site.postalCode, addressCountry: site.country,
      } : undefined,
      hasMap: site.mapUrl,
      geo: site.geo ? { '@type': 'GeoCoordinates', latitude: site.geo.latitude, longitude: site.geo.longitude } : undefined,
      openingHoursSpecification: hours.length ? hours.map(h => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes })) : undefined,
      areaServed: site.areaServed,
      foundingDate: site.foundingDate,
      sameAs: site.social && Object.keys(site.social).length ? Object.values(site.social) : undefined,
    })
  }
  if (page.crumb && page.path !== '/') {
    const trail = [{ name: crumbs.get('/') ?? 'Home', url: site.url }]
    if (page.parent && crumbs.has(page.parent)) trail.push({ name: crumbs.get(page.parent), url: site.url + page.parent })
    trail.push({ name: page.crumb, url: pageUrl })
    graph.push({ '@type': 'BreadcrumbList', itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })) })
  }
  if (page.service) {
    graph.push({
      '@type': 'Service', name: page.service, serviceType: page.service, description: page.description, url: pageUrl,
      provider: { '@type': site.schemaType ?? 'Organization', '@id': id, name: site.name, url: site.url },
      areaServed: site.areaServed,
    })
  }
  if (!graph.length) return ''
  const json = graph.length === 1 ? { '@context': 'https://schema.org', ...graph[0] } : { '@context': 'https://schema.org', '@graph': graph }
  return `<script type="application/ld+json">${JSON.stringify(json).replace(/</g, '\\u003c')}</script>`
}

// A PHP expression that evaluates to the given JSON value (single-quoted, so nothing is interpolated).
const phpValue = value => `json_decode('${JSON.stringify(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', true)`

export function buildTheme(theme, options = {}) {
  const started = Date.now()
  const loaded = loadTheme(theme)
  const { themeDir, meta, find } = loaded
  const base = normalizeBase(options.base)
  // site.url is the address of the site's home page: a subfolder build adds the base to it, so canonical
  // URLs, the sitemap, robots.txt, security.txt, Open Graph and the schema all point inside the subfolder.
  const site = { ...loaded.site, url: `${String(options.url || loaded.site.url).replace(/\/+$/, '')}${base}` }
  const dist = path.join(kit, 'dist', theme)

  fs.rmSync(dist, { recursive: true, force: true })
  copyDir(path.join(core, 'public'), dist)
  copyDir(path.join(themeDir, 'public'), dist)

  // Fonts: self-hosted from @fontsource packages listed in theme.json
  copyFonts(meta, path.join(dist, 'assets', 'fonts'))
  const fontPreloads = (meta.fonts ?? []).filter(font => font.preload !== false)
    .map(font => `<link rel="preload" href="/assets/fonts/${font.file}" as="font" type="font/woff2" crossorigin>`)

  // CSS: generated tokens (@font-face + variables from tokens.json), then the theme's main.css through Tailwind
  const cssOut = path.join(dist, 'assets', 'css', 'main.css')
  tailwind(path.join(themeDir, 'css', 'main.css'), cssOut)
  fs.writeFileSync(cssOut, baseCss(tokensCss(loaded) + read(cssOut), base))
  const css = fingerprint(cssOut, 'css')

  // JS: core behaviour, then the theme's own file if it has one
  const jsOut = path.join(dist, 'assets', 'js', 'main.js')
  fs.mkdirSync(path.dirname(jsOut), { recursive: true })
  const scripts = [path.join(core, 'js', 'core.js'), path.join(themeDir, 'js', 'theme.js')].filter(file => fs.existsSync(file))
  fs.writeFileSync(jsOut, scripts.map(read).join('\n'))
  const js = fingerprint(jsOut, 'js')

  const { render } = createRenderer(find)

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
  const sections = loadSections(themeDir)
  const sitemap = []
  let pageCount = 0
  const pagesDir = path.join(themeDir, 'pages')
  const pageFiles = fs.readdirSync(pagesDir).filter(name => name.endsWith('.html'))
  // Short page names by path, for breadcrumb trails that name a parent page
  const crumbs = new Map()
  for (const file of pageFiles) {
    const { data } = parseFrontMatter(path.join(pagesDir, file))
    if (data.path && data.crumb) crumbs.set(data.path, data.crumb)
  }
  const logo = has('app-icon-512.png') ? `${site.url}/app-icon-512.png` : undefined
  for (const file of pageFiles) {
    const { data: page, body: pageBody } = parseFrontMatter(path.join(pagesDir, file))
    // A page either lists its sections (header, the sections inside <main>, footer) or has its own body
    const names = pageSections(page, sections, file)
    if (names.length && pageBody.trim()) throw new Error(`${file}: has both a sections list and a body; use one`)
    const body = names.length
      ? `{{> header}}\n<main id="main">\n${names.map(name => sections.get(name).body).join('\n\n')}\n</main>\n{{> footer}}\n`
      : pageBody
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
      preloadImage: page.preload ? `<link rel="preload" href="${escapeHtml(page.preload)}"${page.preloadSrcset ? ` imagesrcset="${escapeHtml(page.preloadSrcset)}" imagesizes="${escapeHtml(page.preloadSizes ?? '100vw')}"` : ''} as="image" fetchpriority="high">` : '',
      jsonLd: page.noindex ? '' : structuredData(site, page, pageUrl, crumbs, logo),
    }
    data.content = render(body, data)
    const html = baseHtml(render(layout, data), base)
    const leftover = html.match(/\{\{[^}]*\}\}/)
    if (leftover) throw new Error(`${file}: unresolved template tag ${leftover[0]}`)
    fs.writeFileSync(path.join(dist, file), html)
    pageCount++
    if (page.path && !page.noindex) {
      const sources = [path.join(pagesDir, file), ...names.map(name => path.join(themeDir, 'sections', `${name}.html`))]
      sitemap.push({ ...page, lastmod: lastChanged(sources.map(file => path.relative(kit, file))) })
    }
  }

  // Generated files that depend on site.json
  const order = page => (page.path === '/' ? '' : page.path)
  sitemap.sort((a, b) => order(a).localeCompare(order(b)))
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map(page => `  <url><loc>${site.url}${page.path === '/' ? '' : page.path}</loc>${page.lastmod ? `<lastmod>${page.lastmod}</lastmod>` : ''}</url>`).join('\n')}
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
    start_url: `${base}/`,
    display: 'browser',
    background_color: site.backgroundColor ?? '#ffffff',
    theme_color: site.themeColor ?? '#000000',
    icons: [
      has('favicon.svg') && { src: `${base}/favicon.svg`, type: 'image/svg+xml', sizes: 'any' },
      has('app-icon-512.png') && { src: `${base}/app-icon-512.png`, type: 'image/png', sizes: '512x512' },
      has('apple-touch-icon.png') && { src: `${base}/apple-touch-icon.png`, type: 'image/png', sizes: '180x180' },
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
      contactPage: base + (site.contact?.page ?? '/contact'),
      rate_limit: site.contact?.rateLimit ?? 5,
      ...(base && { base }),
    }
    const source = read(php)
    if (!source.includes('/*SITE_SETTINGS*/')) throw new Error('contact.php: missing /*SITE_SETTINGS*/ marker')
    fs.writeFileSync(php, source.replace('/*SITE_SETTINGS*/ []', phpValue(settings)))
  }

  if (base) {
    const htaccess = path.join(dist, '.htaccess')
    fs.writeFileSync(htaccess, baseHtaccess(read(htaccess), base))
  }

  console.log(`[${theme}] built ${pageCount} pages into dist/${theme}/${base ? ` for the subfolder ${base}/ (${site.url})` : ''} in ${Date.now() - started} ms`)
}

// Run as a script (not when imported by package.mjs)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const watch = process.argv.includes('--watch')
  const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  const themes = requested.length ? requested : watch ? allThemes().slice(0, 1) : allThemes()
  const wp = process.argv.includes('--wp')
  const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
  const options = { base: option('base') ?? process.env.BASE_PATH, url: option('url') ?? process.env.SITE_URL }
  const buildAll = () => { for (const theme of themes) { buildTheme(theme, options); if (wp) buildWpTheme(theme) } }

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
