# HTML template kit

A workshop for building and selling premium static HTML templates. It grew out of the Aspiral site's setup:
plain HTML pages, a ~250-line Node build, Tailwind v4, no runtime framework, strict CSP, cPanel-ready.

```
core/                     Shared by every theme (fix it once, every template gets it)
  scripts/                build.mjs, build-wp.mjs, check.mjs, serve.mjs, package.mjs, lib.mjs (shared helpers)
  layouts/base.html       <head>: meta, Open Graph, icons, fonts, CSS/JS, JSON-LD
  css/base.css            Token-driven component library (layer: components)
  css/tailwind-theme.css  Tailwind utilities mapped to the tokens
  wp/                     WordPress block theme sources: style.css, functions.php, templates, partials, wp.css
  wp-plugin/              Kit Blocks, the companion WordPress plugin (logo strip, pricing switch, price, contact form, icon)
  js/core.js              Menu, dropdowns, reveal, counters, pricing toggle, contact form
  partials/               Shared partials (contact-form)
  icons/                  Lucide icon library
  public/                 .htaccess (security, clean URLs, caching), contact.php
  docs/                   Buyer README and licence templates (shipped in each zip)
themes/<name>/            One sellable template
  theme.json              Name, version, fonts
  site.json               Demo business details (feeds pages, sitemap, robots, manifest, contact.php)
  tokens.json             Colours (light + dark), fonts, radii, shadows → CSS variables and WordPress theme.json
  css/main.css            HTML entry: Tailwind + core + theme.css
  css/theme.css           The theme's own styles (shared by HTML and WordPress)
  sections/               One file per page band (hero, services, FAQ...): front matter title + category
  pages/                  Front matter only: title, description, path, sections: a, b, c
  wp/                     WordPress header/footer parts and patterns for this theme
  partials/ public/ icons/ js/theme.js   (theme files override core files of the same name)
```

## Commands

```sh
pnpm install
pnpm build [theme]        # all themes, or one, into dist/<theme>/
pnpm check [theme]        # links, anchors, assets, alt text, one <h1>, no inline JS/CSS
pnpm serve [theme] [port] # preview with production headers, default http://localhost:4173
pnpm dev [theme]          # rebuild on change
pnpm build:wp [theme]     # WordPress block theme into dist-wp/<theme>/, plugin into dist-wp/kit-blocks/
pnpm local:link [theme]   # link dist-wp/<theme> and dist-wp/kit-blocks into the LocalWP site "kit-test"
pnpm pot [theme]          # .pot translation templates into the sources (WP-CLI on the PATH, or LocalWP installed)
pnpm package [theme]      # build + check + zip → packages/<theme>-<version>.zip
pnpm package <theme> --wp # also zip the WordPress theme and the plugin → packages/<theme>-wp-<version>.zip,
                          # packages/kit-blocks-<version>.zip
```

The zip is a self-contained buyer project: `core/`, that one theme, `package.json`, lockfile, buyer README,
licence, changelog and a prebuilt `dist/<theme>/` for buyers who never touch Node.

## Demos in a subfolder (base path)

A normal build is for a **domain root**: every URL starts with `/` (`/assets/...`, `/about`), and the
`.htaccess` assumes it sits in `public_html/`. Uploaded into a subfolder such as `public_html/uni/`, that build
loads no CSS, JS, images or fonts, and the menu links leave the subfolder. Don't patch it with `.htaccess`
rules on the server: build it for the subfolder instead.

```sh
pnpm build uni --base=uni --url=https://projects.aspiralhost.co   # → https://projects.aspiralhost.co/uni/
pnpm check uni                                                      # also fails on any URL outside /uni/
pnpm serve uni                                                      # preview at http://localhost:4173/uni/
```

Then upload the contents of `dist/uni/` into `public_html/uni/` (the `.htaccess` too: it is rewritten for the
subfolder). Environment variables work too: `BASE_PATH=uni SITE_URL=https://...`.

- `--base` gets the subfolder into every link, image, srcset, form action, CSS `url()`, font, favicon, the
  manifest, `.htaccess` (`RewriteBase`, 404 page, clean-URL redirects) and `contact.php` (redirects after sending).
- `--url` replaces the `url` in `site.json` for canonical links, sitemap, robots.txt, Open Graph and schema, and
  is the host `contact.php` accepts posts from. Always pass it for a demo, or the demo claims the client's domain.
- Write `--base=uni`, not `--base=/uni`: Git Bash turns `/uni` into `C:/Program Files/Git/uni` (the build
  stops with an error saying so).
- Leave `--base` out for a production site at a domain root: the output is identical to a build without the
  option. `pnpm package` always builds for the root.

## Sections and WordPress patterns

Each file in `themes/<theme>/sections/` is one full-width band, written in plain HTML with the core
components. The HTML build puts a page's sections between the header and footer. The WordPress build
converts every section into a core-block pattern (`core/scripts/wp-blocks.mjs`), plus a "Page: ..." pattern
per page. Patterns are content-locked: customers edit text, images and buttons, not the layout.

The converter only accepts shapes it knows (groups, text, buttons, lists, images, quotes, details, tables,
linked cards, icons) and **fails the build** on anything else, naming the file and element. Either change the
markup, teach the converter, or mark the section `wp: skip, <reason>` in its front matter (the build lists
skipped sections). Keep icons first or last in a link or button, or alone in a frame such as `.card-icon`.

