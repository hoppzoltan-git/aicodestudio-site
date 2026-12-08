<?php
/**
 * Fallback for every URL the site doesn't use (blog posts, archives, search):
 * answer with the 404 page.
 */
defined( 'ABSPATH' ) || exit;

global $wp_query;
$wp_query->set_404();
status_header( 404 );
nocache_headers();
require __DIR__ . '/404.php';
