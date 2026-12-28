// 資料存取層：畫面只跟 store 溝通，不直接碰 localStorage / Supabase
import { CONFIG } from './config.js';
import { TABLES, CASCADE } from './schema.js';
import { createLocalAdapter } from './adapters/local.js';
import { createSupabaseAdapter } from './adapters/supabase.js';
import { auth } from './auth.js';

const db = CONFIG.backend === 'supabase'
  ? createSupabaseAdapter({ ...CONFIG.supabase, auth })
  : createLocalAdapter();

function multirefFields(table) {
  return (TABLES[table]?.fields || []).filter((f) => f.type === 'multiref');
}

// 讀取時把關聯表（festival_artists）組回陣列欄位，方便表單使用
async function hydrate(table, rows) {
  for (const f of multirefFields(table)) {
    const links = await db.list(f.link.table);
    for (const r of rows) {
      r[f.key] = links.filter((l) => l[f.link.self] === r.id).map((l) => l[f.link.other]);
    }
  }
  return rows;
}

async function syncLinks(table, id, values) {
  for (const f of multirefFields(table)) {
    if (!(f.key in values)) continue;
    await db.removeWhere(f.link.table, f.link.self, id);
    for (const otherId of values[f.key] || []) {
      await db.create(f.link.table, { [f.link.self]: id, [f.link.other]: otherId });
    }
  }
}

function stripVirtual(table, values) {
  const out = { ...values };
  for (const f of multirefFields(table)) delete out[f.key];
  return out;
}

export const store = {
  backend: db.name,
  async list(table) { return hydrate(table, await db.list(table)); },
  async get(table, id) {
    const r = await db.get(table, id);
    return r ? (await hydrate(table, [r]))[0] : null;
  },
  async save(table, id, values) {
    const row = stripVirtual(table, values);
    const rec = id ? await db.update(table, id, row) : await db.create(table, row);
    await syncLinks(table, rec.id, values);
    return rec;
  },
  async remove(table, id) {
    for (const [child, key] of CASCADE[table] || []) await db.removeWhere(child, key, id);
    await db.remove(table, id);
  },
  // 刪除前先拍下這筆和會一起刪掉的子資料，之後可用 restore 原樣放回（「復原」按鈕）
  async snapshot(table, id) {
    const main = await db.get(table, id);
    if (!main) return null;
    const out = [[table, [main]]];
    for (const [child, key] of CASCADE[table] || []) {
      const rows = (await db.list(child).catch(() => [])).filter((r) => r[key] === id);
      if (rows.length) out.push([child, rows]);
    }
    for (const [t, rows] of [...out]) {
      for (const f of multirefFields(t)) {
        const ids = new Set(rows.map((r) => r.id));
        const links = (await db.list(f.link.table)).filter((l) => ids.has(l[f.link.self]));
        if (links.length) out.push([f.link.table, links]);
      }
    }
    return out;
  },
  async restore(snap) {
    for (const [t, rows] of snap || []) for (const r of rows) await db.create(t, r);
  },
  exportAll: () => db.exportAll(),
  importAll: (data) => db.importAll(data),
};
