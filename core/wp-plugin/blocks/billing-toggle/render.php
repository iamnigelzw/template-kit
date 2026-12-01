<?php
/**
 * Pricing switch: the .billing-toggle component. Hidden until core.js wires it up (without JavaScript the
 * monthly prices simply stay).
 *
 * @package kit-blocks
 * @var array $attributes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kit_text = static function ( $key, $fallback ) use ( $attributes ) {
	$value = isset( $attributes[ $key ] ) ? wp_kses( (string) $attributes[ $key ], array() ) : '';
	return '' !== trim( $value ) ? $value : $fallback;
};
$kit_save = $kit_text( 'saveLabel', '' );

printf(
	'<div %1$s data-billing-toggle role="group" aria-label="%2$s" hidden><button type="button" data-billing="monthly" class="is-selected" aria-pressed="true">%3$s</button><button type="button" data-billing="annual" aria-pressed="false">%4$s%5$s</button></div>',
	get_block_wrapper_attributes( array( 'class' => 'billing-toggle' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	esc_attr__( 'Billing period', 'kit-blocks' ),
	$kit_text( 'monthlyLabel', esc_html__( 'Monthly', 'kit-blocks' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses() with no tags
	$kit_text( 'annualLabel', esc_html__( 'Yearly', 'kit-blocks' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	'' !== $kit_save ? '<span class="save">' . $kit_save . '</span>' : '' // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
);
