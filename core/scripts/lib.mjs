// Helpers shared by the HTML build (build.mjs), the WordPress build (build-wp.mjs) and packaging.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

export const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const core = path.join(kit, 'core')
export const themesDir = path.join(kit, 'themes')
/** The brand behind every product: footer credit, licence, WordPress theme and plugin author. */
export const brand = { name: 'Aspiral', url: 'https://aspiralhost.co', company: 'SaniDesign Solutions (PVT) LTD' }

export const read = file => fs.readFileSync(file, 'utf8')
export const readJson = file => JSON.parse(read(file))
export const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// --- Base path: a site served from a subfolder (https://example.com/uni/) instead of a domain root ---

/** '' for the domain root, otherwise '/uni' (leading slash, no trailing slash). Throws on anything else. */
export function normalizeBase(value) {
  const base = String(value ?? '').trim().replace(/\/+$/, '')
  if (!base) return ''
  const withSlash = base.startsWith('/') ? base : `/${base}`
  if (/^[A-Za-z]:[\\/]/.test(base)) throw new Error(`base path "${value}" looks like a Windows path: Git Bash rewrites /uni into one. Write --base=uni (no slash) instead`)
  if (!/^(\/[A-Za-z0-9_-]+)+$/.test(withSlash)) throw new Error(`base path "${value}": use letters, digits, - and _ only, e.g. /uni`)
  return withSlash
}

