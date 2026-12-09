<?php
// メンタープロフィール・アカウントの読み書きと、入力チェック。
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

const PUBLIC_FIELDS = ['id', 'name', 'type', 'grade', 'university', 'catch', 'theme', 'bio', 'style', 'features', 'topics', 'recommend'];

function load_mentors(): array
{
    return read_json_file('mentors.json', 'mentors');
}

function load_accounts(): array
{
    return read_json_file('accounts.json', 'accounts');
}

function find_index(array $rows, string $key, string $value): ?int
{
    foreach ($rows as $i => $row) {
        if (($row[$key] ?? null) === $value) {
            return $i;
        }
    }
    return null;
}

function is_admin_email(string $email): bool
{
    return substr($email, -strlen('@' . ADMIN_DOMAIN)) === '@' . ADMIN_DOMAIN;
}

/** assets/mentors/ にある写真ファイルの一覧（管理画面では「選ぶ」だけで、アップロードはしない）。 */
function photo_choices(): array
{
    $dir = dirname(__DIR__, 2) . '/assets/mentors';
    $files = is_dir($dir) ? (scandir($dir) ?: []) : [];
    $choices = [];
    foreach ($files as $file) {
        $path = 'assets/mentors/' . $file;
        if (preg_match(PHOTO_PATTERN, $path)) {
            $choices[] = $path;
        }
    }
    sort($choices, SORT_NATURAL);
    return $choices;
}

function clean_photo($value, string $current): string
{
    if ($value === null || $value === '' || $value === $current) {
        return $current;
    }
    if (!is_string($value) || !preg_match(PHOTO_PATTERN, $value) || !in_array($value, photo_choices(), true)) {
        fail('写真は、用意されているファイルから選んでください。');
    }
    return $value;
}

/** プロフィール本文の入力チェック。画面で編集できる項目だけを返す。 */
function profile_values(array $body): array
{
    $limits = ['name' => 40, 'catch' => 60, 'theme' => 120, 'bio' => 5000, 'style' => 2000, 'university' => 40];
    $value = [];
    foreach ($limits as $key => $limit) {
        $value[$key] = clean_text($body[$key] ?? '', $limit, $key === 'name');
    }
    $value['type'] = clean_text($body['type'] ?? '', 4); // 空 = 診断タイプ未設定（キャラクターは出さない）
    $value['grade'] = clean_text($body['grade'] ?? '', 2);
    if (($value['type'] !== '' && !preg_match(TYPE_PATTERN, $value['type'])) || !in_array($value['grade'], ['', '27', '28', '29'], true)) {
        fail('診断タイプと卒業年度を確認してください。');
    }
    foreach ([['features', 3, 40], ['topics', 12, 60], ['recommend', 8, 200]] as [$key, $count, $limit]) {
        $entries = $body[$key] ?? null;
        if (!is_array($entries) || count($entries) > $count) {
            fail('入力数を確認してください。');
        }
        $value[$key] = array_map(fn($item) => clean_text($item, $limit, true), array_values($entries));
    }
    $career = $body['career'] ?? null;
    if (!is_array($career) || count($career) > 8) {
        fail('業種・職種を確認してください。');
    }
    $value['career'] = [];
    foreach ($career as $item) {
        if (!is_array($item) || !in_array($item['kind'] ?? null, ['industry', 'job', 'status'], true)) {
            fail('業種・職種を確認してください。');
        }
        $value['career'][] = ['kind' => $item['kind'], 'label' => clean_text($item['label'] ?? '', 60, true)];
    }
    $plans = $body['plans'] ?? null;
    if (!is_array($plans) || count($plans) > 3) {
        fail('面談プランを確認してください。');
    }
    $value['plans'] = [];
    foreach ($plans as $plan) {
        if (!is_array($plan)) {
            fail('面談プランを確認してください。');
        }
        $place = clean_text($plan['place'] ?? '', 40);
        $value['plans'][] = [
            'title' => clean_text($plan['title'] ?? '', 50, true),
            'text' => clean_text($plan['text'] ?? '', 1500),
            'duration' => clean_text($plan['duration'] ?? '', 20),
            'place' => $place === '' ? 'オンライン' : $place,
            'image' => clean_plan_image($plan['image'] ?? ''),
        ];
    }
    return $value;
}

/** 面談プランの背景画像は、サイト内の assets/ のファイルだけ許可する。 */
function clean_plan_image($value): string
{
    if ($value === '' || $value === null) {
        return '';
    }
    if (!is_string($value) || !preg_match('#^assets/[A-Za-z0-9._/-]{1,120}\.(webp|jpe?g|png|svg)$#i', $value) || strpos($value, '..') !== false) {
        fail('面談プランの画像を確認してください。');
    }
    return $value;
}

function is_public_mentor(array $mentor): bool
{
    // 取り込み済みのプロフィールは掲載中。新しく追加したメンターは、最初に保存したときから掲載する。
    return !empty($mentor['no']) || !empty($mentor['published']);
}

/** 公開サイトに出してよい項目だけ（メールアドレス・内部項目は出さない）。 */
function public_profile(array $mentor): array
{
    $profile = [];
    foreach (PUBLIC_FIELDS as $key) {
        if (array_key_exists($key, $mentor)) {
            $profile[$key] = $mentor[$key];
        }
    }
    $profile['photo'] = (string) ($mentor['photo'] ?? PLACEHOLDER_PHOTO);
    $profile['career'] = array_map(
        fn($c) => ['kind' => $c['kind'] ?? '', 'label' => $c['label'] ?? ''],
        $mentor['career'] ?? []
    );
    $profile['plans'] = array_map(
        fn($p) => [
            'title' => $p['title'] ?? '', 'text' => $p['text'] ?? '', 'duration' => $p['duration'] ?? '',
            'place' => $p['place'] ?? 'オンライン', 'image' => $p['image'] ?? '',
        ],
        $mentor['plans'] ?? []
    );
    $profile['samples'] = array_map(
        fn($s) => [
            'name' => $s['name'] ?? '', 'stars' => $s['stars'] ?? 5, 'date' => $s['date'] ?? '', 'text' => $s['text'] ?? '',
        ],
        $mentor['samples'] ?? []
    );
    $profile['reviews'] = [];
    return $profile;
}

/** 管理画面に返す形。メールアドレスは運営管理者にだけ見せる。 */
function mentor_view(array $mentor, array $user, array $accounts): array
{
    $view = $mentor;
    $view['canEdit'] = $user['role'] === 'admin' || $user['mentorId'] === $mentor['id'];
    $view['ownerEmail'] = '';
    if ($user['role'] === 'admin') {
        foreach ($accounts as $account) {
            if (($account['mentor_id'] ?? null) === $mentor['id']) {
                $view['ownerEmail'] = $account['email'];
                break;
            }
        }
    }
    unset($view['no']);
    return $view;
}

// ---- アップロードされた写真 -------------------------------------------------
// 写真は公開フォルダの外（データ置き場の photos/）に保存し、public/photo.php から配信する。

function uploaded_photo_path(string $id): string
{
    return data_path('photos/' . $id . '.jpg');
}

function uploaded_photo_url(string $id): string
{
    return 'public/photo.php?id=' . $id . '&v=' . time();
}
