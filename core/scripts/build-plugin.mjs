// Builds the companion plugin (core/wp-plugin/) into dist-wp/kit-blocks/ (zip that folder to install it).
//   node core/scripts/build-plugin.mjs        (also run by `pnpm build:wp` and `pnpm package <theme> --wp`)
//
// Adds to the sources: the core icon set (icons/*.svg) and its mask CSS for icon pickers (assets/icons.css),
// the behaviour script and component styles for non-kit themes (assets/kit-blocks.js = core/wp/wp.js +
// core/js/core.js, assets/kit-blocks.css: see componentCss()) and the
// editor script's dependency list (editor/editor.asset.php). The version is the plugin header's Version.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brand, copyDir, core, emptyDir, kit, mapRules, read, selectorList } from './lib.mjs'
import { iconCss } from './wp-blocks.mjs'

export const pluginSlug = 'kit-blocks'
const source = path.join(core, 'wp-plugin')
const editorDependencies = ['wp-block-editor', 'wp-blocks', 'wp-components', 'wp-compose', 'wp-element', 'wp-hooks', 'wp-i18n', 'wp-server-side-render']

// --- Component CSS for themes that don't ship the kit's CSS (assets/kit-blocks.css) ---------------------------
// The rules come from base.css and wp.css: every selector built only from the classes the plugin's blocks
// print (other selectors in a list are dropped, so `.grid-4, .form-row` keeps `.form-row`). The design tokens
// they read are renamed --kit-* (no clash with a theme's own variables) and get defaults that follow the
// active theme: text and line colours from currentColor, fills from the base/contrast presets most block
// themes define, fonts inherited. People can override any of them in Additional CSS:
//   :root { --kit-c-accent: #c2410c; --kit-font-display: Georgia, serif; }
const COMPONENT_CLASSES = new Set([
  'marquee', 'marquee-track', 'marquee-item', 'marquee-logo', // Logo strip
  'billing-toggle', 'is-selected', 'save', 'price', 'price-amount', 'price-period', // Pricing switch, Price
  'form', 'form-row', 'field', 'optional', 'input', 'select', 'textarea', 'hp-field', 'form-feedback', 'form-feedback-error', 'form-note', // Contact form
  'btn', 'btn-lg', 'btn-block', 'icon', 'icon-arrow-up-right', 'icon-arrow-right', // its button
  'js', 'is-visible', // Animate on scroll
  'kit-icon-block', // Icon
])
// (Radii and shadows are listed by size: written out whole, Tailwind's class scan of the repo would read
// shadow plus "-sm" here as a utility class and add it to the themes' CSS.)
const bySize = (token, sizes) => Object.fromEntries(Object.entries(sizes).map(([size, value]) => [`${token}-${size}`, value]))
const TOKEN_DEFAULTS = {
  'c-bg': 'var(--wp--preset--color--base, #fff)',
  'c-surface': 'var(--wp--preset--color--base, #fff)',
  'c-surface-2': 'color-mix(in srgb, currentColor 6%, transparent)',
  'c-ink': 'currentColor',
  'c-heading': 'currentColor',
  'c-muted': 'color-mix(in srgb, currentColor 70%, transparent)',
  'c-line': 'color-mix(in srgb, currentColor 18%, transparent)',
  'c-line-strong': 'color-mix(in srgb, currentColor 40%, transparent)',
  'c-primary': 'var(--wp--preset--color--contrast, #111)',
  'c-primary-hover': 'color-mix(in srgb, var(--kit-c-primary) 82%, var(--kit-c-primary-ink))',
  'c-primary-ink': 'var(--wp--preset--color--base, #fff)',
  'c-accent': 'currentColor',
  'c-focus': 'var(--wp--preset--color--contrast, #2563eb)',
  'c-danger': '#b91c1c',
  'c-danger-bg': '#fef2f2',
  'c-success': '#15803d',
  ...bySize('radius', { sm: '8px', md: '14px', lg: '22px', xl: '32px' }),
  ...bySize('shadow', { sm: '0 1px 2px rgb(0 0 0 / .06)', md: '0 10px 30px -12px rgb(0 0 0 / .18)', lg: '0 30px 60px -20px rgb(0 0 0 / .28)' }),
  ease: 'cubic-bezier(.2, .7, .2, 1)',
}

