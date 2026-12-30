// 加入行事曆：把活動、售票日、訂房／取消期限、開放訂票、交通、小活動變成行事曆事件
// - Google 日曆：每個事件一個「新增活動」連結（官方 render?action=TEMPLATE 網址，不需登入 API）
// - .ics 檔：一次全部匯入，iPhone 行事曆、Outlook 都能開；期限類事件附前一天提醒
import { TABLES, optionLabel, typeLabel, remindOff } from './schema.js';

const opt = (table, key, v) => optionLabel(TABLES[table].fields.find((f) => f.key === key), v);
const place = (...xs) => xs.map((x) => String(x || '').trim()).filter(Boolean).join(' ');
const ymd = (d) => d.slice(0, 10).replaceAll('-', '');
const nextDay = (d) => { const t = new Date(`${d.slice(0, 10)}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
// datetime-local（台灣時間）；00:00 代表沒填時間，當成整天
const hasTime = (dt) => dt && dt.length > 10 && dt.slice(11, 16) !== '00:00';
const addMin = (dt, m) => { const t = new Date(`${dt.slice(0, 16)}:00Z`); t.setUTCMinutes(t.getUTCMinutes() + m); return t.toISOString().slice(0, 16); };
const local = (dt) => `${ymd(dt)}T${dt.slice(11, 13)}${dt.slice(14, 16)}00`;

// 每個事件：{ key, kind, title, date（整天）或 start/end（台灣時間）, location, details, alarm }
export function calendarEvents(f, { lodgings = [], transports = [], subs = [] }, today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)) {
  const evs = [];
  const at = (key, kind, title, d, extra = {}) => { if (d) evs.push({ key, kind, title, ...(hasTime(d) ? { start: d.slice(0, 16), end: addMin(d, extra.minutes || 60) } : { date: d.slice(0, 10) }), ...extra }); };
  const loc = place(f.city, f.venue);
  if (f.start_date) {
    evs.push({ key: `${f.id}-main`, kind: '活動', title: f.name, date: f.start_date, endDate: f.end_date && f.end_date > f.start_date ? f.end_date : f.start_date, location: loc, details: [f.official_url && `官網：${f.official_url}`, f.note].filter(Boolean).join('\n') });
  }
  at(`${f.id}-sale`, '售票日', `售票：${f.name}`, f.ticket_sale_date, { details: f.ticket_url ? `售票頁：${f.ticket_url}` : '', alarm: true });
  for (const r of lodgings.filter((x) => !remindOff('lodgings', x))) {
    at(`${r.id}-book`, '訂房截止', `訂房截止：${r.name}（${f.name}）`, r.booking_deadline, { details: r.booking_url || '', alarm: true });
    at(`${r.id}-cancel`, '免費取消期限', `免費取消期限：${r.name}（${f.name}）`, r.cancel_deadline, { details: r.booking_url || '', alarm: true });
  }
  for (const r of transports) {
    const name = `${opt('transports', 'direction', r.direction)} ${typeLabel('transports', 'mode', r)}`;
    if (!remindOff('transports', r, 'booking_open_date')) at(`${r.id}-open`, '開放訂票', `開放訂票：${name}（${f.name}）`, r.booking_open_date, { details: r.booking_url || '', alarm: true });
    const route = place(r.from_place) || place(r.to_place) ? `：${place(r.from_place) || '?'} → ${place(r.to_place) || '?'}` : '';
    at(`${r.id}-go`, '交通', `${name}${route}（${f.name}）`, r.depart_at, { location: place(r.from_place), details: r.note || '' });
  }
  for (const r of subs) at(`${r.id}-sub`, '小活動', `${r.name}（${f.name}）`, r.start_at, { minutes: 120, location: place(r.place) || loc, details: r.note || '' });
  // 只放今天以後的；依日期排序
  const key = (e) => e.start || e.date;
  return evs.filter((e) => (e.endDate || key(e)).slice(0, 10) >= today).sort((a, b) => key(a).localeCompare(key(b)));
}

export function gcalUrl(e) {
  const u = new URL('https://calendar.google.com/calendar/render');
  u.searchParams.set('action', 'TEMPLATE');
  u.searchParams.set('text', e.title);
  u.searchParams.set('dates', e.start ? `${local(e.start)}/${local(e.end)}` : `${ymd(e.date)}/${ymd(nextDay(e.endDate || e.date))}`);
  if (e.start) u.searchParams.set('ctz', 'Asia/Taipei');
  if (e.details) u.searchParams.set('details', e.details);
  if (e.location) u.searchParams.set('location', e.location);
  return u.toString();
}

// .ics：時間用 UTC（台灣固定 +8、沒有日光節約），避免要附時區定義
const icsText = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const utc = (dt) => { const t = new Date(`${dt}:00+08:00`); return t.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'; };
// 每行最多 75 bytes，超過要折行（續行以空白開頭）
function fold(line) {
  const out = []; let cur = ''; let n = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (n + b > 73) { out.push(cur); cur = ' '; n = 1; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
export function icsFile(events, stamp = new Date()) {
  const now = stamp.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chen047//人生紀錄//ZH-TW', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.key}@chen047`, `DTSTAMP:${now}`);
    if (e.start) lines.push(`DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`);
    else lines.push(`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.endDate || e.date))}`);
    lines.push(`SUMMARY:${icsText(e.title)}`);
    if (e.location) lines.push(`LOCATION:${icsText(e.location)}`);
    if (e.details) lines.push(`DESCRIPTION:${icsText(e.details)}`);
    // 期限類：前一天早上 9 點提醒（整天事件從當天 0 點往前 15 小時）
    if (e.alarm) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, `TRIGGER:${e.start ? '-PT1H' : '-PT15H'}`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

// 月曆檢視：某個月的格子（星期日開頭，前後補滿整週）
export function monthWeeks(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first); start.setUTCDate(1 - first.getUTCDay());
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const row = [];
    for (let d = 0; d < 7; d++) {
      const t = new Date(start); t.setUTCDate(start.getUTCDate() + w * 7 + d);
      row.push({ date: t.toISOString().slice(0, 10), inMonth: t.getUTCMonth() === m - 1 });
    }
    if (w >= 4 && !row.some((c) => c.inMonth)) break;
    weeks.push(row);
  }
  return weeks;
}
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 7); };

// 每天有哪些事：{ 'YYYY-MM-DD': [event…] }；多天的活動每一天都放
export function eventsByDay(events, from, to) {
  const out = {};
  for (const e of events) {
    const s = (e.start || e.date).slice(0, 10);
    const end = (e.endDate || s).slice(0, 10);
    for (let d = s < from ? from : s; d <= end && d <= to; d = nextDay(d)) (out[d] ||= []).push(e);
  }
  return out;
}
