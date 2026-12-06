<?php
/**
 * Deleting the plugin (not deactivating it) removes what it stored: saved contact messages and the
 * "Contact form email" setting.
 *
 * @package kit-blocks
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

global $wpdb;
// The post type isn't registered during uninstall, so find the messages directly
$kit_ids = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = %s", 'kit_message' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
foreach ( $kit_ids as $kit_id ) {
	wp_delete_post( (int) $kit_id, true );
}
delete_option( 'kit_blocks_contact_email' );
wp_clear_scheduled_hook( 'kit_blocks_prune_messages' );
