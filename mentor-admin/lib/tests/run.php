<?php
// 自動テスト（コマンドラインだけで動く）。  php mentor-admin/lib/tests/run.php
// 一時フォルダーに本番と同じ構成のデータ置き場を作り、PHPの内蔵サーバーで実際にAPIを呼んで確認します。
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
$root = dirname(__DIR__, 3);
$seed = $argv[1] ?? null; // mentors.json の元（export-mentors-json.js の出力）
if ($seed === null || !is_file($seed)) {
    fwrite(STDERR, "使い方: php run.php <mentors.json>\n");
    exit(2);
}

$data = sys_get_temp_dir() . '/tama-test-' . bin2hex(random_bytes(4));
mkdir($data, 0700);
copy($seed, $data . '/mentors.json');
const CLIENT_ID = 'test-client.apps.googleusercontent.com';
putenv('TAMA_DATA_DIR=' . $data);
putenv('TAMA_GOOGLE_CLIENT_ID=' . CLIENT_ID);

// ---- 署名キーを作って、Google の公開鍵キャッシュに入れる --------------------
$key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
$other = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
$details = openssl_pkey_get_details($key);
$b64 = fn(string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
file_put_contents($data . '/google-certs.json', json_encode(['fetched_at' => time(), 'keys' => [[
    'kid' => 'k1', 'kty' => 'RSA', 'alg' => 'RS256', 'use' => 'sig',
    'n' => $b64($details['rsa']['n']), 'e' => $b64($details['rsa']['e']),
]]]));

function token(array $over = [], $signKey = null, string $alg = 'RS256'): string
{
    global $key, $b64;
    $claims = array_merge([
        'iss' => 'https://accounts.google.com', 'aud' => CLIENT_ID, 'sub' => 'sub-default',
        'email' => 'x@example.com', 'email_verified' => true,
        'iat' => time() - 10, 'exp' => time() + 3000,
    ], $over);
    $head = $b64(json_encode(['alg' => $alg, 'kid' => 'k1', 'typ' => 'JWT']));
    $body = $b64(json_encode($claims));
    openssl_sign("$head.$body", $sig, $signKey ?? $key, OPENSSL_ALGO_SHA256);
    return "$head.$body." . $b64($sig);
}

// ---- 内蔵サーバー ---------------------------------------------------------------
$port = random_int(20000, 40000);
$proc = proc_open(
    sprintf('php -S 127.0.0.1:%d -t %s %s', $port, escapeshellarg($root), escapeshellarg(__DIR__ . '/router.php')),
    [0 => ['pipe', 'r'], 1 => ['file', $data . '/server.log', 'a'], 2 => ['file', $data . '/server.log', 'a']],
    $pipes,
    null,
    ['TAMA_DATA_DIR' => $data, 'TAMA_GOOGLE_CLIENT_ID' => CLIENT_ID, 'PATH' => getenv('PATH')]
);
register_shutdown_function(function () use ($proc, $data) {
    proc_terminate($proc);
    exec('rm -rf ' . escapeshellarg($data));
});
for ($i = 0; $i < 50; $i++) {
    if (@fsockopen('127.0.0.1', $port)) {
        break;
    }
    usleep(100000);
}

class Client
{
    public string $jar;
    public ?string $csrf = null;
    public function __construct(public int $port)
    {
        $this->jar = tempnam(sys_get_temp_dir(), 'jar');
    }
    public function call(string $method, string $path, $body = null, array $headers = [], bool $json = true): array
    {
        $curl = curl_init("http://127.0.0.1:{$this->port}$path");
        $h = $headers;
        if ($this->csrf !== null && !array_key_exists('X-CSRF-Token', $h)) {
            $h['X-CSRF-Token'] = $this->csrf;
        }
        $lines = [];
        foreach ($h as $k => $v) {
            if ($v !== null) {
                $lines[] = "$k: $v";
            }
        }
        if ($body !== null) {
            $lines[] = $json ? 'Content-Type: application/json' : 'Content-Type: application/x-www-form-urlencoded';
            curl_setopt($curl, CURLOPT_POSTFIELDS, $json ? json_encode($body) : http_build_query($body));
        }
        curl_setopt_array($curl, [
            CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $lines,
            CURLOPT_COOKIEJAR => $this->jar, CURLOPT_COOKIEFILE => $this->jar, CURLOPT_HEADER => true,
        ]);
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $hs = curl_getinfo($curl, CURLINFO_HEADER_SIZE);
        $head = substr($raw, 0, $hs);
        return ['status' => $status, 'json' => json_decode(substr($raw, $hs), true), 'raw' => substr($raw, $hs), 'head' => $head];
    }
    public function login(string $tok): array
    {
        $this->csrf = null;
        $r = $this->call('POST', '/mentor-admin/api/login.php', ['credential' => $tok]);
        if ($r['status'] === 200) {
            $this->csrf = $r['json']['user']['csrf'];
        }
        return $r;
    }
}

$pass = 0;
$failed = 0;
function check(string $name, bool $ok, string $detail = ''): void
{
    global $pass, $failed;
    if ($ok) {
        $pass++;
        echo "  ok   $name\n";
    } else {
        $failed++;
        echo "  FAIL $name  $detail\n";
    }
}
function profile_body(array $m, array $over = []): array
{
    $b = array_intersect_key($m, array_flip(['name', 'type', 'grade', 'catch', 'theme', 'bio', 'style', 'university', 'features', 'topics', 'recommend', 'career', 'plans', 'photo']));
    return array_merge($b, ['version' => $m['version']], $over);
}

$admin = new Client($port);
$mentorA = new Client($port);
$anon = new Client($port);
$adminTok = fn(array $o = []) => token(array_merge(['email' => 'staff@beyond-cafe.com', 'hd' => 'beyond-cafe.com', 'sub' => 'sub-staff'], $o));

echo "[ログイン]\n";
$r = $anon->call('GET', '/mentor-admin/api/me.php');
check('未ログインの me は user=null', $r['status'] === 200 && $r['json']['user'] === null && $r['json']['config']['googleReady'] === true);
check('未ログインで mentors は 401', $anon->call('GET', '/mentor-admin/api/mentors.php')['status'] === 401);
$r = $admin->login($adminTok());
check('@beyond-cafe.com でログインできる（管理者）', $r['status'] === 200 && $r['json']['user']['role'] === 'admin', $r['raw']);
check('Cookie が HttpOnly・SameSite=Lax・path=/mentor-admin/', stripos($r['head'], 'HttpOnly') !== false && stripos($r['head'], 'SameSite=Lax') !== false && stripos($r['head'], 'path=/mentor-admin/') !== false, $r['head']);
check('登録のない Gmail はログインできない', (new Client($port))->login(token(['email' => 'nobody@gmail.com', 'sub' => 's9']))['status'] === 403);
check('hd が無い（Workspace ではない）@beyond-cafe.com 風アカウントは管理者になれない', (new Client($port))->login(token(['email' => 'fake@beyond-cafe.com', 'sub' => 's8']))['status'] === 403);
check('メールが似ているだけのドメインは管理者になれない', (new Client($port))->login(token(['email' => 'a@evil-beyond-cafe.com', 'hd' => 'beyond-cafe.com', 'sub' => 's7']))['status'] === 403);

echo "[トークン検証]\n";
foreach ([
    '署名が違う鍵' => token([], $other),
    'aud が違う' => token(['aud' => 'someone-else']),
    '期限切れ' => token(['exp' => time() - 3600]),
    'iss が違う' => token(['iss' => 'https://evil.example']),
    'email_verified=false' => token(['email_verified' => false]),
    'alg=none' => (function () use ($b64) { $h = $b64(json_encode(['alg' => 'none', 'kid' => 'k1'])); $p = $b64(json_encode(['iss' => 'https://accounts.google.com', 'aud' => CLIENT_ID, 'sub' => 'a', 'email' => 'staff@beyond-cafe.com', 'hd' => 'beyond-cafe.com', 'email_verified' => true, 'iat' => time(), 'exp' => time() + 99])); return "$h.$p."; })(),
    '壊れた文字列' => 'abc.def',
] as $label => $tok) {
    $r = (new Client($port))->login($tok);
    check("拒否: $label", $r['status'] === 401, (string) $r['status']);
}
$r = $admin->call('POST', '/mentor-admin/api/login.php', ['credential' => 'x'], ['Origin' => 'https://evil.example']);
check('別サイトからの Origin は拒否', $r['status'] === 403);

echo "[管理者の操作]\n";
$list = $admin->call('GET', '/mentor-admin/api/mentors.php')['json'];
$mentors = $list['mentors'];
check('全メンターが見える', count($mentors) >= 10 && $mentors[0]['canEdit'] === true);
check('photoChoices が返る', count($list['photoChoices']) > 3);
$m1 = $mentors[0];
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['catch' => 'テスト更新です']));
check('管理者は全員のプロフィールを更新できる', $r['status'] === 200 && $r['json']['version'] === $m1['version'] + 1, $r['raw']);
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['catch' => '古い版']));
check('古い version は 409', $r['status'] === 409);
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['catch' => 'x']), ['X-CSRF-Token' => null]);
check('CSRF トークンなしの書き込みは拒否', $r['status'] === 403, (string) $r['status']);
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['catch' => 'x']), ['X-CSRF-Token' => 'wrong']);
check('CSRF トークンが違う書き込みは拒否', $r['status'] === 403);
$m1 = $admin->call('GET', '/mentor-admin/api/mentors.php')['json']['mentors'][0];
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['photo' => '../../etc/passwd']));
check('写真のパスは用意されたファイルだけ', $r['status'] === 400);
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['type' => 'ZZZZ']));
check('診断タイプの形式チェック', $r['status'] === 400);
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['bio' => str_repeat('あ', 5001)]));
check('文字数上限チェック', $r['status'] === 400);
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1), [], false);
check('JSON 以外の送信は拒否', $r['status'] === 415);
$m1 = $admin->call('GET', '/mentor-admin/api/mentors.php')['json']['mentors'][0];
$r = $admin->call('PUT', '/mentor-admin/api/mentors.php?id=' . $m1['id'], profile_body($m1, ['bio' => "<script>alert(1)</script>\n2段落目"]));
check('HTMLはそのまま文字として保存（出力側はJSON）', $r['status'] === 200);

