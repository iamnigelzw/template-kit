// Generates the translation templates with WP-CLI and saves them in the sources, so every build ships them:
//   themes/<theme>/wp/languages/<theme>.pot    copied to dist-wp/<theme>/languages/ by build-wp.mjs
//   core/wp-plugin/languages/kit-blocks.pot    copied to dist-wp/kit-blocks/languages/ by build-plugin.mjs
//
//   node core/scripts/pot.mjs             every theme + Kit Blocks
//   node core/scripts/pot.mjs meridian    one theme + Kit Blocks
//
// Needs WP-CLI: `wp` on the PATH, or LocalWP installed (its bundled PHP and WP-CLI are used). Builds first,
// so the templates match the current sources.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildWpTheme } from './build-wp.mjs'
import { buildPlugin, pluginSlug } from './build-plugin.mjs'
import { allThemes, core, kit, themesDir } from './lib.mjs'

const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const themes = requested.length ? requested : allThemes()
const rel = file => path.relative(kit, file).split(path.sep).join('/')

/** `wp` from the PATH, else the PHP and WP-CLI that LocalWP installs (newest PHP), else null. */
function findWpCli() {
  // On Windows `wp` is a .bat file, which needs the shell. The arguments here are plain words and relative
  // paths without spaces, so they go in as one command string.
  const viaPath = (args, options) => process.platform === 'win32'
    ? spawnSync(['wp', ...args].join(' '), { ...options, shell: true })
    : spawnSync('wp', args, options)
  if (viaPath(['cli', 'version'], { cwd: kit, encoding: 'utf8' }).status === 0) return viaPath
  const phar = [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Local'), '/Applications/Local.app/Contents', '/opt/Local']
    .filter(Boolean).map(dir => path.join(dir, 'resources', 'extraResources', 'bin', 'wp-cli', 'wp-cli.phar')).find(file => fs.existsSync(file))
  const services = [process.env.APPDATA && path.join(process.env.APPDATA, 'Local', 'lightning-services'), path.join(os.homedir(), 'Library', 'Application Support', 'Local', 'lightning-services')]
    .filter(dir => dir && fs.existsSync(dir))
  const version = name => (name.match(/php-([\d.]+)/)?.[1] ?? '0').split('.').map(Number)
  const newer = (a, b) => { const x = version(a), y = version(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0 }
  const php = services.flatMap(dir => fs.readdirSync(dir).filter(name => name.startsWith('php-')).sort(newer).map(name => path.join(dir, name, 'bin')))
    .flatMap(bin => ['win64/php.exe', 'darwin-arm64/bin/php', 'darwin/bin/php', 'linux/bin/php'].map(sub => path.join(bin, sub))).find(file => fs.existsSync(file))
  if (!phar || !php) return null
  // Local's PHP runs here without its php.ini, so load what make-pot needs from its own ext folder: mbstring for
  // string extraction, curl and openssl to download WordPress's theme-i18n.json (for theme.json strings)
  const ext = path.join(path.dirname(php), 'ext')
  const extension = name => process.platform === 'win32' ? `php_${name}.dll` : name
  const extensions = fs.existsSync(ext) ? ['-d', `extension_dir=${ext}`, ...['mbstring', 'curl', 'openssl'].flatMap(name => ['-d', `extension=${extension(name)}`])] : []
  return (args, options) => spawnSync(php, [...extensions, phar, ...args], options)
}

const wp = findWpCli()
if (!wp) {
  console.error('No WP-CLI found: `wp` is not on the PATH and LocalWP\'s PHP and WP-CLI were not found. Install LocalWP or WP-CLI.')
  process.exit(1)
}

function makePot(source, domain, pot) {
  fs.mkdirSync(path.dirname(pot), { recursive: true })
  // Relative paths with forward slashes: no quoting trouble in the Windows shell
  const result = wp(['i18n', 'make-pot', rel(source), rel(pot), `--domain=${domain}`, '--exclude=languages'], { cwd: kit, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`make-pot failed for ${domain}`)
    process.exit(1)
  }
  const count = (fs.readFileSync(pot, 'utf8').match(/^msgid "./gm) ?? []).length
  console.log(`[${domain}] ${count} strings → ${rel(pot)}`)
}

for (const theme of themes) {
  buildWpTheme(theme)
  makePot(path.join(kit, 'dist-wp', theme), theme, path.join(themesDir, theme, 'wp', 'languages', `${theme}.pot`))
}
makePot(buildPlugin({ force: true }), pluginSlug, path.join(core, 'wp-plugin', 'languages', `${pluginSlug}.pot`))
console.log('Rebuild (pnpm build:wp) to copy the new templates into dist-wp.')
