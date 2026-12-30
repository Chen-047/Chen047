// localStorage 後端：M1 雛型使用，資料只存在目前這個瀏覽器
const KEY = 'pmp001:db:v1';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
function uuid() {
  return crypto.randomUUID ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function createLocalAdapter() {
  return {
    name: 'local',
    async list(table) { return [...(load()[table] || [])]; },
    async get(table, id) { return (load()[table] || []).find((r) => r.id === id) || null; },
    async create(table, row) {
      const db = load();
      const now = new Date().toISOString();
      const rec = { created_at: now, updated_at: now, ...row, id: row.id || uuid() }; // 復原刪除時沿用原本的 id
      (db[table] ||= []).push(rec);
      save(db);
      return rec;
    },
    async update(table, id, patch) {
      const db = load();
      const rows = db[table] || [];
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) throw new Error('這筆資料已經被刪除了（可能在別的裝置刪掉）');
      rows[i] = { ...rows[i], ...patch, id, updated_at: new Date().toISOString() };
      save(db);
      return rows[i];
    },
    async remove(table, id) {
      const db = load();
      db[table] = (db[table] || []).filter((r) => r.id !== id);
      save(db);
    },
    async removeWhere(table, key, value) {
      const db = load();
      db[table] = (db[table] || []).filter((r) => r[key] !== value);
      save(db);
    },
    // 匯出 / 匯入：換瀏覽器或搬到 Supabase 前的備份手段
    async exportAll() { return load(); },
    async importAll(data) { save(data); },
  };
}
