<?php
/**
 * Saved contact messages: every message the contact form accepts is stored before it is emailed, so a
 * failing mail setup loses nothing. Admins read them under Messages in the dashboard; the list shows which
 * ones weren't delivered by email, and the menu counts those not opened yet.
 *
 *  - Post type kit_message, private, not public, not in REST. Only users who can manage_options see them
 *    (filter kit_blocks_messages_capability). Nobody can create them in the dashboard.
 *  - The visitor's details and message are kept exactly as typed in post meta (_kit_contact) and always
 *    escaped when shown; post_content holds a filtered copy for the list's search box.
 *  - Messages older than a year are deleted daily (filter kit_blocks_contact_keep_days; 0 keeps them).
 *  - Tools → Export/Erase Personal Data find them by email address; the privacy policy guide gets a paragraph.
 *  - Turn storing off with add_filter( 'kit_blocks_contact_store_messages', '__return_false' ).
 *
 * @package kit-blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Capability needed to read, and delete, saved messages. */
function kit_blocks_messages_capability() {
	return (string) apply_filters( 'kit_blocks_messages_capability', 'manage_options' );
}

add_action(
	'init',
	static function () {
		$cap = kit_blocks_messages_capability();
		register_post_type(
			'kit_message',
			array(
				'labels'              => array(
					'name'               => __( 'Contact messages', 'kit-blocks' ),
					'singular_name'      => __( 'Contact message', 'kit-blocks' ),
					'menu_name'          => __( 'Messages', 'kit-blocks' ),
					'all_items'          => __( 'All messages', 'kit-blocks' ),
					'edit_item'          => __( 'Contact message', 'kit-blocks' ),
					'search_items'       => __( 'Search messages', 'kit-blocks' ),
					'not_found'          => __( 'No messages yet. Messages sent with the contact form appear here.', 'kit-blocks' ),
					'not_found_in_trash' => __( 'No messages in the Trash.', 'kit-blocks' ),
				),
				'public'              => false,
				'show_ui'             => true,
				'show_in_menu'        => true,
				'show_in_admin_bar'   => false,
				'show_in_nav_menus'   => false,
				'show_in_rest'        => false,
				'exclude_from_search' => true,
				'publicly_queryable'  => false,
				'query_var'           => false,
				'rewrite'             => false,
				'can_export'          => false,
				'menu_position'       => 26,
				'menu_icon'           => 'dashicons-email-alt',
				'supports'            => false,
				'map_meta_cap'        => false,
				'capabilities'        => array(
					'edit_post'              => $cap,
					'read_post'              => $cap,
					'delete_post'            => $cap,
					'edit_posts'             => $cap,
					'edit_others_posts'      => $cap,
					'edit_private_posts'     => $cap,
					'edit_published_posts'   => $cap,
					'delete_posts'           => $cap,
					'delete_others_posts'    => $cap,
					'delete_private_posts'   => $cap,
					'delete_published_posts' => $cap,
					'read_private_posts'     => $cap,
					'publish_posts'          => 'do_not_allow',
					'create_posts'           => 'do_not_allow',
				),
			)
		);

		if ( ! wp_next_scheduled( 'kit_blocks_prune_messages' ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', 'kit_blocks_prune_messages' );
		}
	}
);

/**
 * Save a message the form accepted. Returns its id, or 0 when storing is off or failed.
 *
 * @param array  $fields  name, email, phone, company, budget, topic, message.
 * @param string $subject The email's subject line.
 */
function kit_blocks_store_message( array $fields, $subject ) {
	if ( ! apply_filters( 'kit_blocks_contact_store_messages', true, $fields ) ) {
		return 0;
	}
	$referer = wp_get_referer();
	$fields  = array_merge(
		array_map( 'strval', $fields ),
		array(
			'subject' => (string) $subject,
			'page'    => $referer ? esc_url_raw( $referer ) : '',
		)
	);
	$id      = wp_insert_post(
		array(
			'post_type'    => 'kit_message',
			'post_status'  => 'private',
			'post_title'   => '' !== $fields['topic'] ? $fields['name'] . ' – ' . $fields['topic'] : $fields['name'],
			'post_content' => $fields['message'],
			'post_author'  => 0,
			'meta_input'   => array(
				'_kit_contact' => $fields,
				'_kit_email'   => strtolower( $fields['email'] ),
				'_kit_mail'    => 'pending',
			),
		),
		true
	);
	return is_wp_error( $id ) ? 0 : (int) $id;
}

/** Record whether the message also went out by email (and why not). */
function kit_blocks_message_mail_status( $id, $sent, $error = '' ) {
	if ( ! $id ) {
		return;
	}
	update_post_meta( $id, '_kit_mail', $sent ? 'sent' : 'failed' );
	if ( ! $sent && '' !== $error ) {
		update_post_meta( $id, '_kit_mail_error', wp_strip_all_tags( $error ) );
	}
}

/** The stored details of a message, with every field present. */
function kit_blocks_message_fields( $id ) {
	$fields = get_post_meta( $id, '_kit_contact', true );
	return array_merge(
		array_fill_keys( array( 'name', 'email', 'phone', 'company', 'budget', 'topic', 'message', 'subject', 'page' ), '' ),
		is_array( $fields ) ? array_map( 'strval', $fields ) : array()
	);
}

/** Labels of the stored fields, in display order. */
function kit_blocks_message_labels() {
	return array(
		'name'    => __( 'Name', 'kit-blocks' ),
		'email'   => __( 'Email', 'kit-blocks' ),
		'phone'   => __( 'Phone', 'kit-blocks' ),
		'company' => __( 'Company', 'kit-blocks' ),
		'topic'   => __( 'Topic', 'kit-blocks' ),
		'budget'  => __( 'Budget', 'kit-blocks' ),
		'page'    => __( 'Sent from', 'kit-blocks' ),
		'message' => __( 'Message', 'kit-blocks' ),
	);
}

/** Number of messages that weren't emailed and nobody has opened yet (for the menu bubble). */
function kit_blocks_unseen_failed_count() {
	$query = new WP_Query(
		array(
			'post_type'              => 'kit_message',
			'post_status'            => 'private',
			'fields'                 => 'ids',
			'posts_per_page'         => 100,
			'no_found_rows'          => true,
			'update_post_meta_cache' => false,
			'update_post_term_cache' => false,
			'meta_query'             => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- small table, admins only
				array(
					'key'   => '_kit_mail',
					'value' => 'failed',
				),
				array(
					'key'     => '_kit_seen',
					'compare' => 'NOT EXISTS',
				),
			),
		)
	);
	return count( $query->posts );
}