echo "[メンター追加・本人限定]\n";
$r = $admin->call('POST', '/mentor-admin/api/mentors.php', ['name' => '新人テスト', 'ownerEmail' => 'newbie@gmail.com']);
check('メンターを追加できる', $r['status'] === 201 && str_starts_with($r['json']['id'], 'mentor-'), $r['raw']);
$newId = $r['json']['id'];
$pub = $anon->call('GET', '/public/mentors')['json']['mentors'];
check('追加しただけでは公開されない', !in_array($newId, array_column($pub, 'id'), true));
$r = $admin->call('POST', '/mentor-admin/api/mentors.php', ['name' => '重複', 'ownerEmail' => 'newbie@gmail.com']);
check('同じメールの二重紐づけは 409', $r['status'] === 409);
$r = $mentorA->login(token(['email' => 'newbie@gmail.com', 'sub' => 'sub-newbie']));
check('登録した外部メールでログインできる（メンター）', $r['status'] === 200 && $r['json']['user']['role'] === 'mentor' && $r['json']['user']['mentorId'] === $newId, $r['raw']);
$mm = $mentorA->call('GET', '/mentor-admin/api/mentors.php')['json']['mentors'];
$mine = array_values(array_filter($mm, fn($m) => $m['id'] === $newId))[0];
$others = array_values(array_filter($mm, fn($m) => $m['id'] !== $newId));
check('メンターは自分だけ canEdit', $mine['canEdit'] === true && count(array_filter($others, fn($m) => $m['canEdit'])) === 0);
check('メンターにはメールアドレスが見えない', ($mine['ownerEmail'] ?? '') === '');
$r = $mentorA->call('PUT', '/mentor-admin/api/mentors.php?id=' . $others[0]['id'], profile_body($others[0], ['catch' => '乗っ取り']));
check('他人のプロフィールの更新は API でも拒否', $r['status'] === 403);
check('アカウント一覧は管理者だけ', $mentorA->call('GET', '/mentor-admin/api/accounts.php')['status'] === 403);
check('アカウント変更は管理者だけ', $mentorA->call('POST', '/mentor-admin/api/accounts.php', ['email' => 'a@b.co', 'mentor_id' => $newId, 'active' => true])['status'] === 403);
check('メンター追加は管理者だけ', $mentorA->call('POST', '/mentor-admin/api/mentors.php', ['name' => 'x', 'ownerEmail' => 'x@y.co'])['status'] === 403);
$r = $mentorA->call('PUT', '/mentor-admin/api/mentors.php?id=' . $newId, profile_body($mine, ['name' => '新人テスト', 'catch' => '本人が更新', 'type' => 'ASTG', 'grade' => '28', 'features' => ['傾聴']]));
check('本人は自分のプロフィールを更新できる', $r['status'] === 200, $r['raw']);
$pub = $anon->call('GET', '/public/mentors');
$ids = array_column($pub['json']['mentors'], 'id');
check('最初の保存で公開サイトに載る', in_array($newId, $ids, true));
check('公開APIにメールアドレスが含まれない', stripos($pub['raw'], 'newbie@gmail.com') === false && stripos($pub['raw'], 'staff@beyond-cafe.com') === false && stripos($pub['raw'], '"sub"') === false);
check('公開APIは Cache-Control: public', stripos($pub['head'], 'Cache-Control: public, max-age=60') !== false);
check('公開APIは LP が検証する形（features が配列）', !array_filter($pub['json']['mentors'], fn($m) => !is_string($m['id']) || !is_string($m['name']) || !is_array($m['features'])));
$changed = array_values(array_filter($pub['json']['mentors'], fn($m) => $m['id'] === $m1['id']))[0];
check('管理画面の保存内容が /public/mentors に反映', $changed['catch'] === 'テスト更新です');
check('POST は公開APIで受け付けない', $anon->call('POST', '/public/mentors', [])['status'] === 405);

