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
  wp/                     WordPress header/footer parts and patterns for this theme
  pages/ partials/ public/ icons/ js/theme.js   (theme files override core files of the same name)
```

## Commands

```sh
pnpm install
pnpm build [theme]        # all themes, or one, into dist/<theme>/
pnpm check [theme]        # links, anchors, assets, alt text, one <h1>, no inline JS/CSS
pnpm serve [theme] [port] # preview with production headers, default http://localhost:4173
pnpm dev [theme]          # rebuild on change
pnpm build:wp [theme]     # WordPress block theme into dist-wp/<theme>/
pnpm package [theme]      # build + check + zip → packages/<theme>-<version>.zip
pnpm package <theme> --wp # also zip the WordPress theme → packages/<theme>-wp-<version>.zip
```

The zip is a self-contained buyer project: `core/`, that one theme, `package.json`, lockfile, buyer README,
licence, changelog and a prebuilt `dist/<theme>/` for buyers who never touch Node.

## Making a new theme

1. Copy `themes/meridian` to `themes/<new>`, then edit `theme.json` (name, version 1.0.0, fonts) and `site.json`.
2. Restyle mostly through `tokens.json`, then `css/theme.css`. Add fonts with `pnpm add -D @fontsource-variable/<font>`.
3. Rewrite pages and partials for the niche. Reuse core components before writing new CSS.
4. Put artwork in `public/assets/img/`. Only ship images you have the right to resell.
5. `pnpm build <new> && pnpm check <new>`, review it in light and dark mode and on mobile, then `pnpm package <new>`.

## Themes

| Theme    | Niche                                    | Pages |
|----------|------------------------------------------|-------|
| meridian | Creative studio / design agency          | 12    |

## Before selling

- Replace `core/docs/LICENSE.txt` with your marketplace's licence terms.
- Add an `og-image.png` (1200×630) and screenshots per theme. Marketplaces want a cover image and previews.
- Run Lighthouse on the built theme and quote real scores in the listing.
- Host a live demo (any static host) from `dist/<theme>/`.

Progress, open decisions and next steps: see [TASK.md](TASK.md).
