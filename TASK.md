# Template kit: progress and next steps

Last updated: 2026-12-06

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
- [x] ~~3 sections marked `wp: skip` until M3~~ (converted in M3, see below)
- [x] WordPress CSS is now unlayered (layered kit CSS lost to WordPress's unlayered CSS) and theme.json has
      no block gap (appearanceTools listed out without blockGap); the kit CSS sets spacing
- [x] Button block styles Ghost, Light, Ghost light, Accent; `btn-lg`/`btn-sm` classes
- [x] Build writes `.cache/<theme>-blueprint.json` (theme, permalinks, one page per page pattern, Home as front page)

### WordPress, milestone M3 (Kit Blocks plugin), built, not yet run in WordPress
- [x] `core/wp-plugin/` → `dist-wp/kit-blocks/` (built by `pnpm build:wp`; `pnpm package <theme> --wp` also
      writes `packages/kit-blocks-<version>.zip`). Dynamic blocks only (no saved markup to go invalid); editor
      UI is plain JS on `wp.*` globals with settings in the canvas, so it works inside content-locked patterns
- [x] Blocks: Logo strip (names or logo images), Pricing switch, Price (monthly/yearly), Contact form, Icon
- [x] Converter emits them for `.marquee`, `[data-billing-toggle]`, `p[data-price]`, `form[data-contact-form]`;
      `data-billing-scope` → `kit-billing-scope`. All 45 sections convert; no `wp: skip` left
- [x] Theme still works without the plugin: those 3 patterns go to `patterns-kit/`, registered only when the
      plugin is active; admin notice suggests the plugin. Blueprint activates the plugin
- [x] Options on every block: Animate on scroll (+ delay), Count up (paragraph/heading), icon picker for
      CSS-mask icons; stored as the `kit-*` classes the theme already reads. Plugin prints CSS for icons the
      theme's `kit.css` doesn't include (theme lists its icons via `add_theme_support( 'kit-blocks' )`)
- [x] Contact form handler: `admin-post.php` + `wp_mail`, Settings → General → "Contact form email", Origin
      check, honeypot, 3-second minimum, size limits, rate limit 5/hour/IP (transients, hashed IP)
- [x] HTML side: contact list labels got a `contact-label` class (`.contact-list > *` instead of `li`, so the
      WordPress groups match), `.marquee-logo img` style, home-clients lost its `aria-label`
- Changed from the plan, on purpose:
  - **No counter block.** Counters stay paragraphs with `kit-count` (no plugin needed for the stats
    sections); the plugin adds a "Count up" toggle instead
  - **No nonce** on the contact form: with page caching (LiteSpeed, M4) a cached nonce expires and the form
    breaks; for logged-out visitors the Origin check does the same job
  - **No linked-card block** (stretched-link CSS stays)
  - Icons in existing patterns stay CSS masks; the icon picker for them is in the sidebar, so it shows only
    after "Modify"/unlocking the pattern. The Icon block is for new content
- PHP wasn't linted (no PHP here): the first Playground run is also the syntax check

### Kit Blocks follow-ups (2026-12-06), built, not yet run in WordPress
- [x] **Component CSS for non-kit themes**: `build-plugin.mjs` → `assets/kit-blocks.css` (~7 KB), the blocks'
      rules picked from `base.css`/`wp.css` by class, each scoped to its block (`.form.wp-block-kit-contact-form`,
      `.wp-block-kit-contact-form .input`), tokens renamed `--kit-*` with defaults from currentColor and the
      `base`/`contrast` presets, fonts inherited, keyframes `kit-marquee`, reveal only on `.kit-reveal`.
      Loaded on the site and in the editor canvas only when the theme lacks `add_theme_support( 'kit-blocks' )`.
      The build fails if a rule needs a token without a default or a component's rules disappear
- [x] **Logo images in the converter**: a marquee item that is one `<img>` (alt = client's name) becomes
      `{ name, themeImage: "assets/img/…" }`; render.php resolves it with `get_theme_file_uri()` (falls back to
      the name if the active theme lacks the file), the editor previews it. Meridian still uses names
- [x] **Saved contact messages** (`includes/messages.php`): private `kit_message` post type, admins only
      (`manage_options`, filter), saved before `wp_mail()`, mail status + error recorded. If mail fails but the
      message is saved, the visitor gets "received" (200). Dashboard: Messages list (From, email, excerpt,
      Emailed, date), read-only view with Reply by email / Trash, menu bubble for unopened failed messages,
      notice on the list. Daily prune after 365 days, privacy exporter/eraser, privacy policy text,
      `uninstall.php` deletes messages and the setting
- `mapRules`/`selectorList` moved to lib.mjs. WordPress theme output verified byte-identical to before
- Careful: Tailwind scans the whole repo for class names, including build scripts and comments (a literal
  shadow-size key in build-plugin.mjs added utilities to kit.css)
- [ ] Run in Playground: Twenty Twenty-Five + the 3 Kit patterns' blocks (look, pricing switch, form); a
      contact message (Playground can't mail, so it tests the "not emailed" path, the list, bubble and view);
      a logo with `themeImage`; privacy export/erase; PHP has not been linted

## Verified in WordPress Playground (2026-12-01)
Playground has to be started by you (Claude's permission system blocks it), in a separate terminal:
`pnpm build:wp meridian` then
`pnpm dlx @wp-playground/cli@latest server --port=9433 --mount=./dist-wp/meridian:/wordpress/wp-content/themes/meridian --mount=./dist-wp/kit-blocks:/wordpress/wp-content/plugins/kit-blocks --blueprint=./.cache/meridian-blueprint.json --login`
(sign in at /wp-admin if Chrome isn't logged in). Claude checks it in Chrome.
- [x] No PHP errors on any page; no invalid blocks in 9 templates, 2 template parts, 57 patterns
- [x] Content-only locking: text, lists, buttons, table, FAQ and Kit price fields editable, layout locked;
      typing into a Kit block inside a locked pattern works
- [x] Pricing switch, logo strip, reveal and counters; mobile menu at 390 and 800px; no sideways scroll at 390px
- [x] Contact form: JSON reply, no-JS redirect, cross-site post rejected (403), validation (422), honeypot and
      too-fast trap, rate limit on the 6th message (429). Mail itself fails in Playground (no mail server)
- [x] Plugin deactivated: no errors, the 3 Kit sections drop out (Contact then has no form, by design)
- [x] Editor matches the site: section heights within a few px of the front end on every page
- [x] HTML theme on mobile (390px): no sideways scroll on any of the 11 pages
- Fixed during testing:
  - **Live site used the kit's fallback colours and system fonts**: base.css `:root` defaults came after the
    bridge to WordPress presets, so Meridian's tokens and Styles edits never applied. The bridge now goes last
  - Contact form JS used `form.action`, which the WordPress form's `<input name="action">` shadows (it posted
    to a 404 and fell back to email). Now `getAttribute('action')`
  - Menu button showed at desktop width; the WordPress menu now collapses below 1024px like the HTML header
  - Pricing comparison table widened the page on phones (`.compare` min-width on the scroll wrapper, and
    visually-hidden cell text escaping it: `.compare-wrap` is now `position: relative`)
  - Editor-only: WordPress adds a 24px block gap and `position: relative` in the editor canvas only, which
    broke the kit's grids there. The build now writes `kit-editor.css` (see `editorCss()` in build-wp.mjs):
    undoes those and repeats the kit's margin, gap and position rules. Also hides the "Select a layout"
    picker on locked empty groups (orbs, icon frames) and fixes breadcrumbs in the editor
  - Blueprint creates the Journal page as the posts page (the header links to /journal)
  - Copyright: every footer reads "© {year} Aspiral" linked to https://aspiralhost.co
    (`copyright` / `copyrightUrl` in lib.mjs; a theme's site.json can override them)
- [x] Dark style variation; Styles edits (palette colours, heading font and colour, text colour, background)
      carry through the whole design, including the logo, stats, prices and quotes
- [x] Sidebar options: Animate on scroll (+ delay), Count up, icon picker (in the canvas)
- Fixed in the second round:
  - **Mobile menu button was invisible in WordPress** (and the opened menu too): base.css hides `.main-nav` on
    small screens for the HTML header's own panel. wp.css now keeps the Navigation block in the header row;
    the opened menu is a left-aligned list with dividers like the HTML one
  - **Tailwind's `.container` utility overrode the kit's `.container`** in both builds (content was 1024px at
    1200px wide, 1456px at 1920px). `@source not inline("container")` in tailwind-theme.css
  - WordPress header and footer now line up with the content at every width; header button has its arrow
  - `.btn-sm`/`.btn-lg` padding also hit the Button block's wrapper (hero buttons wrapped and were indented)
  - Styles → Typography/Colors: `kit_theme_style_variables()` points --font-display, --font-body, --c-heading,
    --c-ink, --c-bg at what Styles chose (before, only palette edits reached the design)
  - "Inverse band" block style now gets all `.section-inverse` styling (generated in build-wp.mjs), and dark
    bands remap the text colour variables, so any component stays readable in one
  - Icon block is block-level (an inline span sat at the page edge in the content column)
  - Accessibility audit (alt text, names, labels, heading order, landmarks, ids, contrast AA): no issues on
    any WordPress page or HTML page (HTML checked in dark mode). Fixed: badge text colour, heading order on
    Work and Contact (visually hidden h2s)
  - Speed: fonts preloaded in WordPress like the HTML build; hero image `fetchpriority="high"`, others lazy
  - Translation: contact email text and the form's browser messages are now translatable
  - `screenshot.png` added (1200×900, WordPress build of the home page); packages rebuilt
- Note: the About page in this Playground was saved with its values section switched to the Inverse band
  style (not by Claude). That's content, so it was left as is
- [ ] Single posts and missing URLs redirect to home **in Playground only** (also with Twenty Twenty-Five and
      the plugin off, so it's the environment). Check the post and 404 templates on LocalWP or staging
- [ ] Real mail delivery (Playground has no mail server): check on LocalWP or staging
- [ ] Theme Check and Plugin Check (wordpress.org plugins; install them in the test site)
  - Done ahead of the run (2026-12-06): `readme.txt` for the theme (`core/wp/readme.txt`, a theme can override
    it; font credits generated from the font packages) and the plugin (`core/wp-plugin/readme.txt`, build fails
    if its Stable tag ≠ plugin Version). Theme URI no longer uses the demo `site.json` url (example.com):
    `wp.themeUri` in theme.json, default the brand URL. Text domains checked: every gettext call uses
    `meridian` or `kit-blocks`
  - Known gap for Theme Check/review: pattern text is hard-coded, not wrapped in `esc_html__()`, so the theme
    `.pot` holds only a handful of strings. Fix in the converter (M5) if themes go to wordpress.org or translation
- [ ] `.pot` translation templates (`wp i18n make-pot`, needs WP-CLI)
- [ ] Licence text per product (`themes/<theme>/LICENSE.txt`), see "Next steps" below

## Next milestones (WordPress)
- [x] **M3: companion plugin (`kit-blocks`)**: built, see above; verify in WordPress
- [x] Kit Blocks follow-ups: component CSS for non-kit themes, logo images from theme assets, saved
      messages (built 2026-12-06, see above; Playground run pending)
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
- [ ] Custom licence: draft is in `core/docs/LICENSE.txt`. Fill the [BRACKETED] fields (agency site
      count, support period, jurisdiction, contact; the licensor is SaniDesign Solutions (PVT) LTD, operating
      the Aspiral brand, from `brand` in core/scripts/lib.mjs), decide the footer-credit clause, have a lawyer
      review it, then remove the DRAFT line. Decided 2026-12-01: **Meridian is the internal starter** (`"internal": true`, never
      packaged); products built from it (market templates and client work) carry the custom licence that
      protects the brand. Constraint: WordPress theme/plugin PHP must stay GPL-compatible, so the brand is
      protected by trademark (names, logos aren't licensed) and by licensing design assets (CSS, images)
      separately; fonts and icons keep their own open licences
- [ ] Decide what client work you own vs. the client (so custom projects can feed the template library)
- [ ] Agency licence and reseller-hosting bundle once there are 5+ templates

## Open decisions
- WordPress loses a little semantics: lists of rich items (process steps) become groups, the case-study
  `<dl>` becomes paragraphs, decorative initials lose `aria-hidden`. Fine for now; revisit in M5 (a11y)
- WordPress dark mode: currently a switchable "Dark" style variation (automatic dark mode stays in HTML only)
- Plugin branding: neutral `kit-blocks` with an Aspiral layer on top (assumed and built that way), or
  Aspiral-branded throughout
- Should HTML buyer zips include the WordPress sources (`core/wp`, `themes/<theme>/wp`)? They do now,
  because the build script imports the WordPress builder; split them if they're sold separately
- `Tested up to` in the WordPress `style.css` defaults to 6.8: set it to the current WordPress version
  via `wp.testedUpTo` in `theme.json` after testing
