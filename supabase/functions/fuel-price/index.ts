// 油價：中油公開牌價（汽柴油零售、中油自營站，元／公升），免金鑰
// 來源：https://vipmbr.cpc.com.tw/cpcstn/listpricewebservice.asmx/getCPCMainProdListPrice
// GET → { ok, prices: { '92', '95', '98', diesel }, effective: '2026-12-07' }
const SRC = 'https://vipmbr.cpc.com.tw/cpcstn/listpricewebservice.asmx/getCPCMainProdListPrice';
const ALLOWED_ORIGINS = ['https://chen-047.github.io'];
const NAMES: Record<string, string> = { '92無鉛汽油': '92', '95無鉛汽油': '95', '98無鉛汽油': '98', '超級柴油': 'diesel' };
const TTL = 3 * 3600000; // 牌價每週調整一次，3 小時內直接用記憶體裡的結果
let memo: { t: number; v: unknown } | null = null;

const tag = (row: string, name: string) => row.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]?.trim() ?? '';

async function load() {
  if (memo && Date.now() - memo.t < TTL) return memo.v;
  const r = await fetch(SRC, { headers: { 'user-agent': 'PMP001-trip-planner/1.0 (personal, non-commercial)' } });
  if (!r.ok) throw new Error(`中油牌價讀取失敗（${r.status}）`);
  const xml = await r.text();
  const prices: Record<string, number> = {};
  let effective = '';
  for (const row of xml.match(/<tbTable[\s\S]*?<\/tbTable>/g) ?? []) {
    if (tag(row, '型別名稱') !== '汽柴油零售') continue;
    const k = NAMES[tag(row, '產品名稱')];
    const p = Number(tag(row, '參考牌價'));
    if (!k || !(p > 0) || prices[k]) continue;
    prices[k] = Math.round(p * 10) / 10;
    effective ||= tag(row, '牌價生效時間').slice(0, 10);
  }
  if (!prices['95']) throw new Error('中油牌價格式改變，找不到 95 無鉛汽油');
  const v = { prices, effective };
  memo = { t: Date.now(), v };
  return v;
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
  try {
    return send({ ok: true, ...(await load() as object) });
  } catch (e) {
    return send({ ok: false, error: String((e as Error).message ?? e), temporary: true }, 502);
  }
});
