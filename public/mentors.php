<?php
// 公開サイト向け：公開してよいメンタープロフィールだけを返す（ログイン不要・GETのみ）。
// 取得できないときは 503 を返し、LP は同梱の mentors-data.js で表示する。
declare(strict_types=1);
require_once __DIR__ . '/../mentor-admin/lib/store.php';

set_exception_handler(function (Throwable $e): void {
    error_log('[tamakatsu-public] ' . $e->getMessage());
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo '{"error":"unavailable"}';
});
ini_set('display_errors', '0');

if (request_method() !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    exit;
}
if (!is_dir(DATA_DIR) || !is_file(data_path('mentors.json'))) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo '{"error":"unavailable"}';
    exit;
}
$mentors = array_values(array_filter(load_mentors(), 'is_public_mentor'));
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=60');
header('X-Content-Type-Options: nosniff');
echo json_encode(['mentors' => array_map('public_profile', $mentors)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
