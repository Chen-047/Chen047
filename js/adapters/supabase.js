// Supabase 後端：M2（2026/12/31）串接時啟用
// 介面與 local.js 完全相同，app 其他部分不需修改。
// 使用 Supabase REST (PostgREST)，不需安裝 SDK、不需建置工具。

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
    return res.status === 204 ? null : res.json();
  }
  const eq = (v) => `eq.${encodeURIComponent(v)}`;

  return {
    name: 'supabase',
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
