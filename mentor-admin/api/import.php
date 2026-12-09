<?php
// POST メンターのプロフィールをまとめて取り込む（運営管理者のみ）  { mentors: [ { id, name, ...プロフィール項目 }, ... ] }
//  ・同じ id が既にあれば上書き（photo を指定したときだけ写真も更新。assets/mentors/ にあるファイルのみ）、なければ追加します。ほかのメンターは変えません。
//  ・取り込んだ人は、そのまま公開サイトに掲載されます。メールアドレスなどの個人情報は受け取りません。
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';

api_init();
if (request_method() !== 'POST') {
    fail('許可されていない操作です。', 405);
}
$user = require_writer();
require_admin($user);
$body = read_json_body();
$items = $body['mentors'] ?? null;
if (!is_array($items) || count($items) < 1 || count($items) > 100) {
    fail('取り込むメンターの数を確認してください（1〜100名）。');
}

$prepared = [];
$photos = [];
foreach ($items as $item) {
    if (!is_array($item)) {
        fail('取り込みファイルの形式を確認してください。');
    }
    $id = $item['id'] ?? '';
    if (!is_string($id) || !preg_match('/^mentor-[a-z0-9]+$/', $id) || isset($prepared[$id])) {
        fail('取り込みファイルのIDを確認してください。');
    }
    $prepared[$id] = profile_values($item);
    $photos[$id] = $item['photo'] ?? '';
}

$result = with_lock(function () use ($prepared, $photos, $user): array {
    $mentors = load_mentors();
    $created = 0;
    $updated = 0;
    foreach ($prepared as $id => $values) {
        $i = find_index($mentors, 'id', $id);
        if ($i === null) {
            $mentors[] = array_merge([
                'id' => $id, 'photo' => PLACEHOLDER_PHOTO, 'samples' => [], 'published' => true,
                'version' => 1, 'updated_at' => date('c'),
            ], $values, ['photo' => clean_photo($photos[$id], PLACEHOLDER_PHOTO)]);
            $created++;
        } else {
            $mentors[$i] = array_merge($mentors[$i], $values, [
                'photo' => clean_photo($photos[$id], (string) ($mentors[$i]['photo'] ?? PLACEHOLDER_PHOTO)),
                'published' => true, 'version' => $mentors[$i]['version'] + 1, 'updated_at' => date('c'),
            ]);
            $updated++;
        }
    }
    write_json_file('mentors.json', 'mentors', $mentors);
    audit($user['email'], 'mentor.import', $created . '+' . $updated);
    return ['created' => $created, 'updated' => $updated];
});
json_out($result);
