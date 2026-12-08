<?php
// タマ活 メンター管理画面（さくら共用サーバー / PHP 8.1）の設定。
// 変更するのはこのファイルだけです。パスワード・シークレットは不要です。
declare(strict_types=1);

// データ置き場。公開フォルダ（www/tamakatsu/）の外にあります。リポジトリには含めません。
// mentors.json / accounts.json / audit.log / sessions/ / google-certs.json が入ります。
define('DATA_DIR', getenv('TAMA_DATA_DIR') ?: '/home/beyondcafe/tamakatsu-data');

// Google Cloud の OAuth クライアントID（ウェブアプリケーション）。公開情報なのでここに書いてかまいません。
// サーバー担当から共有されたら、下の空欄に貼り付けてください。例: 1234567890-abc.apps.googleusercontent.com
define('GOOGLE_CLIENT_ID', getenv('TAMA_GOOGLE_CLIENT_ID') ?: '1035667141068-qgcne4les5c2upkiknb5rcfgkrvdbe08.apps.googleusercontent.com');

// 運営管理者として扱う Google Workspace のドメイン
define('ADMIN_DOMAIN', 'beyond-cafe.com');

// 公開サイトのURL（書き込み時の Origin 確認と「公開サイトを確認」リンクに使用）
define('PUBLIC_ORIGIN', 'https://tamakatsu.beyond-cafe.com');

// ログインの有効時間（秒）
define('SESSION_SECONDS', 8 * 3600);
