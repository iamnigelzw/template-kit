// Builds a theme as a WordPress block theme into dist-wp/<theme>/ (zip that folder to install it).
//   node core/scripts/build-wp.mjs [theme]       (or: node core/scripts/build.mjs <theme> --wp)
//
// Same sources as the HTML build: tokens.json → theme.json (palette, fonts, sizes, radii, shadows) plus a
// Dark style variation; site.json → template text; base.css + theme.css + core/wp/wp.css → kit.css;
// core.js → kit.js. Templates, template parts, partials and patterns come from core/wp/ and themes/<theme>/wp/
// (theme files win), rendered with the same {{tags}} as the HTML pages.
// Sections (themes/<theme>/sections/*.html) become block patterns through wp-blocks.mjs, one per section
// plus one per page ("Page: Home") made of that page's sections. Sections that use the Kit Blocks plugin's
// blocks go to patterns-kit/, which functions.php registers only while the plugin is active. The plugin itself
// is built alongside (build-plugin.mjs → dist-wp/kit-blocks/).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allThemes, brand, copyDir, copyFonts, core, createRenderer, emptyDir, escapeHtml, kit, loadSections, loadTheme, mapRules, pageSections, parseFrontMatter, read, readJson, selectorList, tailwind } from './lib.mjs'
import { buildPlugin, pluginSlug } from './build-plugin.mjs'
import { convertSection, iconCss } from './wp-blocks.mjs'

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
      // appearanceTools without blockGap: the kit CSS owns the spacing between blocks, as in the HTML build
      background: { backgroundImage: true, backgroundSize: true },
      border: { color: true, radius: true, style: true, width: true },
      dimensions: { aspectRatio: true, minHeight: true },
      position: { sticky: true },
      spacing: { margin: true, padding: true },
      useRootPaddingAwareAlignments: true,
      layout: { contentSize: '820px', wideSize: '1240px' },
      color: { link: true, defaultPalette: false, defaultGradients: false, defaultDuotone: false, palette: palette(tokens.colors.light, tokens.colors.names) },
      typography: {
        defaultFontSizes: false,
        lineHeight: true,
        fluid: false,
        fontFamilies: [family('body'), family('display')],
        fontSizes: sizes.map(([slug, name, size]) => ({ slug, name, size })),
      },
      custom: { radius: tokens.radius, shadow: tokens.shadow?.light ?? {} },
    },
    styles: {
      color: { background: color('bg'), text: color('ink') },
      typography: { fontFamily: preset('font-family', 'body'), fontSize: preset('font-size', 'medium'), lineHeight: '1.65' },
      spacing: { padding: { left: 'clamp(20px, 4vw, 40px)', right: 'clamp(20px, 4vw, 40px)' } },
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

// The "Inverse band" block style adds .is-style-inverse; the kit styles dark bands as .section-inverse (text,
// cards, stats, steps, quotes...). Repeat every .section-inverse rule for .is-style-inverse so the style works.
function inverseStyleCss(css) {
  return mapRules(css, (selector, decls) => {
    const parts = selectorList(selector).filter(part => part.includes('.section-inverse'))
    return parts.length ? `${parts.map(part => part.replaceAll('.section-inverse', '.is-style-inverse')).join(',')}{${decls.join(';')}}` : ''
  })
}

// The editor canvas adds WordPress's default block gap (`:root :where(.is-layout-flow) > *` margins, flex and
// grid gaps of 24px) even though theme.json leaves blockGap out, so the live site has none of it. Those rules
// load after kit.css and win, which pushes the kit's grids out of line in the editor. kit-editor.css (editor
// only) undoes them inside .editor-styles-wrapper, then repeats every margin and gap rule of kit.css with
// the same prefix so the kit's own spacing wins again, in the same order as on the site.
function editorCss(css) {
  // Spacing, plus position: the editor's block wrapper sets `position: relative` on every block
  const spacing = /^(margin(-(top|bottom|block|block-start|block-end))?|gap|row-gap|position)$/
  const walk = text => mapRules(text, (selector, decls) => {
    const keep = decls.filter(d => spacing.test(d.split(':')[0].trim()))
    const parts = selectorList(selector).filter(part => !/^(html|body|:root|\*|::)/.test(part))
    return keep.length && parts.length ? `${parts.map(part => `.editor-styles-wrapper ${part}`).join(',')}{${keep.join(';')}}` : ''
  })
  const reset = '.editor-styles-wrapper :is(.is-layout-flow,.is-layout-constrained)>*{margin-block-start:0;margin-block-end:0}'
    + '.editor-styles-wrapper :is(.is-layout-flex,.is-layout-grid){gap:normal}'
    // Empty decorative groups in locked patterns (orbs, icon frames): no "Select a layout" picker, and no
    // layout box for the wrapper the editor puts around them. Groups people add themselves keep the picker.
    + '.editor-styles-wrapper .is-editing-disabled.wp-block-group__placeholder>.components-placeholder{display:none}'
    + '.editor-styles-wrapper div:not([class]):has(>.is-editing-disabled.wp-block-group__placeholder){display:contents}'
    // Breadcrumbs: the editor wraps each item in a block-level text box, which drops the "/" onto its own line
    + '.editor-styles-wrapper .breadcrumbs>li{display:flex;align-items:baseline}'
  return `/* Generated by the template kit (editor only): see editorCss() in core/scripts/build-wp.mjs */\n${reset}\n${walk(css)}\n`
}

// PHP for a link or image URL inside a pattern: site-relative links follow the WordPress address, theme
// assets resolve inside the theme folder, everything else is printed as written.
const phpString = value => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const patternUrl = href => (/^\/(?!\/)/.test(href) ? `<?php echo esc_url( home_url( ${phpString(href)} ) ); ?>` : escapeHtml(href))
const patternHeader = fields => `<?php\n/**\n${Object.entries(fields).filter(([, value]) => value !== undefined).map(([key, value]) => ` * ${key}: ${value}`).join('\n')}\n *\n * Generated by the template kit: edit the source named above, not this file.\n *\n * @package ${fields.Slug.split('/')[0]}\n */\n\n?>\n`

function buildPatterns({ theme, themeDir, meta, find }, out, data) {
  const sections = loadSections(themeDir)
  const { render } = createRenderer(find)
  const icons = new Map()
  const skipped = []
  const built = new Set()
  const needPlugin = []
  // Images: the path inside the theme (copied from public/assets/img/), and PHP that prints its URL
  const themeFile = src => {
    const rel = src.replace(/^\//, '')
    if (!/^assets\/img\/[\w./-]+$/.test(rel) || rel.includes('..') || !fs.existsSync(path.join(themeDir, 'public', rel))) throw new Error(`image ${src} must be in themes/${theme}/public/assets/img/`)
    return rel
  }
  const assetUrl = src => `<?php echo esc_url( get_theme_file_uri( ${phpString(themeFile(src))} ) ); ?>`
  fs.mkdirSync(path.join(out, 'patterns'), { recursive: true })
  fs.mkdirSync(path.join(out, 'patterns-kit'), { recursive: true })
  for (const section of sections.values()) {
    if (section.wp?.startsWith('skip')) { skipped.push(`${section.name} (${section.wp.replace(/^skip,?\s*/, '') || 'skipped'})`); continue }
    const html = render(section.body, data)
    let result
    try {
      result = convertSection(html, { url: patternUrl, asset: assetUrl, themeFile, name: `sections/${section.name}.html`, title: section.title })
    } catch (error) {
      throw new Error(`${error.message}\n  (fix the section, or mark it "wp: skip, <reason>" in its front matter)`)
    }
    for (const [icon, sizes] of result.icons) { if (!icons.has(icon)) icons.set(icon, new Set()); sizes.forEach(size => icons.get(icon).add(size)) }
    const header = patternHeader({ Title: section.title, Slug: `${theme}/${section.name}`, Categories: [theme, section.category].filter(Boolean).join(', '), 'Viewport Width': 1440, Source: `themes/${theme}/sections/${section.name}.html` })
    // Patterns with Kit Blocks blocks are registered by functions.php, and only while the plugin is active
    if (result.kitBlocks.size) needPlugin.push(section.name)
    fs.writeFileSync(path.join(out, result.kitBlocks.size ? 'patterns-kit' : 'patterns', `${section.name}.php`), `${header}${result.markup}\n`)
    built.add(section.name)
  }

  // Page patterns: offered when someone creates a new page ("Choose a pattern"), and used by the importer
  const pagesDir = path.join(themeDir, 'pages')
  let pages = 0
  for (const file of fs.readdirSync(pagesDir).filter(name => name.endsWith('.html'))) {
    const { data: page } = parseFrontMatter(path.join(pagesDir, file))
    const names = pageSections(page, sections, file).filter(name => built.has(name))
    if (!names.length || file === '404.html') continue
    const slug = file === 'index.html' ? 'home' : file.slice(0, -5)
    const title = `Page: ${page.title.split(/\s+[|\u2013\u2014]\s+/)[0]}`
    const header = patternHeader({ Title: title, Slug: `${theme}/page-${slug}`, Categories: `${theme}-pages`, 'Block Types': 'core/post-content', 'Post Types': 'page', 'Viewport Width': 1440, Source: `themes/${theme}/pages/${file}` })
    fs.writeFileSync(path.join(out, 'patterns', `page-${slug}.php`), `${header}${names.map(name => `<!-- wp:pattern {"slug":"${theme}/${name}"} /-->`).join('\n\n')}\n`)
    pages++
  }
  console.log(`[${theme}] WordPress: ${built.size} section patterns (${needPlugin.length} need Kit Blocks: ${needPlugin.join(', ') || 'none'}), ${pages} page patterns${skipped.length ? `; skipped ${skipped.length}: ${skipped.join(', ')}` : ''}`)
  return icons
}

/** readme.txt "Resources" lines for the bundled fonts: copyright from each package's LICENSE, licence from package.json. */
function fontCredits(meta) {
  const packages = [...new Set((meta.fonts ?? []).map(font => font.package))]
  return packages.map(name => {
    const dir = path.join(kit, 'node_modules', ...name.split('/'))
    const pkg = readJson(path.join(dir, 'package.json'))
    const copyright = read(path.join(dir, 'LICENSE')).match(/Copyright \d{4}[^\n]*?\([^)]*\)/)?.[0]
    if (!copyright || !pkg.license) throw new Error(`[${meta.name}] readme.txt: no copyright or licence found for ${name}`)
    const family = (meta.fonts.find(font => font.package === name).family).replace(/ Variable$/, '')
    return `* ${family} font, ${copyright}\n  License: ${pkg.license === 'OFL-1.1' ? 'SIL Open Font License 1.1, https://openfontlicense.org' : pkg.license}`
  }).join('\n')
}

export function buildWpTheme(theme) {
  const started = Date.now()
  const loaded = loadTheme(theme)
  const { themeDir, meta, site, find } = loaded
  const out = path.join(kit, 'dist-wp', theme)
  emptyDir(out)
  buildPlugin()

  const { render } = createRenderer(find)
  const data = {
    // The theme's author is the brand, not the demo business in site.json
    author: brand.name,
    authorUrl: brand.url,
    testedUpTo: meta.wp?.testedUpTo ?? '7.2',
    ...site,
    // The theme's own page, not the demo business's url from site.json (Theme Check wants a real theme URI)
    themeUri: meta.wp?.themeUri ?? brand.url,
    brandCompany: brand.company,
    fontCredits: fontCredits(meta),
    themeName: meta.name,
    themeDescription: meta.wp?.description ?? meta.description,
    version: meta.version,
    textDomain: theme,
    year: String(new Date().getFullYear()),
    topicOptions: (site.contact?.topics ?? []).map(topic => `<option>${escapeHtml(topic)}</option>`).join(''),
  }
  const renderFile = (from, to) => {
    const text = render(read(from), data, 0, 'wp/partials')
    const leftover = text.match(/\{\{[^}]*\}\}/)
    if (leftover) throw new Error(`${path.relative(kit, from)}: unresolved template tag ${leftover[0]}`)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, text)
  }

  // Root files, then templates / parts / patterns (core first, theme files override). functions.php comes
  // after the patterns: it lists the icons their CSS covers.
  renderFile(find('wp', 'style.css'), path.join(out, 'style.css'))
  renderFile(find('wp', 'readme.txt'), path.join(out, 'readme.txt'))
  for (const dir of ['templates', 'parts', 'patterns']) {
    const files = new Map()
    for (const base of [path.join(core, 'wp', dir), path.join(themeDir, 'wp', dir)]) {
      if (fs.existsSync(base)) for (const name of fs.readdirSync(base)) files.set(name, path.join(base, name))
    }
    for (const [name, from] of files) renderFile(from, path.join(out, dir, name))
  }
  for (const part of ['header', 'footer']) if (!fs.existsSync(path.join(out, 'parts', `${part}.html`))) throw new Error(`[${theme}] WordPress build needs themes/${theme}/wp/parts/${part}.html`)

  // Patterns from sections, then whole-page patterns
  const icons = buildPatterns(loaded, out, data)
  // Icons that hand-written parts and patterns name in kit-icon-* classes (header menu, footer details)
  for (const dir of ['parts', 'patterns']) {
    for (const name of fs.readdirSync(path.join(out, dir))) {
      for (const [, classes] of read(path.join(out, dir, name)).matchAll(/class(?:Name)?"?[=:]\s*"([^"]*\bkit-icon-[^"]*)"/g)) {
        const list = classes.split(/\s+/)
        const sizes = list.map(cls => cls.match(/^kit-icon-s(\d+)$/)?.[1]).filter(Boolean).map(Number)
        for (const cls of list) {
          const icon = cls.match(/^kit-icon-([a-z0-9-]+)$/)?.[1]
          if (!icon || !find('icons', `${icon}.svg`)) continue
          if (!icons.has(icon)) icons.set(icon, new Set())
          sizes.forEach(size => icons.get(icon).add(size))
        }
      }
    }
  }
  const phpList = values => `array( ${[...values].map(value => `'${value}'`).join(', ')} )`
  renderFile(find('wp', 'functions.php'), path.join(out, 'functions.php'))
  fs.writeFileSync(path.join(out, 'functions.php'), read(path.join(out, 'functions.php'))
    .replace("'@@KIT_ICONS@@'", phpList([...icons.keys()].sort()))
    .replace("'@@KIT_ICON_SIZES@@'", phpList([...new Set([...icons.values()].flatMap(sizes => [...sizes]))].sort((a, b) => a - b)))
    // Same fonts the HTML build preloads: those not marked "preload": false in theme.json
    .replace("array( '@@KIT_FONT_PRELOADS@@' )", phpList((meta.fonts ?? []).filter(font => font.preload !== false).map(font => font.file))))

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
  const scripts = [path.join(core, 'wp', 'wp.js'), path.join(core, 'js', 'core.js'), path.join(themeDir, 'js', 'theme.js')].filter(file => fs.existsSync(file))
  fs.mkdirSync(path.join(out, 'assets', 'js'), { recursive: true })
  fs.writeFileSync(path.join(out, 'assets', 'js', 'kit.js'), scripts.map(read).join('\n'))

  // CSS entry: no Tailwind preflight (WordPress has its own base styles), then core components, the WP
  // adapter, the theme's own styles and the utilities, all unlayered: WordPress's own CSS is unlayered, and
  // layered rules would lose to it whatever their specificity. Tailwind scans the generated theme for classes.
  const cacheDir = path.join(kit, '.cache')
  fs.mkdirSync(cacheDir, { recursive: true })
  const rel = file => path.relative(cacheDir, file).split(path.sep).join('/')
  const entry = path.join(cacheDir, `${theme}-wp.css`)
  fs.writeFileSync(entry, [
    "@import 'tailwindcss/theme.css' layer(theme);",
    `@import '${rel(path.join(core, 'css', 'tailwind-theme.css'))}';`,
    `@import '${rel(path.join(core, 'css', 'base.css'))}';`,
    `@import '${rel(path.join(core, 'wp', 'wp.css'))}';`,
    `@import '${rel(path.join(themeDir, 'css', 'theme.css'))}';`,
    "@import 'tailwindcss/utilities.css';",
    `@source '${rel(out)}';`,
    '',
  ].join('\n'))
  const cssOut = path.join(out, 'assets', 'css', 'kit.css')
  tailwind(entry, cssOut)
  // The bridge goes after the kit CSS: base.css declares fallback values for the same variables on :root
  const compiled = read(cssOut)
  fs.writeFileSync(cssOut, compiled + iconCss(icons, name => read(find('icons', `${name}.svg`))) + '\n' + inverseStyleCss(compiled) + '\n' + bridgeCss(loaded))
  fs.writeFileSync(path.join(out, 'assets', 'css', 'kit-editor.css'), editorCss(read(cssOut)))

  // Translation templates and translations (themes/<theme>/wp/languages/, written by `pnpm pot`)
  copyDir(path.join(themeDir, 'wp', 'languages'), path.join(out, 'languages'))

  if (fs.existsSync(path.join(themeDir, 'wp', 'screenshot.png'))) fs.copyFileSync(path.join(themeDir, 'wp', 'screenshot.png'), path.join(out, 'screenshot.png'))
  else console.warn(`[${theme}] WordPress: no themes/${theme}/wp/screenshot.png (1200×900) yet; WordPress shows a blank preview`)

  // WordPress Playground blueprint for local testing: activates Kit Blocks and the theme, pretty permalinks, and
  // one page per page pattern (landing template, "home" as the front page). Run the command in README.md (it
  // mounts dist-wp/kit-blocks as a plugin).
  const setup = `<?php
require '/wordpress/wp-load.php';
update_option( 'permalink_structure', '/%postname%/' );
$prefix = get_stylesheet() . '/page-';
foreach ( WP_Block_Patterns_Registry::get_instance()->get_all_registered() as $pattern ) {
	if ( 0 !== strpos( $pattern['name'], $prefix ) ) continue;
	$slug = substr( $pattern['name'], strlen( $prefix ) );
	// The pattern's blocks, not a reference to it: the Site Editor's previews don't expand pattern references
	$content = serialize_blocks( resolve_pattern_blocks( parse_blocks( $pattern['content'] ) ) );
	$id   = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_name' => $slug, 'post_title' => preg_replace( '/^Page: /', '', $pattern['title'] ), 'post_content' => wp_slash( $content ) ) );
	update_post_meta( $id, '_wp_page_template', 'page-landing' );
	if ( 'home' === $slug ) { update_option( 'show_on_front', 'page' ); update_option( 'page_on_front', $id ); }
}
// The header's Journal link: an empty page that WordPress uses as the posts page (templates/home.html)
$journal = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_name' => 'journal', 'post_title' => 'Journal' ) );
update_option( 'page_for_posts', $journal );
flush_rewrite_rules();
`
  fs.writeFileSync(path.join(cacheDir, `${theme}-blueprint.json`), `${JSON.stringify({
    $schema: 'https://playground.wordpress.net/blueprint-schema.json',
    landingPage: '/',
    preferredVersions: { php: '8.3', wp: 'latest' },
    steps: [
      { step: 'activatePlugin', pluginPath: `${pluginSlug}/${pluginSlug}.php` },
      { step: 'activateTheme', themeFolderName: theme },
      { step: 'setSiteOptions', options: { blogname: site.name, blogdescription: site.tagline ?? '' } },
      { step: 'runPHP', code: setup },
    ],
  }, null, 2)}\n`)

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
