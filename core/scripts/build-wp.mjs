// Builds a theme as a WordPress block theme into dist-wp/<theme>/ (zip that folder to install it).
//   node core/scripts/build-wp.mjs [theme]       (or: node core/scripts/build.mjs <theme> --wp)
//
// Same sources as the HTML build: tokens.json → theme.json (palette, fonts, sizes, radii, shadows) plus a
// Dark style variation; site.json → template text; base.css + theme.css + core/wp/wp.css → kit.css;
// core.js → kit.js. Templates, template parts, partials and patterns come from core/wp/ and themes/<theme>/wp/
// (theme files win), rendered with the same {{tags}} as the HTML pages.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allThemes, copyDir, copyFonts, core, createRenderer, kit, loadTheme, read, tailwind } from './lib.mjs'

const sizes = [
  ['small', 'Small', '.875rem'],
  ['medium', 'Body', '1.0625rem'],
  ['large', 'Lead', 'clamp(1.125rem, 1.6vw, 1.3125rem)'],
  ['x-large', 'Heading 3', 'clamp(1.375rem, 2vw, 1.625rem)'],
  ['xx-large', 'Heading 2', 'clamp(2rem, 4vw, 3.25rem)'],
  ['huge', 'Heading 1', 'clamp(2.5rem, 5.6vw, 4.5rem)'],
  ['display', 'Display', 'clamp(2.75rem, 7.2vw, 6.25rem)'],
]

const palette = (colors, names) => Object.entries(colors).map(([slug, color]) => ({ slug, name: names?.[slug] ?? slug, color }))
const preset = (kind, slug) => `var(--wp--preset--${kind}--${slug})`

function themeJson({ tokens, meta }) {
  const family = role => {
    const faces = (meta.fonts ?? []).filter(font => font.role === role)
    return {
      slug: role,
      name: faces[0]?.family?.replace(/ Variable$/, '') ?? role,
      fontFamily: tokens.fonts[role],
      fontFace: faces.map(font => ({ fontFamily: font.family, fontStyle: font.style ?? 'normal', fontWeight: font.weight ?? '100 900', fontDisplay: 'swap', src: [`file:./assets/fonts/${font.file}`] })),
    }
  }
  const color = slug => preset('color', slug)
  return {
    $schema: 'https://schemas.wp.org/trunk/theme.json',
    version: 3,
    settings: {
      appearanceTools: true,
      useRootPaddingAwareAlignments: true,
      layout: { contentSize: '820px', wideSize: '1240px' },
      color: { defaultPalette: false, defaultGradients: false, defaultDuotone: false, palette: palette(tokens.colors.light, tokens.colors.names) },
      typography: {
        defaultFontSizes: false,
        fluid: false,
        fontFamilies: [family('body'), family('display')],
        fontSizes: sizes.map(([slug, name, size]) => ({ slug, name, size })),
      },
      custom: { radius: tokens.radius, shadow: tokens.shadow?.light ?? {} },
    },
    styles: {
      color: { background: color('bg'), text: color('ink') },
      typography: { fontFamily: preset('font-family', 'body'), fontSize: preset('font-size', 'medium'), lineHeight: '1.65' },
      spacing: { padding: { left: 'clamp(20px, 4vw, 40px)', right: 'clamp(20px, 4vw, 40px)' }, blockGap: '1.5rem' },
      elements: {
        heading: { color: { text: color('heading') }, typography: { fontFamily: preset('font-family', 'display'), fontWeight: '400', lineHeight: '1.08', letterSpacing: '-0.02em' } },
        h1: { typography: { fontSize: preset('font-size', 'huge') } },
        h2: { typography: { fontSize: preset('font-size', 'xx-large') } },
        h3: { typography: { fontSize: preset('font-size', 'x-large'), lineHeight: '1.2' } },
        link: { color: { text: color('heading') }, ':hover': { color: { text: color('accent') } } },
        button: {
          color: { background: color('primary'), text: color('primary-ink') },
          border: { radius: '999px' },
          typography: { fontFamily: preset('font-family', 'body'), fontSize: '.9375rem', fontWeight: '600', lineHeight: '1' },
          spacing: { padding: { top: '0', bottom: '0', left: '24px', right: '24px' } },
          ':hover': { color: { background: color('primary-hover'), text: color('primary-ink') } },
        },
      },
      blocks: {
        'core/site-title': { typography: { fontFamily: preset('font-family', 'display'), fontSize: '1.375rem', fontWeight: '500', letterSpacing: '-0.02em' }, color: { text: color('heading') } },
        'core/navigation': { typography: { fontSize: '.9375rem', fontWeight: '500' } },
        'core/post-date': { color: { text: color('muted') } },
      },
    },
    templateParts: [
      { name: 'header', title: 'Header', area: 'header' },
      { name: 'footer', title: 'Footer', area: 'footer' },
    ],
    customTemplates: [{ name: 'page-landing', title: 'Landing page (no title)', postTypes: ['page'] }],
  }
}

function darkVariation({ tokens }) {
  if (!tokens.colors.dark) return null
  return {
    $schema: 'https://schemas.wp.org/trunk/theme.json',
    version: 3,
    title: 'Dark',
    settings: {
      color: { palette: palette({ ...tokens.colors.light, ...tokens.colors.dark }, tokens.colors.names) },
      custom: { shadow: { ...tokens.shadow?.light, ...tokens.shadow?.dark } },
    },
  }
}

