<?php
/**
 * Contact form handler: the WordPress version of core/public/contact.php.
 *
 * The Contact form block posts to admin-post.php?action=kit_contact.
 *  - With JavaScript, core.js sends `Accept: application/json` and gets back {"ok": bool, "message": string}.
 *  - Without JavaScript, a normal form post is answered with a 303 redirect: to the "message-sent" or
 *    "message-failed" page when the site has one, otherwise back to the form with ?kit_contact=sent|failed.
 *
 * Each accepted message is saved first (Messages in the dashboard, see messages.php), then mailed through
 * wp_mail() (so an SMTP plugin, if any, is used). If mail fails the visitor still gets a thank-you: the
 * message is in the dashboard, marked as not emailed. The visitor's address goes in Reply-To. Messages go to the address under Settings → General → "Contact form email" (default: the site's
 * admin email), or whatever the kit_blocks_contact_recipient filter returns.
 *
 * Protection: same-site Origin check, honeypot field, a minimum fill-in time, size limits and a rate limit
 * per IP address (5 an hour; filter kit_blocks_contact_rate_limit). No nonce on purpose: pages are cached
 * (LiteSpeed Cache), a cached nonce expires after a day and would break the form, and for visitors who
 * aren't logged in a nonce adds nothing over the Origin check.
 *
 * @package kit-blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Where enquiries are delivered. */
function kit_blocks_contact_recipient() {
	$email = (string) get_option( 'kit_blocks_contact_email', '' );
	if ( ! is_email( $email ) ) {
		$email = (string) get_option( 'admin_email' );
	}
	return (string) apply_filters( 'kit_blocks_contact_recipient', $email );
}

// Settings → General: "Contact form email".
add_action(
	'admin_init',
	static function () {
		register_setting(
			'general',
			'kit_blocks_contact_email',
			array(
				'type'              => 'string',
				'sanitize_callback' => static function ( $value ) {
					$value = sanitize_email( (string) $value );
					return is_email( $value ) ? $value : '';
				},
				'default'           => '',
			)
		);
		add_settings_field(
			'kit_blocks_contact_email',
			'<label for="kit_blocks_contact_email">' . esc_html__( 'Contact form email', 'kit-blocks' ) . '</label>',
			static function () {
				printf(
					'<input name="kit_blocks_contact_email" type="email" id="kit_blocks_contact_email" value="%1$s" class="regular-text ltr" placeholder="%2$s"><p class="description">%3$s</p>',
					esc_attr( (string) get_option( 'kit_blocks_contact_email', '' ) ),
					esc_attr( (string) get_option( 'admin_email' ) ),
					esc_html__( 'Messages from the contact form go here, and are also saved under Messages. Leave empty to use the administration email address.', 'kit-blocks' )
				);
			},
			'general'
		);
	}
);

