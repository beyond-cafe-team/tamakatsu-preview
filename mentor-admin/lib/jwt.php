<?php
// Google の ID トークン（JWT / RS256）を、PHP標準機能（openssl, curl, json）だけで検証する。
declare(strict_types=1);

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

function b64url_decode(string $value): string
{
    $decoded = base64_decode(strtr($value, '-_', '+/') . str_repeat('=', (4 - strlen($value) % 4) % 4), true);
    if ($decoded === false) {
        throw new InvalidArgumentException('base64 が不正です。');
    }
    return $decoded;
}

function der_length(int $length): string
{
    if ($length < 0x80) {
        return chr($length);
    }
    $bytes = ltrim(pack('N', $length), "\0");
    return chr(0x80 | strlen($bytes)) . $bytes;
}

function der_integer(string $bytes): string
{
    $bytes = ltrim($bytes, "\0");
    if ($bytes === '' || (ord($bytes[0]) & 0x80)) {
        $bytes = "\0" . $bytes;
    }
    return "\x02" . der_length(strlen($bytes)) . $bytes;
}

/** JWK（n, e）から、openssl が読める公開鍵（PEM）を作る。 */
function jwk_to_pem(array $jwk): string
{
    $modulus = der_integer(b64url_decode((string) ($jwk['n'] ?? '')));
    $exponent = der_integer(b64url_decode((string) ($jwk['e'] ?? '')));
    $rsaKey = "\x30" . der_length(strlen($modulus . $exponent)) . $modulus . $exponent;
    $bitString = "\x03" . der_length(strlen($rsaKey) + 1) . "\0" . $rsaKey;
    $algorithm = "\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00";
    $spki = "\x30" . der_length(strlen($algorithm . $bitString)) . $algorithm . $bitString;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function fetch_google_certs(): array
{
    $curl = curl_init(GOOGLE_CERTS_URL);
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    $body = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $data = is_string($body) ? json_decode($body, true) : null;
    if ($status !== 200 || !is_array($data) || !isset($data['keys']) || !is_array($data['keys'])) {
        throw new RuntimeException('Google の公開鍵を取得できません。');
    }
    return $data['keys'];
}

/**
 * Google の公開鍵（JWK）を返す。データ置き場にキャッシュする（6時間。鍵が見つからないときは1分以上たっていれば取り直す）。
 */
function google_jwks(?string $needKid = null): array
{
    $cache = data_path('google-certs.json');
    $cached = null;
    if (is_file($cache)) {
        $data = json_decode((string) file_get_contents($cache), true);
        if (is_array($data) && isset($data['keys'], $data['fetched_at'])) {
            $cached = $data;
        }
    }
    if ($cached !== null) {
        $age = time() - (int) $cached['fetched_at'];
        $found = $needKid === null || in_array($needKid, array_column($cached['keys'], 'kid'), true);
        if ($age < 6 * 3600 && ($found || $age < 60)) {
            return $cached['keys'];
        }
    }
    $keys = fetch_google_certs();
    @file_put_contents($cache, json_encode(['fetched_at' => time(), 'keys' => $keys]), LOCK_EX);
    return $keys;
}

/**
 * ID トークンを検証して、中身（claims）を返す。問題があれば InvalidArgumentException。
 * $jwks は Google の公開鍵のリスト。$now は現在時刻（テスト用に差し替え可）。
 */
function verify_google_id_token(string $token, array $jwks, string $clientId, ?int $now = null): array
{
    $now ??= time();
    if ($clientId === '') {
        throw new InvalidArgumentException('Google のクライアントIDが未設定です。');
    }
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        throw new InvalidArgumentException('トークンの形式が不正です。');
    }
    $header = json_decode(b64url_decode($parts[0]), true);
    $claims = json_decode(b64url_decode($parts[1]), true);
    $signature = b64url_decode($parts[2]);
    if (!is_array($header) || !is_array($claims)) {
        throw new InvalidArgumentException('トークンの中身が不正です。');
    }
    if (($header['alg'] ?? '') !== 'RS256' || !isset($header['kid'])) {
        throw new InvalidArgumentException('署名方式が不正です。');
    }
    $jwk = null;
    foreach ($jwks as $candidate) {
        if (($candidate['kid'] ?? null) === $header['kid'] && ($candidate['kty'] ?? '') === 'RSA') {
            $jwk = $candidate;
            break;
        }
    }
    if ($jwk === null) {
        throw new InvalidArgumentException('署名の鍵が見つかりません。');
    }
    $key = openssl_pkey_get_public(jwk_to_pem($jwk));
    if ($key === false || openssl_verify($parts[0] . '.' . $parts[1], $signature, $key, OPENSSL_ALGO_SHA256) !== 1) {
        throw new InvalidArgumentException('署名を確認できません。');
    }
    if (!in_array($claims['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)) {
        throw new InvalidArgumentException('発行元が不正です。');
    }
    $aud = $claims['aud'] ?? '';
    if (!is_string($aud) || !hash_equals($clientId, $aud)) {
        throw new InvalidArgumentException('対象のクライアントが一致しません。');
    }
    $exp = $claims['exp'] ?? null;
    $iat = $claims['iat'] ?? null;
    if (!is_numeric($exp) || (int) $exp <= $now - 60) {
        throw new InvalidArgumentException('トークンの有効期限が切れています。');
    }
    if (!is_numeric($iat) || (int) $iat > $now + 300) {
        throw new InvalidArgumentException('トークンの発行時刻が不正です。');
    }
    if (($claims['email_verified'] ?? null) !== true) {
        throw new InvalidArgumentException('メールアドレスが確認されていません。');
    }
    if (!is_string($claims['email'] ?? null) || !is_string($claims['sub'] ?? null) || $claims['sub'] === '') {
        throw new InvalidArgumentException('必要な情報が含まれていません。');
    }
    return $claims;
}

/** 運営管理者か：Workspace のドメイン（hd）とメールの両方が beyond-cafe.com。 */
function is_admin_identity(array $claims): bool
{
    $email = mb_strtolower((string) $claims['email']);
    return ($claims['hd'] ?? '') === ADMIN_DOMAIN
        && substr($email, -strlen('@' . ADMIN_DOMAIN)) === '@' . ADMIN_DOMAIN;
}