// The core components read --c-*, --font-*, --radius-*, --shadow-*: point them at WordPress's presets so
// edits in Appearance → Editor → Styles flow through the whole design.
function bridgeCss({ tokens }) {
  const colors = Object.keys(tokens.colors.light).map(slug => `--c-${slug}:var(--wp--preset--color--${slug});`).join('')
  const radius = Object.keys(tokens.radius ?? {}).map(key => `--radius-${key}:var(--wp--custom--radius--${key});`).join('')
  const shadow = Object.keys(tokens.shadow?.light ?? {}).map(key => `--shadow-${key}:var(--wp--custom--shadow--${key});`).join('')
  return `:root{--font-body:var(--wp--preset--font-family--body);--font-display:var(--wp--preset--font-family--display);${colors}${radius}${shadow}}\n`
}

export function buildWpTheme(theme) {
  const started = Date.now()
  const loaded = loadTheme(theme)
  const { themeDir, meta, site, find } = loaded
  const out = path.join(kit, 'dist-wp', theme)
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })

  const { render } = createRenderer(find)
  const data = {
    author: site.legalName ?? site.name,
    authorUrl: site.url,
    testedUpTo: meta.wp?.testedUpTo ?? '6.8',
    ...site,
    themeName: meta.name,
    themeDescription: meta.wp?.description ?? meta.description,
    version: meta.version,
    textDomain: theme,
    year: String(new Date().getFullYear()),
  }
  const renderFile = (from, to) => {
    const text = render(read(from), data, 0, 'wp/partials')
    const leftover = text.match(/\{\{[^}]*\}\}/)
    if (leftover) throw new Error(`${path.relative(kit, from)}: unresolved template tag ${leftover[0]}`)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, text)
  }

  // Root files, then templates / parts / patterns (core first, theme files override)
  for (const file of ['style.css', 'functions.php']) renderFile(find('wp', file), path.join(out, file))
  for (const dir of ['templates', 'parts', 'patterns']) {
    const files = new Map()
    for (const base of [path.join(core, 'wp', dir), path.join(themeDir, 'wp', dir)]) {
      if (fs.existsSync(base)) for (const name of fs.readdirSync(base)) files.set(name, path.join(base, name))
    }
    for (const [name, from] of files) renderFile(from, path.join(out, dir, name))
  }
  for (const part of ['header', 'footer']) if (!fs.existsSync(path.join(out, 'parts', `${part}.html`))) throw new Error(`[${theme}] WordPress build needs themes/${theme}/wp/parts/${part}.html`)

  // theme.json and the Dark style variation
  fs.writeFileSync(path.join(out, 'theme.json'), `${JSON.stringify(themeJson(loaded), null, '\t')}\n`)
  const dark = darkVariation(loaded)
  if (dark) {
    fs.mkdirSync(path.join(out, 'styles'), { recursive: true })
    fs.writeFileSync(path.join(out, 'styles', 'dark.json'), `${JSON.stringify(dark, null, '\t')}\n`)
  }

  // Assets: fonts, images, JS, CSS
  copyFonts(meta, path.join(out, 'assets', 'fonts'))
  copyDir(path.join(themeDir, 'public', 'assets', 'img'), path.join(out, 'assets', 'img'))
  const scripts = [path.join(core, 'js', 'core.js'), path.join(themeDir, 'js', 'theme.js')].filter(file => fs.existsSync(file))
  fs.mkdirSync(path.join(out, 'assets', 'js'), { recursive: true })
  fs.writeFileSync(path.join(out, 'assets', 'js', 'kit.js'), scripts.map(read).join('\n'))

  // CSS entry: no Tailwind preflight (WordPress has its own base styles), then core components, the WP
  // adapter and the theme's own styles. Tailwind scans the generated templates for utility classes.
  const cacheDir = path.join(kit, '.cache')
  fs.mkdirSync(cacheDir, { recursive: true })
  const rel = file => path.relative(cacheDir, file).split(path.sep).join('/')
  const entry = path.join(cacheDir, `${theme}-wp.css`)
  fs.writeFileSync(entry, [
    '@layer theme, base, components, utilities;',
    "@import 'tailwindcss/theme.css' layer(theme);",
    "@import 'tailwindcss/utilities.css' layer(utilities);",
    `@import '${rel(path.join(core, 'css', 'tailwind-theme.css'))}';`,
    `@import '${rel(path.join(core, 'css', 'base.css'))}' layer(components);`,
    `@import '${rel(path.join(core, 'wp', 'wp.css'))}' layer(components);`,
    `@import '${rel(path.join(themeDir, 'css', 'theme.css'))}';`,
    `@source '${rel(out)}';`,
    '',
  ].join('\n'))
  const cssOut = path.join(out, 'assets', 'css', 'kit.css')
  tailwind(entry, cssOut)
  fs.writeFileSync(cssOut, bridgeCss(loaded) + read(cssOut))

  if (fs.existsSync(path.join(themeDir, 'wp', 'screenshot.png'))) fs.copyFileSync(path.join(themeDir, 'wp', 'screenshot.png'), path.join(out, 'screenshot.png'))
  else console.warn(`[${theme}] WordPress: no themes/${theme}/wp/screenshot.png (1200×900) yet; WordPress shows a blank preview`)

  console.log(`[${theme}] built WordPress theme into dist-wp/${theme}/ in ${Date.now() - started} ms`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  try {
    for (const theme of requested.length ? requested : allThemes()) buildWpTheme(theme)
  } catch (error) {
    console.error(`WordPress build failed: ${error.stderr ? String(error.stderr) : error.message}`)
    process.exit(1)
  }
}
