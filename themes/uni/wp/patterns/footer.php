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

<!-- wp:paragraph {"className":"footer-email"} -->
<p class="footer-email"><a href="mailto:{{email}}">{{email}}</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"footer-detail kit-icon-before kit-icon-mail kit-icon-s17"} -->
<p class="footer-detail kit-icon-before kit-icon-mail kit-icon-s17"><a href="mailto:{{projectsEmail}}">{{projectsEmail}}</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"footer-detail kit-icon-before kit-icon-phone kit-icon-s17"} -->
<p class="footer-detail kit-icon-before kit-icon-phone kit-icon-s17"><a href="tel:{{phone}}">{{phoneDisplay}}</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"footer-detail kit-icon-before kit-icon-message-circle kit-icon-s17"} -->
<p class="footer-detail kit-icon-before kit-icon-message-circle kit-icon-s17"><a href="{{whatsappUrl}}" aria-label="WhatsApp {{phoneDisplay}}">{{phoneDisplay}}</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"footer-detail office-address kit-icon-before kit-icon-map-pin kit-icon-s17"} -->
<p class="footer-detail office-address kit-icon-before kit-icon-map-pin kit-icon-s17"><a href="{{mapUrl}}" target="_blank" rel="noopener noreferrer">{{address}}</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"footer-detail kit-icon-before kit-icon-clock kit-icon-s17"} -->
<p class="footer-detail kit-icon-before kit-icon-clock kit-icon-s17">{{hours}}</p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:paragraph {"className":"footer-heading"} -->
<p class="footer-heading">Solutions</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/connectivity">Connectivity</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/managed-it">Managed IT</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/security">CCTV &amp; security</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/network-infrastructure">Infrastructure</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/voice">Voice &amp; VoIP</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/consulting">IT consulting</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"className":"footer-col","layout":{"type":"default"}} -->
<div class="wp-block-group footer-col"><!-- wp:paragraph {"className":"footer-heading"} -->
<p class="footer-heading">Explore</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/about">About us</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/industries">Industries</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/solutions">All solutions</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/contact">Contact</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/privacy">Privacy policy</a></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><a href="/terms">Terms of use</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:paragraph {"className":"footer-up"} -->
<p class="footer-up"><a href="#top">Back to top</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:group {"align":"wide","className":"footer-bottom","layout":{"type":"default"}} -->
<div class="wp-block-group alignwide footer-bottom"><!-- wp:paragraph -->
<p>© <?php echo esc_html( gmdate( 'Y' ) ); ?> <a href="{{copyrightUrl}}">{{copyright}}</a>. All rights reserved.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"footer-credit"} -->
<p class="footer-credit">Designed and built by <a href="https://aspiral.co.zw">Aspiral</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->

<!-- wp:paragraph {"className":"whatsapp-fab"} -->
<p class="whatsapp-fab"><a href="{{whatsappChatUrl}}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></p>
<!-- /wp:paragraph --></div>
<!-- /wp:group -->
