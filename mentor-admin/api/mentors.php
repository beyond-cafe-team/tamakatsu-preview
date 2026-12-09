<?php
// GET  プロフィール一覧（ログイン中の全員が閲覧可）
// POST メンターを追加（運営管理者のみ）  { name, ownerEmail }
// DELETE メンターを削除（運営管理者のみ） ?id=mentor-xx
// PUT  プロフィールを更新（運営管理者は全員分／メンター本人は自分の分だけ）  ?id=mentor-xx  { ...項目, version }
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';

api_init();
$method = request_method();

if ($method === 'GET') {
    $user = current_user();
    if ($user === null) {
        fail('ログインが必要です。', 401);
    }
    $accounts = $user['role'] === 'admin' ? load_accounts() : [];
    json_out([
        'mentors' => array_map(fn($m) => mentor_view($m, $user, $accounts), load_mentors()),
        'photoChoices' => photo_choices(),
    ]);
}

if ($method === 'POST') {
    $user = require_writer();
    require_admin($user);
    $body = read_json_body();
    $name = clean_text($body['name'] ?? '', 40, true);
    $email = clean_email($body['ownerEmail'] ?? '');
    if (is_admin_email($email)) {
        fail('運営アカウントは、メンターに紐づけなくてもすべてのプロフィールを編集できます。', 400);
    }
    $id = with_lock(function () use ($name, $email, $user): string {
        $mentors = load_mentors();
        $accounts = load_accounts();
        $i = find_index($accounts, 'email', $email);
        if ($i !== null && !empty($accounts[$i]['mentor_id'])) {
            fail('このメールアドレスは別のプロフィールに使われています。', 409);
        }
        $id = 'mentor-' . bin2hex(random_bytes(6));
        $mentors[] = [
            'id' => $id, 'name' => $name, 'photo' => PLACEHOLDER_PHOTO, 'type' => 'ACTG', 'grade' => '',
            'university' => '', 'catch' => '', 'theme' => '', 'bio' => '', 'style' => '',
            'features' => [], 'topics' => [], 'recommend' => [], 'career' => [], 'plans' => [], 'samples' => [],
            'published' => false, 'version' => 1, 'updated_at' => date('c'),
        ];
        if ($i === null) {
            $accounts[] = ['email' => $email, 'sub' => '', 'role' => 'mentor', 'mentor_id' => $id, 'active' => true];
        } else {
            $accounts[$i]['mentor_id'] = $id;
            $accounts[$i]['role'] = 'mentor';
            $accounts[$i]['active'] = true;
        }
        write_json_file('mentors.json', 'mentors', $mentors);
        write_json_file('accounts.json', 'accounts', $accounts);
        audit($user['email'], 'mentor.create', $id);
        return $id;
    });
    json_out(['id' => $id], 201);
}

if ($method === 'DELETE') {
    $user = require_writer();
    require_admin($user);
    $id = $_GET['id'] ?? '';
    if (!is_string($id) || !preg_match('/^mentor-[a-z0-9]+$/', $id)) {
        fail('対象のプロフィールが見つかりません。', 404);
    }
    $name = with_lock(function () use ($id, $user): string {
        $mentors = load_mentors();
        $i = find_index($mentors, 'id', $id);
        if ($i === null) {
            fail('対象のプロフィールが見つかりません。', 404);
        }
        $name = (string) ($mentors[$i]['name'] ?? '');
        array_splice($mentors, $i, 1);
        // このメンターに紐づいていたアカウントは、紐づけだけ外す（ログイン許可は残る。閲覧のみになる）
        $accounts = load_accounts();
        foreach ($accounts as $k => $account) {
            if (($account['mentor_id'] ?? null) === $id) {
                $accounts[$k]['mentor_id'] = null;
            }
        }
        write_json_file('mentors.json', 'mentors', $mentors);
        write_json_file('accounts.json', 'accounts', $accounts);
        if (is_file(uploaded_photo_path($id))) {
            unlink(uploaded_photo_path($id));
        }
        audit($user['email'], 'mentor.delete', $id);
        return $name;
    });
    json_out(['deleted' => $id, 'name' => $name]);
}

if ($method === 'PUT') {
    $user = require_writer();
    $id = $_GET['id'] ?? '';
    if (!is_string($id) || !preg_match('/^mentor-[a-z0-9]+$/', $id)) {
        fail('対象のプロフィールが見つかりません。', 404);
    }
    if ($user['role'] !== 'admin' && $user['mentorId'] !== $id) {
        fail('このプロフィールを編集する権限がありません。', 403);
    }
    $body = read_json_body();
    $result = with_lock(function () use ($id, $body, $user): array {
        $mentors = load_mentors();
        $i = find_index($mentors, 'id', $id);
        if ($i === null) {
            fail('対象のプロフィールが見つかりません。', 404);
        }
        if (($body['version'] ?? null) !== $mentors[$i]['version']) {
            fail('ほかの画面で更新されています。再読み込みしてください。', 409);
        }
        $values = profile_values($body);
        $values['photo'] = clean_photo($body['photo'] ?? null, (string) ($mentors[$i]['photo'] ?? PLACEHOLDER_PHOTO));
        $mentors[$i] = array_merge($mentors[$i], $values, [
            'published' => true,
            'version' => $mentors[$i]['version'] + 1,
            'updated_at' => date('c'),
        ]);
        write_json_file('mentors.json', 'mentors', $mentors);
        audit($user['email'], 'profile.update', $id);
        return ['version' => $mentors[$i]['version']];
    });
    json_out($result);
}

fail('許可されていない操作です。', 405);
