// 貼上 Google 地圖連結自動填店名、地址
// - 完整網址：/maps/place/店名/@…、/maps/search/店名、?q=店名,地址
// - 分享短網址（maps.app.goo.gl）：瀏覽器讀不到轉址，交給 Edge Function「maps-resolve」還原成完整網址
// - 手機分享時常會連店名、地址一起貼上（網址前面的文字），有的話優先用
// - 店家連結通常只有店名和座標：用座標向 OpenStreetMap（Nominatim）反查地址，可能是附近門牌
import { CONFIG } from './config.js';

const URL_RE = /https?:\/\/[^\s<>"']+/i;
const SHORT = /^(maps\.app\.goo\.gl|goo\.gl|g\.co)$/i;
const ADDR = /[市縣區鄉鎮村里路街巷弄號段樓]|\d{3,}/;
const LATLNG = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/;
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const dec = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };

// 「店名, 地址」切成兩段（台灣地址常以郵遞區號或縣市開頭）
function splitNameAddr(s) {
  const t = clean(s);
  if (!t || LATLNG.test(t)) return {};
  const i = t.search(/[,，]\s*/);
  if (i > 0) {
    const name = clean(t.slice(0, i)); const addr = clean(t.slice(i + 1));
    return ADDR.test(addr) ? { name, address: addr } : { name: t };
  }
  return ADDR.test(t) && /\d/.test(t) && /[路街號]/.test(t) ? { address: t } : { name: t };
}

// 從完整的 Google 地圖網址取出店名、地址
export function parseMapsUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return {}; }
  if (!/google\./i.test(u.hostname) && !/^maps\./i.test(u.hostname)) return {};
  const m = u.pathname.match(/\/maps\/(?:place|search)\/([^/]+)/);
  const q = u.searchParams.get('q') || u.searchParams.get('query') || '';
  const out = {};
  if (q) Object.assign(out, splitNameAddr(q));
  if (m) {
    const p = splitNameAddr(dec(m[1]));
    out.name ||= p.name; out.address ||= p.address;
  }
  return out;
}

// 網址裡的座標：!3d緯度!4d經度 是店家位置（優先），@緯度,經度 是地圖畫面中心
export function coordsFromUrl(raw) {
  const s = String(raw || '');
  const pin = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const at = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  let q = '';
  try { q = new URL(s).searchParams.get('q') || ''; } catch { /* 不是網址 */ }
  const m = pin || at || q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]); const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

// Nominatim 回傳的地址欄位 → 台灣習慣的寫法（郵遞區號＋縣市＋區＋路＋號）
export function formatTwAddress(a = {}) {
  const city = a.city || a.county || a.state || '';
  const district = a.city_district || a.suburb || a.town || a.district || '';
  const road = a.road || a.pedestrian || '';
  if (!city || !road) return '';
  const no = a.house_number ? `${a.house_number}${/號$/.test(a.house_number) ? '' : '號'}` : '';
  return `${a.postcode || ''}${city}${district && !city.includes(district) ? district : ''}${road}${no}`;
}

async function reverseAddress({ lat, lng }) {
  try {
    const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=zh-TW&lat=${lat}&lon=${lng}`;
    const r = await fetch(u, { signal: AbortSignal.timeout?.(8000) });
    if (!r.ok) return '';
    return formatTwAddress((await r.json()).address);
  } catch { return ''; }
}

// 分享文字：網址前面的店名／地址（一行一個，或用「·」分開）
function parseShareText(text, url) {
  const before = text.slice(0, text.indexOf(url)).split(/\n|·|｜|\|/).map(clean).filter(Boolean);
  if (!before.length) return {};
  const out = { name: before[0] };
  const addr = before.slice(1).find((s) => ADDR.test(s));
  if (addr) out.address = addr;
  return out;
}

export const hasMapsLink = (text) => { const m = String(text || '').match(URL_RE); return !!m && /goo\.gl|g\.co\/|google\.[a-z.]+\/maps|maps\.google\./i.test(m[0]); };

// 回傳 { name, address, url }；查不到店名時 name 為空
export async function readMapsLink(text) {
  const raw = String(text || '');
  const url = (raw.match(URL_RE) || [])[0];
  if (!url) throw new Error('找不到網址，請貼上 Google 地圖的分享連結');
  const fromText = parseShareText(raw, url);
  let full = url;
  let host = '';
  try { host = new URL(url).hostname; } catch { throw new Error('網址格式不對'); }
  if (SHORT.test(host)) {
    // 分享文字已經有店名時，短網址讀不到也沒關係
    try {
      if (!CONFIG.supabase?.url) throw new Error('短網址需要連上伺服器才能讀取');
      const res = await fetch(`${CONFIG.supabase.url}/functions/v1/maps-resolve?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout?.(10000) });
      const j = await res.json().catch(() => ({}));
      if (!j.ok || !j.url) throw new Error(j.error || '讀不到這個連結，請手動填寫');
      full = j.url;
    } catch (e) {
      if (!fromText.name) throw new Error(e.name === 'TimeoutError' ? '連結讀取逾時，請再試一次或手動填寫' : e.message);
    }
  }
  const fromUrl = parseMapsUrl(full);
  const name = fromText.name || fromUrl.name || '';
  let address = fromText.address || fromUrl.address || '';
  let approx = false;
  if (!address) {
    const c = coordsFromUrl(full);
    if (c) { address = await reverseAddress(c); approx = !!address; }
  }
  if (!name && !address) throw new Error('這個連結裡沒有店名，請手動填寫');
  return { name, address, approx, url: full };
}
