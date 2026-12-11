// 票價試算
import { CONFIG } from './config.js';
import { carCosts } from './schema.js';
import { store } from './store.js';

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
const fresh = (c) => c && Date.now() - c.t < ((c.ok ?? !!c.price) ? TTL : MISS_TTL);

// 呼叫 Supabase Edge Function；結果（含查不到）存進快取，暫時性錯誤不存、下次再查
async function callFn(name, params, k, pick) {
  if (fresh(cache[k])) return cache[k].ok ?? !!cache[k].price ? cache[k] : null;
  if (!CONFIG.supabase?.url) return null;
  try {
    const u = new URL(`${CONFIG.supabase.url}/functions/v1/${name}`);
    u.search = new URLSearchParams(params);
    const j = await (await fetch(u)).json();
    if (!j.ok && (j.temporary || /頻繁|TDX|forbidden|失敗/.test(j.error || ''))) return null;
    cache = loadCache();
    cache[k] = j.ok ? { ok: true, ...pick(j), t: Date.now() } : { ok: false, error: j.error, t: Date.now() };
    saveCache();
    return j.ok ? cache[k] : null;
  } catch { return null; }
}

// 查台鐵（train，各車種，標準＝自強號）或捷運（metro，單程全票）；回傳 { price, label, options } 或 null
export async function fetchFare(mode, a, b) {
  if (!a || !b || !['train', 'metro'].includes(mode)) return null;
  return callFn('tdx-fare', { mode, from: a, to: b }, keyOf(mode, a, b), (j) => ({ price: j.price, label: j.label, options: j.options }));
}
const cachedFare = (r) => {
  const c = cache[keyOf(r.mode, railStationOf(r.from_place), railStationOf(r.to_place))];
  return c?.price ? c : null;
};

// ---------- 開車 ETC：國道計程收費（小型車） ----------
// 每日每車前 20 公里免費、20～200 公里每公里 1.2 元、超過 200 公里的部分每公里 0.9 元（75 折）
// 連假（國定假日當天，依高公局公告）：單一費率＝全程 75 折每公里 0.9 元、取消 20 公里免費
// 只計國道 1、3、3甲、5 號；國 2、4、6、8、10 號不收費
export function tollFee(km, holiday = false) {
  if (holiday) return Math.round(0.9 * Math.max(0, km));
  return Math.round(1.2 * Math.max(0, Math.min(km, 200) - 20) + 0.9 * Math.max(0, km - 200));
}
const place = (t) => String(t || '').trim();
// 用開放地圖估算出發地 → 目的地走收費國道的公里數（Edge Function「route-km」）
export async function fetchRouteKm(from, to) {
  if (!place(from) || !place(to)) return null;
  return callFn('route-km', { from: place(from), to: place(to) }, keyOf('route', place(from), place(to)), (j) => ({ km: j.freeway_km, total: j.total_km }));
}
// ETC 試算：沒填 ETC 時才算；有填「國道里程」用填的，否則用自動估算的里程
export function etcInfo(r) {
  if (r.mode !== 'car' || Number(r.etc_fee) > 0) return null;
  let km = Number(r.freeway_km);
  const auto = !(km > 0);
  if (auto) km = cache[keyOf('route', place(r.from_place), place(r.to_place))]?.km;
  if (!(km >= 0) || km == null) return null;
  // 去回程：兩趟分開算（通常不同天，各有每日 20 公里免費）
  return { price: tollFee(km, !!r.holiday) * trips(r), km: Math.round(km * 10) / 10, auto };
}

const needsFare = (r) => ['train', 'metro'].includes(r.mode) && !Number(r.price)
  && !fresh(cache[keyOf(r.mode, railStationOf(r.from_place), railStationOf(r.to_place))]);
const needsRoute = (r) => r.mode === 'car'
  && ((!(Number(r.etc_fee) > 0) && !(Number(r.freeway_km) > 0)) || !(Number(r.price) > 0))
  && place(r.from_place) && place(r.to_place) && !fresh(cache[keyOf('route', place(r.from_place), place(r.to_place))]);

// ---------- 開車油錢：總里程 ÷ 油耗 × 油價 ----------
// 油價：中油最新公告牌價（Edge Function「fuel-price」），瀏覽器存 6 小時；活動當天的油價還不知道，用試算當下的牌價
// 油耗：這趟有填就用這趟的，否則用「設定 → 我的車」
const FUEL_KEY = 'pmp001:fuel-price';
const FUEL_TTL = 6 * 3600000;
export const FUEL_LABEL = { 92: '92 無鉛', 95: '95 無鉛', 98: '98 無鉛', diesel: '超級柴油' };
let fuel = (() => { try { return JSON.parse(localStorage.getItem(FUEL_KEY)); } catch { return null; } })();
let vehicle = null;
let vehicleLoaded = false;
export const myVehicle = () => vehicle;

