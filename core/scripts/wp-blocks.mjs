// Converts one rendered section of kit HTML (themes/<theme>/sections/*.html) into WordPress core-block markup
// for a block pattern. It knows a fixed set of shapes and throws on anything else, so a section never turns
// silently into blocks that look or behave differently from the HTML build.
//
//   section, div, figure, figcaption, dl, a card with block content   → core/group (classes kept)
//   p, h1–h6, and span/dt/dd holding only text                       → core/paragraph, core/heading
//   a.btn (alone in a <p>, or a row of them in a <div>)               → core/buttons + core/button
//   ul/ol of text items → core/list; of block items → groups          img, or a figure/div around one img → core/image
//   blockquote → core/quote     details → core/details     table → core/table
//
// Kit components that need the companion plugin (core/wp-plugin, "Kit Blocks") become its dynamic blocks:
//   div.marquee → kit/logo-strip (names, or logo <img>s from the theme's assets with the name as alt text)
//   [data-billing-toggle] → kit/billing-toggle     p[data-price] → kit/price     form[data-contact-form] → kit/contact-form
// result.kitBlocks lists the ones a section uses, so the theme registers that pattern only with the plugin.
//
// Kit behaviour moves to classes, because core blocks can't store data-* attributes. A small script in the
// WordPress theme (core/wp/wp.js) turns them back: data-reveal → kit-reveal (+ kit-reveal-N for the delay),
// data-count → kit-count (the number is read from the text), data-billing-scope → kit-billing-scope. Icons become CSS mask classes:
//   kit-icon kit-icon-NAME            an element that only holds an icon (the icon is drawn in ::before)
//   kit-icon-after / kit-icon-before  an icon after or before a link's or button's text
//   kit-icon-list                     a list whose items all start with the same icon (li::before)
//   kit-icon-sNN                      the icon size in px
// The build collects every icon used (result.icons) and writes the CSS for them.

const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'wbr'])
const INLINE = new Set(['em', 'strong', 'b', 'i', 'a', 'br', 'span', 'small', 'abbr', 'sup', 'sub', 'code', 'svg'])
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', middot: '\u00b7', mdash: '\u2014', ndash: '\u2013', minus: '\u2212', times: '\u00d7', hellip: '\u2026', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', oacute: '\u00f3', eacute: '\u00e9', aacute: '\u00e1', uuml: '\u00fc', ouml: '\u00f6', auml: '\u00e4', rarr: '\u2192', larr: '\u2190', check: '\u2713' }
// Icons that may sit inside running text (a table cell, a rating) become a character instead
const GLYPHS = { check: '\u2713', star: '\u2605' }
const BUTTON_CLASSES = { btn: null, 'btn-lg': 'btn-lg', 'btn-sm': 'btn-sm', 'btn-ghost': 'is-style-ghost', 'btn-light': 'is-style-light', 'btn-ghost-light': 'is-style-ghost-light', 'btn-accent': 'is-style-accent', 'btn-block': null }
const GROUP_TAGS = new Set(['section', 'article', 'aside', 'header', 'footer', 'main'])