// --- Dashboard -------------------------------------------------------------------------------------------

// Menu bubble: messages that only exist here
add_action(
	'admin_menu',
	static function () {
		global $menu;
		if ( ! current_user_can( kit_blocks_messages_capability() ) || ! is_array( $menu ) ) {
			return;
		}
		$count = kit_blocks_unseen_failed_count();
		if ( ! $count ) {
			return;
		}
		foreach ( $menu as $key => $item ) {
			if ( isset( $item[2] ) && 'edit.php?post_type=kit_message' === $item[2] ) {
				/* translators: %d: number of messages */
				$label             = sprintf( _n( '%d message not sent by email', '%d messages not sent by email', $count, 'kit-blocks' ), $count );
				$menu[ $key ][0] .= sprintf( ' <span class="awaiting-mod count-%1$d"><span class="pending-count" aria-hidden="true">%1$d</span><span class="screen-reader-text">%2$s</span></span>', $count, esc_html( $label ) ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
				break;
			}
		}
	},
	20
);

add_filter(
	'manage_kit_message_posts_columns',
	static function () {
		return array(
			'cb'        => '<input type="checkbox">',
			'title'     => __( 'From', 'kit-blocks' ),
			'kit_email' => __( 'Email address', 'kit-blocks' ),
			'kit_text'  => __( 'Message', 'kit-blocks' ),
			'kit_mail'  => __( 'Emailed', 'kit-blocks' ),
			'date'      => __( 'Received', 'kit-blocks' ),
		);
	}
);

add_action(
	'manage_kit_message_posts_custom_column',
	static function ( $column, $id ) {
		$fields = kit_blocks_message_fields( $id );
		if ( 'kit_email' === $column && is_email( $fields['email'] ) ) {
			printf( '<a href="mailto:%1$s">%2$s</a>', esc_attr( $fields['email'] ), esc_html( $fields['email'] ) );
		} elseif ( 'kit_text' === $column ) {
			echo esc_html( wp_trim_words( $fields['message'], 18 ) );
		} elseif ( 'kit_mail' === $column ) {
			$status = (string) get_post_meta( $id, '_kit_mail', true );
			if ( 'sent' === $status ) {
				esc_html_e( 'Yes', 'kit-blocks' );
			} else {
				printf( '<strong>%s</strong>', esc_html( 'failed' === $status ? __( 'No, reply from here', 'kit-blocks' ) : __( 'Not yet', 'kit-blocks' ) ) );
			}
		}
	},
	10,
	2
);

// "Private" is how they're stored, not something to point out on every row
add_filter(
	'display_post_states',
	static function ( $states, $post ) {
		return 'kit_message' === $post->post_type ? array() : $states;
	},
	10,
	2
);

add_filter(
	'post_row_actions',
	static function ( $actions, $post ) {
		if ( 'kit_message' !== $post->post_type ) {
			return $actions;
		}
		unset( $actions['inline hide-if-no-js'], $actions['view'] );
		if ( isset( $actions['edit'] ) ) {
			$actions['edit'] = sprintf( '<a href="%1$s">%2$s</a>', esc_url( get_edit_post_link( $post->ID ) ), esc_html__( 'Read', 'kit-blocks' ) );
		}
		return $actions;
	},
	10,
	2
);
add_filter(
	'bulk_actions-edit-kit_message',
	static function ( $actions ) {
		unset( $actions['edit'] );
		return $actions;
	}
);

// A hint on the list when mail is failing
add_action(
	'admin_notices',
	static function () {
		$screen = get_current_screen();
		if ( ! $screen || 'edit-kit_message' !== $screen->id || ! kit_blocks_unseen_failed_count() ) {
			return;
		}
		printf(
			'<div class="notice notice-warning"><p>%s</p></div>',
			esc_html__( 'Some messages could not be sent by email. They are all here; reply to them from this page. To fix email, check the address under Settings → General → Contact form email, or set up an SMTP plugin.', 'kit-blocks' )
		);
	}
);

// The message screen: read-only, with reply and delete
add_action(
	'add_meta_boxes_kit_message',
	static function ( $post ) {
		remove_meta_box( 'submitdiv', 'kit_message', 'side' );
		remove_meta_box( 'slugdiv', 'kit_message', 'normal' );
		add_meta_box( 'kit_message_body', __( 'Message', 'kit-blocks' ), 'kit_blocks_message_box', 'kit_message', 'normal', 'high' );
		add_meta_box( 'kit_message_actions', __( 'Reply', 'kit-blocks' ), 'kit_blocks_message_actions_box', 'kit_message', 'side', 'high' );
		// Opened: it no longer counts in the menu bubble
		if ( current_user_can( 'edit_post', $post->ID ) ) {
			update_post_meta( $post->ID, '_kit_seen', 1 );
		}
	}
);

function kit_blocks_message_box( $post ) {
	$fields = kit_blocks_message_fields( $post->ID );
	echo '<table class="form-table" role="presentation"><tbody>';
	foreach ( kit_blocks_message_labels() as $key => $label ) {
		$value = $fields[ $key ];
		if ( '' === $value || 'message' === $key ) {
			continue;
		}
		if ( 'email' === $key && is_email( $value ) ) {
			$html = sprintf( '<a href="mailto:%1$s">%2$s</a>', esc_attr( $value ), esc_html( $value ) );
		} elseif ( 'page' === $key ) {
			$html = sprintf( '<a href="%1$s">%2$s</a>', esc_url( $value ), esc_html( $value ) );
		} else {
			$html = esc_html( $value );
		}
		printf( '<tr><th scope="row">%1$s</th><td>%2$s</td></tr>', esc_html( $label ), $html ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above
	}
	printf( '<tr><th scope="row">%1$s</th><td>%2$s</td></tr>', esc_html__( 'Received', 'kit-blocks' ), esc_html( get_the_date( '', $post ) . ' ' . get_the_time( '', $post ) ) );
	echo '</tbody></table>';
	printf( '<div style="white-space: pre-wrap; max-width: 72ch; font-size: 14px; line-height: 1.6; padding: 8px 0;">%s</div>', esc_html( $fields['message'] ) );
}

function kit_blocks_message_actions_box( $post ) {
	$fields = kit_blocks_message_fields( $post->ID );
	$status = (string) get_post_meta( $post->ID, '_kit_mail', true );
	$error  = (string) get_post_meta( $post->ID, '_kit_mail_error', true );
	if ( 'sent' === $status ) {
		printf( '<p>%s</p>', esc_html__( 'This message was also sent by email.', 'kit-blocks' ) );
	} else {
		printf( '<p><strong>%s</strong></p>', esc_html__( 'This message was not sent by email: it is only here.', 'kit-blocks' ) );
		if ( '' !== $error ) {
			/* translators: %s: error message from the mail system */
			printf( '<p class="description">%s</p>', esc_html( sprintf( __( 'Mail error: %s', 'kit-blocks' ), $error ) ) );
		}
	}
	if ( is_email( $fields['email'] ) ) {
		/* translators: %s: subject of the original message */
		$subject = sprintf( __( 'Re: %s', 'kit-blocks' ), '' !== $fields['subject'] ? $fields['subject'] : wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ) );
		printf(
			'<p><a class="button button-primary" href="%1$s">%2$s</a></p>',
			esc_url( 'mailto:' . $fields['email'] . '?subject=' . rawurlencode( $subject ), array( 'mailto' ) ),
			esc_html__( 'Reply by email', 'kit-blocks' )
		);
	}
	if ( current_user_can( 'delete_post', $post->ID ) ) {
		printf( '<p><a class="submitdelete" href="%1$s">%2$s</a></p>', esc_url( (string) get_delete_post_link( $post->ID ) ), esc_html__( 'Move to Trash', 'kit-blocks' ) );
	}
}

// --- Retention and privacy ----------------------------------------------------------------------------------

add_action(
	'kit_blocks_prune_messages',
	static function () {
		$days = (int) apply_filters( 'kit_blocks_contact_keep_days', 365 );
		if ( $days <= 0 ) {
			return;
		}
		$old = get_posts(
			array(
				'post_type'      => 'kit_message',
				'post_status'    => 'any',
				'fields'         => 'ids',
				'posts_per_page' => 200,
				'date_query'     => array( array( 'before' => gmdate( 'Y-m-d H:i:s', time() - $days * DAY_IN_SECONDS ), 'column' => 'post_date_gmt' ) ),
			)
		);
		foreach ( $old as $id ) {
			wp_delete_post( $id, true );
		}
	}
);

/** Messages sent from an email address (Tools → Export/Erase Personal Data), in pages of 50. */
function kit_blocks_messages_by_email( $email, $page ) {
	return get_posts(
		array(
			'post_type'      => 'kit_message',
			'post_status'    => 'any',
			'posts_per_page' => 50,
			'paged'          => max( 1, (int) $page ),
			'orderby'        => 'ID',
			'order'          => 'ASC',
			'meta_key'       => '_kit_email', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			'meta_value'     => strtolower( (string) $email ), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
		)
	);
}

add_filter(
	'wp_privacy_personal_data_exporters',
	static function ( $exporters ) {
		$exporters['kit-blocks-messages'] = array(
			'exporter_friendly_name' => __( 'Contact form messages', 'kit-blocks' ),
			'callback'               => static function ( $email, $page = 1 ) {
				$posts = kit_blocks_messages_by_email( $email, $page );
				$data  = array();
				foreach ( $posts as $post ) {
					$fields = kit_blocks_message_fields( $post->ID );
					$items  = array(
						array(
							'name'  => __( 'Received', 'kit-blocks' ),
							'value' => $post->post_date,
						),
					);
					foreach ( kit_blocks_message_labels() as $key => $label ) {
						if ( '' !== $fields[ $key ] ) {
							$items[] = array(
								'name'  => $label,
								'value' => $fields[ $key ],
							);
						}
					}
					$data[] = array(
						'group_id'    => 'kit-blocks-messages',
						'group_label' => __( 'Contact form messages', 'kit-blocks' ),
						'item_id'     => 'kit-message-' . $post->ID,
						'data'        => $items,
					);
				}
				return array(
					'data' => $data,
					'done' => count( $posts ) < 50,
				);
			},
		);
		return $exporters;
	}
);

add_filter(
	'wp_privacy_personal_data_erasers',
	static function ( $erasers ) {
		$erasers['kit-blocks-messages'] = array(
			'eraser_friendly_name' => __( 'Contact form messages', 'kit-blocks' ),
			'callback'             => static function ( $email ) {
				// Deleting shifts the pages, so always take the first one until none are left
				$posts = kit_blocks_messages_by_email( $email, 1 );
				foreach ( $posts as $post ) {
					wp_delete_post( $post->ID, true );
				}
				return array(
					'items_removed'  => count( $posts ) > 0,
					'items_retained' => false,
					'messages'       => array(),
					'done'           => count( $posts ) < 50,
				);
			},
		);
		return $erasers;
	}
);

add_action(
	'admin_init',
	static function () {
		if ( function_exists( 'wp_add_privacy_policy_content' ) ) {
			wp_add_privacy_policy_content(
				__( 'Kit Blocks', 'kit-blocks' ),
				wp_kses_post(
					'<p>' . __( 'When you send a message with our contact form, we keep your name, email address, any other details you give and your message, so we can reply. Your message is also sent to us by email. We delete stored messages after one year, or sooner if you ask us to.', 'kit-blocks' ) . '</p>'
				)
			);
		}
	}
);
