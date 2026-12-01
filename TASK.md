# Template kit: progress and next steps

Last updated: 2026-12-01

## The plan in one paragraph

One template kit, two outputs. Every theme is written once (HTML + tokens) and builds into a **static HTML
site** and a **WordPress block theme**. First use: templates on Aspiral shared hosting (static sites for
hassle-free customers, WordPress for self-editors, WooCommerce for shops, custom work built on the kit).
Later: licence the templates and kit to agencies, ideally bundled with reseller hosting.

## Done

### Kit and first theme (HTML)
- [x] Shared `core/`: build, check, serve, package scripts; base layout; token-driven component library
      (`base.css`); `core.js` (menu, dropdowns, reveal, counters, pricing toggle, contact form);
      generic `contact.php`; `.htaccess` (HTTPS, clean URLs, strict CSP, caching); Lucide icons
- [x] `pnpm package <theme>`: build + check + zip a self-contained buyer project with prebuilt `dist/`
- [x] Buyer README and licence templates in `core/docs/`
- [x] **Meridian** (creative studio): 12 pages, light + automatic dark mode, placeholder SVG art
- [x] Tested in Chrome: home (light + dark), pricing toggle, contact form via local mock, nav states,
      no console errors. Zip extracted, installed, built and checked standalone.

### WordPress, milestone M1 (theme skeleton)
- [x] `tokens.json` per theme is now the source of colours, fonts, radii and shadows. The HTML build
      generates the CSS variables and `@font-face` from it (HTML output verified identical to before)
- [x] CSS split: `css/main.css` (HTML entry) + `css/theme.css` (shared by HTML and WordPress) +
      `core/css/tailwind-theme.css`
- [x] Shared helpers in `core/scripts/lib.mjs` (template engine, tokens, Tailwind, fonts, zip)
- [x] `pnpm build:wp [theme]` (or `pnpm build <theme> --wp`) → `dist-wp/<theme>/` block theme:
  - `theme.json` generated from tokens (21-colour palette, Inter + Fraunces self-hosted, type scale,
    layout widths, radii/shadows as custom properties), plus a **Dark** style variation
  - Templates: front page, page, landing page (no title), single, index, home, archive, search, 404
  - Parts: header (site title + mark, navigation with Services submenu, CTA button), footer (pattern with
    live year, contact details from `site.json`, social links)
  - `kit.css`: core components + WordPress adapter (`core/wp/wp.css`) + theme styles. Components follow
    the Styles panel because `--c-*` points at WordPress presets
  - `functions.php`: enqueues, editor styles, pattern category, Ghost button and Inverse group styles
- [x] `pnpm package <theme> --wp` → `packages/<theme>-wp-<version>.zip`
- [x] Static checks: all JSON valid, block comments balanced, font files present

### WordPress, milestone M2 (sections and patterns), built, not yet run in WordPress
- [x] Meridian pages split into 45 `themes/meridian/sections/*.html` (front matter: title, category);
      pages list them (`sections: a, b, c`). HTML output verified identical, except the case study lost its
      `<article>` wrapper
- [x] `core/scripts/wp-blocks.mjs`: converts sections to core blocks and fails the build on unknown markup.
      42 section patterns + 11 "Page: ..." patterns, content-only locked. Reveal and counters become classes
      (`core/wp/wp.js` restores them). Icons become CSS masks (`kit-icon-*`, CSS generated per icon used)
- [x] 3 sections marked `wp: skip` until M3: home-clients (logo strip), pricing-partnership (pricing
      switch), contact-form (form)
- [x] WordPress CSS is now unlayered (layered kit CSS lost to WordPress's unlayered CSS) and theme.json has
      no block gap (appearanceTools listed out without blockGap); the kit CSS sets spacing
- [x] Button block styles Ghost, Light, Ghost light, Accent; `btn-lg`/`btn-sm` classes
- [x] Build writes `.cache/<theme>-blueprint.json` (theme, permalinks, one page per page pattern, Home as front page)

## Not yet verified (do first)
- [ ] **Run the WordPress theme in a real WordPress.** Downloading and running Playground is blocked for
      Claude by the permission system: start it yourself in a separate terminal (it keeps running):
      `pnpm build:wp meridian` then
      `pnpm dlx @wp-playground/cli@latest server --port=9433 --mount=./dist-wp/meridian:/wordpress/wp-content/themes/meridian --blueprint=./.cache/meridian-blueprint.json --login`
      Or install `packages/meridian-wp-1.0.0.zip` in LocalWP. Claude can then check it in Chrome.
  - Check: no "block contains unexpected content" warnings in the site editor (header, footer, templates)
    and when editing each page (patterns)
  - Check: every page matches the HTML build (desktop + mobile); reveal, counters, FAQ, icons, card links
  - Check: content-only editing: text, images and buttons editable, layout locked
  - Check: sticky header, nav submenu, mobile menu overlay, Dark style variation, editing colours in Styles
  - Check: a blog post, archive, search and 404 page render properly (spacing now comes from wp.css)
- [ ] Mobile layout of the HTML theme (Chrome window couldn't be resized during testing)

## Next milestones (WordPress)
- [ ] **M3: companion plugin (`kit-blocks`).** Counter, logo strip, pricing switch and contact form blocks
      (then drop `wp: skip` from the 3 sections and teach the converter those shapes); an icon block so
      customers can change icons; maybe a linked-card block instead of the stretched-link CSS
      (contact form = `contact.php` on `wp_mail`, nonce, honeypot, rate limit); "animate on scroll"
      option on any block; reuses `core.js`/`base.css`
- [ ] **M4: setup on Aspiral hosting.** WP-CLI `wp kit import` (pages from the "Page: ..." patterns, as the
      Playground blueprint already does; menus, settings from the order);
      provisioning script called from the billing system; LiteSpeed Cache; push updates with WP-CLI
- [ ] **M5: QA.** Theme Check + Plugin Check, translation-ready strings (`__()`), accessibility,
      speed, editing experience, `screenshot.png`
- [ ] **Later: WooCommerce** shop, product, cart and checkout templates styled from tokens; local
      payment gateway per shop (check Paynow / Pesepay plugin support and fees at the time)

## Next steps (templates and business)
- [ ] 2 to 3 more HTML themes for the niches hosting customers ask for most (for example restaurant,
      church/NGO, professional services, shop, portfolio)
- [ ] One-click static template setup on Aspiral hosting (copy `dist/`, fill `site.json` from the order)
- [ ] Real photography instead of placeholder SVG art; `og-image.png` per theme; `screenshot.png` for WP
- [ ] Replace `core/docs/LICENSE.txt` with real terms. Note: WordPress theme PHP must be GPL-compatible;
      design assets (CSS, images) can be licensed separately
- [ ] Decide what client work you own vs. the client (so custom projects can feed the template library)
- [ ] Agency licence and reseller-hosting bundle once there are 5+ templates

## Open decisions
- WordPress loses a little semantics: lists of rich items (process steps) become groups, the case-study
  `<dl>` becomes paragraphs, decorative initials lose `aria-hidden`. Fine for now; revisit in M5 (a11y)
- WordPress dark mode: currently a switchable "Dark" style variation (automatic dark mode stays in HTML only)
- Plugin branding: neutral `kit-blocks` with an Aspiral layer on top (assumed), or Aspiral-branded throughout
- Should HTML buyer zips include the WordPress sources (`core/wp`, `themes/<theme>/wp`)? They do now,
  because the build script imports the WordPress builder; split them if they're sold separately
- `Tested up to` in the WordPress `style.css` defaults to 6.8: set it to the current WordPress version
  via `wp.testedUpTo` in `theme.json` after testing
