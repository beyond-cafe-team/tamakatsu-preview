// タマ活：診断を終えた人の「流入元・卒業年度・性別・診断タイプ」を1行ずつ記録する。
// 名前・メールアドレスなど、個人を特定できる情報は受け取らない。
// 使い方：シートの「拡張機能 → Apps Script」に貼り付けて、
// 「デプロイ → 新しいデプロイ → ウェブアプリ（実行：自分／アクセス：全員）」。
// 出てきた URL を site-config.js の resultLogUrl に設定する。

var SHEET_NAME = '診断データ';
var HEADERS = ['受付日時', '流入元', '卒業年度', '性別', '診断タイプ'];

function doPost(e) {
  var p = (e && e.parameter) || {};
  var type = String(p.diagnosisType || '');
  if (!/^[AD][CS][TI][GP]$/.test(type)) return ContentService.createTextOutput('ng');
  var source = String(p.utmSource || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'direct';
  if (source.charAt(0) === '-') source = 'direct'; // 数式扱いを避ける
  var year = /^\d{2}卒$/.test(p.graduationYear) ? p.graduationYear : '';
  var gender = p.gender === '男性' || p.gender === '女性' ? p.gender : '';
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEADERS);
      sh.setFrozenRows(1);
    }
    sh.appendRow([new Date(), source, year, gender, type]);
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput('ok');
}
