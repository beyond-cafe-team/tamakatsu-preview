<?php
// POST プロフィール写真をアップロード（運営管理者は全員分／メンター本人は自分の分だけ）
//  { mentor_id, image: "data:image/jpeg;base64,..." }  ※ 管理画面の側で 縦横1200px以内のJPEGに縮小してから送る
declare(strict_types=1);
require_once __DIR__ . '/../lib/store.php';

api_init();
if (request_method() !== 'POST') {
    fail('許可されていない操作です。', 405);
}
$user = require_writer();
$body = read_json_body();
$id = $body['mentor_id'] ?? '';
if (!is_string($id) || !preg_match('/^mentor-[a-z0-9]+$/', $id)) {
    fail('対象のプロフィールが見つかりません。', 404);
}
if ($user['role'] !== 'admin' && $user['mentorId'] !== $id) {
    fail('このプロフィールを編集する権限がありません。', 403);
}
$image = $body['image'] ?? '';
if (!is_string($image) || !preg_match('#^data:image/jpeg;base64,([A-Za-z0-9+/=]+)$#', $image, $m)) {
    fail('写真はJPEG形式で送ってください。');
}
$bytes = base64_decode($m[1], true);
if ($bytes === false || strlen($bytes) > 700 * 1024) {
    fail('写真のサイズが大きすぎます。');
}
$info = @getimagesizefromstring($bytes);
if ($info === false || $info[2] !== IMAGETYPE_JPEG || $info[0] > 2000 || $info[1] > 2000 || $info[0] < 100 || $info[1] < 100) {
    fail('写真を読み込めませんでした。別の画像でお試しください。');
}
// 位置情報などのメタデータを残さないよう、GD が使えるときは描き直して保存する。
if (function_exists('imagecreatefromstring')) {
    $img = @imagecreatefromstring($bytes);
    if ($img === false) {
        fail('写真を読み込めませんでした。別の画像でお試しください。');
    }
    ob_start();
    imagejpeg($img, null, 88);
    $bytes = (string) ob_get_clean();
}

$result = with_lock(function () use ($id, $bytes, $user): array {
    $mentors = load_mentors();
    $i = find_index($mentors, 'id', $id);
    if ($i === null) {
        fail('対象のプロフィールが見つかりません。', 404);
    }
    $dir = data_path('photos');
    if (!is_dir($dir) && !mkdir($dir, 0700, true)) {
        fail('写真の保存先を作れませんでした。サーバー担当に連絡してください。', 503);
    }
    $tmp = $dir . '/.upload-' . bin2hex(random_bytes(6));
    if (file_put_contents($tmp, $bytes) === false || !chmod($tmp, 0600) || !rename($tmp, uploaded_photo_path($id))) {
        @unlink($tmp);
        fail('写真を保存できませんでした。', 503);
    }
    $mentors[$i]['photo'] = uploaded_photo_url($id);
    $mentors[$i]['version'] = $mentors[$i]['version'] + 1;
    $mentors[$i]['updated_at'] = date('c');
    write_json_file('mentors.json', 'mentors', $mentors);
    audit($user['email'], 'photo.upload', $id);
    return ['photo' => $mentors[$i]['photo'], 'version' => $mentors[$i]['version']];
});
json_out($result);