echo "[sub・停止・紐づけ変更]\n";
$r = (new Client($port))->login(token(['email' => 'newbie@gmail.com', 'sub' => 'sub-ATTACKER']));
check('2回目以降は sub が違うと拒否', $r['status'] === 403);
$r = $admin->call('POST', '/mentor-admin/api/accounts.php', ['email' => 'newbie@gmail.com', 'mentor_id' => $newId, 'active' => false]);
check('管理者がアカウントを利用停止にできる', $r['status'] === 200);
check('停止すると、ログイン中のセッションもすぐ使えない', $mentorA->call('GET', '/mentor-admin/api/mentors.php')['status'] === 401);
check('停止中は再ログインできない', (new Client($port))->login(token(['email' => 'newbie@gmail.com', 'sub' => 'sub-newbie']))['status'] === 403);
$r = $admin->call('POST', '/mentor-admin/api/accounts.php', ['email' => 'staff@beyond-cafe.com', 'mentor_id' => null, 'active' => false]);
check('自分自身は停止できない', $r['status'] === 400);
$admin->call('POST', '/mentor-admin/api/accounts.php', ['email' => 'newbie@gmail.com', 'mentor_id' => $newId, 'active' => true]);
$r = $admin->call('POST', '/mentor-admin/api/accounts.php', ['email' => 'second@gmail.com', 'mentor_id' => $newId, 'active' => true]);
$accs = $admin->call('GET', '/mentor-admin/api/accounts.php')['json']['accounts'];
$byEmail = array_column($accs, null, 'email');
check('紐づけを別の人に変えると、前の人の紐づけは外れる', $r['status'] === 200 && $byEmail['second@gmail.com']['mentor_id'] === $newId && $byEmail['newbie@gmail.com']['mentor_id'] === null);
check('アカウント一覧に管理者が自動登録されている', isset($byEmail['staff@beyond-cafe.com']) && $byEmail['staff@beyond-cafe.com']['role'] === 'admin');
check('一覧に sub が出ない', !array_key_exists('sub', $accs[0]));

