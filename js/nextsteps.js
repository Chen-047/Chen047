// 下一步提示：看一場活動的住房、交通、清單，整理出「接下來該做的事」
// 只看還沒結束、不是「不去」的活動；越急的排越前面
import { TABLES, optionLabel, typeLabel } from './schema.js';

const opt = (table, key, v) => optionLabel(TABLES[table].fields.find((f) => f.key === key), v);
const toUTC = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const until = (d, today) => Math.round((toUTC(d) - toUTC(today)) / 86400000);
const when = (n) => (n === 0 ? '今天' : n === 1 ? '明天' : `${n} 天後`);
const BOOKED = ['booked', 'paid'];

// 回傳 [{ text, days, section }]；days 越小越急（沒有期限的放 999）
export function nextSteps(f, { lodgings = [], transports = [], checks = [] }, today) {
  const end = f.end_date || f.start_date;
  if (f.status === 'skip' || f.status === 'done' || (end && end < today)) return [];
  const start = f.start_date ? until(f.start_date, today) : null;
  const out = [];
  const add = (text, days, section) => out.push({ text, days, section });

  if (f.ticket_sale_date && f.ticket_sale_date >= today && until(f.ticket_sale_date, today) <= 14) {
    add(`${when(until(f.ticket_sale_date, today))}開賣門票（${f.ticket_sale_date}）`, until(f.ticket_sale_date, today), '');
  }

  const L = lodgings.filter((r) => r.status !== 'cancelled');
  const overnight = f.end_date && f.start_date && f.end_date > f.start_date;
  if (!L.length && overnight) add('還沒安排住房', start != null && start <= 60 ? start : 999, 'lodgings');
  else if (L.length && !L.some((r) => BOOKED.includes(r.status)) && start != null && start <= 60) add(`住房還在候選，記得訂房（${L.length} 間）`, start, 'lodgings');
  for (const r of L) {
    const n = r.cancel_deadline && r.cancel_deadline >= today ? until(r.cancel_deadline, today) : null;
    if (n != null && n <= 7 && BOOKED.includes(r.status)) add(`${r.name}：免費取消期限${n === 0 ? '是今天' : `剩 ${n} 天`}`, n, 'lodgings');
    const b = r.booking_deadline && r.booking_deadline >= today ? until(r.booking_deadline, today) : null;
    if (b != null && b <= 7 && !BOOKED.includes(r.status)) add(`${r.name}：${when(b)}截止訂房`, b, 'lodgings');
  }

  if (!transports.length) add('還沒安排交通', start != null && start <= 30 ? start : 999, 'transports');
  for (const r of transports) {
    const name = `${opt('transports', 'direction', r.direction)} ${typeLabel('transports', 'mode', r)}`;
    if (BOOKED.includes(r.status) || r.mode === 'car') continue;
    const o = r.booking_open_date ? until(r.booking_open_date, today) : null;
    if (o != null && o >= 0 && o <= 7) add(`${name}：${when(o)}開放訂票`, o, 'transports');
    else if ((o != null && o < 0) || (o == null && start != null && start <= 14)) add(`${name}還沒訂票`, start ?? 999, 'transports');
  }

  const left = checks.filter((c) => !c.done).length;
  if (left && start != null && start <= 7) add(`行前清單還有 ${left} 項沒勾`, start, 'checklist');
  return out.sort((a, b) => a.days - b.days);
}
