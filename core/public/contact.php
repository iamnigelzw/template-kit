<?php
// =============================================================================
// Contact form handler for cPanel / shared hosting (PHP 7.4 or newer).
//
// The contact form posts here.
//  - With JavaScript, main.js sends `Accept: application/json` and gets back
//    {"ok": bool, "message": string}.
//  - Without JavaScript, a normal form POST is answered with a 303 redirect to
//    /message-sent or /message-failed.
//
// The build fills in this site's settings (recipient, From address, topics) from
// themes/<theme>/site.json, so you normally never edit this file.
//
// Mail goes out through PHP's mail() (cPanel's local Exim). The From address must
// be a mailbox or forwarder on this domain or SPF/DKIM will fail. The visitor's
// address goes in Reply-To.
//
// Server-only overrides: create ~/contact.config.php (one level ABOVE
// public_html, so it is never served) returning an array that overrides any key
// of $config below, for example:
//   <?php return ['to' => 'sales@example.com'];
// =============================================================================
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);

$site = /*SITE_SETTINGS*/ [];

$config = [
    'site'        => (string) ($site['site'] ?? 'Website'),
    'to'          => (string) ($site['to'] ?? ''),             // where enquiries are delivered
    'from'        => (string) ($site['from'] ?? ''),           // must exist on this domain (SPF/DKIM)
    'hosts'       => (array) ($site['hosts'] ?? []),           // accepted Origin hosts
    'topics'      => (array) ($site['topics'] ?? []),
    'page'        => (string) ($site['contactPage'] ?? '/contact'),
    'base'        => (string) ($site['base'] ?? ''),           // subfolder the site is served from, e.g. /uni
    'rate_limit'  => (int) ($site['rate_limit'] ?? 5),         // messages per IP address...
    'rate_window' => 3600,                                     // ...per this many seconds
    'data_dir'    => dirname(__DIR__) . '/contact-form-data',  // outside public_html
];
$override = dirname(__DIR__) . '/contact.config.php';
if (is_file($override)) {
    $local = require $override;
    if (is_array($local)) {
        $config = array_merge($config, $local);
    }
}

$wantsJson = stripos((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json') !== false;

/** Send the result and stop: JSON for fetch(), a redirect for a plain form post. */
function respond(bool $ok, int $status, string $message, bool $json): void
{
    header('Cache-Control: no-store');
    if ($json) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'message' => $message], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    } else {
        global $config;
        header('Location: ' . $config['base'] . ($ok ? '/message-sent' : '/message-failed'), true, 303);
    }
    exit;
}

/** Length in characters (not bytes), without depending on mbstring. */
function char_length(string $value): int
{
    return (int) preg_match_all('/./su', $value);
}

/** A trimmed single-line field: control characters and line breaks removed. */
function line_field(string $key): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value) || !preg_match('//u', $value)) {
        return '';
    }
    return trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $value));
}

/** The message body: keeps line breaks and tabs, drops other control characters. */
function text_field(string $key): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value) || !preg_match('//u', $value)) {
        return '';
    }
    $value = str_replace(["\r\n", "\r"], "\n", $value);
    return trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value));
}

/** True when this IP address has sent fewer than the allowed messages in the window. Records the attempt. */
function within_rate_limit(array $config): bool
{
    $dir = (string) $config['data_dir'];
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        $dir = rtrim(sys_get_temp_dir(), '/\\') . '/contact-form-data';
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            return true; // no writable storage: don't block real visitors
        }
    }
    $now = time();
    $window = (int) $config['rate_window'];

    // Only a salted hash of the IP address is stored, and only for the window.
    $saltFile = $dir . '/salt';
    if (!is_file($saltFile)) {
        @file_put_contents($saltFile, bin2hex(random_bytes(16)), LOCK_EX);
    }
    $salt = (string) @file_get_contents($saltFile);
    $file = $dir . '/' . hash('sha256', $salt . ($_SERVER['REMOTE_ADDR'] ?? '')) . '.json';

    $handle = @fopen($file, 'c+');
    if ($handle === false) {
        return true;
    }
    flock($handle, LOCK_EX);
    $times = json_decode((string) stream_get_contents($handle), true);
    $times = array_values(array_filter(is_array($times) ? $times : [], static function ($t) use ($now, $window) {
        return is_int($t) && $t > $now - $window;
    }));
    $allowed = count($times) < (int) $config['rate_limit'];
    if ($allowed) {
        $times[] = $now;
    }
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, (string) json_encode($times));
    flock($handle, LOCK_UN);
    fclose($handle);

    // Now and then, delete records that have expired.
    if (random_int(1, 50) === 1) {
        foreach (glob($dir . '/*.json') ?: [] as $old) {
            if (@filemtime($old) < $now - $window) {
                @unlink($old);
            }
        }
    }
    return $allowed;
}