export async function loadFuelPrice() {
  if (fuel && Date.now() - fuel.t < FUEL_TTL) return false;
  if (!CONFIG.supabase?.url) return false;
  try {
    const j = await (await fetch(`${CONFIG.supabase.url}/functions/v1/fuel-price`)).json();
    if (!j.ok) return false;
    fuel = { prices: j.prices, effective: j.effective, t: Date.now() };
    localStorage.setItem(FUEL_KEY, JSON.stringify(fuel));
    return true;
  } catch { return false; }
}
// 重新讀「我的車」（設定頁儲存後也會呼叫）；有變動回傳 true
export async function loadVehicle() {
  const v = (await store.list('vehicles').catch(() => [])).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0] || null;
  const changed = !vehicleLoaded || JSON.stringify(v) !== JSON.stringify(vehicle);
  vehicle = v; vehicleLoaded = true;
  return changed;
}
const fuelPrice = (type) => fuel?.prices?.[type] ?? null;
export const fuelPriceInfo = () => (fuel ? { prices: fuel.prices, effective: fuel.effective } : null);

// 油錢試算：沒填油錢時才算；需要「出發地／目的地」估出的總里程、油耗、油價
export function fuelInfo(r) {
  if (r.mode !== 'car' || Number(r.price) > 0) return null;
  const own = Number(r.fuel_economy) > 0;
  const econ = own ? Number(r.fuel_economy) : Number(vehicle?.fuel_economy);
  const type = vehicle?.fuel_type || '95';
  const km = cache[keyOf('route', place(r.from_place), place(r.to_place))]?.total;
  const p = fuelPrice(type);
  if (!(econ > 0) || !(km > 0) || !(p > 0)) return null;
  const date = fuel.effective ? `${Number(fuel.effective.slice(5, 7))}/${Number(fuel.effective.slice(8, 10))}` : '';
  return {
    price: Math.round((km * trips(r) / econ) * p),
    est: `${Math.round(km * 10) / 10} 公里${trips(r) > 1 ? '×來回' : ''}÷${econ}km/L×${FUEL_LABEL[type]} ${p} 元${date ? `・${date} 牌價` : ''}`,
  };
}
// 開車但沒辦法算油錢的原因（畫面上提示用）
export const fuelMissing = (r) => (vehicleLoaded && r.mode === 'car' && !(Number(r.price) > 0) && !(Number(r.fuel_economy) > 0) && !(Number(vehicle?.fuel_economy) > 0));

// 先查好沒填費用的台鐵／捷運票價、開車的國道里程；有新結果回傳 true（畫面需要重畫）
export async function prefetchFares(records) {
  let changed = false;
  if (records.some((r) => r.mode === 'car')) {
    if (await loadVehicle()) changed = true;
    if (records.some((r) => r.mode === 'car' && !(Number(r.price) > 0)) && await loadFuelPrice()) changed = true;
  }
  for (const r of records) {
    if (needsFare(r) && await fetchFare(r.mode, railStationOf(r.from_place), railStationOf(r.to_place))) changed = true;
    if (needsRoute(r) && await fetchRouteKm(r.from_place, r.to_place)) changed = true;
  }
  return changed;
}

// 交通紀錄的每人票價試算：{ price, label }；沒有填費用時才使用
// 去回程：試算金額算兩趟
export const trips = (r) => (r.direction === 'round' ? 2 : 1);
const roundTag = (r) => (trips(r) > 1 ? '・來回' : '');

export function fareInfo(r) {
  if (r.mode === 'hsr') {
    const price = hsrFare(hsrStationOf(r.from_place), hsrStationOf(r.to_place));
    return price ? { price: price * trips(r), label: `高鐵標準車廂${roundTag(r)}` } : null;
  }
  if (['train', 'metro'].includes(r.mode)) {
    const c = cachedFare(r);
    return c ? { price: c.price * trips(r), label: `${c.label}${roundTag(r)}` } : null;
  }
  return null;
}
export const estimateFare = (r) => fareInfo(r)?.price ?? null;

// 一筆交通的費用明細：填的金額＋試算（ETC、票價）；est 有值代表是試算
export function costParts(r) {
  const parts = carCosts(r).map(([label, price]) => ({ label, price }));
  const gas = fuelInfo(r);
  if (gas && gas.price > 0) parts.unshift({ label: '油錢', price: gas.price, est: gas.est, formula: true });
  const etc = etcInfo(r);
  if (etc && etc.price > 0) parts.push({ label: 'ETC', price: etc.price, est: `國道${etc.auto ? '約 ' : ' '}${etc.km} 公里${trips(r) > 1 ? '×來回' : ''}${r.holiday ? '・連假' : ''}`, formula: true });
  if (!parts.length) {
    const f = fareInfo(r);
    if (f) parts.push({ label: '', price: f.price, est: f.label, perPerson: true });
  }
  return parts;
}
const dollars = (n) => `$${n.toLocaleString('zh-TW')}`;
// 畫面上只顯示「約 $X（試算）」；detail=true 時附上怎麼算的（滑鼠移上去的說明）
export const costText = (r, money = dollars, detail = false) => costParts(r).map((p) => `${p.label ? `${p.label} ` : ''}${p.est
  ? `約 ${money(p.price)}${p.perPerson ? '／人' : ''}（${p.formula && !detail ? '' : p.est}試算）`
  : money(p.price)}`).join('＋');
// 有公式可看時才回傳說明文字
export const costDetail = (r) => (costParts(r).some((p) => p.formula) ? costText(r, dollars, true) : '');
