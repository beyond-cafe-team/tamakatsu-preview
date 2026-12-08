#!/usr/bin/env node
// 初回だけ使う：mentors-data.js の内容から、サーバーに置く mentors.json を作ります。
//   node mentor-admin/lib/tools/export-mentors-json.js > mentors.json
// できた mentors.json を、サーバーの /home/beyondcafe/tamakatsu-data/ に置いてください（リポジトリには入れません）。
'use strict';
const path = require('path');
global.window = {};
require(path.join(__dirname, '..', '..', '..', 'mentors-data.js'));
const now = new Date().toISOString();
const mentors = window.MENTORS.map(m => {
  const { reviews, ...rest } = m; // レビューはスプレッドシート側で管理（ここでは持たない）
  return { ...rest, grade: rest.grade || '', version: 1, updated_at: now };
});
process.stdout.write(JSON.stringify({ mentors }, null, 2) + '\n');
