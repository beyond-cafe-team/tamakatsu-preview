<?php
// GET ログイン中のユーザーと権限（未ログインなら user は null）。画面の起動時に1回呼ぶ。
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';

api_init();
if (request_method() !== 'GET') {
    fail('許可されていない操作です。', 405);
}
require_data_dir();
json_out([
    'config' => [
        'googleClientId' => GOOGLE_CLIENT_ID,
        'googleReady' => GOOGLE_CLIENT_ID !== '',
        'publicSite' => PUBLIC_ORIGIN . '/',
    ],
    'user' => current_user(),
]);
