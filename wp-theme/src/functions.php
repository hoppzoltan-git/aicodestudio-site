<?php
/**
 * AI Code Studio theme.
 *
 * The page templates are plain HTML generated from the static site, so this
 * file only does three things:
 *  1. creates the three legal pages and pretty permalinks on activation,
 *  2. keeps WordPress from adding things the site doesn't need,
 *  3. leaves wp_head()/wp_footer() working for plugins such as the chat widget.
 */
defined( 'ABSPATH' ) || exit;

define( 'AICS_URI', get_template_directory_uri() );

/* 1. Setup on activation ------------------------------------------------- */

function aics_activate() {
	$pages = array(
		'terms'        => 'Terms of sale',
		'privacy'      => 'Privacy policy',
		'legal-notice' => 'Legal notice',
	);
	foreach ( $pages as $slug => $title ) {
		if ( ! get_page_by_path( $slug ) ) {
			wp_insert_post(
				array(
					'post_type'    => 'page',
					'post_status'  => 'publish',
					'post_name'    => $slug,
					'post_title'   => $title,
					'post_content' => '<!-- The text of this page comes from the theme file page-' . $slug . '.php. -->',
				)
			);
		}
	}
	if ( '' === get_option( 'permalink_structure' ) ) {
		update_option( 'permalink_structure', '/%postname%/' );
	}
	flush_rewrite_rules();
}
add_action( 'after_switch_theme', 'aics_activate' );

// /favicon.ico: serve the theme's icon instead of the WordPress logo.
remove_action( 'do_favicon', 'do_favicon' );
add_action(
	'do_favicon',
	function () {
		wp_safe_redirect( AICS_URI . '/favicon.ico', 301 );
		exit;
	}
);

/* 2. Keep the front end lean -------------------------------------------- */

// The templates have their own <title>, canonical and meta tags.
remove_action( 'wp_head', 'rel_canonical' );
remove_action( 'wp_head', 'wp_generator' );
remove_action( 'wp_head', 'rsd_link' );
remove_action( 'wp_head', 'wlwmanifest_link' );
remove_action( 'wp_head', 'wp_shortlink_wp_head' );
remove_action( 'wp_head', 'feed_links', 2 );
remove_action( 'wp_head', 'feed_links_extra', 3 );
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );
remove_action( 'wp_head', 'wp_oembed_add_discovery_links' );
remove_action( 'wp_head', 'rest_output_link_wp_head' );
remove_filter( 'wp_robots', 'wp_robots_max_image_preview_large' );

// No block styles: the pages don't use the block editor.
add_action(
	'wp_enqueue_scripts',
	function () {
		wp_dequeue_style( 'wp-block-library' );
		wp_dequeue_style( 'wp-block-library-theme' );
		wp_dequeue_style( 'global-styles' );
		wp_dequeue_style( 'classic-theme-styles' );
	},
	100
);

// Security basics: no XML-RPC, no author enumeration (?author=1).
add_filter( 'xmlrpc_enabled', '__return_false' );
// Runs before WordPress's own canonical redirect, which would reveal the user name.
add_action(
	'template_redirect',
	function () {
		if ( is_author() || isset( $_GET['author'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			wp_safe_redirect( home_url( '/' ), 301 );
			exit;
		}
	},
	1
);

// Sitemap (/wp-sitemap.xml): pages only, no user names.
add_filter(
	'wp_sitemaps_add_provider',
	function ( $provider, $name ) {
		return in_array( $name, array( 'users', 'taxonomies' ), true ) ? false : $provider;
	},
	10,
	2
);
add_filter(
	'wp_sitemaps_post_types',
	function ( $types ) {
		return array_intersect_key( $types, array( 'page' => true ) );
	}
);
