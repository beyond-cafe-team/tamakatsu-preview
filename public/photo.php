<?php
// 公開サイト向け：アップロードされたメンター写真を返す（ログイン不要・GETのみ）。
declare(strict_types=1);
require_once __DIR__ . '/../mentor-admin/lib/store.php';

$id = $_GET['id'] ?? '';
$path = is_string($id) && preg_match('/^mentor-[a-z0-9]+$/', $id) ? uploaded_photo_path($id) : '';
if (request_method() !== 'GET' || $path === '' || !is_file($path)) {
    http_response_code(404);
    exit;
}
header('Content-Type: image/jpeg');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=86400');
header('Content-Length: ' . filesize($path));
readfile($path);