echo "[ログアウト]\n";
check('CSRF なしのログアウトは拒否', $admin->call('POST', '/mentor-admin/api/logout.php', [], ['X-CSRF-Token' => null])['status'] === 403);
check('ログアウトできる', $admin->call('POST', '/mentor-admin/api/logout.php', [])['status'] === 200);
$admin->csrf = null;
check('ログアウト後は 401', $admin->call('GET', '/mentor-admin/api/mentors.php')['status'] === 401);

echo "[データ・ファイル]\n";
check('データファイルの権限は 0600', substr(sprintf('%o', fileperms($data . '/mentors.json')), -4) === '0600');
$log = (string) file_get_contents($data . '/audit.log');
check('操作履歴（audit.log）に記録される', strpos($log, 'profile.update') !== false && strpos($log, 'account.update') !== false && strpos($log, 'login.denied') !== false);
check('lib/.htaccess が直接アクセスを禁止', strpos((string) file_get_contents($root . '/mentor-admin/lib/.htaccess'), 'Require all denied') !== false);
check('mentor-admin/ にリポジトリの .htaccess / .htpasswd が無い', !file_exists($root . '/mentor-admin/.htaccess') && !file_exists($root . '/mentor-admin/.htpasswd'));
check('データファイルがリポジトリ内に無い', !file_exists($root . '/mentors.json') && !file_exists($root . '/accounts.json') && !file_exists($root . '/audit.log'));
$tracked = (string) shell_exec('cd ' . escapeshellarg($root) . ' && git ls-files | grep -E "(^|/)(mentors|accounts)\\.json$|audit\\.log$"');
check('git に追跡されるデータファイルが無い', trim($tracked) === '');

