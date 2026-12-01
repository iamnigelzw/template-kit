<?php
/**
 * Price: the .price component with data-monthly / data-annual for the pricing switch (core.js).
 *
 * @package kit-blocks
 * @var array $attributes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kit_text = static function ( $key ) use ( $attributes ) {
	return isset( $attributes[ $key ] ) ? trim( wp_kses( (string) $attributes[ $key ], array() ) ) : '';
};
$kit_monthly        = $kit_text( 'monthly' );
$kit_annual         = $kit_text( 'annual' );
$kit_monthly_period = $kit_text( 'monthlyPeriod' );
$kit_annual_period  = $kit_text( 'annualPeriod' );
if ( '' === $kit_annual ) {
	$kit_annual = $kit_monthly;
}
if ( '' === $kit_annual_period ) {
	$kit_annual_period = $kit_monthly_period;
}

// wp_kses() output is already entity-encoded; esc_attr() doesn't encode it twice.
printf(
	'<p %1$s data-price data-monthly="%2$s" data-annual="%3$s" data-monthly-label="%4$s" data-annual-label="%5$s"><span class="price-amount" data-amount>%6$s</span><span class="price-period" data-period>%7$s</span></p>',
	get_block_wrapper_attributes( array( 'class' => 'price' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	esc_attr( $kit_monthly ),
	esc_attr( $kit_annual ),
	esc_attr( $kit_monthly_period ),
	esc_attr( $kit_annual_period ),
	$kit_monthly, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses() with no tags
	$kit_monthly_period // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
);