/** Send the result and stop: JSON for fetch(), a redirect for a plain form post. */
function kit_blocks_contact_respond( $ok, $status, $message ) {
	nocache_headers();
	$wants_json = false !== stripos( isset( $_SERVER['HTTP_ACCEPT'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_ACCEPT'] ) ) : '', 'application/json' );
	if ( $wants_json ) {
		wp_send_json(
			array(
				'ok'      => (bool) $ok,
				'message' => $message,
			),
			$status
		);
	}
	$page = get_page_by_path( $ok ? 'message-sent' : 'message-failed' );
	if ( $page && 'publish' === $page->post_status ) {
		$target = get_permalink( $page );
	} else {
		$back   = wp_get_referer();
		$target = add_query_arg( 'kit_contact', $ok ? 'sent' : 'failed', $back ? $back : home_url( '/' ) );
	}
	wp_safe_redirect( $target, 303 );
	exit;
}

/** Length in characters (not bytes). */
function kit_blocks_char_length( $value ) {
	return (int) preg_match_all( '/./su', $value );
}

/** A trimmed single-line field: control characters and line breaks removed. */
function kit_blocks_line_field( $key ) {
	$value = isset( $_POST[ $key ] ) ? wp_unslash( $_POST[ $key ] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- no nonce on purpose (see the file comment); cleaned below.
	if ( ! is_string( $value ) || ! preg_match( '//u', $value ) ) {
		return '';
	}
	return trim( (string) preg_replace( '/[\x00-\x1F\x7F]+/u', ' ', $value ) );
}

/** The message body: keeps line breaks and tabs, drops other control characters. */
function kit_blocks_text_field( $key ) {
	$value = isset( $_POST[ $key ] ) ? wp_unslash( $_POST[ $key ] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- no nonce on purpose (see the file comment); cleaned below.
	if ( ! is_string( $value ) || ! preg_match( '//u', $value ) ) {
		return '';
	}
	$value = str_replace( array( "\r\n", "\r" ), "\n", $value );
	return trim( (string) preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value ) );
}

/** True when this IP address has sent fewer than the allowed messages in the last hour. Records the attempt. */
function kit_blocks_within_rate_limit() {
	$limit = (int) apply_filters( 'kit_blocks_contact_rate_limit', 5 );
	if ( $limit <= 0 ) {
		return true;
	}
	$ip  = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
	$key = 'kit_contact_' . substr( hash_hmac( 'sha256', $ip, wp_salt( 'nonce' ) ), 0, 32 ); // only a keyed hash of the IP is stored
	$now = time();
	$log = get_transient( $key );
	$log = array_values(
		array_filter(
			is_array( $log ) ? $log : array(),
			static function ( $time ) use ( $now ) {
				return is_int( $time ) && $time > $now - HOUR_IN_SECONDS;
			}
		)
	);
	if ( count( $log ) >= $limit ) {
		return false;
	}
	$log[] = $now;
	set_transient( $key, $log, HOUR_IN_SECONDS );
	return true;
}

function kit_blocks_handle_contact() {
	$site = wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES );
	$to   = kit_blocks_contact_recipient();

	if ( 'POST' !== ( isset( $_SERVER['REQUEST_METHOD'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) : '' ) ) {
		wp_safe_redirect( home_url( '/' ), 303 );
		exit;
	}
	if ( isset( $_SERVER['CONTENT_LENGTH'] ) && (int) $_SERVER['CONTENT_LENGTH'] > 32768 ) {
		kit_blocks_contact_respond( false, 413, __( 'That message is too long. Please shorten it and try again.', 'kit-blocks' ) );
	}

	// Accept posts only from this site's own pages.
	/* translators: %s: site name */
	$foreign = sprintf( __( 'This form can only be sent from the %s website.', 'kit-blocks' ), $site );
	$origin  = isset( $_SERVER['HTTP_ORIGIN'] ) ? esc_url_raw( wp_unslash( $_SERVER['HTTP_ORIGIN'] ) ) : '';
	if ( '' !== $origin ) {
		$hosts = array_filter( array( wp_parse_url( home_url(), PHP_URL_HOST ), wp_parse_url( site_url(), PHP_URL_HOST ) ) );
		$host  = strtolower( (string) wp_parse_url( $origin, PHP_URL_HOST ) );
		if ( '' === $host || ! in_array( $host, array_map( 'strtolower', $hosts ), true ) ) {
			kit_blocks_contact_respond( false, 403, $foreign );
		}
	} elseif ( isset( $_SERVER['HTTP_SEC_FETCH_SITE'] ) && 'cross-site' === $_SERVER['HTTP_SEC_FETCH_SITE'] ) {
		kit_blocks_contact_respond( false, 403, $foreign );
	}

	// Honeypot (people never see this field) and a fill-in time under 3 seconds: a bot. Pretend it worked.
	$started = (int) kit_blocks_line_field( 'kit_started' );
	if ( '' !== kit_blocks_line_field( 'website' ) || ( $started > 0 && time() - $started < 3 ) ) {
		kit_blocks_contact_respond( true, 200, __( 'Thanks, your message has been sent.', 'kit-blocks' ) );
	}

	$name    = kit_blocks_line_field( 'name' );
	$email   = kit_blocks_line_field( 'email' );
	$phone   = kit_blocks_line_field( 'phone' );
	$company = kit_blocks_line_field( 'company' );
	$budget  = kit_blocks_line_field( 'budget' );
	$topic   = kit_blocks_line_field( 'topic' );
	$message = kit_blocks_text_field( 'message' );

	$problems = array();
	if ( '' === $name || kit_blocks_char_length( $name ) > 100 ) {
		$problems[] = __( 'your name', 'kit-blocks' );
	}
	if ( '' === $email || strlen( $email ) > 254 || ! is_email( $email ) ) {
		$problems[] = __( 'a valid email address', 'kit-blocks' );
	}
	if ( kit_blocks_char_length( $message ) < 10 || kit_blocks_char_length( $message ) > 5000 ) {
		$problems[] = __( 'a message of at least 10 characters', 'kit-blocks' );
	}
	if ( kit_blocks_char_length( $phone ) > 40 || kit_blocks_char_length( $company ) > 120 || kit_blocks_char_length( $budget ) > 60 || kit_blocks_char_length( $topic ) > 100 ) {
		$problems[] = __( 'shorter optional details', 'kit-blocks' );
	}
	if ( $problems ) {
		/* translators: %s: list of missing details, e.g. "your name and a valid email address" */
		kit_blocks_contact_respond( false, 422, sprintf( __( 'Please give %s.', 'kit-blocks' ), wp_sprintf( '%l', $problems ) ) );
	}

	if ( ! is_email( $to ) ) {
		kit_blocks_contact_respond( false, 500, __( 'The contact form is not set up yet. Please email us directly.', 'kit-blocks' ) );
	}
	if ( ! kit_blocks_within_rate_limit() ) {
		/* translators: %s: email address */
		kit_blocks_contact_respond( false, 429, sprintf( __( 'You have sent several messages in a short time. Please wait a while, or email us at %s.', 'kit-blocks' ), $to ) );
	}

	$lines = array();
	foreach (
		array(
			__( 'Name', 'kit-blocks' )    => $name,
			__( 'Email', 'kit-blocks' )   => $email,
			__( 'Phone', 'kit-blocks' )   => $phone,
			__( 'Company', 'kit-blocks' ) => $company,
			__( 'Budget', 'kit-blocks' )  => $budget,
			__( 'Topic', 'kit-blocks' )   => $topic,
		) as $label => $value
	) {
		if ( '' !== $value ) {
			$lines[] = $label . ': ' . $value;
		}
	}
	$lines[] = '';
	$lines[] = $message;
	$lines[] = '';
	$lines[] = '--';
	/* translators: 1: site name, 2: date and time (UTC) */
	$lines[] = sprintf( __( 'Sent from the %1$s contact form on %2$s UTC.', 'kit-blocks' ), $site, gmdate( 'Y-m-d H:i' ) );

	/* translators: 1: site name, 2: topic, 3: sender's name */
	$subject = sprintf( __( '%1$s enquiry: %2$s (%3$s)', 'kit-blocks' ), $site, '' !== $topic ? $topic : __( 'General', 'kit-blocks' ), $name );
	// Saved first (includes/messages.php), so a failing mail setup loses nothing
	$saved = kit_blocks_store_message( compact( 'name', 'email', 'phone', 'company', 'budget', 'topic', 'message' ), $subject );
	$error = '';
	$catch = static function ( $wp_error ) use ( &$error ) {
		$error = is_wp_error( $wp_error ) ? $wp_error->get_error_message() : '';
	};
	add_action( 'wp_mail_failed', $catch );
	$sent = wp_mail( $to, $subject, implode( "\n", $lines ), array( 'Reply-To: ' . $email ) );
	remove_action( 'wp_mail_failed', $catch );
	kit_blocks_message_mail_status( $saved, $sent, $error );

	if ( ! $sent && $saved ) {
		// The message is safe in the dashboard (Messages), which shows that it wasn't emailed
		kit_blocks_contact_respond( true, 200, __( 'Thanks, your message has been received. We will reply by email.', 'kit-blocks' ) );
	}
	if ( ! $sent ) {
		/* translators: %s: email address */
		kit_blocks_contact_respond( false, 500, sprintf( __( 'We could not send your message just now. Please email us at %s.', 'kit-blocks' ), $to ) );
	}
	kit_blocks_contact_respond( true, 200, __( 'Thanks, your message has been sent. We will reply by email.', 'kit-blocks' ) );
}
add_action( 'admin_post_nopriv_kit_contact', 'kit_blocks_handle_contact' );
add_action( 'admin_post_kit_contact', 'kit_blocks_handle_contact' );
