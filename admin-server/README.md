# メンター管理サーバー

> **注意：この Python 版は、本番（さくら共用サーバー）では使いません。** 本番は PHP 版（`mentor-admin/README.md`）です。学生情報の管理機能もこちらにだけ残っており、本番の方針（学生の個人情報は管理画面・サーバーで持たない）とは異なります。参考として残しています。

既存の GitHub Pages / さくらへの静的デプロイではデモを配信します。Google認証を有効にするには、このサーバーを HTTPS のリバースプロキシ経由で稼働させてください。公開サイトと管理画面は同じオリジン内で配信します。

## 初回設定

1. Python 3.11 以降と Node.js が使えるサーバーにリポジトリを配置し、`admin-server/` で `python3 -m venv .venv`、`.venv/bin/pip install -r requirements.txt` を実行します。Node.js は DB 初期化時に公開プロフィールを読み込むために使います。
2. Google Cloud で OAuth クライアント（ウェブアプリケーション）を作成し、承認済みのリダイレクト URI に `https://管理画面のホスト/auth/google/callback` を登録します。社外のメンターも登録するため、Google Auth Platform の対象ユーザーは外部を使用します。テスト中は参加するアカウントをテストユーザーに追加します。使用するスコープは `openid email` です。
3. サーバーの環境変数に次を設定します。事前に DB 用の永続ディレクトリを作り、サービスユーザーだけに読み書きを許可してください。

| 変数 | 設定内容 |
| --- | --- |
| `TAMA_ADMIN_ORIGIN` | 管理画面の正式な HTTPS オリジン。末尾のスラッシュとパスは省略 |
| `TAMA_GOOGLE_CLIENT_ID` | Google の OAuth クライアント ID |
| `TAMA_GOOGLE_CLIENT_SECRET` | Google の OAuth クライアントシークレット |
| `TAMA_SESSION_KEY` | サーバー用に生成した32文字以上のランダムな値。例として `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` で生成 |
| `TAMA_ADMIN_DB` | リポジトリ外にある永続 SQLite ファイルへの絶対パス |

4. `admin-server/` で `umask 077` を設定し、`.venv/bin/gunicorn --bind 127.0.0.1:8080 'app:create_app()'` を起動します。リバースプロキシで TLS を終端し、下記のパスをこのポートに転送してください。稼働側のメールアドレス、招待情報、学生データは DB に保存されるため、管理された保管先でバックアップしてください。

## 公開サイトとの連携

- 公開サイト `https://tamakatsu.beyond-cafe.com/` は静的配信を使い、同じホストの `/mentor-admin/`、`/auth/`、`/api/`、`/public/mentors` とその下の写真URLを管理サーバーへ転送します。`/assets/` は静的配信から提供できます。既存の `/mentor-admin/` の静的ファイルより、この転送ルールを優先してください。
- `TAMA_ADMIN_ORIGIN=https://tamakatsu.beyond-cafe.com` とし、Googleの承認済みリダイレクトURIに `https://tamakatsu.beyond-cafe.com/auth/google/callback` を登録します。
- 公開サイトは `GET /public/mentors` からプロフィールを読み込みます。DB初期データは公開済みです。新しいメンターは本人がプロフィールを初回保存したときに掲載されます。既存のプロフィールの編集は保存後、公開サイトの次の読み込み時に表示されます。
- 公開APIが利用できないときは `mentors-data.js` に戻ります。本番配信後は、ログイン不要で公開APIが JSON を返すこと、管理画面で編集後に公開一覧・詳細へ反映されることを確認してください。

## 招待の操作

- 管理画面の `/mentor-admin/` を開き、`@beyond-cafe.com` の Google Workspace アカウントでログインします。Googleが確認したメールと Workspace ドメインが両方一致した場合に運営管理者になります。
- 新規プロフィールは「メンターを招待」、既存のプロフィールは詳細の「このプロフィールに招待する」から発行します。指定したメールアドレスの本人にリンクを共有してください。
- メンターはリンクを開き、指定された Google アカウントで登録します。招待は7日間・1回限りです。同じプロフィールまたは同じ宛先への再発行で古い招待は失効します。
- 登録後、メンターは同じ Google アカウントでログインできます。自分のプロフィールと担当学生を編集できます。管理者には全担当学生が表示されます。
- DB の初回作成時に公開メンタープロフィールを取り込みます。既存デモデータの自動移行、診断結果・面談申込の取り込み、レビュー送信先との接続は未実装です。

## 検証

`admin-server/` で `.venv/bin/python -m unittest -v` を実行すると、Googleの応答を代替した認可・招待のテストが走ります。公開前に、運営と社外メンターの実際のアカウントを用いて HTTPS 上でログインと招待消費を確認してください。
