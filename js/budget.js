// 費用項目與預算：匯出行程的費用分攤和活動頁的預算進度條共用同一套算法
import { TABLES, optionLabel, typeLabel } from './schema.js';
import { costParts } from './fares.js';

// 交通方式預設：自己開車、其他 → 大家平分；買票的 → 每人各付
export const SHARED_MODES = ['car', 'other'];
const opt = (table, key, v) => optionLabel(TABLES[table].fields.find((f) => f.key === key), v);

// 一場活動的費用項目（住房、交通、小活動、餐費）；split=true 表示金額由大家平分
export function costItems({ lodgings = [], transports = [], subs = [], foods = [] }) {
  return [
    ...lodgings.filter((r) => r.status !== 'cancelled').map((r) => ({ label: `住房・${r.name}`, price: Number(r.price) || 0, split: true })),
    // 開車拆成油錢、停車費、ETC 各一筆
    ...transports.flatMap((r) => {
      const base = `交通・${opt('transports', 'direction', r.direction)} ${typeLabel('transports', 'mode', r)}`;
      const parts = costParts(r);
      return (parts.length ? parts : [{ label: '', price: 0 }]).map((p) => {
        const k = p.est ? `${p.label}試算` : p.label;
        return { label: k ? `${base}・${k}` : base, price: p.price, split: SHARED_MODES.includes(r.mode) };
      });
    }),
    // 小活動、餐費：填的是每人費用，預設每人各付
    ...subs.filter((r) => Number(r.price) > 0).map((r) => ({ label: `小活動・${r.name}`, price: Number(r.price), split: false })),
    ...foods.filter((r) => Number(r.budget) > 0).map((r) => ({ label: `餐費・${r.name}`, price: Number(r.budget), split: false })),
  ];
}

// 費用試算：平分 → 金額 ÷ 人數；每人各付 → 金額就是每人的
export function calcShares({ friends = 0, ticket = 0, items = [] }) {
  const people = friends + 1;
  const rows = items.filter((it) => it.price > 0).map((it) => ({
    ...it,
    perPerson: it.split ? it.price / people : it.price,
    total: it.split ? it.price : it.price * people,
  }));
  if (ticket > 0) rows.push({ label: '門票／其他', price: ticket, split: false, perPerson: ticket, total: ticket * people });
  return {
    people, rows,
    perPerson: rows.reduce((s, r) => s + r.perPerson, 0),
    total: rows.reduce((s, r) => s + r.total, 0),
  };
}

const int = (v) => Math.max(0, Math.floor(Number(v) || 0));

// 預算進度：每人估算花費 vs 每人預算；missing = 還沒填費用的住房／交通筆數
export function budgetStatus(f, data) {
  const items = costItems(data);
  const c = calcShares({ friends: Math.min(50, int(f.friends)), ticket: Math.max(0, Number(f.ticket_price) || 0), items });
  const budget = Number(f.budget) > 0 ? Number(f.budget) : 0;
  const spent = Math.round(c.perPerson);
  return {
    budget, spent, people: c.people,
    missing: items.filter((it) => !(it.price > 0)).length,
    ratio: budget ? spent / budget : 0,
    over: budget > 0 && spent > budget,
  };
}
