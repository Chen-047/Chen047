// 開車路線估算：收費國道里程（給 ETC 試算用）
// - 地點 → 座標：TDX 地理編碼（地址或地標名稱；用 tdx-fare 同一組金鑰）；
//   查不到就加上活動所在縣市（near）再查，最後退回用縣市本身估算，並在回傳的 note 說明是用哪裡估的；
//   店名、地標 TDX 常查不到，網頁會改在瀏覽器查 OpenStreetMap，再用「@緯度,經度」送座標過來
//   （OpenStreetMap 的 Nominatim、Photon 都不接受雲端主機呼叫，只能從使用者的瀏覽器查）
// - 路線：OSRM 公開路線服務（OpenStreetMap 資料）
// - 只計入計程收費的國道 1、3、3甲、5 號主線；國 2、4、6、8、10 號與交流道匝道不收費
// GET ?from=台北市信義區&to=高雄市駁二藝術特區[&near=高雄市] → { ok, km, total_km, freeway_km, segments, note? }
//     from、to 也可以是「@緯度,經度」
const UA = 'PMP001-trip-planner/1.0 (personal, non-commercial)';
const ALLOWED_ORIGINS = ['https://chen-047.github.io'];
// 收費國道：依 OSM 道路編號（ref）或名稱判斷
const TOLL_REF = /(^|[;\s])(國道?\s*(1|3|3甲|5)號?|國1|國3|國3甲|國5)($|[;\s])/;
const TOLL_NAME = /中山高速公路|福爾摩沙高速公路|蔣渭水高速公路|臺北聯絡線|台北聯絡線|五股楊梅高架/;

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const cache = new Map<string, { t: number; v: unknown }>();
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(key);
  if (c && Date.now() - c.t < ttl) return c.v as T;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}
const DAY = 86400000;

