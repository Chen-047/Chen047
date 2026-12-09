// 台鐵／捷運票價查詢（交通部 TDX 開放資料）
// - TDX 金鑰放在 Supabase Edge Function Secrets：TDX_CLIENT_ID、TDX_CLIENT_SECRET，網頁端拿不到
// - 只回傳票價，不處理任何訂票付款
// GET ?mode=train&from=台北&to=高雄   → 台鐵各車種全票，standard＝自強號（標準車廂）
// GET ?mode=metro&from=市政府&to=台北車站 → 捷運單程全票（自動判斷台北／桃園／台中／高雄捷運）
const TDX = 'https://tdx.transportdata.tw';
const ID = Deno.env.get('TDX_CLIENT_ID') ?? '';
const SECRET = Deno.env.get('TDX_CLIENT_SECRET') ?? '';
const ALLOWED_ORIGINS = ['https://chen-047.github.io'];
const METRO_SYSTEMS: [string, string][] = [['TRTC', '台北捷運'], ['TYMC', '桃園捷運'], ['TMRT', '台中捷運'], ['KRTC', '高雄捷運'], ['NTMC', '新北捷運']];
// 台鐵車種代碼 → 票價等級（太魯閣、普悠瑪、新自強都是自強號票價）
const TRA_CLASSES: [string, number[]][] = [['自強號', [1, 2, 3, 11]], ['莒光號', [4]], ['區間車', [6, 10, 5]]];

let token = '', tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp) return token;
  const r = await fetch(`${TDX}/auth/realms/TDXConnect/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: ID, client_secret: SECRET }),
  });
  if (!r.ok) throw new Error(`TDX 登入失敗（${r.status}），請確認 Secrets 的 TDX_CLIENT_ID／TDX_CLIENT_SECRET`);
  const j = await r.json();
  token = j.access_token;
  tokenExp = Date.now() + (Number(j.expires_in) - 300) * 1000;
  return token;
}

// 呼叫 TDX：免費帳號有流量限制，每次呼叫間隔至少 1 秒；遇到 429 稍等重試
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let lastCall = 0;
async function tdx(path: string) {
  for (let i = 0; i < 4; i++) {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const r = await fetch(TDX + path, { headers: { authorization: `Bearer ${await getToken()}` } });
    if (r.status === 429) { await sleep(2000 * (i + 1)); continue; }
    if (r.status === 401) { token = ''; continue; }
    if (!r.ok) throw new Error(`TDX 回應 ${r.status}`);
    return r.json();
  }
  throw new Error('TDX 查詢太頻繁，請稍後再試');
}

// 記憶體快取（函式執行期間有效）：車站清單、查過的票價
const cache = new Map<string, { t: number; v: unknown }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(key);
  if (c && Date.now() - c.t < ttlMs) return c.v as T;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}
const DAY = 86400000;

// 站名正規化：臺→台，去掉「（台鐵）」「捷運」「火車站」「車站」「站」
const norm = (s: string) => s.trim().replaceAll('臺', '台')
  .replace(/[（(](台鐵|捷運)[）)]$/, '').replace(/^(台鐵|捷運)/, '').replace(/(火車站|站)$/, '');
type Station = { id: string; name: string };
const findStation = (list: Station[], q: string) => {
  const n = norm(q);
  return list.find((s) => norm(s.name) === n) || list.find((s) => norm(s.name) === n.replace(/車$/, '')) || null;
};

async function traStations(): Promise<Station[]> {
  return cached('tra:stations', 7 * DAY, async () => {
    const j = await tdx('/api/basic/v3/Rail/TRA/Station?$format=JSON&$select=StationID,StationName');
    return j.Stations.map((s: any) => ({ id: s.StationID, name: s.StationName.Zh_tw }));
  });
}
async function metroStations(op: string): Promise<Station[]> {
  return cached(`metro:${op}:stations`, 7 * DAY, async () => {
    const j = await tdx(`/api/basic/v2/Rail/Metro/Station/${op}?$format=JSON&$select=StationID,StationName`);
    return j.map((s: any) => ({ id: s.StationID, name: s.StationName.Zh_tw }));
  });
}

async function trainFare(from: string, to: string) {
  const list = await traStations();
  const a = findStation(list, from), b = findStation(list, to);
  if (!a || !b) return { ok: false, error: `找不到台鐵站「${!a ? from : to}」` };
  if (a.id === b.id) return { ok: false, error: '上下車站相同' };
  const j = await cached(`tra:${a.id}:${b.id}`, DAY, () => tdx(`/api/basic/v3/Rail/TRA/ODFare/${a.id}/to/${b.id}?$format=JSON`));
  // 每個車種取成人全票（TicketType 1、FareClass 1、標準車廂 CabinClass 1），多條路線取最便宜（最短）
  const byType = new Map<number, number>();
  for (const od of j.ODFares ?? []) {
    const f = (od.Fares ?? []).find((x: any) => x.TicketType === 1 && x.FareClass === 1 && (x.CabinClass ?? 1) === 1);
    if (f && (!byType.has(od.TrainType) || f.Price < byType.get(od.TrainType)!)) byType.set(od.TrainType, f.Price);
  }
  const options = TRA_CLASSES.map(([label, types]) => {
    const prices = types.map((t) => byType.get(t)).filter((p): p is number => p != null);
    return prices.length ? { label, price: Math.min(...prices) } : null;
  }).filter(Boolean) as { label: string; price: number }[];
  if (!options.length) return { ok: false, error: '查無票價' };
  return { ok: true, from: a.name, to: b.name, price: options[0].price, label: options[0].label, options, source: 'TDX 台鐵票價' };
}

async function metroFare(from: string, to: string) {
  for (const [op, sys] of METRO_SYSTEMS) {
    const list = await metroStations(op);
    const a = findStation(list, from), b = findStation(list, to);
    if (!a || !b) continue;
    if (a.id === b.id) return { ok: false, error: '上下車站相同' };
    const j = await cached(`metro:${op}:${a.id}:${b.id}`, DAY, () =>
      tdx(`/api/basic/v2/Rail/Metro/ODFare/${op}?$format=JSON&$filter=${encodeURIComponent(`OriginStationID eq '${a.id}' and DestinationStationID eq '${b.id}'`)}`));
    const f = (j[0]?.Fares ?? []).find((x: any) => x.TicketType === 1 && x.FareClass === 1);
    if (!f) return { ok: false, error: '查無票價' };
    return { ok: true, from: a.name, to: b.name, price: f.Price, label: `${sys}單程票`, options: [{ label: '單程票', price: f.Price }], source: `TDX ${sys}票價` };
  }
  return { ok: false, error: `找不到同一條捷運系統的「${from}」和「${to}」` };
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
  // 只接受本站網頁（避免別人拿來消耗 TDX 額度）；沒有 Origin 的直接呼叫也拒絕
  if (!allow) return send({ ok: false, error: 'forbidden' }, 403);
  const u = new URL(req.url);
  const mode = u.searchParams.get('mode');
  const from = (u.searchParams.get('from') ?? '').slice(0, 30);
  const to = (u.searchParams.get('to') ?? '').slice(0, 30);
  if (!from || !to || !['train', 'metro'].includes(mode ?? '')) return send({ ok: false, error: '參數錯誤' }, 400);
  try {
    return send(mode === 'train' ? await trainFare(from, to) : await metroFare(from, to));
  } catch (e) {
    return send({ ok: false, error: String((e as Error).message ?? e) }, 502);
  }
});
