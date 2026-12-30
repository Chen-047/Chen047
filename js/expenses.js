// 實際花費與分帳：活動中記下誰付了什麼，算出每人實際花多少、誰該給誰多少
// - 同行的人：「我」＋活動填的朋友名字；沒填名字就用「朋友 1、朋友 2…」（依同行朋友人數）
// - 每筆花費由「誰要分」的人平分；存的是當時勾選的名字，舊資料存空的代表現在全部人
// - 結算用最少筆數：欠最多的先給借出最多的

export const ME = '我';
export const CATEGORIES = [['lodging', '住宿'], ['transport', '交通'], ['food', '餐飲'], ['ticket', '門票'], ['shopping', '購物'], ['other', '其他']];
export const categoryLabel = (v) => (CATEGORIES.find(([k]) => k === v) || CATEGORIES.at(-1))[1];

export const parseNames = (s) => [...new Set(String(s || '').split(/[,，、;；\n]+/).map((x) => x.trim()).filter((x) => x && x !== ME))];
// 同行朋友幾個人（不含自己）：填的人數和名字個數取大的，最多 50；預算、匯出行程、分享都用這個
export const friendCount = (f) => Math.min(50, Math.max(0, Math.floor(Number(f.friends) || 0), parseNames(f.companions).length));

// 這趟的成員；記帳裡出現過、但名單已刪掉的名字也算進來，金額才對得起來
export function members(f, expenses = []) {
  const names = parseNames(f.companions);
  const base = names.length ? names : Array.from({ length: Math.max(0, Math.floor(Number(f.friends) || 0)) }, (_, i) => `朋友 ${i + 1}`);
  const out = [ME, ...base];
  for (const e of expenses) for (const n of [e.payer, ...(e.split_among || [])]) if (n && !out.includes(n)) out.push(n);
  return out;
}

const splitOf = (e, all) => {
  const s = (e.split_among || []).filter((n) => all.includes(n));
  return s.length ? s : all;
};

// 每人：付了多少（paid）、該分攤多少（owe）、差額（net，正的代表別人要給他）
export function balances(f, expenses) {
  const all = members(f, expenses);
  const row = Object.fromEntries(all.map((n) => [n, { name: n, paid: 0, owe: 0 }]));
  for (const e of expenses) {
    const amt = Number(e.amount) || 0;
    const who = splitOf(e, all);
    row[e.payer || ME].paid += amt;
    for (const n of who) row[n].owe += amt / who.length;
  }
  return all.map((n) => ({ ...row[n], net: row[n].paid - row[n].owe }));
}

// 結算：[{ from, to, amount }]，金額四捨五入到元，差不到 1 元的略過
export function settle(rows) {
  const debt = rows.filter((r) => r.net < -0.5).map((r) => ({ n: r.name, v: -r.net })).sort((a, b) => b.v - a.v);
  const cred = rows.filter((r) => r.net > 0.5).map((r) => ({ n: r.name, v: r.net })).sort((a, b) => b.v - a.v);
  const out = [];
  let i = 0; let j = 0;
  while (i < debt.length && j < cred.length) {
    const v = Math.min(debt[i].v, cred[j].v);
    if (Math.round(v) >= 1) out.push({ from: debt[i].n, to: cred[j].n, amount: Math.round(v) });
    debt[i].v -= v; cred[j].v -= v;
    if (debt[i].v < 0.5) i++;
    if (cred[j].v < 0.5) j++;
  }
  return out;
}

export function summary(f, expenses) {
  const rows = balances(f, expenses);
  const total = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const byCat = CATEGORIES.map(([k, label]) => [label, expenses.filter((e) => (e.category || 'other') === k).reduce((s, e) => s + (Number(e.amount) || 0), 0)]).filter(([, v]) => v > 0);
  const me = rows.find((r) => r.name === ME);
  return { rows, total, byCat, mine: Math.round(me?.owe || 0), transfers: settle(rows) };
}

// 複製到 LINE 的結算文字
export function settleText(f, s) {
  if (s.rows.length === 1) {
    return [`【${f.name}】花費明細`, `總花費 NT$${s.total.toLocaleString()}`, ...s.byCat.map(([l, v]) => `${l}：${v.toLocaleString()}`)].join('\n');
  }
  const lines = [`【${f.name}】分帳結算`, `總花費 NT$${s.total.toLocaleString()}`];
  for (const r of s.rows) lines.push(`${r.name}：付了 ${Math.round(r.paid).toLocaleString()}，應分攤 ${Math.round(r.owe).toLocaleString()}`);
  lines.push('', ...(s.transfers.length ? s.transfers.map((t) => `${t.from} → ${t.to}：NT$${t.amount.toLocaleString()}`) : ['大家都結清了']));
  return lines.join('\n');
}
