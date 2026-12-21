#!/usr/bin/env node
// AI 辦公室的本機伺服器：提供網頁，並把 hook.js 寫的狀態檔整理成 /status。
// 用法：node server.js   然後打開 http://localhost:4545
// 不需要安裝任何套件。只聽本機（127.0.0.1），別人連不進來。
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 4545;
const DIR = process.env.AI_OFFICE_DIR || path.join(os.homedir(), '.ai-office', 'sessions');
const STALE_MS = 6 * 60 * 60 * 1000;   // 超過 6 小時沒動靜就當作已下班
const IDLE_MS = 30 * 60 * 1000;        // 超過 30 分鐘沒動靜就顯示成休息

function readSessions() {
  let files = [];
  try { files = fs.readdirSync(DIR).filter(f => f.endsWith('.json')); } catch (_) { return []; }
  const now = Date.now(), out = [];
  for (const f of files) {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
      const age = now - (s.updated || 0);
      if (age > STALE_MS) continue;
      if (age > IDLE_MS && s.state !== 'idle') { s.state = 'idle'; s.detail = '好一陣子沒動靜'; }
      out.push(s);
    } catch (_) { /* 檔案剛好寫到一半，下一秒再讀 */ }
  }
  return out.sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/status') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ sessions: readSessions() }));
    return;
  }
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
    return;
  }
  res.writeHead(404); res.end('not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`AI 辦公室開張了 → http://localhost:${PORT}`);
  console.log(`讀取狀態資料夾：${DIR}`);
});
