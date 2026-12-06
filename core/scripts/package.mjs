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
// Demo-only stock photos: themes/<theme>/photos.json lists them ("demoOnly": true). The zips get a neutral
// placeholder of the same size and format in their place (theme sources, dist/ and the WordPress theme), so
// photos licensed for the demo site are never redistributed.
//
// Themes marked "internal": true in theme.json (starters such as Meridian) are not packaged; pass
// --internal to zip one anyway, e.g. to test the package.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { allThemes, buildTheme, kit } from './build.mjs'
import { buildWpTheme } from './build-wp.mjs'
import { pluginSlug, pluginVersion } from './build-plugin.mjs'
import { brand, loadTheme, walk, zip } from './lib.mjs'
import sharp from 'sharp'

// themes/<theme>/photos.json → Map of 'public/assets/img/x.jpg' → placeholder bytes
async function demoPhotoPlaceholders(theme) {
  const file = path.join(kit, 'themes', theme, 'photos.json')
  if (!fs.existsSync(file)) return new Map()
  const placeholders = new Map()
  for (const [rel, info] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).photos ?? {})) {
    if (!info.demoOnly) continue
    const source = path.join(kit, 'themes', theme, rel)
    if (!fs.existsSync(source)) throw new Error(`[${theme}] photos.json lists ${rel}, which doesn't exist`)
    const { width, height, format } = await sharp(source).metadata()
    const label = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#d9dee5"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${Math.round(Math.min(width, height) / 18)}" fill="#6b7685">Your photo · ${width}×${height}</text></svg>`
    placeholders.set(rel, await sharp(Buffer.from(label)).toFormat(format, { quality: 70 }).toBuffer())
  }
  return placeholders
}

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
  const placeholders = await demoPhotoPlaceholders(theme)
  // A built file at assets/img/x.jpg comes from the theme's public/assets/img/x.jpg
  const placeholderFor = (rel, built) => placeholders.get(built ? `public/${rel}` : rel)
  const addDir = (from, to, skip = () => false, built = false) => { for (const rel of walk(from)) if (!skip(rel)) add(`${to}/${rel}`, placeholderFor(rel, built) ?? fs.readFileSync(path.join(from, rel))) }
  const fill = text => text.replaceAll('{{themeName}}', meta.name).replaceAll('{{theme}}', theme).replaceAll('{{version}}', meta.version)
    .replaceAll('{{licensor}}', site.copyright).replaceAll('{{licensorUrl}}', site.copyrightUrl)
    .replaceAll('{{licensorCompany}}', brand.company)

  addDir(path.join(kit, 'core'), 'core', rel => rel.startsWith('docs/') || rel === 'scripts/package.mjs')
  addDir(path.join(kit, 'themes', theme), `themes/${theme}`, rel => rel === 'LICENSE.txt')
  addDir(path.join(kit, 'dist', theme), `dist/${theme}`, undefined, true)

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
  if (placeholders.size) console.log(`[${theme}] ${placeholders.size} demo-only photos replaced with placeholders (see themes/${theme}/photos.json)`)
  console.log(`[${theme}] packaged ${entries.length} files into packages/${folder}.zip (${Math.round(fs.statSync(out).size / 1024)} KB)`)

  if (wp) {
    buildWpTheme(theme)
    const wpDir = path.join(kit, 'dist-wp', theme)
    const wpEntries = walk(wpDir).map(rel => ({ name: `${theme}/${rel}`, data: placeholderFor(rel, true) ?? fs.readFileSync(path.join(wpDir, rel)) }))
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
