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

<!-- wp:paragraph -->
<p>Connect with purpose.<br>Build with confidence. Scale what’s next.</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:heading {"level":2} -->
<h2 class="wp-block-heading">Explore</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p><a href="/#solutions">Solutions</a><br><a href="/#industries">Sectors</a><br><a href="/#about">Why UNI</a><br><a href="/contact">Contact</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:heading {"level":2} -->
<h2 class="wp-block-heading">Get in touch</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p><a href="mailto:{{email}}">{{email}}</a><br><a href="mailto:{{email}}?subject=Callback%20request">Request a callback</a><br>{{address}}</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-note","layout":{"type":"default"}} -->
<div class="wp-block-group footer-note"><!-- wp:paragraph -->
<p>South African owned.<br><strong>Here for the long run.</strong></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->

<!-- wp:group {"align":"wide","className":"footer-bottom","layout":{"type":"flex","justifyContent":"space-between"}} -->
<div class="wp-block-group alignwide footer-bottom"><!-- wp:paragraph -->
<p>© <?php echo esc_html( gmdate( 'Y' ) ); ?> <a href="{{copyrightUrl}}">{{copyright}}</a>. All rights reserved.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group --></div>
<!-- /wp:group -->