echo "[一括取り込み]\n";
$sheet = json_decode(is_file((string) getenv('IMPORT_JSON')) ? (string) file_get_contents((string) getenv('IMPORT_JSON')) : '', true) ?: ['mentors' => [['id' => 'mentor-s01', 'name' => 'テスト取込', 'type' => '', 'grade' => '27', 'university' => '', 'catch' => '', 'theme' => '', 'bio' => '', 'style' => '', 'features' => [], 'topics' => [], 'recommend' => [], 'career' => [], 'plans' => []]]];
$before = count($anon->call('GET', '/public/mentors')['json']['mentors']);
$admin->login($adminTok());
$r = $mentorA->call('POST', '/mentor-admin/api/import.php', $sheet);
check('メンター本人は取り込めない（403）', $r['status'] === 403, $r['raw']);
$r = $anon->call('POST', '/mentor-admin/api/import.php', $sheet);
check('未ログインは取り込めない', in_array($r['status'], [401, 403], true));
$r = $admin->call('POST', '/mentor-admin/api/import.php', $sheet);
check('運営は取り込める', $r['status'] === 200 && $r['json']['created'] === count($sheet['mentors']), $r['raw']);
$after = $anon->call('GET', '/public/mentors')['json']['mentors'];
check('取り込んだ人が公開APIに出る（既存は残る）', count($after) === $before + count($sheet['mentors']));
check('公開APIにメールアドレスが出ない', strpos(json_encode($after), '@') === false);
$r = $admin->call('POST', '/mentor-admin/api/import.php', $sheet);
check('もう一度取り込むと上書き（増えない）', $r['status'] === 200 && $r['json']['created'] === 0 && $r['json']['updated'] === count($sheet['mentors']), $r['raw']);
$withPhoto = $sheet; $withPhoto['mentors'][0]['photo'] = 'assets/mentors/mentor-01.webp';
$r = $admin->call('POST', '/mentor-admin/api/import.php', $withPhoto);
check('取り込みで写真も指定できる', $r['status'] === 200, $r['raw']);
check('指定した写真が公開APIに出る', in_array('assets/mentors/mentor-01.webp', array_column($anon->call('GET', '/public/mentors')['json']['mentors'], 'photo'), true));
$withPhoto['mentors'][0]['photo'] = 'assets/mentors/not-exist.jpg';
$r = $admin->call('POST', '/mentor-admin/api/import.php', $withPhoto);
check('存在しない写真は取り込めない', $r['status'] === 400);
$bad = $sheet; $bad['mentors'][0]['type'] = 'ZZZZ';
$r = $admin->call('POST', '/mentor-admin/api/import.php', $bad);
check('不正な診断タイプは取り込めない', $r['status'] === 400);