Test the WordPress theme in WordPress Playground (the build writes the blueprint: plugin and theme active,
pretty permalinks, one page per page pattern, Home as the front page):

```sh
pnpm build:wp meridian
pnpm dlx @wp-playground/cli@latest server --port=9433 --mount=./dist-wp/meridian:/wordpress/wp-content/themes/meridian --mount=./dist-wp/kit-blocks:/wordpress/wp-content/plugins/kit-blocks --blueprint=./.cache/meridian-blueprint.json --login
```

## Kit Blocks (companion plugin)

`core/wp-plugin/` builds into `dist-wp/kit-blocks/`. Kit components that core blocks can't express become
its blocks, which the converter emits: `.marquee` → **Logo strip** (names, or logo `<img>`s from
`public/assets/img/` with the client's name as alt text; stored as a path in the theme, `themeImage`), `[data-billing-toggle]` → **Pricing
switch**, `p[data-price]` → **Price**, `form[data-contact-form]` → **Contact form**. There's also an **Icon**
block. All of them are dynamic (they save attributes only, `render.php` prints the markup), so changing their
markup never makes saved content "invalid". The editor script is plain JS on the `wp.*` globals, no build step.

- **The theme works without the plugin.** Patterns that use its blocks are written to `patterns-kit/` and
  registered only while the plugin is active; the page patterns then just leave those sections out, and admins
  see a notice suggesting the plugin.
- **Options on every block**, stored as the classes the theme already understands: *Animate on scroll* (+ delay)
  → `kit-reveal`, *Count up* on paragraphs/headings → `kit-count`, and an icon picker on blocks that draw a
  CSS icon (`kit-icon-NAME`). The plugin adds the CSS for icons the theme's `kit.css` doesn't cover.
- **Contact form**: posts to `admin-post.php?action=kit_contact`, mails with `wp_mail()` to Settings → General
  → *Contact form email* (default: admin email). Origin check, honeypot, minimum fill-in time, size limits,
  5 messages an hour per IP (filter `kit_blocks_contact_rate_limit`). No nonce: cached pages would serve
  expired nonces. Without JS it redirects to the `message-sent` / `message-failed` pages.
- **Saved messages**: every accepted message is saved before it's mailed (dashboard → *Messages*, admins
  only), so a broken mail setup loses nothing: the visitor still gets a thank-you, the list marks it "not
  emailed" and the menu counts those not opened yet. Deleted after a year (filter
  `kit_blocks_contact_keep_days`, 0 = keep), included in Tools → Export/Erase Personal Data, removed when
  the plugin is deleted. Turn off with `add_filter( 'kit_blocks_contact_store_messages', '__return_false' )`.
- Kit themes call `add_theme_support( 'kit-blocks', … )`, so the plugin doesn't load its own copy of `core.js`.
  Under other themes it loads its own `assets/kit-blocks.js` and `assets/kit-blocks.css`: the blocks' rules
  from `base.css`/`wp.css`, scoped to each block, with `--kit-*` tokens that follow the theme (text and
  lines from the text colour, fills from the `base`/`contrast` presets, fonts inherited). Override them in
  Additional CSS, e.g. `:root { --kit-c-accent: #c2410c; --kit-font-display: Georgia, serif; }`.
- The version lives in the `kit-blocks.php` header and `KIT_BLOCKS_VERSION` (the build checks they match).

## Making a new theme

1. Copy `themes/meridian` to `themes/<new>`, then edit `theme.json` (name, version 1.0.0, fonts; **remove
   `"internal": true`**) and `site.json`. Meridian is the internal starter: `pnpm package` skips it.
2. Restyle mostly through `tokens.json`, then `css/theme.css`. Add fonts with `pnpm add -D @fontsource-variable/<font>`.
3. Rewrite sections, pages and partials for the niche. Reuse core components before writing new CSS.
4. Put artwork in `public/assets/img/`. Only ship images you have the right to resell.
5. Optional: `themes/<new>/LICENSE.txt` if the product needs terms other than the template in
   `core/docs/LICENSE.txt` (either way the licence goes into both zips).
6. `pnpm build <new> --wp && pnpm check <new>`, review it in light and dark mode and on mobile, then `pnpm package <new>`.

## Themes

| Theme    | Niche                                    | Pages |
|----------|------------------------------------------|-------|
| meridian | Internal starter (creative studio demo)  | 12    |
| relay    | IT infrastructure contractors (cabling, fibre, Wi-Fi, CCTV, solar, managed IT) | 12 |
| uni      | Client site: UNI Networks (connectivity, managed IT, security), ported from v0/Next.js; internal | 7 |

## Before selling

- Licence: `core/docs/LICENSE.txt` is the licence template (single site, extended, agency, client work, GPL
  split for WordPress, trademarks). `{{themeName}}`, `{{version}}`, `{{licensor}}` and `{{licensorUrl}}` are
  filled in per product (the licensor is the footer's `copyright`). A product can override it with its own
  `themes/<theme>/LICENSE.txt`. `pnpm package` warns while the licence is marked DRAFT or has [BRACKETED]
  fields. WordPress theme and plugin PHP must stay GPL-compatible; brand protection comes from trademark
  (names, logos) and from licensing the design assets.
- Add an `og-image.png` (1200×630) and screenshots per theme. Marketplaces want a cover image and previews.
- Run Lighthouse on the built theme and quote real scores in the listing.
- Host a live demo (any static host) from `dist/<theme>/`.

Progress, open decisions and next steps: see [TASK.md](TASK.md).
