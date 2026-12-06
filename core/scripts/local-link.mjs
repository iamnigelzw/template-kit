// Links the WordPress builds into a LocalWP site, so every `pnpm build:wp` shows up there without copying.
//   node core/scripts/local-link.mjs                     every theme + Kit Blocks into the Local site "kit-test"
//   node core/scripts/local-link.mjs meridian            one theme + Kit Blocks
//   node core/scripts/local-link.mjs --site=shop-test    another Local site (~/Local Sites/<name>)
//   node core/scripts/local-link.mjs --path=D:/sites/x/app/public/wp-content   any WordPress install
//   node core/scripts/local-link.mjs --unlink            remove the links again (the builds stay)
//
// Links are directory junctions (no admin rights needed on Windows; symlinks elsewhere). A real folder
// already sitting where a link goes is never touched: the script stops and says so.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildWpTheme } from './build-wp.mjs'
import { buildPlugin, pluginSlug } from './build-plugin.mjs'
import { allThemes, kit } from './lib.mjs'

const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const themes = requested.length ? requested : allThemes()
const unlink = process.argv.includes('--unlink')
const site = option('site') ?? 'kit-test'
const wpContent = path.resolve(option('path') ?? path.join(os.homedir(), 'Local Sites', site, 'app', 'public', 'wp-content'))

if (!fs.existsSync(path.join(wpContent, 'themes')) || !fs.existsSync(path.join(wpContent, 'plugins'))) {
  console.error(`No WordPress wp-content folder at ${wpContent}.\nCreate the site in Local first (name "${site}"), or pass --site=<name> or --path=<wp-content folder>.`)
  process.exit(1)
}

const isLink = file => {
  try { return fs.lstatSync(file).isSymbolicLink() } catch { return false }
}

let failed = false
function link(target, at) {
  const label = path.relative(wpContent, at).split(path.sep).join('/')
  if (isLink(at)) {
    const current = path.resolve(path.dirname(at), fs.readlinkSync(at))
    if (unlink || current !== path.resolve(target)) fs.unlinkSync(at)
    else return console.log(`  ${label}: already linked`)
    if (unlink) return console.log(`  ${label}: unlinked`)
  } else if (fs.existsSync(at)) {
    failed = true
    return console.error(`  ${label}: a real folder is there, left alone. Delete or rename it in the site, then run this again.`)
  } else if (unlink) {
    return console.log(`  ${label}: not linked`)
  }
  fs.symlinkSync(target, at, 'junction')
  console.log(`  ${label} → ${path.relative(kit, target).split(path.sep).join('/')}`)
}

console.log(`${unlink ? 'Unlinking from' : 'Linking into'} ${wpContent}`)
for (const theme of themes) {
  const target = path.join(kit, 'dist-wp', theme)
  if (!unlink && !fs.existsSync(path.join(target, 'style.css'))) buildWpTheme(theme)
  link(target, path.join(wpContent, 'themes', theme))
}
const pluginTarget = path.join(kit, 'dist-wp', pluginSlug)
if (!unlink && !fs.existsSync(pluginTarget)) buildPlugin()
link(pluginTarget, path.join(wpContent, 'plugins', pluginSlug))

if (!unlink && !failed) console.log('Done. Activate the theme and Kit Blocks in wp-admin; later builds show up on reload.')
process.exit(failed ? 1 : 0)
