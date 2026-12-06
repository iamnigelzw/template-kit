<?php
/**
 * Contact form: same markup as core/partials/contact-form.html, posting to admin-post.php (see
 * includes/contact.php). core.js sends it with fetch() and shows the answer in the form.
 *
 * @package kit-blocks
 * @var array $attributes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kit_text = static function ( $key, $fallback ) use ( $attributes ) {
	$value = isset( $attributes[ $key ] ) ? trim( wp_kses( (string) $attributes[ $key ], array() ) ) : '';
	return '' !== $value ? $value : $fallback;
};
$kit_list = static function ( $key ) use ( $attributes ) {
	$values = isset( $attributes[ $key ] ) && is_array( $attributes[ $key ] ) ? $attributes[ $key ] : array();
	return array_values( array_filter( array_map( 'trim', array_map( 'strval', $values ) ), 'strlen' ) );
};
$kit_id      = wp_unique_id( 'kit-cf-' );
$kit_field   = static function ( $name, $label, $input, $optional = false ) use ( $kit_id ) {
	return sprintf(
		'<div class="field"><label for="%1$s-%2$s">%3$s%4$s</label>%5$s</div>',
		esc_attr( $kit_id ),
		esc_attr( $name ),
		$label,
		$optional ? ' <span class="optional">' . esc_html__( '(optional)', 'kit-blocks' ) . '</span>' : '',
		$input
	);
};
$kit_input = static function ( $name, $type, $autocomplete, $maxlength, $required = false ) use ( $kit_id ) {
	return sprintf(
		'<input class="input" id="%1$s-%2$s" name="%2$s" type="%3$s" autocomplete="%4$s" maxlength="%5$d"%6$s>',
		esc_attr( $kit_id ),
		esc_attr( $name ),
		esc_attr( $type ),
		esc_attr( $autocomplete ),
		(int) $maxlength,
		$required ? ' required' : ''
	);
};
$kit_select = static function ( $name, $options, $empty = null ) use ( $kit_id ) {
	$html = null === $empty ? '' : '<option value="">' . esc_html( $empty ) . '</option>';
	foreach ( $options as $option ) {
		$html .= '<option>' . esc_html( $option ) . '</option>';
	}
	return sprintf( '<select class="select" id="%1$s-%2$s" name="%2$s">%3$s</select>', esc_attr( $kit_id ), esc_attr( $name ), $html );
};

// Fields, two to a row
$kit_fields = array(
	$kit_field( 'name', esc_html__( 'Your name', 'kit-blocks' ), $kit_input( 'name', 'text', 'name', 100, true ) ),
	$kit_field( 'email', esc_html__( 'Email address', 'kit-blocks' ), $kit_input( 'email', 'email', 'email', 254, true ) ),
);
if ( ! empty( $attributes['showCompany'] ) ) {
	$kit_fields[] = $kit_field( 'company', esc_html__( 'Company', 'kit-blocks' ), $kit_input( 'company', 'text', 'organization', 120 ), true );
}
if ( ! empty( $attributes['showPhone'] ) ) {
	$kit_fields[] = $kit_field( 'phone', esc_html__( 'Phone', 'kit-blocks' ), $kit_input( 'phone', 'tel', 'tel', 40 ), true );
}
$kit_topics = $kit_list( 'topics' );
if ( $kit_topics ) {
	$kit_fields[] = $kit_field( 'topic', $kit_text( 'topicLabel', esc_html__( 'What do you need?', 'kit-blocks' ) ), $kit_select( 'topic', $kit_topics ) );
}
$kit_budgets = $kit_list( 'budgets' );
if ( $kit_budgets ) {
	$kit_fields[] = $kit_field( 'budget', esc_html__( 'Budget', 'kit-blocks' ), $kit_select( 'budget', $kit_budgets, __( 'Not sure yet', 'kit-blocks' ) ), true );
}
$kit_rows = '';
foreach ( array_chunk( $kit_fields, 2 ) as $kit_pair ) {
	$kit_rows .= 2 === count( $kit_pair ) ? '<div class="form-row">' . implode( '', $kit_pair ) . '</div>' : $kit_pair[0];
}

// The note under the button may hold links: site-relative ones (/privacy) follow the WordPress address
$kit_note = isset( $attributes['note'] ) ? wp_kses(
	(string) $attributes['note'],
	array(
		'a'      => array( 'href' => true ),
		'em'     => array(),
		'strong' => array(),
	)
) : '';
$kit_note = preg_replace_callback(
	'/href="(\/[^\/"][^"]*|\/)"/',
	static function ( $match ) {
		return 'href="' . esc_url( home_url( $match[1] ) ) . '"';
	},
	$kit_note
);

// After a form post without JavaScript, when the site has no message-sent / message-failed page
$kit_result = isset( $_GET['kit_contact'] ) ? sanitize_key( wp_unslash( $_GET['kit_contact'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
$kit_status = 'sent' === $kit_result ? esc_html__( 'Thanks, your message has been sent. We will reply by email.', 'kit-blocks' ) : '';
$kit_error  = 'failed' === $kit_result ? esc_html__( 'We could not send your message. Please check the form and try again, or email us.', 'kit-blocks' ) : '';

$kit_recipient = kit_blocks_contact_recipient();
$kit_site      = wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES );

printf(
	'<form %1$s action="%2$s" method="post" data-contact-form data-mailto="%3$s" data-subject="%4$s"%17$s>'
	. '<input type="hidden" name="action" value="kit_contact"><input type="hidden" name="kit_started" value="%5$d">'
	. '%6$s'
	. '<div class="field"><label for="%7$s-message">%8$s</label><textarea class="textarea" id="%7$s-message" name="message" minlength="10" maxlength="5000" required></textarea></div>'
	. '<div class="hp-field" aria-hidden="true"><label for="%7$s-website">%9$s</label><input id="%7$s-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>'
	. '<p class="form-feedback form-feedback-error" role="alert" data-form-error%10$s>%11$s</p>'
	. '<p class="form-feedback" role="status" data-form-status%12$s>%13$s</p>'
	. '<button class="btn btn-lg btn-block" type="submit">%14$s %15$s</button>'
	. '%16$s'
	. '</form>',
	get_block_wrapper_attributes( array( 'class' => 'form' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	esc_url( admin_url( 'admin-post.php' ) ),
	esc_attr( $kit_recipient ),
	/* translators: %s: site name */
	esc_attr( sprintf( __( '%s enquiry', 'kit-blocks' ), $kit_site ) ),
	absint( time() ),
	$kit_rows, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts above
	esc_attr( $kit_id ),
	$kit_text( 'messageLabel', esc_html__( 'Your message', 'kit-blocks' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	esc_html__( 'Leave this empty', 'kit-blocks' ),
	$kit_error ? '' : ' hidden',
	$kit_error, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	$kit_status ? '' : ' hidden',
	$kit_status, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	$kit_text( 'buttonLabel', esc_html__( 'Send message', 'kit-blocks' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	kit_blocks_icon_svg( 'arrow-up-right', 18 ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	'' !== trim( $kit_note ) ? '<p class="form-note">' . $kit_note . '</p>' : '', // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	// Messages the browser script shows, translated here ({email} is filled in by the script)
	sprintf(
		' data-msg-sending="%1$s" data-msg-invalid="%2$s" data-msg-offline="%3$s"',
		esc_attr__( 'Sending your message…', 'kit-blocks' ),
		esc_attr__( 'Please fill in your name, a valid email address and a short message.', 'kit-blocks' ),
		esc_attr__( 'We couldn’t reach our server, so your email app should open with your message ready to send. If it doesn’t, email us at {email}.', 'kit-blocks' )
	)
);
