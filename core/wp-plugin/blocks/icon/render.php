<?php
/**
 * Icon: an inline, decorative SVG from the kit's icon set.
 *
 * @package kit-blocks
 * @var array $attributes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kit_svg = kit_blocks_icon_svg( isset( $attributes['icon'] ) ? $attributes['icon'] : '', isset( $attributes['size'] ) ? $attributes['size'] : 24 );
if ( '' === $kit_svg ) {
	return;
}
printf(
	'<span %1$s>%2$s</span>',
	get_block_wrapper_attributes( array( 'class' => 'kit-icon-block' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	$kit_svg // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- library markup
);