const rootUrl = /^(\s*)\/(?!\/)/
/** Prefix the root-relative URLs in built HTML (href, src, action, poster, srcset) with the base path. */
export function baseHtml(html, base) {
  if (!base) return html
  return html
    .replace(/(\s(?:href|src|action|poster)=")\/(?!\/)/g, `$1${base}/`)
    .replace(/(\s(?:srcset|imagesrcset)=")([^"]*)"/g, (_, attr, list) => `${attr}${list.split(',').map(entry => entry.replace(rootUrl, `$1${base}/`)).join(',')}"`)
}

/** Prefix root-relative url(/...) references in built CSS with the base path. */
export const baseCss = (css, base) => (base ? css.replace(/url\((['"]?)\/(?!\/)/g, `url($1${base}/`) : css)

/** The base path a dist/<theme>/ folder was built for, read back from its .htaccess ('' for the root). */
export function builtBase(dist) {
  const file = path.join(dist, '.htaccess')
  return fs.existsSync(file) ? (read(file).match(/^\s*RewriteBase (\/\S*?)\/?$/m)?.[1] ?? '') : ''
}

export const allThemes = () => fs.readdirSync(themesDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(themesDir, entry.name, 'theme.json')))
  .map(entry => entry.name)
  .sort()

/** Everything the builds need to know about one theme. `find` looks in the theme first, then core. */
export function loadTheme(theme) {
  const themeDir = path.join(themesDir, theme)
  if (!fs.existsSync(path.join(themeDir, 'theme.json'))) throw new Error(`Unknown theme "${theme}" (themes: ${allThemes().join(', ')})`)
  const tokensFile = path.join(themeDir, 'tokens.json')
  if (!fs.existsSync(tokensFile)) throw new Error(`themes/${theme}/tokens.json is missing`)
  return {
    theme,
    themeDir,
    meta: readJson(path.join(themeDir, 'theme.json')),
    // `copyright` / `copyrightUrl`: the holder named and linked in every footer (the brand unless a theme's
    // site.json overrides them)
    site: { copyright: brand.name, copyrightUrl: brand.url, ...readJson(path.join(themeDir, 'site.json')) },
    tokens: readJson(tokensFile),
    find: (...parts) => [path.join(themeDir, ...parts), path.join(core, ...parts)].find(file => fs.existsSync(file)),
  }
}

/** Split `---\nkey: value\n---\nbody` into { data, body }. */
export function parseFrontMatter(file) {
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

/**
 * The theme's sections (themes/<theme>/sections/*.html), by name. Each one is a full-width band of a page
 * with front matter: title (pattern title), category (WordPress pattern category), and optionally
 * `wp: skip <reason>` for sections the WordPress converter can't express yet.
 */
export function loadSections(themeDir) {
  const dir = path.join(themeDir, 'sections')
  const sections = new Map()
  if (!fs.existsSync(dir)) return sections
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.html')).sort()) {
    const { data, body } = parseFrontMatter(path.join(dir, file))
    if (!data.title) throw new Error(`sections/${file}: front matter needs a title`)
    sections.set(file.slice(0, -5), { name: file.slice(0, -5), ...data, body: body.trim() })
  }
  return sections
}

/** The section names a page lists in its front matter (`sections: hero, work, cta`), checked. */
export function pageSections(page, sections, file) {
  const names = (page.sections ?? '').split(',').map(name => name.trim()).filter(Boolean)
  for (const name of names) if (!sections.has(name)) throw new Error(`${file}: unknown section "${name}" (no sections/${name}.html)`)
  return names
}

/** Empty a folder, keeping folders that Windows reports busy (open in Explorer, an editor or a shell) but empty. */
export function emptyDir(dir) {
  if (!fs.existsSync(dir)) return fs.mkdirSync(dir, { recursive: true })
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    try {
      fs.rmSync(full, { recursive: true, force: true })
    } catch (error) {
      if (!entry.isDirectory() || !['EBUSY', 'EPERM'].includes(error.code)) throw error
      emptyDir(full)
    }
  }
}

export function copyDir(from, to) {
  if (!fs.existsSync(from)) return
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name)
    const b = path.join(to, entry.name)
    if (entry.isDirectory()) copyDir(a, b)
    else fs.copyFileSync(a, b)
  }
}

export const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name)
  return entry.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join('/')]
})

/** Copy the theme's self-hosted fonts (listed in theme.json) into `dir`. */
export function copyFonts(meta, dir) {
  fs.mkdirSync(dir, { recursive: true })
  for (const font of meta.fonts ?? []) {
    const from = path.join(kit, 'node_modules', ...font.package.split('/'), 'files', font.file)
    if (!fs.existsSync(from)) throw new Error(`Font file not found: ${font.package}/files/${font.file} (run pnpm install, or add the package)`)
    fs.copyFileSync(from, path.join(dir, font.file))
  }
}

/** Run the Tailwind CLI on `input` (scans the sources it names, minifies). */
export function tailwind(input, output) {
  fs.mkdirSync(path.dirname(output), { recursive: true })
  execFileSync(process.execPath, [path.join(kit, 'node_modules', '@tailwindcss', 'cli', 'dist', 'index.mjs'), '-i', input, '-o', output, '--minify'], { cwd: kit, stdio: ['ignore', 'ignore', 'pipe'] })
}

const vars = (obj, prefix) => Object.entries(obj ?? {}).map(([key, value]) => `--${prefix}${key}:${value};`).join('')

/** CSS for the HTML build: @font-face rules, then the tokens as CSS variables (light, plus dark if enabled). */
export function tokensCss({ tokens, meta }, fontUrl = '/assets/fonts/') {
  const faces = (meta.fonts ?? []).map(font => `@font-face{font-family:'${font.family}';font-style:${font.style ?? 'normal'};font-weight:${font.weight ?? '100 900'};font-display:swap;src:url('${fontUrl}${font.file}') format('woff2');}`).join('')
  const light = `:root{color-scheme:${tokens.colorScheme ?? 'light'};--font-body:${tokens.fonts.body};--font-display:${tokens.fonts.display};${vars(tokens.colors.light, 'c-')}${vars(tokens.radius, 'radius-')}${vars(tokens.shadow?.light, 'shadow-')}}`
  const dark = String(tokens.colorScheme ?? '').includes('dark') && tokens.colors.dark
    ? `@media (prefers-color-scheme:dark){:root{${vars(tokens.colors.dark, 'c-')}${vars(tokens.shadow?.dark, 'shadow-')}}}`
    : ''
  return `${faces}${light}${dark}\n`
}

/** A small template engine: {{> partial}}, {{icon name [size] [class="x"]}}, {{current /path}}, {{key}}, {{{key}}}. */
export function createRenderer(find) {
  const iconCache = new Map()
  let iconUses = 0
  // An icon with ids (gradients, masks) gets a numbered copy of each id, so it can appear twice on a page
  const uniqueIds = body => {
    if (!/\sid="/.test(body)) return body
    const n = ++iconUses
    return body.replace(/\sid="([^"]+)"/g, ` id="$1-${n}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${n})`)
  }
  const icon = args => {
    const [, name, size = '24', cls = ''] = args.match(/^([a-z0-9-]+)(?:\s+(\d+))?(?:\s+class="([^"]*)")?$/) ?? []
    if (!name) throw new Error(`Bad icon tag: {{icon ${args}}}`)
    if (!iconCache.has(name)) {
      const file = find('icons', `${name}.svg`)
      if (!file) throw new Error(`Unknown icon "${name}" (add icons/${name}.svg from lucide.dev)`)
      iconCache.set(name, read(file).trim())
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-${name}${cls ? ` ${cls}` : ''}" aria-hidden="true" focusable="false">${uniqueIds(iconCache.get(name))}</svg>`
  }
  const render = (template, data, depth = 0, partialDir = 'partials') => {
    if (depth > 10) throw new Error('Partials nested too deeply')
    let out = template.replace(/\{\{>\s*([a-z0-9-]+)\s*\}\}/g, (_, name) => {
      const file = find(...partialDir.split('/'), `${name}.html`)
      if (!file) throw new Error(`Unknown partial "${name}" (looked in ${partialDir}/)`)
      return render(read(file).trim(), data, depth + 1, partialDir)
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
  return { render, icon }
}

// --- Minimal zip writer (deflate, no dependencies) -------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = buf => {
  let c = 0xFFFFFFFF
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xFF] ^ (c >>> 8)
  return (c ^ 0xFFFFFFFF) >>> 0
}
/** Build a zip archive from [{ name, data: Buffer }]. */
export function zip(entries) {
  const parts = []
  const central = []
  let offset = 0
  const now = new Date()
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8')
    const deflated = zlib.deflateRawSync(data, { level: 9 })
    const useDeflate = deflated.length < data.length
    const body = useDeflate ? deflated : data
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12)
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28)
    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0); header.writeUInt16LE(0x031E, 4); header.writeUInt16LE(20, 6); header.writeUInt16LE(0x0800, 8)
    header.writeUInt16LE(useDeflate ? 8 : 0, 10); header.writeUInt16LE(dosTime, 12); header.writeUInt16LE(dosDate, 14)
    header.writeUInt32LE(crc, 16); header.writeUInt32LE(body.length, 20); header.writeUInt32LE(data.length, 24)
    header.writeUInt16LE(nameBuf.length, 28); header.writeUInt32LE((0o100644 << 16) >>> 0, 38); header.writeUInt32LE(offset, 42)
    parts.push(local, nameBuf, body)
    central.push(header, nameBuf)
    offset += local.length + nameBuf.length + body.length
  }
  const centralBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, centralBuf, end])
}

// Rewrite the style rules of CSS (minified or not; no nested rules): `fn(selector, declarations)` returns a replacement rule or ''.
// Rules inside @media/@supports keep their wrapper; @layer, @keyframes, @font-face and the like are dropped.
export function mapRules(css, fn) {
  const walk = text => {
    let result = ''
    let i = 0
    while (i < text.length) {
      const open = text.indexOf('{', i)
      if (open < 0) break
      const head = text.slice(i, open).trim()
      let depth = 1
      let j = open + 1
      while (depth && j < text.length) {
        if (text[j] === '{') depth++
        else if (text[j] === '}') depth--
        j++
      }
      const body = text.slice(open + 1, j - 1)
      if (head.startsWith('@media') || head.startsWith('@supports')) {
        const inner = walk(body)
        if (inner) result += `${head}{${inner}}`
      } else if (!head.startsWith('@')) {
        result += fn(head, body.split(/;(?![^(]*\))/).map(d => d.trim()).filter(Boolean))
      }
      i = j
    }
    return result
  }
  return walk(css.replace(/\/\*[\s\S]*?\*\//g, ''))
}
export const selectorList = selector => selector.split(/,(?![^(]*\))/).map(part => part.trim())
