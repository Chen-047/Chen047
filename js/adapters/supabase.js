// Supabase 後端：M2（2026/12/31）串接時啟用
// 介面與 local.js 完全相同，app 其他部分不需修改。
// 使用 Supabase REST (PostgREST)，不需安裝 SDK、不需建置工具。

// 備份／還原的資料表，父表在前（還原時要先有活動）
const BACKUP_TABLES = ['festivals', 'vehicles', 'checklist_templates', 'lodgings', 'transports', 'sub_events', 'foods', 'attendances', 'checklist_items', 'expenses'];

const GONE = '這筆資料已經被刪除了（可能在別的裝置刪掉）';  // 跟 local.js 的訊息一樣

export function createSupabaseAdapter({ url, anonKey, auth }) {
  if (!url || !anonKey) throw new Error('請在 js/config.js 填入 Supabase url 與 anonKey');
  const base = `${url.replace(/\/$/, '')}/rest/v1`;
  // 登入後帶上使用者 JWT，資料庫 RLS 依此只回傳本人的資料
  async function req(path, { method = 'GET', body, prefer } = {}, retried = false) {
    const token = auth ? await auth.getToken() : null;
    const res = await fetch(`${base}/${path}`, {
      method,
      headers: {
        apikey: anonKey,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && auth) {
      if (!retried && await auth.forceRefresh()) return req(path, { method, body, prefer }, true);
      throw Object.assign(new Error('登入已過期，請重新登入'), { auth: true });
    }
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    const text = res.status === 204 ? '' : await res.text();
    return text ? JSON.parse(text) : null; // return=minimal 會回 201 但沒有內容
  }
  const eq = (v) => `eq.${encodeURIComponent(v)}`;

  return {
    name: 'supabase',
    list: (t) => req(`${t}?select=*`),
    get: async (t, id) => (await req(`${t}?id=${eq(id)}&select=*`))[0] || null,
    create: async (t, row) => (await req(t, { method: 'POST', body: row, prefer: 'return=representation' }))[0],
    // 沒有任何一筆被改到，代表這筆已經不在了
    update: async (t, id, patch) => {
      const row = (await req(`${t}?id=${eq(id)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }))?.[0];
      if (!row) throw new Error(GONE);
      return row;
    },
    remove: (t, id) => req(`${t}?id=${eq(id)}`, { method: 'DELETE' }),
    removeWhere: (t, k, v) => req(`${t}?${k}=${eq(v)}`, { method: 'DELETE' }),
    // 備份：把每張表讀出來存成一個 JSON（跟本機版格式相同：{ 表名: [資料...] }）
    async exportAll() {
      const out = {};
      for (const t of BACKUP_TABLES) out[t] = await req(`${t}?select=*`);
      return out;
    },
    // 還原：同一個 id 就覆蓋、沒有就新增，不會刪掉目前其他資料；先放活動再放底下的資料
    async importAll(data) {
      for (const t of BACKUP_TABLES) {
        const rows = (Array.isArray(data?.[t]) ? data[t] : []).map(({ owner_id, ...r }) => r);
        // 一次送出的每筆欄位要一樣，所以依欄位分組（舊的本機備份每筆欄位可能不同）
        const groups = new Map();
        for (const r of rows) { const k = Object.keys(r).sort().join(','); groups.set(k, [...(groups.get(k) || []), r]); }
        for (const g of groups.values()) {
          for (let i = 0; i < g.length; i += 200) {
            await req(`${t}?on_conflict=id`, { method: 'POST', body: g.slice(i, i + 200), prefer: 'resolution=merge-duplicates,return=minimal' });
          }
        }
      }
    },
  };
}
