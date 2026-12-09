// 票價試算
import { CONFIG } from './config.js';

// 高鐵：標準車廂對號座全票（新台幣／人），依台灣高鐵一般票價表（2026 年適用版本），雙向同價
// 來源：https://www.thsrc.com.tw/ArticleContent/743c51ac-124d-4b1a-a57b-1fd820848032
// 票價調整時只要改這張表
export const HSR_STATIONS = ['南港', '台北', '板橋', '桃園', '新竹', '苗栗', '台中', '彰化', '雲林', '嘉義', '台南', '左營'];
const HSR_TABLE = {
  南港: [40, 70, 200, 330, 480, 750, 870, 970, 1120, 1390, 1530],
  台北: [40, 160, 290, 430, 700, 820, 930, 1080, 1350, 1490],
  板橋: [130, 260, 400, 670, 790, 900, 1050, 1320, 1460],
  桃園: [130, 280, 540, 670, 780, 920, 1190, 1330],
  新竹: [140, 410, 540, 640, 790, 1060, 1200],
  苗栗: [270, 390, 500, 640, 920, 1060],
  台中: [130, 230, 380, 650, 790],
  彰化: [110, 250, 530, 670],
  雲林: [150, 420, 560],
  嘉義: [280, 410],
  台南: [140],
};

const norm = (s) => s.replaceAll('臺', '台');

// 兩站間的高鐵票價；站名不在表內回傳 null
export function hsrFare(a, b) {
  if (!a || !b) return null;
  let i = HSR_STATIONS.indexOf(norm(a));
  let j = HSR_STATIONS.indexOf(norm(b));
  if (i < 0 || j < 0 || i === j) return null;
  if (i > j) [i, j] = [j, i];
  return HSR_TABLE[HSR_STATIONS[i]][j - i - 1];
}

// 從交通紀錄的地點文字解析高鐵站名：「台北（高鐵）」「高鐵台北站」「台北站」「台北」
export function hsrStationOf(text) {
  const t = norm(String(text || '').trim()).replace(/[（(]高鐵[）)]$/, '').replace(/^高鐵/, '').replace(/高鐵站$|站$/, '');
  return HSR_STATIONS.includes(t) ? t : null;
}

// ---------- 台鐵／捷運：透過 Supabase Edge Function「tdx-fare」查交通部 TDX 票價 ----------
// TDX 金鑰只放在 Supabase 後端；查過的結果存在瀏覽器（票價很少變動，30 天後重查）
const CACHE_KEY = 'pmp001:fare-cache';
const TTL = 30 * 86400000, MISS_TTL = 86400000;
const loadCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { return {}; } };
let cache = loadCache();
const saveCache = () => localStorage.setItem(CACHE_KEY, JSON.stringify(cache));

// 交通紀錄地點 → 站名：「台北（台鐵）」「台北火車站」「捷運市政府站」→ 台北、市政府
export const railStationOf = (text) => norm(String(text || '').trim())
  .replace(/[（(](台鐵|捷運)[）)]$/, '').replace(/^(台鐵|捷運)/, '').replace(/(火車站|站)$/, '') || null;
const keyOf = (mode, a, b) => `${mode}:${a}>${b}`;
const fresh = (c) => c && Date.now() - c.t < (c.price ? TTL : MISS_TTL);

// 查台鐵（train，各車種，標準＝自強號）或捷運（metro，單程全票）；回傳 { price, label, options } 或 null
export async function fetchFare(mode, a, b) {
  if (!a || !b || !['train', 'metro'].includes(mode)) return null;
  const k = keyOf(mode, a, b);
  if (fresh(cache[k])) return cache[k].price ? cache[k] : null;
  if (!CONFIG.supabase?.url) return null;
  try {
    const u = new URL(`${CONFIG.supabase.url}/functions/v1/tdx-fare`);
    u.search = new URLSearchParams({ mode, from: a, to: b });
    const j = await (await fetch(u)).json();
    // 流量限制、網路錯誤等暫時性問題不記下來，下次再查
    if (!j.ok && /頻繁|TDX|forbidden/.test(j.error || '')) return null;
    cache = loadCache();
    cache[k] = j.ok ? { price: j.price, label: j.label, options: j.options, t: Date.now() } : { price: null, error: j.error, t: Date.now() };
    saveCache();
    return j.ok ? cache[k] : null;
  } catch { return null; }
}
const cachedFare = (r) => {
  const c = cache[keyOf(r.mode, railStationOf(r.from_place), railStationOf(r.to_place))];
  return c?.price ? c : null;
};

// 沒填費用的台鐵／捷運先查好票價；有新結果回傳 true（畫面需要重畫）
export async function prefetchFares(records) {
  const todo = records.filter((r) => ['train', 'metro'].includes(r.mode) && !Number(r.price)
    && !fresh(cache[keyOf(r.mode, railStationOf(r.from_place), railStationOf(r.to_place))]));
  let changed = false;
  for (const r of todo) { if (await fetchFare(r.mode, railStationOf(r.from_place), railStationOf(r.to_place))) changed = true; }
  return changed;
}

// 交通紀錄的每人票價試算：{ price, label }；沒有填費用時才使用
export function fareInfo(r) {
  if (r.mode === 'hsr') {
    const price = hsrFare(hsrStationOf(r.from_place), hsrStationOf(r.to_place));
    return price ? { price, label: '高鐵標準車廂' } : null;
  }
  if (['train', 'metro'].includes(r.mode)) {
    const c = cachedFare(r);
    return c ? { price: c.price, label: c.label } : null;
  }
  return null;
}
export const estimateFare = (r) => fareInfo(r)?.price ?? null;
