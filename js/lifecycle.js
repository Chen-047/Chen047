// 活動的前後：複製成下一次的活動、結束後自動整理狀態
import { TABLES } from './schema.js';

// ---------- 日期 ----------
const DAY = 86400000;
const toUTC = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);
// 'YYYY-MM-DD' 或 datetime-local 往後移 n 天（時間不變）
export function shiftDate(v, n) {
  if (!v || !n) return v;
  const d = new Date(toUTC(v) + n * DAY).toISOString().slice(0, 10);
  return v.length > 10 ? d + v.slice(10) : d;
}
// 明年同一個星期幾（往後 52 週），音樂祭通常固定在同一個週末
export const nextYearSameWeekday = (d) => shiftDate(d, 364);

// ---------- 複製活動 ----------
// 只複製 schema 裡的欄位，日期類欄位一起往後移
function pick(table, r, n) {
  const out = {};
  for (const f of TABLES[table].fields) {
    if (!(f.key in r)) continue;
    out[f.key] = ['date', 'datetime-local'].includes(f.type) ? shiftDate(r[f.key], n) : r[f.key];
  }
  return out;
}
// 名稱裡的年份跟著換，每個年份都移一樣多年（2026 大港開唱 → 2027 大港開唱、2026-2027 跨年 → 2027-2028 跨年）
// 只動跟原本開始年差一年以內的四位數，其他數字不動
export function bumpName(name, oldStart, newStart) {
  if (!oldStart || !newStart) return name;
  const oy = +oldStart.slice(0, 4); const delta = +newStart.slice(0, 4) - oy;
  if (!delta) return name;
  return String(name).replace(/(^|\D)(\d{4})(?=\D|$)/g, (m, pre, y) => (Math.abs(+y - oy) <= 1 ? pre + (+y + delta) : m));
}

export const COPY_PARTS = [
  ['lodgings', '住房'], ['transports', '交通'], ['sub_events', '小活動'], ['foods', '美食'], ['checklist_items', '行前清單'],
];

// 回傳 { festival, children: { table: [values...] } }；呼叫端負責存檔
export function planCopy(f, data, { start, name, parts }) {
  const n = f.start_date && start ? daysBetween(f.start_date, start) : 0;
  const festival = { ...pick('festivals', f, n), name: name || f.name, status: 'watching', planning: true };
  if (start && !f.start_date) festival.start_date = start;
  const children = {};
  for (const [table] of COPY_PARTS) {
    if (!parts.includes(table)) continue;
    let rows = data[table] || [];
    if (table === 'lodgings') rows = rows.filter((r) => r.status !== 'cancelled');
    children[table] = rows.map((r) => {
      const v = pick(table, r, n);
      delete v.festival_id;
      // 新的一次還沒訂：狀態回到候選／規劃中，清單全部取消勾選
      if (table === 'lodgings' || table === 'transports') v.status = 'idea';
      if (table === 'checklist_items') { v.done = false; v.sort = r.sort ?? 0; }
      return v;
    });
  }
  return { festival, children, shiftDays: n };
}

// ---------- 結束後自動整理 ----------
export const endedOn = (f) => f.end_date || f.start_date || '';
export const isEnded = (f, today) => !!endedOn(f) && endedOn(f) < today;
// 確定參加 → 已參加；結束的活動移出「規劃中」
export function tidyPatch(f, today) {
  if (!isEnded(f, today)) return null;
  const patch = {};
  if (f.status === 'going') patch.status = 'done';
  if (f.planning) patch.planning = false;
  return Object.keys(patch).length ? patch : null;
}

// 總覽的「活動結束了」：最近 45 天結束、還沒寫紀錄、沒按過「不用了」
const DISMISS_KEY = 'pmp001:recap-dismissed';
export const dismissedRecaps = () => { try { return JSON.parse(localStorage.getItem(DISMISS_KEY)) || []; } catch { return []; } };
export function dismissRecap(id) {
  const list = [...new Set([...dismissedRecaps(), id])].slice(-200);
  localStorage.setItem(DISMISS_KEY, JSON.stringify(list));
}
export function recapList(festivals, attendances, today) {
  const since = shiftDate(today, -45);
  const done = new Set(attendances.map((a) => a.festival_id));
  const skip = new Set(dismissedRecaps());
  return festivals
    .filter((f) => isEnded(f, today) && endedOn(f) >= since && ['done', 'watching'].includes(f.status) && !done.has(f.id) && !skip.has(f.id))
    .sort((a, b) => endedOn(b).localeCompare(endedOn(a)));
}
