#!/usr/bin/env node
// Claude Code hook：把每個 Claude Code 工作階段「現在在做什麼」寫成一個小 JSON 檔。
// 只在你自己的電腦上寫檔，不連網、不呼叫 AI，所以不花錢。
// 任何錯誤都吞掉並以 0 結束，絕不擋到 Claude Code 本身。
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIR = process.env.AI_OFFICE_DIR || path.join(os.homedir(), '.ai-office', 'sessions');

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { raw += d; });
process.stdin.on('end', () => {
  try { main(JSON.parse(raw || '{}')); } catch (_) { /* 忽略 */ }
  process.exit(0);
});
setTimeout(() => process.exit(0), 3000).unref();

function short(s, n = 28) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function describeTool(name, input) {
  input = input || {};
  const file = input.file_path || input.notebook_path || input.path;
  const base = file ? path.basename(String(file)) : '';
  switch (name) {
    case 'Edit': case 'MultiEdit': case 'NotebookEdit':
      return ['typing', '編輯 ' + base];
    case 'Write':
      return ['typing', '寫 ' + base];
    case 'Bash':
      return ['typing', '執行 ' + short(input.description || input.command, 24)];
    case 'Read':
      return ['reading', '讀 ' + base];
    case 'Grep':
      return ['reading', '搜尋 "' + short(input.pattern, 16) + '"'];
    case 'Glob':
      return ['reading', '找檔案'];
    case 'WebFetch': {
      let host = '';
      try { host = new URL(input.url).hostname; } catch (_) {}
      return ['reading', '看網頁 ' + host];
    }
    case 'WebSearch':
      return ['reading', '上網搜尋 ' + short(input.query, 16)];
    case 'Task': case 'Agent':
      return ['thinking', '派工給小幫手'];
    case 'TodoWrite':
      return ['thinking', '整理待辦清單'];
    default:
      return ['typing', '使用 ' + short(name, 20)];
  }
}

function main(ev) {
  const id = String(ev.session_id || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'unknown';
  const file = path.join(DIR, id + '.json');
  const event = ev.hook_event_name;

  if (event === 'SessionEnd') {
    try { fs.unlinkSync(file); } catch (_) {}
    return;
  }

  let state, detail;
  switch (event) {
    case 'SessionStart': state = 'idle'; detail = '上班了'; break;
    case 'UserPromptSubmit': state = 'thinking'; detail = '收到新任務'; break;
    case 'PreToolUse': [state, detail] = describeTool(ev.tool_name, ev.tool_input); break;
    case 'PostToolUse': state = 'thinking'; detail = '思考中'; break;
    case 'Notification': state = 'waiting'; detail = '等你回覆'; break;
    case 'Stop': state = 'idle'; detail = '做完了！'; break;
    default: return;
  }

  const name = ev.cwd ? path.basename(ev.cwd) : 'Claude';
  const data = { id, name, state, detail, updated: Date.now() };

  fs.mkdirSync(DIR, { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}
