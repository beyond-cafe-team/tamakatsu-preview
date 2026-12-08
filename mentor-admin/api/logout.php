<?php
// POST ログアウト（セッションを破棄する）。
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';

api_init();
if (request_method() !== 'POST') {
    fail('許可されていない操作です。', 405);
}
require_same_origin();
start_session();
$csrf = $_SESSION['user']['csrf'] ?? null;
if ($csrf !== null) {
    require_csrf(['csrf' => $csrf]);
}
$_SESSION = [];
if (ini_get('session.use_cookies')) {
    $p = session_get_cookie_params();
    setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
}
session_destroy();
json_out(['ok' => true]);
