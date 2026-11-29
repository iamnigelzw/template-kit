# {{themeName}} HTML template (v{{version}})

Thanks for choosing {{themeName}}. It's a fast, accessible, dependency-free HTML template that runs on any
web host: shared hosting with cPanel, Netlify, Vercel, GitHub Pages or your own server.

- 12 pages: home, services, work, case study, about, pricing, contact, privacy, terms, 404 and two form result pages
- Automatic light and dark mode
- Working contact form (PHP) with spam protection and rate limiting
- No tracking, no third-party requests, self-hosted fonts
- Strict security headers and Content-Security-Policy for Apache/LiteSpeed included

## Two ways to use it

### A. Just upload it (no coding tools needed)

The finished site is already built in `dist/{{theme}}/`.

1. Open the HTML files in a text editor and replace the text, email address and phone number.
2. Upload **everything inside** `dist/{{theme}}/` (including the hidden `.htaccess` file and `.well-known/` folder)
   into your host's web root, usually `public_html/`.

That's it. For bigger changes (colours, new pages), use option B: it saves a lot of copy-pasting.

### B. Customise with the build tools (recommended)

You need [Node.js](https://nodejs.org) 20 or newer and [pnpm](https://pnpm.io).

```sh
pnpm install              # once
pnpm build                # build into dist/{{theme}}/
pnpm check                # check links, images, anchors and security rules
pnpm serve                # preview at http://localhost:4173
pnpm dev                  # rebuild automatically while you edit (run pnpm serve alongside)
```

## Where things live

```
themes/{{theme}}/
  site.json        Your business details: name, URL, email, phone, address, social links, form topics
  theme.json       Theme name, version and fonts
  pages/*.html     One file per page (front matter at the top sets title, description and URL)
  partials/        Header, footer, logo, call-to-action band
  css/main.css     Colours, fonts and theme-specific styles (start here to restyle)
  public/          Images, favicon: copied as-is into the site
core/
  css/base.css     The component library (buttons, cards, pricing, forms, FAQ...)
  js/core.js       Menu, scroll animations, counters, pricing toggle, contact form
  partials/        Shared partials (contact form)
  icons/           Lucide icons, used as {{icon name}}
  layouts/         The <head> shared by every page
  public/          .htaccess (security, clean URLs, caching) and contact.php
  scripts/         build, check and preview scripts
```

## Common tasks

**Change your details.** Edit `themes/{{theme}}/site.json`. Every page, the contact form, sitemap, robots.txt,
manifest and security.txt pick the values up on the next build. Set `url` to your real domain.

**Change colours and fonts.** Open `themes/{{theme}}/css/main.css`. All colours are tokens at the top
(`--c-bg`, `--c-accent`...), once for light mode and once for dark mode. Components only use these tokens,
so changing a handful of values restyles the whole site. To change fonts, add a package from
[Fontsource](https://fontsource.org) (`pnpm add -D @fontsource-variable/<font>`), list its file in
`theme.json`, and update the `@font-face` rules and `--font-body` / `--font-display`.

**Add a page.** Copy a page in `themes/{{theme}}/pages/`, change its front matter (`title`, `description`,
`path: /your-page`) and content. It's served at `/your-page` and added to the sitemap automatically.
Add it to `partials/header.html` and `partials/footer.html`.

**Template tags.**
- `{{> name}}` includes `partials/name.html`
- `{{icon name}}`, `{{icon name 18}}`, `{{icon name 18 class="x"}}` inline an icon. Add more by pasting the
  `<path>` elements from [lucide.dev](https://lucide.dev) into `themes/{{theme}}/icons/<name>.svg`
- `{{key}}` inserts a value from `site.json` or the page's front matter
- `{{current /path}}` marks the nav link for the current page

The build stops with a clear message on any typo in a tag, so mistakes never reach your live site.

**Animations.** Add `data-reveal` to any element to fade it in on scroll (`data-reveal-delay="1"` to `"3"` to
stagger). Add `data-count="120" data-suffix="+"` to a number to count it up. Both respect the visitor's
reduced-motion setting.

**Images.** The artwork in `themes/{{theme}}/public/assets/img/` is placeholder art: replace it with your own
(WebP or AVIF for photos, keep the `width`/`height` attributes and write a meaningful `alt`). Add a
1200&times;630 `og-image.png` in `themes/{{theme}}/public/` for social sharing previews: the tags are added automatically.

## The contact form

`contact.php` sends enquiries with PHP's `mail()` and needs PHP 7.4+ on your host (all cPanel hosts have it).

1. Set `email` in `site.json` (messages go there). Optionally set `contact.from`; it defaults to
   `no-reply@<your domain>`. That From address must exist on your domain so SPF/DKIM pass.
2. Rebuild and upload. Send yourself a test message.
3. To override settings on the server only, create `contact.config.php` **one level above** `public_html`:
   `<?php return ['to' => 'sales@yourdomain.com'];`

Without PHP (Netlify, GitHub Pages...), the form falls back to opening the visitor's email app with the
message filled in. You can also point the form's `action` in `core/partials/contact-form.html` at a form
service and allow that service's domain in the CSP.

## Security headers

`.htaccess` forces HTTPS, blocks hidden files, sets clean URLs and a strict Content-Security-Policy:
no inline scripts or styles, and nothing loaded from other domains. If you add analytics, a chat widget or
maps, allow that service's domain in the matching CSP directive in `core/public/.htaccess`, and mention it
in your privacy policy. `pnpm check` flags inline code that the CSP would block.

On Netlify, Vercel or Nginx, `.htaccess` is ignored: copy the headers into that platform's config.

## Support and updates

See `CHANGELOG.md` for what's new. Questions or found a bug? Contact us through the marketplace where you bought the template.

## Credits

- Fonts: Inter and Fraunces (SIL Open Font License), via Fontsource
- Icons: Lucide (ISC License)
- Tailwind CSS (MIT License)