// TDX 登入（金鑰在 Supabase Secrets，和 tdx-fare 共用）
const TDX = 'https://tdx.transportdata.tw';
let token = '', tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp) return token;
  const r = await fetch(`${TDX}/auth/realms/TDXConnect/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: Deno.env.get('TDX_CLIENT_ID') ?? '', client_secret: Deno.env.get('TDX_CLIENT_SECRET') ?? '' }),
  });
  if (!r.ok) throw new Error(`TDX 登入失敗（${r.status}）`);
  const j = await r.json();
  token = j.access_token;
  tokenExp = Date.now() + (Number(j.expires_in) - 300) * 1000;
  return token;
}
// TDX 地理編碼有使用額度：被限流（429）時先停用 10 分鐘，回傳暫時性錯誤（網頁會改用瀏覽器查座標）
let lastCall = 0, tdxPausedUntil = 0;
class Busy extends Error {}
async function tdx(path: string) {
  if (Date.now() < tdxPausedUntil) throw new Busy('TDX 暫停中');
  for (let i = 0; i < 2; i++) {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const r = await fetch(TDX + path, { headers: { authorization: `Bearer ${await getToken()}` } });
    if (r.status === 429) { if (i === 0) { await sleep(1500); continue; } break; }
    if (r.status === 401) { token = ''; continue; }
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`地點查詢失敗（TDX ${r.status}）`);
    return r.json();
  }
  tdxPausedUntil = Date.now() + 600000;
  throw new Busy('TDX 查詢太頻繁');
}
// TDX 地理編碼：先當地址查，查不到再當地標名稱查；座標格式 POINT (經度 緯度)
const point = (x: any) => {
  const m = /POINT\s*\(\s*([\d.]+)\s+([\d.]+)\s*\)/.exec(String(x?.Geometry ?? ''));
  return m ? { lon: Number(m[1]), lat: Number(m[2]), name: String(x.Address ?? x.Markname ?? x.MarkName ?? ''), src: 'tdx' } : null;
};
// 回傳 undefined 代表 TDX 暫時不能用（不快取，之後再查）；null 代表確定查不到
async function geocode(q: string): Promise<{ lat: number; lon: number; name: string; src: string } | null | undefined> {
  const c = cache.get(`geo:${q}`);
  if (c && Date.now() - c.t < 30 * DAY) return c.v as any;
  for (const kind of ['Address', 'Markname']) {
    let j: unknown;
    try {
      j = await tdx(`/api/advanced/V3/Map/GeoCode/Coordinate/${kind}/${encodeURIComponent(q)}?$format=JSON`);
    } catch (e) {
      if (e instanceof Busy || /登入/.test(String(e))) return undefined;
      j = []; // 地標查詢偶爾回 5xx，當作查不到，繼續下一種方式
    }
    const p = (Array.isArray(j) ? j : []).map(point).find(Boolean);
    if (p) { cache.set(`geo:${q}`, { t: Date.now(), v: p }); return p; }
  }
  cache.set(`geo:${q}`, { t: Date.now(), v: null });
  return null;
}

// TDX 暫時不能用（額度用完、限流）時記下來，回傳暫時性錯誤，讓網頁改用瀏覽器查 OpenStreetMap 再送座標過來
let unavailable = false;
const exact = async (q: string) => {
  const t = await geocode(q);
  if (t === undefined) unavailable = true;
  return t ?? null;
};
// 網頁已經查好座標時直接用：「@緯度,經度」
const coord = (q: string) => {
  const m = /^@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(q);
  return m ? { lat: Number(m[1]), lon: Number(m[2]), name: q, src: 'browser' } : null;
};

// 依序嘗試：原文 → 加上活動縣市 → 逐步去掉後段文字（例如「高雄市鹽埕區大勇路1號駁二」→「高雄市鹽埕區」）→ 只用活動縣市
// approx=true 代表沒找到原本的地點，是用比較大的範圍估的
async function geocodeLoose(q: string, near = '') {
  const c = coord(q);
  if (c) return { ...c, query: q, approx: false };
  const g = await exact(q);
  if (g) return { ...g, query: q, approx: false };
  if (near && !q.includes(near)) {
    const n = await exact(`${near} ${q}`);
    if (n) return { ...n, query: `${near} ${q}`, approx: false };
  }
  const tries = [q.replace(/\d+號.*$/, ''), q.replace(/(市|縣)(.{1,3}?(區|鄉|鎮|市)).*$/, '$1$2'), q.replace(/(市|縣).*$/, '$1'), near];
  for (const t of [...new Set(tries.map((s) => s.trim()).filter((s) => s && s !== q))]) {
    const l = await exact(t);
    if (l) return { ...l, query: t, approx: true };
  }
  return null;
}

async function route(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const u = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false&steps=true`;
  const r = await fetch(u, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`路線查詢失敗（${r.status}）`);
  const j = await r.json();
  if (j.code !== 'Ok' || !j.routes?.[0]) throw new Error('找不到開車路線');
  const rt = j.routes[0];
  let toll = 0;
  const seg = new Map<string, number>();
  for (const leg of rt.legs) {
    for (const s of leg.steps) {
      const ref = String(s.ref ?? ''), name = String(s.name ?? '');
      const isToll = TOLL_REF.test(ref) || TOLL_NAME.test(name);
      if (isToll) toll += s.distance;
      if (isToll || /高速公路|國道|快速道路/.test(name + ref)) {
        const k = `${ref || '-'}｜${name || '-'}｜${isToll ? '收費' : '不收費'}`;
        seg.set(k, (seg.get(k) ?? 0) + s.distance);
      }
    }
  }
  return {
    total_km: Math.round(rt.distance / 100) / 10,
    freeway_km: Math.round(toll / 100) / 10,
    segments: [...seg].map(([k, m]) => ({ road: k, km: Math.round(m / 100) / 10 })),
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const allow = ALLOWED_ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': allow ? origin : ALLOWED_ORIGINS[0],
    'access-control-allow-headers': 'apikey, authorization, content-type',
    vary: 'origin',
  };
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  const send = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (!allow) return send({ ok: false, error: 'forbidden' }, 403);
  const u = new URL(req.url);
  const from = (u.searchParams.get('from') ?? '').trim().slice(0, 60);
  const to = (u.searchParams.get('to') ?? '').trim().slice(0, 60);
  const near = (u.searchParams.get('near') ?? '').trim().slice(0, 30);
  if (!from || !to) return send({ ok: false, error: '參數錯誤' }, 400);
  try {
    unavailable = false;
    const [a, b] = [await geocodeLoose(from), await geocodeLoose(to, near)];
    if ((!a || !b) && unavailable) return send({ ok: false, error: '地點查詢服務忙碌中，請稍後再試', temporary: true }, 503);
    if (!a || !b) return send({ ok: false, error: `找不到地點「${!a ? from : to}」` });
    const r = await cached(`route:${a.lat},${a.lon};${b.lat},${b.lon}`, 30 * DAY, () => route(a, b));
    const note = [[from, a], [to, b]].filter(([, g]) => (g as any).approx)
      .map(([q, g]) => `找不到「${q}」，以「${(g as any).query}」估算`).join('；');
    // retry：查詢服務當時忙碌、只好用比較粗略的地點估算，網頁端隔天再重查
    return send({ ok: true, from: a.query, to: b.query, ...r, via: { from: (a as any).src, to: (b as any).src }, approx: { from: !!(a as any).approx, to: !!(b as any).approx }, ...(note ? { note } : {}), ...(note && unavailable ? { retry: true } : {}) });
  } catch (e) {
    return send({ ok: false, error: String((e as Error).message ?? e), temporary: true }, 502);
  }
});
