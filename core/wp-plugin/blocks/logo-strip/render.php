<?php
/**
 * Logo strip: the .marquee component. The items are printed twice; the copy is hidden from screen readers.
 *
 * An item is a name, or a logo with the name as its alt text: an image from the Media Library (imageId,
 * imageUrl), or one the theme ships (themeImage, a path inside the theme, as the kit's patterns use). A theme
 * logo that the active theme doesn't have falls back to the name.
 *
 * @package kit-blocks
 * @var array $attributes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kit_items = array();
foreach ( isset( $attributes['items'] ) && is_array( $attributes['items'] ) ? $attributes['items'] : array() as $kit_item ) {
	$kit_name = isset( $kit_item['name'] ) ? wp_kses( (string) $kit_item['name'], array() ) : '';
	$kit_id   = isset( $kit_item['imageId'] ) ? (int) $kit_item['imageId'] : 0;
	$kit_url  = isset( $kit_item['imageUrl'] ) ? (string) $kit_item['imageUrl'] : '';
	if ( ! $kit_id && '' === $kit_url && isset( $kit_item['themeImage'] ) ) {
		$kit_url = kit_blocks_theme_image_url( $kit_item['themeImage'] );
	}
	if ( '' !== $kit_name || $kit_id || '' !== $kit_url ) {
		$kit_items[] = array( $kit_name, $kit_id, $kit_url );
	}
}
if ( ! $kit_items ) {
	return;
}

$kit_track = static function ( $copy ) use ( $kit_items ) {
	$html = '';
	foreach ( $kit_items as list( $name, $id, $url ) ) {
		// The logo's name is its alt text; the hidden copy has none.
		$alt = $copy ? '' : wp_specialchars_decode( $name, ENT_QUOTES );
		if ( $id && wp_attachment_is_image( $id ) ) {
			$html .= '<span class="marquee-item marquee-logo">' . wp_get_attachment_image( $id, 'medium', false, array( 'alt' => $alt, 'loading' => 'lazy' ) ) . '</span>';
		} elseif ( '' !== $url ) {
			$html .= '<span class="marquee-item marquee-logo"><img src="' . esc_url( $url ) . '" alt="' . esc_attr( $alt ) . '" loading="lazy" decoding="async"></span>';
		} else {
			$html .= '<span class="marquee-item">' . $name . '</span>';
		}
	}
	return $html;
};

printf(
	'<div %1$s><div class="marquee-track">%2$s</div><div class="marquee-track" aria-hidden="true">%3$s</div></div>',
	get_block_wrapper_attributes( array( 'class' => 'marquee' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	$kit_track( false ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above
	$kit_track( true ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
);
