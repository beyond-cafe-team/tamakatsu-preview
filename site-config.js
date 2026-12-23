// officialLineUrl: 診断後の導線用（診断結果の「続きを見る」・公式LINEタブ）。consultLineUrl: 就活面談ページ用。どちらもLINE公式アカウントの友だち追加URL（経路別）。
// webhookUrl: 診断結果を架電管理シートに送るApps ScriptのウェブアプリURL。空のままなら何も送信しない。
// reviewWebhookUrl: メンターへのレビューを受け取るApps ScriptのウェブアプリURL。空のままなら送信しない（「準備中」と表示）。
window.TAMAKATSU_CONFIG = { gaMeasurementId: "G-BR9G9MFXLG", resultLogUrl: "https://script.google.com/macros/s/AKfycbxoihox5cXXRpeyvra3dRDw1cHcHXH3AuKaiIrdWpp7Vc2VChnr9RNPcaPLcP-QouGpKw/exec", officialLineUrl: "https://liff.line.me/1654118624-rj0lm7Z3?type=qr-code&id=1859c9a8d13d204b625966f8cde72610", unlockWord: "", consultLineUrl: "https://liff.line.me/1654118624-rj0lm7Z3?type=qr-code&id=44c447c798ef18b99881aea72f100797", webhookUrl: "", reviewWebhookUrl: "" };
// unlockWord: 診断結果の続きを見るための「合言葉」。公式LINEのあいさつメッセージに同じ合言葉を書いておく（大文字小文字・ハイフンは区別しない）。空にすると、ボタンを押すだけで開く従来の動きになる。
// gaMeasurementId: Google アナリティクスの測定ID（G-で始まる）。空のあいだは解析しない。
// resultLogUrl: 流入元・卒業年度・性別・診断タイプを記録するApps ScriptのURL（apps-script/contacts.gs）。空のあいだは送らない。
