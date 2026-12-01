// Builds the companion plugin (core/wp-plugin/) into dist-wp/kit-blocks/ (zip that folder to install it).
//   node core/scripts/build-plugin.mjs        (also run by `pnpm build:wp` and `pnpm package <theme> --wp`)
//
// Adds to the sources: the core icon set (icons/*.svg) and its mask CSS for icon pickers (assets/icons.css),
// the behaviour script for non-kit themes (assets/kit-blocks.js = core/wp/wp.js + core/js/core.js) and the
// editor script's dependency list (editor/editor.asset.php). The version is the plugin header's Version.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brand, copyDir, core, emptyDir, kit, read } from './lib.mjs'
import { iconCss } from './wp-blocks.mjs'

export const pluginSlug = 'kit-blocks'
const source = path.join(core, 'wp-plugin')
const editorDependencies = ['wp-block-editor', 'wp-blocks', 'wp-components', 'wp-compose', 'wp-element', 'wp-hooks', 'wp-i18n', 'wp-server-side-render']

export function pluginVersion() {
  const main = read(path.join(source, `${pluginSlug}.php`))
  const version = main.match(/^\s*\*\s*Version:\s*(\S+)/m)?.[1]
  const constant = main.match(/define\(\s*'KIT_BLOCKS_VERSION',\s*'([^']+)'/)?.[1]
  if (!version || version !== constant) throw new Error(`core/wp-plugin/${pluginSlug}.php: the Version header (${version}) and KIT_BLOCKS_VERSION (${constant}) must match`)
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

  // Behaviour for themes that don't ship core.js themselves
  fs.writeFileSync(path.join(out, 'assets', 'kit-blocks.js'), [path.join(core, 'wp', 'wp.js'), path.join(core, 'js', 'core.js')].map(read).join('\n'))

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
