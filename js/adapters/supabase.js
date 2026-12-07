// Supabase 後端：M2（2026/12/31）串接時啟用
// 介面與 local.js 完全相同，app 其他部分不需修改。
// 使用 Supabase REST (PostgREST)，不需安裝 SDK、不需建置工具。

export function createSupabaseAdapter({ url, anonKey }) {
  if (!url || !anonKey) throw new Error('請在 js/config.js 填入 Supabase url 與 anonKey');
  const base = `${url.replace(/\/$/, '')}/rest/v1`;
  let accessToken = null; // M2：登入後填入使用者 JWT，配合 RLS 僅本人可讀寫

  async function req(path, { method = 'GET', body, prefer } = {}) {
    const res = await fetch(`${base}/${path}`, {
      method,
      headers: {
        apikey: anonKey,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  }
  const eq = (v) => `eq.${encodeURIComponent(v)}`;

  return {
    name: 'supabase',
    setAccessToken(t) { accessToken = t; },
    list: (t) => req(`${t}?select=*`),
    get: async (t, id) => (await req(`${t}?id=${eq(id)}&select=*`))[0] || null,
    create: async (t, row) => (await req(t, { method: 'POST', body: row, prefer: 'return=representation' }))[0],
    update: async (t, id, patch) => (await req(`${t}?id=${eq(id)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }))[0],
    remove: (t, id) => req(`${t}?id=${eq(id)}`, { method: 'DELETE' }),
    removeWhere: (t, k, v) => req(`${t}?${k}=${eq(v)}`, { method: 'DELETE' }),
    async exportAll() { throw new Error('請用 Supabase 後台匯出'); },
    async importAll() { throw new Error('請用 Supabase 後台匯入'); },
  };
}
