<?php
// GET  ログインを許可しているアカウントの一覧（運営管理者のみ）
// POST アカウントの追加・変更（運営管理者のみ）  { email, mentor_id, active }
//   メンターは外部の Gmail などを登録し、紐づけたプロフィールだけ編集できる。
//   運営管理者は @beyond-cafe.com でログインすると自動で登録される（ここでは利用停止の切り替えだけ）。
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';

api_init();
$method = request_method();

if ($method === 'GET') {
    $user = current_user();
    if ($user === null) {
        fail('ログインが必要です。', 401);
    }
    require_admin($user);
    json_out(['accounts' => array_map(
        fn($a) => [
            'email' => $a['email'], 'role' => $a['role'], 'mentor_id' => $a['mentor_id'] ?? null,
            'active' => !empty($a['active']), 'signedIn' => ($a['sub'] ?? '') !== '',
        ],
        load_accounts()
    )]);
}

if ($method === 'POST') {
    $user = require_writer();
    require_admin($user);
    $body = read_json_body();
    $email = clean_email($body['email'] ?? '');
    $active = ($body['active'] ?? true) === true;
    $mentorId = $body['mentor_id'] ?? null;
    if ($mentorId !== null && (!is_string($mentorId) || !preg_match('/^mentor-[a-z0-9]+$/', $mentorId))) {
        fail('紐づけるプロフィールを確認してください。');
    }
    with_lock(function () use ($email, $active, $mentorId, $user): void {
        $accounts = load_accounts();
        $i = find_index($accounts, 'email', $email);
        if (is_admin_email($email)) {
            if ($i === null) {
                fail('運営アカウントは、ログインすると自動で登録されます。', 400);
            }
            if ($email === $user['email'] && !$active) {
                fail('ログイン中の自分のアカウントは停止できません。', 400);
            }
            $accounts[$i]['active'] = $active;
        } else {
            if ($mentorId !== null && find_index(load_mentors(), 'id', $mentorId) === null) {
                fail('紐づけるプロフィールが見つかりません。', 404);
            }
            if ($mentorId !== null) {
                // 編集できるのは1人だけ：前の担当者の紐づけは外す
                foreach ($accounts as $k => $row) {
                    if (($row['mentor_id'] ?? null) === $mentorId && $row['email'] !== $email) {
                        $accounts[$k]['mentor_id'] = null;
                    }
                }
            }
            if ($i === null) {
                $accounts[] = ['email' => $email, 'sub' => '', 'role' => 'mentor', 'mentor_id' => $mentorId, 'active' => $active];
            } else {
                $accounts[$i]['role'] = 'mentor';
                $accounts[$i]['mentor_id'] = $mentorId;
                $accounts[$i]['active'] = $active;
            }
        }
        write_json_file('accounts.json', 'accounts', $accounts);
        audit($user['email'], 'account.update', $email);
    });
    json_out(['ok' => true]);
}

fail('許可されていない操作です。', 405);