// Names like .btn, .form or .select are common, so every rule is scoped to its block: `.form` becomes
// `.form.wp-block-kit-contact-form` (the block's own element), `.input` `.wp-block-kit-contact-form .input`.
// The extra class also lifts the rules over a classic theme's element styles such as input[type="text"].
const BLOCK_OF = [ // first class of a selector → [block, the class its wrapper element carries]
  [/^marquee/, 'logo-strip', 'marquee'],
  [/^billing-toggle$/, 'billing-toggle', 'billing-toggle'],
  [/^price/, 'price', 'price'],
  [/^kit-icon-block$/, 'icon', 'kit-icon-block'],
  [/^(form|field|input|select|textarea|hp-field|btn)/, 'contact-form', 'form'],
]
const classesIn = selector => [...selector.matchAll(/\.([\w-]+)/g)].map(m => m[1])

function scopePart(part) {
  // Animate on scroll works on any block, but only on those carrying the option's class (Foundation's
  // modals, for one, also use [data-reveal])
  if (part.includes('[data-reveal')) return part.replaceAll('[data-reveal', '.kit-reveal[data-reveal')
  const [, first, rest] = part.match(/^([^\s>+~]+)(.*)$/)
  const match = BLOCK_OF.find(([test]) => test.test(classesIn(part)[0]))
  if (!match) throw new Error(`componentCss: which block is "${part}" for? (add it to BLOCK_OF)`)
  const [, block, root] = match
  const own = new RegExp(`\\.${root}(?![\\w-])`)
  return own.test(first) ? `${first.replace(own, `.${root}.wp-block-kit-${block}`)}${rest}` : `.wp-block-kit-${block} ${part}`
}