if ($config['to'] === '' || $config['from'] === '') {
    error_log('contact.php: no recipient or From address configured');
    respond(false, 500, 'The contact form is not set up yet. Please email us directly.', $wantsJson);
}

// --- Request checks ----------------------------------------------------------
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    if ($wantsJson) {
        header('Allow: POST');
        respond(false, 405, 'Send the form with POST.', true);
    }
    header('Location: ' . $config['page'], true, 303);
    exit;
}

if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 32768) {
    respond(false, 413, 'That message is too long. Please shorten it and try again.', $wantsJson);
}

// Accept posts only from this site's own pages.
$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
$foreign = 'This form can only be sent from the ' . $config['site'] . ' website.';
if ($origin !== '') {
    $originHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
    $ownHost = strtolower((string) preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? '')));
    if ($originHost === '' || ($originHost !== $ownHost && !in_array($originHost, $config['hosts'], true))) {
        respond(false, 403, $foreign, $wantsJson);
    }
} elseif (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
    respond(false, 403, $foreign, $wantsJson);
}

// Honeypot: people never see this field, so anything in it is a bot. Pretend it worked.
if (line_field('website') !== '') {
    respond(true, 200, 'Thanks, your message has been sent.', $wantsJson);
}

// --- Validate ----------------------------------------------------------------
$name    = line_field('name');
$email   = line_field('email');
$phone   = line_field('phone');
$company = line_field('company');
$budget  = line_field('budget');
$topic   = line_field('topic');
$message = text_field('message');

if ($config['topics'] && !in_array($topic, $config['topics'], true)) {
    $topic = 'Other';
}

$problems = [];
if ($name === '' || char_length($name) > 100) {
    $problems[] = 'your name';
}
if ($email === '' || strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    $problems[] = 'a valid email address';
}
if (char_length($message) < 10 || char_length($message) > 5000) {
    $problems[] = 'a message of at least 10 characters';
}
if (char_length($phone) > 40 || char_length($company) > 120 || char_length($budget) > 60) {
    $problems[] = 'shorter optional details';
}
if ($problems) {
    $last = array_pop($problems);
    $list = $problems ? implode(', ', $problems) . ' and ' . $last : $last;
    respond(false, 422, 'Please give ' . $list . '.', $wantsJson);
}

if (!within_rate_limit($config)) {
    respond(false, 429, 'You have sent several messages in a short time. Please wait a while, or email us at ' . $config['to'] . '.', $wantsJson);
}

// --- Send ----------------------------------------------------------------------
$lines = ['Name: ' . $name, 'Email: ' . $email];
foreach (['Phone' => $phone, 'Company' => $company, 'Budget' => $budget, 'Topic' => $topic] as $label => $value) {
    if ($value !== '') {
        $lines[] = $label . ': ' . $value;
    }
}
$lines[] = '';
$lines[] = $message;
$lines[] = '';
$lines[] = '--';
$lines[] = 'Sent from the ' . $config['site'] . ' contact form on ' . gmdate('Y-m-d H:i') . ' UTC.';
$body = implode("\n", $lines);

$from = (string) $config['from'];
$headers = [
    'From'                      => '=?UTF-8?B?' . base64_encode($config['site'] . ' website') . '?= <' . $from . '>',
    'Reply-To'                  => $email,
    'MIME-Version'              => '1.0',
    'Content-Type'              => 'text/plain; charset=UTF-8',
    'Content-Transfer-Encoding' => 'base64',
    'X-Auto-Response-Suppress'  => 'All',
];
$subject = '=?UTF-8?B?' . base64_encode($config['site'] . ' enquiry: ' . ($topic !== '' ? $topic : 'General') . ' (' . $name . ')') . '?=';

$sent = mail((string) $config['to'], $subject, chunk_split(base64_encode($body)), $headers, '-f' . $from);

if (!$sent) {
    error_log('contact.php: mail() returned false');
    respond(false, 500, 'We could not send your message just now. Please email us at ' . $config['to'] . '.', $wantsJson);
}

respond(true, 200, 'Thanks, your message has been sent. We will reply by email.', $wantsJson);
