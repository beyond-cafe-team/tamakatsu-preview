<?php
// POST Google の ID トークンを検証して、ログイン（セッション開始）する。
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';
require_once __DIR__ . '/../lib/jwt.php';

api_init();
if (request_method() !== 'POST') {
    fail('許可されていない操作です。', 405);
}
require_same_origin();
require_data_dir();
$body = read_json_body();
$credential = $body['credential'] ?? '';
if (!is_string($credential) || $credential === '' || strlen($credential) > 4096) {
    fail('ログインを完了できませんでした。もう一度お試しください。', 400);
}
if (GOOGLE_CLIENT_ID === '') {
    fail('Googleログインの接続設定がまだ完了していません。', 503);
}

try {
    $parts = explode('.', $credential);
    $kid = count($parts) === 3 ? (json_decode(b64url_decode($parts[0]), true)['kid'] ?? null) : null;
    $claims = verify_google_id_token($credential, google_jwks(is_string($kid) ? $kid : null), GOOGLE_CLIENT_ID);
} catch (InvalidArgumentException $e) {
    fail('ログインを完了できませんでした。もう一度お試しください。', 401);
} catch (RuntimeException $e) {
    error_log('[tamakatsu-admin] ' . $e->getMessage());
    fail('Google に接続できませんでした。時間をおいて再度お試しください。', 503);
}

$email = mb_strtolower($claims['email']);
$sub = $claims['sub'];
$admin = is_admin_identity($claims);

$allowed = with_lock(function () use ($email, $sub, $admin): bool {
    $accounts = load_accounts();
    $i = find_index($accounts, 'email', $email);
    if ($i === null) {
        if (!$admin) {
            return false;
        }
        $accounts[] = ['email' => $email, 'sub' => $sub, 'role' => 'admin', 'mentor_id' => null, 'active' => true];
    } else {
        if (empty($accounts[$i]['active'])) {
            return false;
        }
        $known = (string) ($accounts[$i]['sub'] ?? '');
        if ($known !== '' && !hash_equals($known, $sub)) {
            return false;
        }
        $accounts[$i]['sub'] = $sub;
        if ($admin) {
            $accounts[$i]['role'] = 'admin';
            $accounts[$i]['mentor_id'] = null;
        }
    }
    write_json_file('accounts.json', 'accounts', $accounts);
    return true;
});
if (!$allowed) {
    audit($email, 'login.denied', '-');
    fail('このGoogleアカウントにはアクセス権限がありません。管理者に登録を依頼してください。', 403);
}

start_session();
session_regenerate_id(true);
$_SESSION['user'] = [
    'email' => $email,
    'sub' => $sub,
    'admin' => $admin,
    'csrf' => bin2hex(random_bytes(32)),
    'expires' => time() + SESSION_SECONDS,
];
audit($email, 'login', $admin ? 'admin' : 'mentor');
json_out(['user' => current_user()]);
