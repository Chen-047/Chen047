// 登入：Supabase Auth（Email + 密碼），直接呼叫 REST API，不需 SDK
// - 勾「保持登入」：登入資訊存在此瀏覽器（localStorage），下次打開不用再輸入
//   不勾：只存在這個分頁（sessionStorage），關掉分頁就登出
// - 快到期時自動用 refresh token 續期；多個分頁共用同一份登入，不會互相踢掉
// - 資料權限由資料庫 RLS 控制：只能讀寫自己帳號的資料
import { CONFIG } from './config.js';

const KEY = 'pmp001:session';
const EMAIL_KEY = 'pmp001:last-email';
const enabled = CONFIG.backend === 'supabase';
const base = enabled ? `${CONFIG.supabase.url.replace(/\/$/, '')}/auth/v1` : '';
const rest = enabled ? `${CONFIG.supabase.url.replace(/\/$/, '')}/rest/v1` : '';

function readStored() {
  for (const [st, keep] of [[localStorage, true], [sessionStorage, false]]) {
    try { const v = JSON.parse(st.getItem(KEY) || 'null'); if (v) return [v, keep]; } catch { /* 壞掉的資料當作沒有 */ }
  }
  return [null, true];
}
let [session, persist] = readStored();
let refreshing = null;

// 別的分頁續期或登出時，跟著換成同一份登入資訊
// （refresh token 只能用一次，拿舊的去續期會被伺服器判定為重複使用而登出）
addEventListener('storage', (e) => {
  if (e.key !== KEY || e.storageArea !== localStorage) return;
  try { session = JSON.parse(e.newValue || 'null'); } catch { session = null; }
  persist = true;
});

const MESSAGES = {
  invalid_credentials: '帳號或密碼錯誤',
  email_not_confirmed: '這個 Email 尚未驗證',
  over_request_rate_limit: '嘗試太多次，請稍後再試',
  over_email_send_rate_limit: '寄信太頻繁，請稍後再試',
  same_password: '新密碼不能和舊密碼相同',
  weak_password: '密碼太簡單，請至少 8 個字元',
  user_not_found: '找不到這個帳號',
};

async function call(path, { method = 'POST', body, token } = {}) {
  const res = await fetch(`${base}/${path}`, {
    method,
    headers: {
      apikey: CONFIG.supabase.anonKey,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.error_code || data.error;
    const msg = MESSAGES[code] || (/Invalid login/i.test(data.error_description || data.msg || '') ? MESSAGES.invalid_credentials : null);
    throw Object.assign(new Error(msg || data.msg || data.error_description || `登入服務錯誤（${res.status}）`), { status: res.status, code });
  }
  return data;
}

function save(s) {
  if (s && !s.expires_at && s.expires_in) s.expires_at = Math.floor(Date.now() / 1000) + s.expires_in;
  session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, user: { id: s.user?.id, email: s.user?.email } } : null;
  store();
}
function store() {
  const [keep, drop] = persist ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
  drop.removeItem(KEY);
  if (session) keep.setItem(KEY, JSON.stringify(session));
  else keep.removeItem(KEY);
}

async function refresh() {
  // 另一個分頁可能剛續期過：先看存的是不是比較新，是的話直接用
  const [stored] = readStored();
  if (stored?.refresh_token && stored.refresh_token !== session?.refresh_token && stored.expires_at - 60 > Date.now() / 1000) {
    session = stored; return;
  }
  if (!session?.refresh_token) { save(null); return; }
  refreshing ||= call('token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } })
    .then(save)
    .catch((e) => { if (e.status >= 400 && e.status < 500) save(null); else throw e; }) // 網路斷線時保留，下次再試
    .finally(() => { refreshing = null; });
  return refreshing;
}

// 忘記密碼信的連結會回到網站並在網址 # 後帶 access_token&type=recovery
function readRecoveryLink() {
  const h = location.hash;
  if (!h.includes('access_token=')) return false;
  const p = new URLSearchParams(h.slice(1));
  if (!p.get('access_token')) return false;
  save({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: Number(p.get('expires_in')) || 3600, user: {} });
  history.replaceState(null, '', location.pathname + location.search + '#/settings');
  return p.get('type') === 'recovery';
}

// 信裡的連結過期或已經用過時，Supabase 會帶 #error=...&error_code=otp_expired 回來：換回首頁，給一句說明
function readLinkError() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.get('error') && !p.get('error_code')) return '';
  history.replaceState(null, '', location.pathname + location.search + '#/');
  return '這個連結已經過期或用過了，請重新寄一次';
}

export const auth = {
  enabled,
  recovering: enabled && readRecoveryLink(),
  linkError: readLinkError(),
  loginRequired: true, // 登入保護開關（存在資料庫 app_settings，讀不到時一律視為開啟）
  get user() { return session?.user || null; },
  get signedIn() { return !!session; },
  // 訪客模式：登入保護暫停中、且沒有登入
  get guest() { return enabled && !session && this.loginRequired === false; },

  async loadSettings() {
    try {
      const token = session ? await this.getToken() : null;
      const res = await fetch(`${rest}/app_settings?select=login_required`, {
        headers: { apikey: CONFIG.supabase.anonKey, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const rows = await res.json();
      this.loginRequired = !(res.ok && rows[0] && rows[0].login_required === false);
    } catch {
      this.loginRequired = true;
    }
  },
  async setLoginRequired(value) {
    const res = await fetch(`${rest}/app_settings?id=eq.1`, {
      method: 'PATCH',
      headers: {
        apikey: CONFIG.supabase.anonKey, Authorization: `Bearer ${await this.getToken()}`,
        'Content-Type': 'application/json', Prefer: 'return=representation',
      },
      body: JSON.stringify({ login_required: value }),
    });
    const rows = await res.json().catch(() => []);
    if (!res.ok || !rows.length) throw new Error('沒有權限更改這個設定（只有網站主人帳號可以）');
    this.loginRequired = value;
  },

  get lastEmail() { return localStorage.getItem(EMAIL_KEY) || ''; },
  async signIn(email, password, remember = true) {
    const s = await call('token?grant_type=password', { body: { email, password } });
    persist = remember;
    save(s);
    if (remember) localStorage.setItem(EMAIL_KEY, email); else localStorage.removeItem(EMAIL_KEY);
  },
  async signOut() {
    const token = session?.access_token;
    save(null);
    if (token) await call('logout', { token }).catch(() => {});
  },
  // 給資料庫請求用：快過期（1 分鐘內）就先續期
  async getToken() {
    if (!session) return null;
    if (session.expires_at - 60 < Date.now() / 1000) await refresh();
    return session?.access_token || null;
  },
  async forceRefresh() { await refresh(); return session?.access_token || null; },
  clear() { save(null); },
  async loadUser() {
    const token = await this.getToken();
    if (!token) return;
    const u = await call('user', { method: 'GET', token });
    session.user = { id: u.id, email: u.email };
    store();
  },
  async changePassword(password) {
    await call('user', { method: 'PUT', body: { password }, token: await this.getToken() });
  },
  async sendReset(email) {
    const back = location.origin + location.pathname;
    await call(`recover?redirect_to=${encodeURIComponent(back)}`, { body: { email } });
  },
};
