// 全站搜尋：活動、小活動、住房、交通、美食、參加紀錄、行前清單、花費一起找
// 關鍵字用空白分開時要全部符合；不分大小寫

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKC');
const join = (...xs) => xs.filter((x) => x != null && String(x).trim()).join(' ');

export const SEARCH_TABLES = ['festivals', 'sub_events', 'lodgings', 'transports', 'foods', 'attendances', 'checklist_items', 'expenses'];
export const KIND_LABEL = { festivals: '活動', sub_events: '小活動', lodgings: '住房', transports: '交通', foods: '美食', attendances: '參加紀錄', checklist_items: '行前清單', expenses: '花費' };

// data：{ festivals: [...], lodgings: [...], ... } → 可搜尋的項目
export function buildIndex(data) {
  const fName = Object.fromEntries((data.festivals || []).map((f) => [f.id, f.name]));
  const out = [];
  const add = (kind, r, fid, title, text) => out.push({ kind, id: r.id, fid, title: title || '（未命名）', festival: kind === 'festivals' || kind === 'attendances' ? '' : fName[fid] || '', text: norm(join(title, text)) });
  for (const f of data.festivals || []) add('festivals', f, f.id, f.name, join(f.city, f.venue, f.category_other, f.start_date, f.note, f.reminder_note));
  for (const r of data.sub_events || []) add('sub_events', r, r.festival_id, r.name, join(r.place, r.kind_other, r.note));
  for (const r of data.lodgings || []) add('lodgings', r, r.festival_id, r.name, join(r.address, r.note, r.reminder_note));
  for (const r of data.transports || []) add('transports', r, r.festival_id, join(r.from_place || '?', '→', r.to_place || '?'), join(r.mode_other, r.parking_place, r.note, r.reminder_note));
  for (const r of data.foods || []) add('foods', r, r.festival_id, r.name, join(r.address, r.kind_other, r.note));
  for (const r of data.attendances || []) add('attendances', r, r.festival_id, fName[r.festival_id] ? `${fName[r.festival_id]} 的紀錄` : '參加紀錄', join(r.highlights, r.memo, r.attended_date));
  for (const r of data.checklist_items || []) add('checklist_items', r, r.festival_id, r.text, '');
  for (const r of data.expenses || []) add('expenses', r, r.festival_id, r.title, join(r.payer, r.spent_on));
  return out;
}

export function search(index, q, limit = 100) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const order = Object.keys(KIND_LABEL);
  return index.filter((e) => terms.every((t) => e.text.includes(t) || norm(e.festival).includes(t)))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .slice(0, limit);
}

// 結果裡要顯示的一小段：找到關鍵字的附近文字（標題已經有的就不再顯示）
export function snippet(entry, q, size = 40) {
  const t = norm(q).split(/\s+/).find((x) => x && entry.text.includes(x));
  const body = entry.text.slice(norm(entry.title).length).trim();
  if (!t || !body.includes(t)) return '';
  const i = body.indexOf(t);
  const s = Math.max(0, i - Math.floor(size / 2));
  return `${s > 0 ? '…' : ''}${body.slice(s, s + size)}${s + size < body.length ? '…' : ''}`;
}
