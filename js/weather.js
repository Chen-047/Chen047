// 活動當地天氣：活動開始前 14 天內，用 Open-Meteo（免費、不用金鑰、允許網頁直接呼叫）查每日預報
// 地點：活動城市先對縣市表（不用連網），對不到再用 OpenStreetMap 查城市／場地；座標與預報都存在此瀏覽器
import { osmGeocode } from './fares.js';

const GEO_KEY = 'pmp001:geo';
const WX_KEY = 'pmp001:weather';
const WX_TTL = 3 * 3600 * 1000;   // 預報 3 小時更新一次
const MISS_TTL = 30 * 60 * 1000;  // 查不到時 30 分鐘後再試
export const WX_DAYS = 14;        // 開始前幾天內顯示

// 縣市政府附近的座標（天氣用，不需要很精準）
const COUNTY = {
  台北市: [25.0375, 121.5637], 新北市: [25.012, 121.4657], 桃園市: [24.9936, 121.301], 台中市: [24.1477, 120.6736],
  台南市: [22.9999, 120.227], 高雄市: [22.6273, 120.3014], 基隆市: [25.1276, 121.7392], 新竹市: [24.8138, 120.9675],
  新竹縣: [24.8387, 121.0177], 苗栗縣: [24.5602, 120.8214], 彰化縣: [24.0518, 120.5161], 南投縣: [23.9609, 120.9719],
  雲林縣: [23.7092, 120.4313], 嘉義市: [23.4801, 120.4491], 嘉義縣: [23.4518, 120.2555], 屏東縣: [22.5519, 120.5487],
  宜蘭縣: [24.7021, 121.7378], 花蓮縣: [23.9872, 121.6015], 台東縣: [22.7583, 121.1444], 澎湖縣: [23.5711, 119.5793],
  金門縣: [24.4493, 118.3767], 連江縣: [26.1602, 119.9517],
};

const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 空間不夠就不存 */ } };
const today = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); // 台灣日期
const addDays = (d, n) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const placeOf = (f) => String(f.city || '').trim() || String(f.venue || '').trim();

// 這個活動要不要顯示天氣：開始前 14 天內，到結束那天為止
export function inRange(f) {
  if (!f.start_date || !placeOf(f)) return false;
  const t = today();
  return f.start_date <= addDays(t, WX_DAYS) && (f.end_date || f.start_date) >= t;
}

function countyOf(q) {
  const s = q.replace(/臺/g, '台');
  const hit = Object.keys(COUNTY).find((k) => s.includes(k) || s.startsWith(k.slice(0, 2)));
  return hit ? COUNTY[hit] : null;
}

// 回傳 [座標或 null, 這次有沒有新寫入快取]
async function coords(f) {
  const q = placeOf(f);
  const geo = load(GEO_KEY);
  if (geo[q]?.ll) return [geo[q].ll, false];
  if (geo[q] && Date.now() - geo[q].t < MISS_TTL) return [null, false];
  let ll = countyOf(q);
  if (!ll) {
    for (const s of [q, f.venue && `${q} ${f.venue}`].filter(Boolean)) {
      const c = await osmGeocode(s);
      if (c) { ll = c.slice(1).split(',').map(Number); break; }
    }
  }
  geo[q] = ll ? { ll, t: Date.now() } : { t: Date.now() };
  store(GEO_KEY, geo);
  return [ll, true];
}

const wxKey = (ll) => ll.map((n) => n.toFixed(2)).join(',');

// 背景查詢；查到新資料時回傳 true（畫面要重畫）
const pending = new Map();
export function prefetchWeather(list) {
  const jobs = list.filter(inRange).map((f) => {
    const q = placeOf(f);
    if (!pending.has(q)) pending.set(q, fetchFor(f).finally(() => pending.delete(q)));
    return pending.get(q);
  });
  return Promise.all(jobs).then((r) => r.some(Boolean));
}

async function fetchFor(f) {
  const [ll, fresh] = await coords(f);
  if (!ll) return fresh;
  const k = wxKey(ll);
  const cache = load(WX_KEY);
  const hit = cache[k];
  if (hit && Date.now() - hit.t < (hit.daily ? WX_TTL : MISS_TTL)) return false;
  let daily = null;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${ll[0]}&longitude=${ll[1]}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTaipei&forecast_days=16`;
    const r = await fetch(u);
    if (r.ok) daily = (await r.json()).daily || null;
  } catch { /* 沒網路就下次再查 */ }
  // 只留還沒過的日子，避免越存越多
  for (const [kk, v] of Object.entries(cache)) if (Date.now() - v.t > 2 * 86400000) delete cache[kk];
  cache[k] = daily ? { t: Date.now(), daily } : { t: Date.now() };
  store(WX_KEY, cache);
  return true;
}

// 天氣代碼（WMO）→ 圖示與文字
function describe(code) {
  if (code === 0) return ['sun', '晴'];
  if (code <= 2) return ['cloud-sun', '晴時多雲'];
  if (code === 3) return ['cloud', '陰'];
  if (code <= 48) return ['cloud-fog', '霧'];
  if (code <= 57) return ['cloud-drizzle', '毛毛雨'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['cloud-rain', code === 65 || code === 82 ? '大雨' : '雨'];
  if (code <= 77 || code === 85 || code === 86) return ['cloud-snow', '雪'];
  return ['cloud-lightning', '雷雨'];
}

// 讀快取（同步）：
//   null              → 不在顯示範圍
//   { loading: true } → 還在查
//   { missing: true } → 查不到地點或預報
//   { days: [...] }   → 活動期間每天的預報（最多 4 天），還太遠時 days 是空的
export function weatherFor(f) {
  if (!inRange(f)) return null;
  const q = placeOf(f);
  const g = load(GEO_KEY)[q];
  if (!g) return { loading: true };
  if (!g.ll) return { missing: true };
  const w = load(WX_KEY)[wxKey(g.ll)];
  if (!w) return { loading: true };
  if (!w.daily) return { missing: true };
  const d = w.daily;
  const from = f.start_date < today() ? today() : f.start_date;
  const to = f.end_date || f.start_date;
  const days = d.time.map((date, i) => ({ date, i })).filter(({ date }) => date >= from && date <= to).slice(0, 4).map(({ date, i }) => {
    const [icon, text] = describe(d.weather_code[i]);
    return { date, icon, text, hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max[i] ?? null };
  });
  return { days };
}