echo "[写真アップロード]\n";
$gd = imagecreatetruecolor(300, 400);
ob_start(); imagejpeg($gd, null, 80); $jpeg = 'data:image/jpeg;base64,' . base64_encode((string) ob_get_clean());
$pm = $admin->call('GET', '/mentor-admin/api/mentors.php')['json']['mentors'][0]['id'];
$r = $admin->call('POST', '/mentor-admin/api/photo.php', ['mentor_id' => $pm, 'image' => $jpeg]);
check('運営は写真をアップロードできる', $r['status'] === 200 && str_starts_with($r['json']['photo'], 'public/photo.php?id=' . $pm), $r['raw']);
$r2 = $anon->call('GET', '/public/photo.php?id=' . $pm);
check('公開URLで写真が返る（JPEG）', $r2['status'] === 200 && str_contains($r2['head'], 'image/jpeg') && strlen($r2['raw']) > 100);
check('公開APIの photo が更新される', in_array(true, array_map(fn($x) => $x['id'] === $pm && str_starts_with($x['photo'], 'public/photo.php'), $anon->call('GET', '/public/mentors')['json']['mentors']), true));
$r = $admin->call('POST', '/mentor-admin/api/photo.php', ['mentor_id' => $pm, 'image' => 'data:image/png;base64,AAAA']);
check('JPEG以外は拒否', $r['status'] === 400);
$r = $admin->call('POST', '/mentor-admin/api/photo.php', ['mentor_id' => $pm, 'image' => 'data:image/jpeg;base64,' . base64_encode('<?php echo 1;')]);
check('画像でないデータは拒否', $r['status'] === 400);
$r = $anon->call('GET', '/public/photo.php?id=../mentors');
check('パス指定は404', $r['status'] === 404);
$mentorA->login(token(['email' => 'newbie@gmail.com', 'sub' => 'sub-newbie']));
$r = $mentorA->call('POST', '/mentor-admin/api/photo.php', ['mentor_id' => $pm, 'image' => $jpeg]);
check('他人のプロフィールの写真は変えられない', $r['status'] === 403, $r['raw']);
$r = $anon->call('POST', '/mentor-admin/api/photo.php', ['mentor_id' => $pm, 'image' => $jpeg]);
check('未ログインはアップロードできない', in_array($r['status'], [401, 403], true));

echo "[メンター削除]\n";
$admin->login($adminTok());
$r = $admin->call('POST', '/mentor-admin/api/mentors.php', ['name' => '削除テスト', 'ownerEmail' => 'delme@gmail.com']);
$delId = $r['json']['id'];
$r = $mentorA->call('DELETE', '/mentor-admin/api/mentors.php?id=' . $delId);
check('メンター本人は削除できない', in_array($r['status'], [401, 403], true), $r['raw']);
$r = $admin->call('DELETE', '/mentor-admin/api/mentors.php?id=' . $delId);
check('運営は削除できる', $r['status'] === 200 && $r['json']['deleted'] === $delId, $r['raw']);
check('一覧から消える', !in_array($delId, array_column($admin->call('GET', '/mentor-admin/api/mentors.php')['json']['mentors'], 'id'), true));
$acc = array_values(array_filter($admin->call('GET', '/mentor-admin/api/accounts.php')['json']['accounts'], fn($a) => $a['email'] === 'delme@gmail.com'));
check('紐づけだけ外れ、アカウントは残る', count($acc) === 1 && empty($acc[0]['mentor_id']));
$r = $admin->call('DELETE', '/mentor-admin/api/mentors.php?id=' . $delId);
check('存在しないIDは404', $r['status'] === 404);

echo "[データ置き場が無いとき]\n";
$gone = $data . '-gone';
rename($data, $gone);
$r = $anon->call('GET', '/public/mentors');
check('公開APIは 503（LPは同梱データで表示）', $r['status'] === 503);
$r = $anon->call('GET', '/mentor-admin/api/me.php');
check('管理画面APIは 503 で止まる', $r['status'] === 503 && !is_dir($data), $r['raw']);
check('公開フォルダ内にデータを作らない', !file_exists($root . '/tamakatsu-data') && !file_exists($root . '/mentor-admin/tamakatsu-data'));
rename($gone, $data);

echo "\n結果: $pass 件OK / $failed 件NG\n";
exit($failed === 0 ? 0 : 1);