// --- HTML parsing ---------------------------------------------------------------------------------------
const decode = text => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (_, name) => {
  if (name[0] === '#') return String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)))
  if (!(name in ENTITIES)) throw new Error(`unknown HTML entity &${name}; (add it to ENTITIES in wp-blocks.mjs)`)
  return ENTITIES[name]
})
const escText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escAttr = text => escText(text).replace(/"/g, '&quot;')

function parseAttrs(source) {
  const attrs = {}
  for (const [, name, a, b, c] of source.matchAll(/([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[name.toLowerCase()] = decode(a ?? b ?? c ?? '')
  return attrs
}

export function parseHtml(html) {
  const root = { tag: '#root', attrs: {}, children: [] }
  const stack = [root]
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+/g
  let at = 0
  for (const m of html.matchAll(re)) {
    if (m.index !== at) throw new Error(`can't parse the HTML near "${html.slice(at, at + 40)}"`)
    at = m.index + m[0].length
    const top = stack.at(-1)
    if (m[0].startsWith('<!--')) throw new Error('HTML comments are not supported in sections')
    if (m[1]) {
      const tag = m[1].toLowerCase()
      if (top.tag !== tag) throw new Error(`</${tag}> closes <${top.tag}>`)
      stack.pop()
    } else if (m[2]) {
      const node = { tag: m[2].toLowerCase(), attrs: parseAttrs(m[3]), children: [] }
      top.children.push(node)
      if (!m[4] && !VOID.has(node.tag)) stack.push(node)
    } else {
      top.children.push({ text: decode(m[0]) })
    }
  }
  if (at !== html.length) throw new Error(`can't parse the HTML near "${html.slice(at, at + 40)}"`)
  if (stack.length > 1) throw new Error(`<${stack.at(-1).tag}> is never closed`)
  return root.children
}

// --- Helpers ----------------------------------------------------------------------------------------------
const isText = node => 'text' in node
const blank = node => isText(node) && !node.text.trim()
const kids = node => node.children.filter(child => !blank(child))
const describe = node => `<${node.tag}${node.attrs.class ? ` class="${node.attrs.class}"` : ''}>`
const isIcon = node => !isText(node) && node.tag === 'svg' && /\bicon\b/.test(node.attrs.class ?? '')
const iconName = node => (node.attrs.class.split(/\s+/).find(c => c.startsWith('icon-')) ?? '').slice(5)
const isInlineOnly = node => isText(node) || (INLINE.has(node.tag) && (node.tag === 'svg' ? isIcon(node) : node.children.every(isInlineOnly)))
const hasText = node => isText(node) ? Boolean(node.text.trim()) : node.children.some(hasText)

function blockComment(name, attrs, html) {
  const json = Object.keys(attrs).length
    ? ` ${JSON.stringify(attrs).replace(/--/g, '\\u002d\\u002d').replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')}`
    : ''
  return html === null ? `<!-- wp:${name}${json} /-->` : `<!-- wp:${name}${json} -->\n${html}\n<!-- /wp:${name} -->`
}
const cls = (...lists) => [...new Set(lists.flat().filter(Boolean))].join(' ')
const classAttr = list => (list.length ? ` class="${escAttr(cls(list))}"` : '')
const withClass = (attrs, list) => (list.length ? { ...attrs, className: cls(list) } : attrs)

// Options: url(href) and asset(src) give what the markup gets for a link and an image (the build passes PHP
// that resolves them when the pattern loads); themeFile(src) gives an image's path inside the theme, for
// blocks that look the file up themselves (the Logo strip's themeImage).
export function convertSection(html, { url = href => href, asset = src => src, themeFile = src => src.replace(/^\//, ''), name = 'section', title = name } = {}) {
  const icons = new Map() // name → Set of sizes
  const kitBlocks = new Set()
  const where = node => `${name}: ${describe(node)}`
  const useIcon = (svg, position) => {
    const icon = iconName(svg)
    if (!icon) throw new Error(`${name}: an <svg> without an icon-NAME class`)
    const size = svg.attrs.width ?? '24'
    if (!icons.has(icon)) icons.set(icon, new Set())
    icons.get(icon).add(size)
    return [position, `kit-icon-${icon}`, `kit-icon-s${size}`]
  }

  // Attributes every element may carry, and which become classes (or are dropped on purpose)
  const ATTRS = new Set(['class', 'id', 'data-reveal', 'data-reveal-delay', 'data-count', 'data-suffix', 'data-billing-scope', 'aria-hidden'])
  function classesOf(node, allowed = []) {
    for (const attr of Object.keys(node.attrs)) {
      if (!ATTRS.has(attr) && !allowed.includes(attr)) throw new Error(`${where(node)}: unsupported attribute ${attr}="${node.attrs[attr]}"`)
    }
    const list = (node.attrs.class ?? '').split(/\s+/).filter(Boolean)
    if ('data-reveal' in node.attrs) list.push('kit-reveal')
    if ('data-billing-scope' in node.attrs) list.push('kit-billing-scope')
    if (node.attrs['data-reveal-delay']) list.push(`kit-reveal-${node.attrs['data-reveal-delay']}`)
    if ('data-count' in node.attrs) {
      const text = textOf(node).trim()
      if (text !== `${node.attrs['data-count']}${node.attrs['data-suffix'] ?? ''}`) throw new Error(`${where(node)}: counter text "${text}" must be data-count + data-suffix, the WordPress theme reads the number from the text`)
      list.push('kit-count')
    }
    return list
  }
  const textOf = node => (isText(node) ? node.text : node.children.map(textOf).join(''))
  const anchor = node => (node.attrs.id ? { anchor: node.attrs.id } : {})
  const idAttr = node => (node.attrs.id ? ` id="${escAttr(node.attrs.id)}"` : '')

  // --- Inline content (rich text) ---------------------------------------------------------------------
  function inline(nodes, context, link = url) {
    let out = ''
    for (const node of nodes) {
      if (isText(node)) { out += escText(node.text.replace(/\s+/g, ' ')); continue }
      if (isIcon(node)) {
        const glyph = GLYPHS[iconName(node)]
        if (!glyph) throw new Error(`${context}: icon "${iconName(node)}" inside text; WordPress text can't hold icons (put it first or last in a link or button, or add a glyph to GLYPHS)`)
        out += `<span class="kit-glyph" aria-hidden="true">${glyph}</span>`
        continue
      }
      if (!INLINE.has(node.tag) || node.tag === 'svg') throw new Error(`${context}: <${node.tag}> inside text`)
      if (node.tag === 'br') { out += '<br>'; continue }
      let children = node.children
      const extra = []
      if (node.tag === 'a') {
        const parts = kids(node)
        if (parts.length > 1 && isIcon(parts.at(-1))) { extra.push(...useIcon(parts.at(-1), 'kit-icon-after')); children = node.children.filter(child => child !== parts.at(-1)) }
        else if (parts.length > 1 && isIcon(parts[0])) { extra.push(...useIcon(parts[0], 'kit-icon-before')); children = node.children.filter(child => child !== parts[0]) }
      }
      if (!children.some(hasText) && !children.some(isIcon)) throw new Error(`${context}: empty <${node.tag}> (WordPress drops empty inline elements)`)
      const attrs = []
      for (const [key, value] of Object.entries(node.attrs)) {
        if (key === 'class') continue
        if (key === 'href' && node.tag === 'a') attrs.push(` href="${link(value)}"`)
        else if (['aria-hidden', 'title', 'lang', 'target', 'rel'].includes(key)) attrs.push(` ${key}="${escAttr(value)}"`)
        else throw new Error(`${context}: unsupported attribute ${key} on <${node.tag}>`)
      }
      const classes = cls((node.attrs.class ?? '').split(/\s+/), extra)
      let content = inline(children, context, link)
      if (extra.includes('kit-icon-after')) content = content.replace(/ $/, '')
      if (extra.includes('kit-icon-before')) content = content.replace(/^ /, '')
      out += `<${node.tag}${attrs.join('')}${classes ? ` class="${escAttr(classes)}"` : ''}>${content}</${node.tag}>`
    }
    return out
  }
  const richText = (nodes, context) => inline(nodes, context).replace(/^ | $/g, '')

  // --- Blocks -----------------------------------------------------------------------------------------
  const paragraph = (node, extraClasses = []) => {
    const list = cls(classesOf(node), extraClasses).split(' ').filter(Boolean)
    if (!['p', 'span', 'dt', 'dd', 'div', 'figcaption'].includes(node.tag)) throw new Error(`${where(node)}: can't be a paragraph`)
    return blockComment('paragraph', withClass(anchor(node), list), `<p${idAttr(node)}${classAttr(list)}>${richText(node.children, where(node))}</p>`)
  }
  const heading = node => {
    const level = Number(node.tag[1])
    const list = classesOf(node)
    return blockComment('heading', withClass({ ...anchor(node), level }, list), `<h${level}${idAttr(node)} class="${escAttr(cls(['wp-block-heading'], list))}">${richText(node.children, where(node))}</h${level}>`)
  }

  function button(a) {
    const list = []
    let width = null
    for (const c of classesOf(a, ['href'])) {
      if (!(c in BUTTON_CLASSES)) { if (c.startsWith('kit-')) { list.push(c); continue } throw new Error(`${where(a)}: unknown button class "${c}" (add it to BUTTON_CLASSES)`) }
      if (c === 'btn-block') width = 100
      else if (BUTTON_CLASSES[c]) list.push(BUTTON_CLASSES[c])
    }
    let children = a.children
    const parts = kids(a)
    if (parts.length > 1 && isIcon(parts.at(-1))) { list.push(...useIcon(parts.at(-1), 'kit-icon-after')); children = a.children.filter(child => child !== parts.at(-1)) }
    else if (parts.length > 1 && isIcon(parts[0])) { list.push(...useIcon(parts[0], 'kit-icon-before')); children = a.children.filter(child => child !== parts[0]) }
    const attrs = withClass(width ? { width } : {}, list)
    const wrapper = cls(['wp-block-button'], width ? ['has-custom-width', `wp-block-button__width-${width}`] : [], list)
    return blockComment('button', attrs, `<div class="${escAttr(wrapper)}"><a class="wp-block-button__link wp-element-button" href="${url(a.attrs.href)}">${richText(children, where(a))}</a></div>`)
  }
  const buttons = (holder, anchors) => {
    const list = holder ? classesOf(holder) : []
    return blockComment('buttons', withClass(holder ? anchor(holder) : {}, list), `<div${holder ? idAttr(holder) : ''} class="${escAttr(cls(['wp-block-buttons'], list))}">${anchors.map(button).join('\n\n')}</div>`)
  }
  const isButton = node => !isText(node) && node.tag === 'a' && /\bbtn\b/.test(node.attrs.class ?? '')

  // srcset/sizes are dropped: a core/image block holds one src (WordPress adds srcset only for media-library images)
  function image(img, frame) {
    for (const attr of Object.keys(img.attrs)) if (!['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'fetchpriority', 'decoding', 'class'].includes(attr)) throw new Error(`${where(img)}: unsupported attribute ${attr}`)
    if (!('alt' in img.attrs)) throw new Error(`${where(img)}: needs alt text`)
    const list = cls(frame ? classesOf(frame) : [], classesOf(img, ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'fetchpriority', 'decoding'])).split(' ').filter(Boolean)
    const caption = frame && kids(frame).find(child => child.tag === 'figcaption')
    if (caption && Object.keys(caption.attrs).length) throw new Error(`${where(caption)}: a caption can't carry attributes in WordPress (style it as ".parent figcaption")`)
    const captionHtml = caption ? `<figcaption class="wp-element-caption">${richText(caption.children, where(caption))}</figcaption>` : ''
    return blockComment('image', withClass(frame ? anchor(frame) : {}, list), `<figure${frame ? idAttr(frame) : ''} class="${escAttr(cls(['wp-block-image'], list))}"><img src="${asset(img.attrs.src)}" alt="${escAttr(img.attrs.alt)}"/>${captionHtml}</figure>`)
  }

  function group(node, children, { extra = [], tagName, align, root = false } = {}) {
    const list = cls(classesOf(node), extra).split(' ').filter(Boolean)
    const tag = tagName ?? (GROUP_TAGS.has(node.tag) ? node.tag : 'div')
    const attrs = { ...(tag !== 'div' ? { tagName: tag } : {}), ...anchor(node), ...(align ? { align } : {}) }
    if (root) Object.assign(attrs, { metadata: { name: root }, templateLock: 'contentOnly' })
    const classes = cls(['wp-block-group'], align ? [`align${align}`] : [], list)
    return blockComment('group', { ...withClass(attrs, list), layout: { type: 'default' } }, `<${tag}${idAttr(node)} class="${escAttr(classes)}">${children.join('\n\n')}</${tag}>`)
  }

  // A link wrapping block content (a card): the group keeps the classes, the link moves onto the card's
  // heading (or its last paragraph) and a CSS ::after stretches it over the whole card.
  function cardLink(a) {
    const href = a.attrs.href
    let target = null
    const find = (node, test) => { if (isText(node)) return null; if (test(node)) return node; for (const child of node.children) { const hit = find(child, test); if (hit) return hit } return null }
    target = find(a, node => /^h[1-6]$/.test(node.tag))
    if (!target) { const ps = []; const all = node => { if (!isText(node)) { if (node.tag === 'p') ps.push(node); node.children.forEach(all) } }; all(a); target = ps.at(-1) }
    if (!target) throw new Error(`${where(a)}: a linked card needs a heading or paragraph to carry the link`)
    target.children = [{ tag: 'a', attrs: { href, class: 'kit-card-link-target' }, children: target.children }]
    const copy = { ...a, tag: 'div', attrs: Object.fromEntries(Object.entries(a.attrs).filter(([key]) => key !== 'href')) }
    return group(copy, blocks(copy), { extra: ['kit-card-link'] })
  }

  function list(node) {
    const items = kids(node)
    for (const item of items) if (item.tag !== 'li') throw new Error(`${where(node)}: a list may only contain <li>`)
    const ordered = node.tag === 'ol'
    // Items with block content (headings, paragraphs) can't be list items in WordPress: use groups
    // (a text link directly in such an item gets its own paragraph)
    if (items.some(item => !item.children.every(isInlineOnly))) {
      const wrapLinks = item => ({ ...item, children: item.children.map(child => (!isText(child) && child.tag === 'a' && !isButton(child) && child.children.every(isInlineOnly) ? { tag: 'p', attrs: {}, children: [child] } : child)) })
      return group(node, items.map(item => group(item, blocks(wrapLinks(item)))))
    }
    const extra = []
    const leading = items.map(item => kids(item)[0])
    if (items.length && leading.every(first => first && isIcon(first) && iconName(first) === iconName(leading[0]))) {
      extra.push(...useIcon(leading[0], 'kit-icon-list'))
      for (const item of items) {
        item.children = item.children.filter(child => child !== kids(item)[0])
        const rest = kids(item)
        if (rest.length === 1 && rest[0].tag === 'span' && !Object.keys(rest[0].attrs).length) item.children = rest[0].children
      }
    }
    const listClasses = cls(classesOf(node), extra).split(' ').filter(Boolean)
    const lis = items.map(item => {
      const itemClasses = classesOf(item)
      return blockComment('list-item', withClass({}, itemClasses), `<li${classAttr(itemClasses)}>${richText(item.children, where(item))}</li>`)
    })
    const tag = ordered ? 'ol' : 'ul'
    return blockComment('list', withClass({ ...(ordered ? { ordered: true } : {}), ...anchor(node) }, listClasses), `<${tag}${idAttr(node)} class="${escAttr(cls(['wp-block-list'], listClasses))}">${lis.join('\n\n')}</${tag}>`)
  }

  function quote(node) {
    const list = classesOf(node)
    const inner = node.children.every(isInlineOnly)
      ? [blockComment('paragraph', {}, `<p>${richText(node.children, where(node))}</p>`)]
      : blocks(node)
    return blockComment('quote', withClass({}, list), `<blockquote class="${escAttr(cls(['wp-block-quote'], list))}">${inner.join('\n\n')}</blockquote>`)
  }

  function details(node) {
    const [summary, ...rest] = kids(node)
    if (!summary || summary.tag !== 'summary') throw new Error(`${where(node)}: <details> must start with <summary>`)
    const list = classesOf(node, ['open'])
    let summaryNodes = summary.children
    const parts = kids(summary)
    if (parts.length > 1 && isIcon(parts.at(-1))) { list.push(...useIcon(parts.at(-1), 'kit-icon-after')); summaryNodes = summary.children.filter(child => child !== parts.at(-1)) }
    // The answer's wrapper <div> exists for the HTML styling only: its children become the inner blocks
    const inner = rest.flatMap(child => (child.tag === 'div' && !Object.keys(child.attrs).length ? blocks(child) : blocks({ tag: '#wrap', attrs: {}, children: [child] })))
    const open = 'open' in node.attrs
    return blockComment('details', withClass(open ? { showContent: true } : {}, list), `<details class="${escAttr(cls(['wp-block-details'], list))}"${open ? ' open' : ''}><summary>${richText(summaryNodes, where(summary))}</summary>${inner.join('\n\n')}</details>`)
  }

  function table(node, wrapper) {
    const list = cls(wrapper ? classesOf(wrapper) : [], classesOf(node)).split(' ').filter(Boolean)
    const sections = []
    for (const part of kids(node)) {
      if (!['thead', 'tbody', 'tfoot'].includes(part.tag)) throw new Error(`${where(node)}: unsupported <${part.tag}> in a table`)
      const rows = kids(part).map(tr => {
        if (tr.tag !== 'tr') throw new Error(`${where(part)}: expected <tr>`)
        return `<tr>${kids(tr).map(cell => {
          if (!['th', 'td'].includes(cell.tag)) throw new Error(`${where(tr)}: expected <th> or <td>`)
          for (const attr of Object.keys(cell.attrs)) if (attr !== 'scope') throw new Error(`${where(cell)}: unsupported attribute ${attr} on a table cell`)
          return `<${cell.tag}${cell.attrs.scope ? ` scope="${escAttr(cell.attrs.scope)}"` : ''}>${richText(cell.children, where(cell))}</${cell.tag}>`
        }).join('')}</tr>`
      })
      sections.push(`<${part.tag}>${rows.join('')}</${part.tag}>`)
    }
    return blockComment('table', withClass({ hasFixedLayout: false }, list), `<figure class="${escAttr(cls(['wp-block-table'], list))}"><table>${sections.join('')}</table></figure>`)
  }

  // --- Kit Blocks plugin (dynamic blocks: the attributes are the whole block) ------------------------------
  const kitBlock = (blockName, attrs) => { kitBlocks.add(blockName); return blockComment(blockName, attrs, null) }
  const otherClasses = (node, own) => (node.attrs.class ?? '').split(/\s+/).filter(c => c && c !== own)
  const findAll = (node, test, out = []) => { if (!isText(node)) { if (test(node)) out.push(node); node.children.forEach(child => findAll(child, test, out)) } return out }
  const plainText = (node, skip = () => false) => (isText(node) ? node.text : skip(node) ? '' : node.children.map(child => plainText(child, skip)).join('')).replace(/\s+/g, ' ')

  function logoStrip(node) {
    const [track] = kids(node).filter(child => /\bmarquee-track\b/.test(child.attrs.class ?? ''))
    if (!track) throw new Error(`${where(node)}: a marquee needs a .marquee-track`)
    const items = kids(track).map(item => {
      const images = findAll(item, child => child.tag === 'img')
      if (!images.length) return { name: plainText(item).trim() }
      // A logo: one image, named by its alt text (the name the editor shows too), and no other text
      if (images.length > 1 || plainText(item).trim()) throw new Error(`${where(item)}: a logo is one <img> (its alt text is the client's name) and nothing else`)
      const [img] = images
      const name = (img.attrs.alt ?? '').trim()
      if (!name) throw new Error(`${where(img)}: a logo needs the client's name as alt text`)
      // A path, not a URL: the block finds the file in the active theme, so a site move keeps its logos
      return { name, themeImage: themeFile(img.attrs.src) }
    })
    return kitBlock('kit/logo-strip', withClass({ items }, otherClasses(node, 'marquee')))
  }

  function billingToggle(node) {
    const option = period => findAll(node, child => child.tag === 'button' && child.attrs['data-billing'] === period)[0]
    const [monthly, annual] = [option('monthly'), option('annual')]
    if (!monthly || !annual) throw new Error(`${where(node)}: a billing toggle needs a data-billing="monthly" and a data-billing="annual" button`)
    const isSave = child => /\bsave\b/.test(child.attrs?.class ?? '')
    const save = findAll(annual, isSave)[0]
    return kitBlock('kit/billing-toggle', withClass({
      monthlyLabel: plainText(monthly).trim(),
      annualLabel: plainText(annual, isSave).trim(),
      saveLabel: save ? plainText(save).trim() : '',
    }, otherClasses(node, 'billing-toggle')))
  }

  function price(node) {
    const period = findAll(node, child => 'data-period' in child.attrs)[0]
    const monthly = node.attrs['data-monthly']
    if (!monthly) throw new Error(`${where(node)}: a price needs data-monthly (and data-annual)`)
    return kitBlock('kit/price', withClass({
      monthly,
      annual: node.attrs['data-annual'] ?? '',
      monthlyPeriod: node.attrs['data-monthly-label'] ?? (period ? plainText(period).trim() : '/ month'),
      annualPeriod: node.attrs['data-annual-label'] ?? '/ month, billed yearly', // core.js's default
    }, cls(otherClasses(node, 'price'), classesOf({ ...node, attrs: Object.fromEntries(Object.entries(node.attrs).filter(([key]) => !key.startsWith('data-') || key.startsWith('data-reveal'))) })).split(' ').filter(c => c && c !== 'price')))
  }

  // The form's fields are fixed (see the block's render.php); the section only chooses the optional ones,
  // the topic and budget choices, a few labels and the note under the button.
  const FORM_FIELDS = new Set(['name', 'email', 'company', 'phone', 'topic', 'budget', 'message', 'website'])
  function contactForm(form) {
    const fields = findAll(form, child => ['input', 'select', 'textarea'].includes(child.tag))
    for (const field of fields) if (!FORM_FIELDS.has(field.attrs.name)) throw new Error(`${where(form)}: field "${field.attrs.name}" isn't in the Contact form block (fields: ${[...FORM_FIELDS].join(', ')})`)
    const field = name => fields.find(child => child.attrs.name === name)
    for (const name of ['name', 'email', 'message']) if (!field(name)) throw new Error(`${where(form)}: needs a "${name}" field`)
    const isOptional = child => /\boptional\b/.test(child.attrs?.class ?? '')
    const label = name => { const id = field(name)?.attrs.id; const hit = id && findAll(form, child => child.tag === 'label' && child.attrs.for === id)[0]; return hit ? plainText(hit, isOptional).trim() : '' }
    const options = (name, keepEmpty = false) => (field(name) ? kids(field(name)).filter(option => keepEmpty || option.attrs.value !== '').map(option => plainText(option).trim()) : [])
    const submit = findAll(form, child => child.tag === 'button' && child.attrs.type === 'submit')[0]
    const note = findAll(form, child => /\bform-note\b/.test(child.attrs.class ?? ''))[0]
    return kitBlock('kit/contact-form', withClass({
      topicLabel: label('topic') || 'What do you need?',
      topics: options('topic'),
      budgets: options('budget'),
      showCompany: Boolean(field('company')),
      showPhone: Boolean(field('phone')),
      messageLabel: label('message'),
      buttonLabel: submit ? plainText(submit).trim() : 'Send message',
      note: note ? inline(note.children, where(note), href => escAttr(href)).trim() : '',
    }, otherClasses(form, 'form')))
  }

  // Convert the children of a container into blocks
  function blocks(node) {
    const out = []
    for (const child of node.children) {
      if (blank(child)) continue
      if (isText(child)) throw new Error(`${where(node)}: loose text "${child.text.trim().slice(0, 30)}" next to blocks; wrap it in a <p>`)
      out.push(block(child))
    }
    return out
  }

  function block(node) {
    const parts = kids(node)
    const { tag } = node
    if (tag === 'div' && /\bmarquee\b/.test(node.attrs.class ?? '')) return logoStrip(node)
    if ('data-billing-toggle' in node.attrs) return billingToggle(node)
    if (tag === 'p' && 'data-price' in node.attrs) return price(node)
    if (tag === 'form' && 'data-contact-form' in node.attrs) return contactForm(node)
    if (/^h[1-6]$/.test(tag)) return heading(node)
    if (tag === 'p') return parts.length && parts.every(isButton) ? buttons(node, parts) : paragraph(node)
    if (tag === 'ul' || tag === 'ol') return list(node)
    if (tag === 'img') return image(node, null)
    if (tag === 'blockquote') return quote(node)
    if (tag === 'details') return details(node)
    if (tag === 'table') return table(node, null)
    if (tag === 'a') {
      if (isButton(node)) return buttons(null, [node])
      if (node.children.every(isInlineOnly)) throw new Error(`${where(node)}: a text link must sit inside a <p>`)
      return cardLink(node)
    }
    // A frame holding only an icon: an empty group that draws the icon
    if (parts.length === 1 && isIcon(parts[0])) return group(node, [], { extra: useIcon(parts[0], 'kit-icon') })
    if (['div', 'figure', 'span'].includes(tag) && parts.length === 1 && parts[0].tag === 'img') return image(parts[0], node)
    if (tag === 'figure' && parts.length === 2 && parts[0].tag === 'img' && parts[1].tag === 'figcaption') return image(parts[0], node)
    if (tag === 'div' && parts.length === 1 && parts[0].tag === 'table') return table(parts[0], node)
    if (tag === 'div' && parts.length && parts.every(isButton)) return buttons(node, parts)
    if (['span', 'dt', 'dd'].includes(tag) || (['div', 'figcaption'].includes(tag) && node.children.some(child => isText(child) && child.text.trim()))) {
      if (!node.children.every(isInlineOnly)) throw new Error(`${where(node)}: mixes text and blocks`)
      return paragraph(node, tag === 'dt' || tag === 'dd' ? [tag] : [])
    }
    if (['div', 'section', 'article', 'aside', 'header', 'footer', 'figure', 'figcaption', 'dl'].includes(tag)) return group(node, blocks(node))
    throw new Error(`${where(node)}: no WordPress block for this element`)
  }

  const roots = parseHtml(html).filter(node => !blank(node))
  if (roots.length !== 1 || isText(roots[0])) throw new Error(`${name}: a section must be exactly one element`)
  const root = roots[0]
  if (!['section', 'div', 'article', 'aside'].includes(root.tag)) throw new Error(`${name}: a section's outer element must be <section> or <div>`)
  return { markup: group(root, blocks(root), { extra: ['kit-section'], align: 'full', root: title }), icons, kitBlocks }
}

/** CSS custom properties for the icons a set of patterns uses (see kit-icon in core/wp/wp.css). */
export function iconCss(icons, readIcon) {
  const sizes = new Set()
  const rules = []
  for (const [icon, iconSizes] of [...icons].sort(([a], [b]) => a.localeCompare(b))) {
    iconSizes.forEach(size => sizes.add(size))
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${readIcon(icon).trim().replace(/"/g, "'").replace(/\s+/g, ' ')}</svg>`
    rules.push(`.kit-icon-${icon}{--kit-icon:url("data:image/svg+xml,${svg.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")}`)
  }
  for (const size of [...sizes].sort((a, b) => a - b)) rules.push(`.kit-icon-s${size}{--kit-icon-size:${size}px}`)
  return `${rules.join('\n')}\n`
}