export function componentCss(sources) {
  const keepPart = part => {
    if (/^\[data-reveal/.test(part)) return true
    const classes = classesIn(part)
    return classes.length > 0 && classes.every(name => COMPONENT_CLASSES.has(name)) && !/(^|\s)(html|body|:root|\*)/.test(part)
  }
  const declaration = decl => {
    // Tokens → --kit-*; fonts fall back to the theme's own (inherit), so a font shorthand becomes longhands
    let value = decl.replace(/var\(--(c|radius|shadow)-/g, 'var(--kit-$1-').replace(/var\(--ease\)/g, 'var(--kit-ease)')
      .replace(/var\(--font-(body|display)\)/g, 'var(--kit-font-$1, inherit)')
    const font = value.match(/^font:\s*(\d+)\s+([\d.]+[a-z]*)\/([\d.]+[a-z]*)\s+(.+)$/)
    if (font) return `font-weight:${font[1]};font-size:${font[2]};line-height:${font[3]};font-family:${font[4]}`
    if (/^font:/.test(value)) throw new Error(`componentCss: can't split "${decl}" into longhands`)
    // Its own keyframes name, in case the theme has a "marquee" animation too
    return value.replace(/\s*:\s*/, ':').replace(/^animation:marquee\b/, 'animation:kit-marquee')
  }
  const rules = sources.map(css => mapRules(css, (selector, decls) => {
    const parts = selectorList(selector).filter(keepPart).map(scopePart)
    return parts.length ? `${parts.join(',')}{${decls.map(declaration).join(';')}}\n` : ''
  })).join('')
  const keyframes = '@keyframes kit-marquee{to{transform:translateX(calc(-100% - var(--gap)))}}\n'
  const defaults = `:where(:root){${Object.entries(TOKEN_DEFAULTS).map(([name, value]) => `--kit-${name}:${value}`).join(';')}}\n`
  const css = rules + keyframes
  for (const [, name] of css.matchAll(/var\(--kit-([\w-]+)\)/g)) if (!(name in TOKEN_DEFAULTS)) throw new Error(`componentCss: --kit-${name} has no default (add it to TOKEN_DEFAULTS)`)
  for (const name of ['marquee', 'billing-toggle', 'price-amount', 'form-row', 'input', 'btn', 'kit-icon-block']) if (!css.includes(`.${name}`)) throw new Error(`componentCss: no rules for .${name} (renamed in base.css?)`)
  return `/* Kit Blocks: component styles for themes without the kit's CSS. Generated from core/css/base.css and core/wp/wp.css by build-plugin.mjs. */\n${defaults}${css}`
}

export function pluginVersion() {
  const main = read(path.join(source, `${pluginSlug}.php`))
  const version = main.match(/^\s*\*\s*Version:\s*(\S+)/m)?.[1]
  const constant = main.match(/define\(\s*'KIT_BLOCKS_VERSION',\s*'([^']+)'/)?.[1]
  if (!version || version !== constant) throw new Error(`core/wp-plugin/${pluginSlug}.php: the Version header (${version}) and KIT_BLOCKS_VERSION (${constant}) must match`)
  const stable = read(path.join(source, 'readme.txt')).match(/^Stable tag:\s*(\S+)/m)?.[1]
  if (stable !== version) throw new Error(`core/wp-plugin/readme.txt: Stable tag (${stable}) must match the plugin Version (${version})`)
  return version
}

let built = false
/** Build once per process (several themes in one run share the plugin). */
export function buildPlugin({ force = false } = {}) {
  if (built && !force) return path.join(kit, 'dist-wp', pluginSlug)
  const started = Date.now()
  const version = pluginVersion()
  const out = path.join(kit, 'dist-wp', pluginSlug)
  emptyDir(out)
  copyDir(source, out)
  const mainFile = path.join(out, `${pluginSlug}.php`)
  fs.writeFileSync(mainFile, read(mainFile).replaceAll('{{brandName}}', brand.name).replaceAll('{{brandUrl}}', brand.url))

  // Icon set: the SVG files and a mask-image rule per icon (used by the editor's icon pickers)
  const iconsDir = path.join(core, 'icons')
  const names = fs.readdirSync(iconsDir).filter(name => name.endsWith('.svg')).map(name => name.slice(0, -4)).sort()
  copyDir(iconsDir, path.join(out, 'icons'))
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true })
  fs.writeFileSync(path.join(out, 'assets', 'icons.css'), iconCss(new Map(names.map(name => [name, new Set()])), name => read(path.join(iconsDir, `${name}.svg`))))

  // Behaviour and component styles for themes that don't ship core.js and the kit CSS themselves
  fs.writeFileSync(path.join(out, 'assets', 'kit-blocks.js'), [path.join(core, 'wp', 'wp.js'), path.join(core, 'js', 'core.js')].map(read).join('\n'))
  fs.writeFileSync(path.join(out, 'assets', 'kit-blocks.css'), componentCss([path.join(core, 'css', 'base.css'), path.join(core, 'wp', 'wp.css')].map(read)))

  // Editor script dependencies, the same format @wordpress/scripts writes
  const hash = crypto.createHash('sha1').update(read(path.join(source, 'editor', 'editor.js'))).digest('hex').slice(0, 12)
  fs.writeFileSync(path.join(out, 'editor', 'editor.asset.php'), `<?php return array( 'dependencies' => array( ${editorDependencies.map(dep => `'${dep}'`).join(', ')} ), 'version' => '${hash}' );\n`)

  // Every block.json must parse and name its render file
  for (const name of fs.readdirSync(path.join(out, 'blocks'))) {
    const meta = JSON.parse(read(path.join(out, 'blocks', name, 'block.json')))
    if (meta.render && !fs.existsSync(path.join(out, 'blocks', name, meta.render.replace(/^file:\.\//, '')))) throw new Error(`plugin block ${name}: missing ${meta.render}`)
  }

  built = true
  console.log(`[${pluginSlug}] built plugin ${version} into dist-wp/${pluginSlug}/ (${names.length} icons) in ${Date.now() - started} ms`)
  return out
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    buildPlugin()
  } catch (error) {
    console.error(`Plugin build failed: ${error.message}`)
    process.exit(1)
  }
}
