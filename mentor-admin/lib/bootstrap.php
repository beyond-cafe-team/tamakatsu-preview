<?php
// 共通処理：JSON応答、入力チェック、排他つきの保存、セッション、CSRF。
declare(strict_types=1);

require_once __DIR__ . '/config.php';

const TYPE_PATTERN = '/^[AD][CS][TI][GP]$/';
const EMAIL_PATTERN = '/^[^\s@]+@[^\s@]+\.[^\s@]+$/';
const PHOTO_PATTERN = '#^assets/mentors/[A-Za-z0-9._-]+\.(webp|jpe?g|png)$#i';
const PLACEHOLDER_PHOTO = 'mentor-admin/photos/placeholder.svg';

/** エラーを JSON で返して終了する。 */
function fail(string $message, int $status = 400): void
{
    json_out(['error' => $message], $status);
}

function json_out(array $payload, int $status = 200): void
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function api_exception_handler(Throwable $e): void
{
    error_log('[tamakatsu-admin] ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine());
    json_out(['error' => 'サーバーでエラーが起きました。時間をおいて再度お試しください。'], 500);
}

/** 管理画面API用：例外・警告を握りつぶさず、内部情報を出さずに JSON で返す。 */
function api_init(): void
{
    set_exception_handler('api_exception_handler');
    set_error_handler(function (int $no, string $str, string $file, int $line): bool {
        throw new ErrorException($str, 0, $no, $file, $line);
    });
    ini_set('display_errors', '0');
}

// ---- データ置き場 ----------------------------------------------------------

/** データフォルダーが無い・書き込めないときはエラーにして止める（公開フォルダ内に勝手に作らない）。 */
function require_data_dir(): void
{
    if (!is_dir(DATA_DIR) || !is_writable(DATA_DIR)) {
        fail('データ保存先が見つからないか、書き込めません。サーバー担当に連絡してください。', 503);
    }
}

function data_path(string $name): string
{
    return rtrim(DATA_DIR, '/') . '/' . $name;
}

/** 全データを触る処理を1つずつ順番に実行する（flock）。 */
function with_lock(callable $fn)
{
    require_data_dir();
    $handle = fopen(data_path('.lock'), 'c');
    if ($handle === false || !flock($handle, LOCK_EX)) {
        fail('保存処理を開始できませんでした。時間をおいて再度お試しください。', 503);
    }
    try {
        return $fn();
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function read_json_file(string $name, string $key): array
{
    $path = data_path($name);
    if (!is_file($path)) {
        return [];
    }
    $raw = file_get_contents($path);
    $data = $raw === false ? null : json_decode($raw, true);
    if (!is_array($data) || !isset($data[$key]) || !is_array($data[$key])) {
        throw new RuntimeException($name . ' を読み込めません。');
    }
    return $data[$key];
}

/** 一時ファイルに書いてから置き換える（途中で壊れない）。 */
function write_json_file(string $name, string $key, array $items): void
{
    $path = data_path($name);
    $tmp = $path . '.tmp' . bin2hex(random_bytes(4));
    $json = json_encode([$key => array_values($items)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
    if (file_put_contents($tmp, $json) === false) {
        throw new RuntimeException($name . ' に書き込めません。');
    }
    chmod($tmp, 0600);
    if (!rename($tmp, $path)) {
        @unlink($tmp);
        throw new RuntimeException($name . ' を更新できません。');
    }
}

function audit(string $actor, string $action, string $target): void
{
    $clean = static fn(string $v): string => preg_replace('/[\r\n\t]+/', ' ', $v) ?? '';
    $line = implode("\t", [date('c'), $clean($actor), $clean($action), $clean($target)]) . "\n";
    @file_put_contents(data_path('audit.log'), $line, FILE_APPEND | LOCK_EX);
}

// ---- 入力 ------------------------------------------------------------------

function clean_text($value, int $limit, bool $required = false): string
{
    if (!is_string($value)) {
        fail('入力内容と文字数を確認してください。');
    }
    $text = trim($value);
    if (mb_strlen($text) > $limit || ($required && $text === '')) {
        fail('入力内容と文字数を確認してください。');
    }
    if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $text)) {
        fail('使用できない文字が含まれています。');
    }
    return $text;
}

function clean_email($value): string
{
    $email = mb_strtolower(clean_text($value, 254, true));
    if (!preg_match(EMAIL_PATTERN, $email)) {
        fail('メールアドレスを確認してください。');
    }
    return $email;
}

function request_method(): string
{
    return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
}

function read_json_body(): array
{
    $type = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
    if (strpos($type, 'application/json') !== 0) {
        fail('リクエストの形式が正しくありません。', 415);
    }
    $raw = file_get_contents('php://input', false, null, 0, 1048577);
    if ($raw === false || strlen($raw) > 1048576) {
        fail('送信内容が大きすぎます。', 413);
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        fail('リクエストの形式が正しくありません。');
    }
    return $data;
}

// ---- セッション・権限 --------------------------------------------------------

function is_local_host(): bool
{
    $host = strtolower(explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]);
    return $host === 'localhost' || $host === '127.0.0.1';
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    require_data_dir();
    $dir = data_path('sessions');
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        fail('ログイン情報の保存先を作れません。サーバー担当に連絡してください。', 503);
    }
    session_save_path($dir);
    session_name('tama_mentor_session');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) SESSION_SECONDS);
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/mentor-admin/',
        'secure' => !is_local_host(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** 書き込み系：同一サイトからのJSONだけ受け付ける。 */
function require_same_origin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return;
    }
    $allowed = [PUBLIC_ORIGIN];
    if (is_local_host()) {
        $allowed[] = 'http://' . ($_SERVER['HTTP_HOST'] ?? '');
    }
    if (!in_array($origin, $allowed, true)) {
        fail('リクエスト元を確認できません。', 403);
    }
}

function require_csrf(array $session): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if ($sent === '' || !isset($session['csrf']) || !hash_equals($session['csrf'], $sent)) {
        fail('画面の有効期限が切れました。再読み込みしてください。', 403);
    }
}

/**
 * ログイン中のユーザーを返す。未ログインなら null。
 * 権限は毎回 accounts.json で確認する（利用停止・紐づけ変更がすぐ反映される）。
 */
function current_user(): ?array
{
    start_session();
    $s = $_SESSION['user'] ?? null;
    if (!is_array($s) || ($s['expires'] ?? 0) < time()) {
        return null;
    }
    $account = null;
    foreach (read_json_file('accounts.json', 'accounts') as $row) {
        if (($row['email'] ?? '') === $s['email']) {
            $account = $row;
            break;
        }
    }
    if ($account === null || empty($account['active']) || ($account['sub'] ?? '') !== $s['sub']) {
        return null;
    }
    $admin = !empty($s['admin']);
    return [
        'email' => $s['email'],
        'role' => $admin ? 'admin' : 'mentor',
        'mentorId' => $admin ? null : ($account['mentor_id'] ?? null),
        'csrf' => $s['csrf'],
    ];
}

/** 書き込みAPIの入口：同一オリジン・ログイン・CSRF を確認してユーザーを返す。 */
function require_writer(): array
{
    require_same_origin();
    $user = current_user();
    if ($user === null) {
        fail('ログインが必要です。', 401);
    }
    require_csrf(['csrf' => $user['csrf']]);
    return $user;
}

function require_admin(array $user): void
{
    if ($user['role'] !== 'admin') {
        fail('この操作には運営管理者の権限が必要です。', 403);
    }
}
