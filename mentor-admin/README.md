# メンター管理画面（さくら共用サーバー / PHP 版）

学生の個人情報は、この管理画面・サーバーでは**一切持ちません**（学生とのやりとりは公式LINE内のみ）。
扱うのは「メンターの公開プロフィール」と「ログインを許可するメールアドレス」だけです。

- 本番：`https://tamakatsu.beyond-cafe.com/mentor-admin/`（さくらのレンタルサーバ・共用。PHP 8.1 で動く書き方）
- Python の `admin-server/` は**本番では使いません**。Composer などの外部ライブラリも使いません（PHP 標準の curl / openssl / json / session だけ）。

## 構成

| 場所 | 役割 |
| --- | --- |
| `mentor-admin/index.html` `app.js` `style.css` | 管理画面（Google の「Sign in with Google」でログイン） |
| `mentor-admin/api/*.php` | `login` `logout` `me` `mentors` `accounts` |
| `mentor-admin/lib/` | 共通処理。`.htaccess` でブラウザーから直接開けない |
| `public/mentors.php` | 公開サイト向けAPI（ログイン不要・公開項目だけ）。ルートの `.htaccess` で `/public/mentors` に割り当て |
| `/home/beyondcafe/tamakatsu-data/` | **データ置き場（公開フォルダの外・リポジトリに入れない）** `mentors.json` `accounts.json` `audit.log` `sessions/` `google-certs.json` |

設定は `mentor-admin/lib/config.php` の1か所です（データ置き場のパス、GoogleクライアントID、運営ドメイン）。シークレットは不要です。

## 権限

- 運営管理者：Googleが確認した Workspace ドメイン（`hd`）とメールが両方 `beyond-cafe.com`。全メンターを編集、メンター追加、アカウント管理。
- メンター：`accounts.json` に登録済みで有効な外部メール（Gmail など）。紐づけた自分のプロフィールだけ編集。他人のプロフィール・アカウント管理は API でも拒否。
- それ以外はログイン拒否。初回ログインで Google の `sub` も記録し、以降は一致を確認します。利用停止・紐づけ変更は、ログイン中でもすぐ効きます。
- 書き込みは、セッション＋CSRF トークン（`X-CSRF-Token`）＋同一オリジン＋JSON のものだけ受け付けます。

## 公開までの手順（サーバー担当）

1. PHP のバージョンを確認する（8.1 を想定。8.1 未満なら共有してください）。
2. `/home/beyondcafe/tamakatsu-data/` を作り、サービスの実行ユーザーだけが読み書きできる権限にする。
3. Google Cloud で OAuth クライアント（ウェブアプリケーション）を作る。承認済みの JavaScript 生成元は `https://tamakatsu.beyond-cafe.com`。外部メンターも入るので対象ユーザーは「外部」。できた**クライアントID**を `mentor-admin/lib/config.php` の `GOOGLE_CLIENT_ID` に入れる（公開情報なのでリポジトリに書いてかまいません）。
4. 初期データを作って置く：
   ```bash
   node mentor-admin/lib/tools/export-mentors-json.js > mentors.json
   ```
   できた `mentors.json` を `tamakatsu-data/` に置く（権限は本人だけ読み書き）。`accounts.json` は不要です（運営は初回ログインで自動登録、メンターは管理画面から登録）。
5. ルートの `.htaccess`（`/public/mentors` の割り当て）を反映する。**サーバーに既存の `.htaccess` がある場合は、上書きされるので事前に内容を共有してください。**
6. 動作確認後、サーバー側の `mentor-admin/` の Basic 認証（`.htaccess` / `.htpasswd`）を外す。リポジトリに `.htaccess` / `.htpasswd` は置かないでください。

## 写真

第1段階では、アップロードはしません。`assets/mentors/` に GitHub で置いた写真を、管理画面で選ぶだけです。

## 確認

```bash
php mentor-admin/lib/tests/run.php mentors.json
```

一時フォルダーにデータ置き場を作り、PHP の内蔵サーバーで、ログイン・権限・保存・公開API・CSRF・データ置き場なしの挙動などを自動で確認します（`mentors.json` は手順4で作ったもの）。

## これは扱いません

診断結果・面談申込の取り込み、学生情報の管理、写真アップロード、レビュー管理（レビューは従来どおり Apps Script / スプレッドシート）。
`mentor-admin/demo-api.js` `seed.js` は、ローカル確認用の古いデモ部品として残していますが、本番の `index.html` からは読み込みません。
