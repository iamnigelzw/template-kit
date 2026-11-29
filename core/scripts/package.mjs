// Builds, checks and zips a theme into a ready-to-sell package: packages/<theme>-<version>.zip
//   node core/scripts/package.mjs              package every theme
//   node core/scripts/package.mjs meridian     package one
//
// The zip is a self-contained project for the buyer: core/, that one theme, package.json, lockfile,
// the buyer README and licence, and a prebuilt dist/<theme>/ for buyers who never run Node.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { allThemes, buildTheme, kit } from './build.mjs'

const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const themes = requested.length ? requested : allThemes()
const outDir = path.join(kit, 'packages')
fs.mkdirSync(outDir, { recursive: true })

// --- Minimal zip writer (deflate, no dependencies) -----------------------------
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
function zip(entries) {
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

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name)
  return entry.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join('/')]
})

for (const theme of themes) {
  buildTheme(theme)
  execFileSync(process.execPath, [path.join(kit, 'core', 'scripts', 'check.mjs'), theme], { stdio: 'inherit' })

  const meta = JSON.parse(fs.readFileSync(path.join(kit, 'themes', theme, 'theme.json'), 'utf8'))
  const folder = `${theme}-${meta.version}`
  const entries = []
  const add = (name, data) => entries.push({ name: `${folder}/${name}`, data: Buffer.isBuffer(data) ? data : Buffer.from(data) })
  const addDir = (from, to, skip = () => false) => { for (const rel of walk(from)) if (!skip(rel)) add(`${to}/${rel}`, fs.readFileSync(path.join(from, rel))) }
  const fill = text => text.replaceAll('{{themeName}}', meta.name).replaceAll('{{theme}}', theme).replaceAll('{{version}}', meta.version)

  addDir(path.join(kit, 'core'), 'core', rel => rel.startsWith('docs/') || rel === 'scripts/package.mjs')
  addDir(path.join(kit, 'themes', theme), `themes/${theme}`)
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
  add('LICENSE.txt', fill(fs.readFileSync(path.join(kit, 'core', 'docs', 'LICENSE.txt'), 'utf8')))
  if (fs.existsSync(path.join(kit, 'themes', theme, 'CHANGELOG.md'))) add('CHANGELOG.md', fs.readFileSync(path.join(kit, 'themes', theme, 'CHANGELOG.md')))

  const out = path.join(outDir, `${folder}.zip`)
  fs.writeFileSync(out, zip(entries))
  console.log(`[${theme}] packaged ${entries.length} files into packages/${folder}.zip (${Math.round(fs.statSync(out).size / 1024)} KB)`)
}
