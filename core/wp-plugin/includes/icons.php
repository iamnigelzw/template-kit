<?php
/**
 * Icons: the kit's Lucide set (icons/*.svg hold the inner SVG markup, as in core/icons).
 *
 * Two ways to show one:
 *  - the Icon block (kit/icon) prints an inline <svg>;
 *  - theme patterns draw icons with CSS masks: classes kit-icon-NAME (+ kit-icon-sNN for the size). The
 *    theme's CSS only covers the icons its patterns use, so when an editor picks another icon the plugin adds
 *    the CSS for it on the pages that use it.
 *
 * @package kit-blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Every icon name in the library, sorted. */
function kit_blocks_icon_names() {
	static $names = null;
	if ( null === $names ) {
		$names = array_map(
			static function ( $file ) {
				return basename( $file, '.svg' );
			},
			glob( KIT_BLOCKS_DIR . 'icons/*.svg' ) ?: array()
		);
		sort( $names );
	}
	return $names;
}

/** The inner markup of an icon, or '' when there is no such icon. */
function kit_blocks_icon_markup( $name ) {
	if ( ! is_string( $name ) || ! preg_match( '/^[a-z0-9-]+$/', $name ) ) {
		return '';
	}
	$file = KIT_BLOCKS_DIR . 'icons/' . $name . '.svg';
	return is_file( $file ) ? trim( (string) file_get_contents( $file ) ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
}

/** An inline, decorative <svg> for an icon. */
function kit_blocks_icon_svg( $name, $size = 24 ) {
	$markup = kit_blocks_icon_markup( $name );
	if ( '' === $markup ) {
		return '';
	}
	$size = max( 8, min( 256, (int) $size ) );
	return sprintf(
		'<svg xmlns="http://www.w3.org/2000/svg" width="%1$d" height="%1$d" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-%2$s" aria-hidden="true" focusable="false">%3$s</svg>',
		$size,
		esc_attr( $name ),
		$markup // Library files shipped with the plugin, not user input.
	);
}

/** The CSS rule that gives .kit-icon-NAME its mask image (same output as iconCss() in wp-blocks.mjs). */
function kit_blocks_icon_css( $name ) {
	$markup = kit_blocks_icon_markup( $name );
	if ( '' === $markup ) {
		return '';
	}
	$svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>" . preg_replace( '/\s+/', ' ', str_replace( '"', "'", $markup ) ) . '</svg>';
	$svg = str_replace( array( '%', '#', '<', '>' ), array( '%25', '%23', '%3C', '%3E' ), $svg );
	return '.kit-icon-' . $name . '{--kit-icon:url("data:image/svg+xml,' . $svg . '")}';
}

/**
 * Collect the icon classes used by the blocks on this page. Block themes render the whole template before
 * wp_head, so the CSS can go in the head; anything rendered later (classic themes) is printed in the footer.
 */
function kit_blocks_used_icons( $add = null ) {
	static $used = array(
		'icons' => array(),
		'sizes' => array(),
	);
	if ( is_array( $add ) ) {
		$used['icons'] += $add['icons'];
		$used['sizes'] += $add['sizes'];
	}
	return $used;
}

add_filter(
	'render_block',
	static function ( $content, $block ) {
		$class = isset( $block['attrs']['className'] ) && is_string( $block['attrs']['className'] ) ? $block['attrs']['className'] : '';
		if ( false === strpos( $class, 'kit-icon-' ) ) {
			return $content;
		}
		$add = array(
			'icons' => array(),
			'sizes' => array(),
		);
		preg_match_all( '/(?:^|\s)kit-icon-([a-z0-9-]+)/', $class, $matches );
		foreach ( $matches[1] as $name ) {
			if ( preg_match( '/^s(\d+)$/', $name, $size ) ) {
				$add['sizes'][ (int) $size[1] ] = true;
			} elseif ( ! in_array( $name, array( 'before', 'after', 'list' ), true ) ) {
				$add['icons'][ $name ] = true;
			}
		}
		kit_blocks_used_icons( $add );
		return $content;
	},
	10,
	2
);

/**
 * The icons and sizes the active theme's own CSS already covers: kit themes list them with
 * add_theme_support( 'kit-blocks', array( 'icons' => array(...), 'iconSizes' => array(...) ) ).
 */
function kit_blocks_theme_icons() {
	$support = get_theme_support( 'kit-blocks' );
	$args    = is_array( $support ) && isset( $support[0] ) && is_array( $support[0] ) ? $support[0] : array();
	return array(
		'icons' => isset( $args['icons'] ) ? (array) $args['icons'] : array(),
		'sizes' => isset( $args['iconSizes'] ) ? array_map( 'intval', (array) $args['iconSizes'] ) : array(),
	);
}

/** CSS for the collected icons not printed yet. */
function kit_blocks_pending_icon_css() {
	static $printed = null;
	if ( null === $printed ) {
		$printed = array();
		$theme   = kit_blocks_theme_icons();
		foreach ( $theme['icons'] as $name ) {
			$printed[ 'i' . $name ] = true;
		}
		foreach ( $theme['sizes'] as $size ) {
			$printed[ 's' . $size ] = true;
		}
	}
	$used  = kit_blocks_used_icons();
	$rules = array();
	foreach ( array_keys( $used['icons'] ) as $name ) {
		if ( ! isset( $printed[ 'i' . $name ] ) ) {
			$printed[ 'i' . $name ] = true;
			$rules[]                = kit_blocks_icon_css( $name );
		}
	}
	foreach ( array_keys( $used['sizes'] ) as $size ) {
		if ( ! isset( $printed[ 's' . $size ] ) ) {
			$printed[ 's' . $size ] = true;
			$rules[]                = '.kit-icon-s' . $size . '{--kit-icon-size:' . $size . 'px}';
		}
	}
	return implode( "\n", array_filter( $rules ) );
}

add_action(
	'wp_enqueue_scripts',
	static function () {
		$css = kit_blocks_pending_icon_css();
		if ( '' !== $css ) {
			wp_register_style( 'kit-blocks-used-icons', false, array(), KIT_BLOCKS_VERSION );
			wp_enqueue_style( 'kit-blocks-used-icons' );
			wp_add_inline_style( 'kit-blocks-used-icons', $css );
		}
	},
	100
);

add_action(
	'wp_footer',
	static function () {
		$css = kit_blocks_pending_icon_css();
		if ( '' !== $css ) {
			echo '<style id="kit-blocks-late-icons">' . $css . '</style>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from library files and [a-z0-9-] names.
		}
	}
);
