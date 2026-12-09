// 開車路線估算：收費國道里程（給 ETC 試算用）
// - 地點 → 座標：TDX 地理編碼（地址或地標名稱；用 tdx-fare 同一組金鑰）
// - 路線：OSRM 公開路線服務（OpenStreetMap 資料）
// - 只計入計程收費的國道 1、3、3甲、5 號主線；國 2、4、6、8、10 號與交流道匝道不收費
// GET ?from=台北市信義區&to=高雄市駁二藝術特區 → { ok, km, total_km, freeway_km, segments }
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
let lastCall = 0;
async function tdx(path: string) {
  for (let i = 0; i < 4; i++) {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const r = await fetch(TDX + path, { headers: { authorization: `Bearer ${await getToken()}` } });
    if (r.status === 429) { await sleep(2000 * (i + 1)); continue; }
    if (r.status === 401) { token = ''; continue; }
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`地點查詢失敗（TDX ${r.status}）`);
    return r.json();
  }
  throw new Error('TDX 查詢太頻繁，請稍後再試');
}
// TDX 地理編碼：先當地址查，查不到再當地標名稱查；座標格式 POINT (經度 緯度)
const point = (x: any) => {
  const m = /POINT\s*\(\s*([\d.]+)\s+([\d.]+)\s*\)/.exec(String(x?.Geometry ?? ''));
  return m ? { lon: Number(m[1]), lat: Number(m[2]), name: String(x.Address ?? x.Markname ?? x.MarkName ?? '') } : null;
};
async function geocode(q: string) {
  return cached(`geo:${q}`, 30 * DAY, async () => {
    for (const kind of ['Address', 'Markname']) {
      // 地標查詢偶爾回 5xx，當作查不到，繼續下一種方式
      const j = await tdx(`/api/advanced/V3/Map/GeoCode/Coordinate/${kind}/${encodeURIComponent(q)}?$format=JSON`)
        .catch((e) => { if (/頻繁|登入/.test(String(e))) throw e; return []; });
      const p = (Array.isArray(j) ? j : []).map(point).find(Boolean);
      if (p) return p;
    }
    return null;
  });
}

// 地址查不到時，逐步去掉後段文字再試（例如「高雄市鹽埕區大勇路1號駁二」→「高雄市鹽埕區」）
async function geocodeLoose(q: string) {
  const tries = [q, q.replace(/\d+號.*$/, ''), q.replace(/(市|縣)(.{1,3}?(區|鄉|鎮|市)).*$/, '$1$2'), q.replace(/(市|縣).*$/, '$1')];
  for (const t of [...new Set(tries.map((s) => s.trim()).filter(Boolean))]) {
    const g = await geocode(t);
    if (g) return { ...g, query: t };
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
  if (!from || !to) return send({ ok: false, error: '參數錯誤' }, 400);
  try {
    const [a, b] = [await geocodeLoose(from), await geocodeLoose(to)];
    if (!a || !b) return send({ ok: false, error: `找不到地點「${!a ? from : to}」` });
    const r = await cached(`route:${a.lat},${a.lon};${b.lat},${b.lon}`, 30 * DAY, () => route(a, b));
    return send({ ok: true, from: a.query, to: b.query, ...r });
  } catch (e) {
    return send({ ok: false, error: String((e as Error).message ?? e), temporary: true }, 502);
  }
});
