// Builds, checks and zips a theme into a ready-to-sell package: packages/<theme>-<version>.zip
//   node core/scripts/package.mjs              package every theme
//   node core/scripts/package.mjs meridian     package one
//   node core/scripts/package.mjs meridian --wp   also zip the WordPress theme: packages/<theme>-wp-<version>.zip
//                                                 and the Kit Blocks plugin: packages/kit-blocks-<version>.zip
//
// The zip is a self-contained project for the buyer: core/, that one theme, package.json, lockfile,
// the buyer README and licence, and a prebuilt dist/<theme>/ for buyers who never run Node.
//
// Licence: themes/<theme>/LICENSE.txt (the product's own terms) if it exists, else core/docs/LICENSE.txt.
// Themes marked "internal": true in theme.json (starters such as Meridian) are not packaged; pass
// --internal to zip one anyway, e.g. to test the package.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { allThemes, buildTheme, kit } from './build.mjs'
import { buildWpTheme } from './build-wp.mjs'
import { pluginSlug, pluginVersion } from './build-plugin.mjs'
import { brand, loadTheme, walk, zip } from './lib.mjs'

const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const themes = requested.length ? requested : allThemes()
const wp = process.argv.includes('--wp')
const allowInternal = process.argv.includes('--internal')
const outDir = path.join(kit, 'packages')
fs.mkdirSync(outDir, { recursive: true })

for (const theme of themes) {
  const meta = JSON.parse(fs.readFileSync(path.join(kit, 'themes', theme, 'theme.json'), 'utf8'))
  if (meta.internal && !allowInternal) {
    console.log(`[${theme}] skipped: internal starter theme, not for sale (pass --internal to package it anyway)`)
    continue
  }
  const licenceFile = [path.join(kit, 'themes', theme, 'LICENSE.txt'), path.join(kit, 'core', 'docs', 'LICENSE.txt')].find(file => fs.existsSync(file))
  const { site } = loadTheme(theme)
  buildTheme(theme)
  execFileSync(process.execPath, [path.join(kit, 'core', 'scripts', 'check.mjs'), theme], { stdio: 'inherit' })

  const folder = `${theme}-${meta.version}`
  const entries = []
  const add = (name, data) => entries.push({ name: `${folder}/${name}`, data: Buffer.isBuffer(data) ? data : Buffer.from(data) })
  const addDir = (from, to, skip = () => false) => { for (const rel of walk(from)) if (!skip(rel)) add(`${to}/${rel}`, fs.readFileSync(path.join(from, rel))) }
  const fill = text => text.replaceAll('{{themeName}}', meta.name).replaceAll('{{theme}}', theme).replaceAll('{{version}}', meta.version)
    .replaceAll('{{licensor}}', site.copyright).replaceAll('{{licensorUrl}}', site.copyrightUrl)
    .replaceAll('{{licensorCompany}}', brand.company)

  addDir(path.join(kit, 'core'), 'core', rel => rel.startsWith('docs/') || rel === 'scripts/package.mjs')
  addDir(path.join(kit, 'themes', theme), `themes/${theme}`, rel => rel === 'LICENSE.txt')
  addDir(path.join(kit, 'dist', theme), `dist/${theme}`)

  const pkg = JSON.parse(fs.readFileSync(path.join(kit, 'package.json'), 'utf8'))
  pkg.name = `${theme}-template`
  pkg.version = meta.version
  pkg.description = meta.description
  delete pkg.scripts.package
  add('package.json', `${JSON.stringify(pkg, null, 2)}\n`)
  for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', '.gitattributes', '.gitignore']) {
    if (fs.existsSync(path.join(kit, file))) add(file, fs.readFileSync(path.join(kit, file)))
  }
  add('README.md', fill(fs.readFileSync(path.join(kit, 'core', 'docs', 'BUYER-README.md'), 'utf8')))
  const licence = fill(fs.readFileSync(licenceFile, 'utf8'))
  const unfinished = [/\bDRAFT\b/.test(licence) && 'it is marked DRAFT', /\[[A-Z][A-Z ,.()0-9-]+\]/.test(licence) && 'it has [BRACKETED] fields to fill in'].filter(Boolean)
  if (unfinished.length) console.warn(`[${theme}] WARNING: licence ${path.relative(kit, licenceFile)} is not ready to ship: ${unfinished.join(', ')}`)
  add('LICENSE.txt', licence)
  if (fs.existsSync(path.join(kit, 'themes', theme, 'CHANGELOG.md'))) add('CHANGELOG.md', fs.readFileSync(path.join(kit, 'themes', theme, 'CHANGELOG.md')))

  const out = path.join(outDir, `${folder}.zip`)
  fs.writeFileSync(out, zip(entries))
  console.log(`[${theme}] packaged ${entries.length} files into packages/${folder}.zip (${Math.round(fs.statSync(out).size / 1024)} KB)`)

  if (wp) {
    buildWpTheme(theme)
    const wpDir = path.join(kit, 'dist-wp', theme)
    const wpEntries = walk(wpDir).map(rel => ({ name: `${theme}/${rel}`, data: fs.readFileSync(path.join(wpDir, rel)) }))
    wpEntries.push({ name: `${theme}/LICENSE.txt`, data: Buffer.from(licence) })
    const wpOut = path.join(outDir, `${theme}-wp-${meta.version}.zip`)
    fs.writeFileSync(wpOut, zip(wpEntries))
    console.log(`[${theme}] packaged WordPress theme into packages/${path.basename(wpOut)} (${Math.round(fs.statSync(wpOut).size / 1024)} KB)`)
  }
}

// The companion plugin, once (buildWpTheme built it into dist-wp/kit-blocks/)
if (wp) {
  const pluginDir = path.join(kit, 'dist-wp', pluginSlug)
  const pluginOut = path.join(outDir, `${pluginSlug}-${pluginVersion()}.zip`)
  fs.writeFileSync(pluginOut, zip(walk(pluginDir).map(rel => ({ name: `${pluginSlug}/${rel}`, data: fs.readFileSync(path.join(pluginDir, rel)) }))))
  console.log(`[${pluginSlug}] packaged plugin into packages/${path.basename(pluginOut)} (${Math.round(fs.statSync(pluginOut).size / 1024)} KB)`)
}
