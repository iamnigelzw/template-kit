<?php
/**
 * Title: Footer
 * Slug: {{textDomain}}/footer
 * Categories: footer
 * Block Types: core/template-part/footer
 * Inserter: no
 *
 * @package {{textDomain}}
 */

?>
<!-- wp:group {"className":"site-footer","layout":{"type":"default"}} -->
<div class="wp-block-group site-footer"><!-- wp:group {"align":"wide","className":"footer-top","layout":{"type":"default"}} -->
<div class="wp-block-group alignwide footer-top"><!-- wp:group {"className":"footer-brand","layout":{"type":"default"}} -->
<div class="wp-block-group footer-brand"><!-- wp:site-title {"level":0,"className":"brand"} /-->

<!-- wp:site-tagline /-->

<!-- wp:social-links {"className":"is-style-logos-only social-links"} -->
<ul class="wp-block-social-links is-style-logos-only social-links"><!-- wp:social-link {"url":"{{instagram}}","service":"instagram"} /-->

<!-- wp:social-link {"url":"{{linkedin}}","service":"linkedin"} /-->

<!-- wp:social-link {"url":"{{dribbble}}","service":"dribbble"} /--></ul>
<!-- /wp:social-links --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:heading {"level":2} -->
<h2 class="wp-block-heading">Services</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p><a href="/services#brand">Brand identity</a><br><a href="/services#web">Websites</a><br><a href="/services#product">Digital product</a><br><a href="/services#support">Design partnership</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:heading {"level":2} -->
<h2 class="wp-block-heading">Studio</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p><a href="/work">Selected work</a><br><a href="/about">About us</a><br><a href="/pricing">Pricing</a><br><a href="/contact">Contact</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:heading {"level":2} -->
<h2 class="wp-block-heading">Say hello</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p><a href="mailto:{{email}}">{{email}}</a><br><a href="{{phoneHref}}">{{phone}}</a><br>{{address}}</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->

<!-- wp:paragraph {"align":"wide","className":"footer-mega"} -->
<p class="alignwide footer-mega">Let’s talk.</p>
<!-- /wp:paragraph -->

<!-- wp:group {"align":"wide","className":"footer-bottom","layout":{"type":"flex","justifyContent":"space-between"}} -->
<div class="wp-block-group alignwide footer-bottom"><!-- wp:paragraph -->
<p>© <?php echo esc_html( gmdate( 'Y' ) ); ?> <a href="{{copyrightUrl}}">{{copyright}}</a>. All rights reserved.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->
