=== Kit Blocks ===
Tags: blocks, contact form, pricing, logos, animation
Requires at least: 6.6
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Companion blocks for template-kit themes: logo strip, pricing switch, prices, contact form and icons.

== Description ==

Kit Blocks adds the blocks that template-kit themes use for their interactive sections:

* **Logo strip**: client names or logos that scroll across the page.
* **Pricing switch** and **Price**: a monthly/yearly switch and the prices it changes.
* **Contact form**: sends messages by email and keeps a copy under Messages in the dashboard, so nothing is
  lost if email fails. Spam protection without a captcha (origin check, hidden field, minimum fill time,
  rate limit).
* **Icon**: a single icon from the Lucide set.

Every block also gets "Animate on scroll" and "Count up" options in its sidebar.

The blocks work with any block theme. Themes built from the template kit style them; other themes get
neutral styles that follow their colours and fonts.

== Installation ==

1. Go to Plugins → Add New → Upload Plugin and upload the plugin zip.
2. Activate the plugin.
3. Set where contact messages go under Settings → General → "Contact form email" (defaults to the site's
   admin email).

== Frequently Asked Questions ==

= Where do contact messages go? =

To the "Contact form email" address (Settings → General), and to Messages in the dashboard. Messages are
deleted after 365 days, and when you delete the plugin.

= Does the contact form store personal data? =

Yes: the visitor's name, email, message and any optional fields they fill in. The plugin adds suggested
text to your privacy policy guide and supports WordPress's personal data export and erase tools.

== Changelog ==

= 1.0.0 =
* First release.

== Resources ==

* Lucide icons, https://lucide.dev
  License: ISC License, https://github.com/lucide-icons/lucide/blob/main/LICENSE
