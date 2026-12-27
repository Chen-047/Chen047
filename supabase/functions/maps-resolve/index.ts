// Google 地圖分享短網址還原：maps.app.goo.gl/xxx → 完整的 Google 地圖網址
// （瀏覽器跨網域讀不到轉址後的網址，只能由伺服器跟著轉址走一遍；店名、地址由網頁自己從網址解析）
// GET ?url=https://maps.app.goo.gl/xxxx → { ok, url }
// 只接受 Google 地圖的網址，不會幫忙打開其他網站
const ALLOWED_ORIGINS = ['https://chen-047.github.io'];
const OK_HOST = /^(maps\.app\.goo\.gl|goo\.gl|g\.co|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+|consent\.google\.[a-z.]+)$/;
const UA = 'Mozilla/5.0 (compatible; PMP001-trip-planner/1.0; personal, non-commercial)';

function allowedUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!OK_HOST.test(u.hostname)) return null;
    if ((u.hostname === 'goo.gl' || u.hostname === 'g.co') && !u.pathname.startsWith('/maps')) return null;
    return u;
  } catch { return null; }
}

async function resolve(start: URL) {
  let u = start;
  for (let i = 0; i < 6; i++) {
    // 歐盟同意頁：真正的網址在 continue 參數
    if (u.hostname.startsWith('consent.')) {
      const next = allowedUrl(u.searchParams.get('continue') ?? '');
      if (!next) break;
      u = next; continue;
    }
    if (!/^(maps\.app\.goo\.gl|goo\.gl|g\.co)$/.test(u.hostname)) return u.toString(); // 已經是完整網址
    const r = await fetch(u, { redirect: 'manual', headers: { 'user-agent': UA } });
    const loc = r.headers.get('location');
    await r.body?.cancel();
    if (!loc) break;
    const next = allowedUrl(new URL(loc, u).toString());
    if (!next) break;
    u = next;
  }
  return u.toString();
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
  const start = allowedUrl(new URL(req.url).searchParams.get('url') ?? '');
  if (!start) return send({ ok: false, error: '只接受 Google 地圖的網址' }, 400);
  try {
    return send({ ok: true, url: await resolve(start) });
  } catch (e) {
    return send({ ok: false, error: String((e as Error).message ?? e), temporary: true }, 502);
  }
});
