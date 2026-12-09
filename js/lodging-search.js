// 找住房：依預算、人數、房型產生各訂房網站的搜尋連結（只導向外部網站，不處理任何付款）
import { store } from './store.js';

const $dialog = document.getElementById('export-dialog');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `NT$ ${Math.round(n).toLocaleString('zh-TW')}`;
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const nightsBetween = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 86400000) : 0);

// 房型 → 每間可住人數
export const ROOM_TYPES = [
  ['1', '單人房（1 人／間）'],
  ['2', '雙人房（2 人／間）'],
  ['3', '三人房（3 人／間）'],
  ['4', '四人房（4 人／間）'],
  ['6', '多人房／包棟（6 人／間）'],
];
const BUDGET_MODES = [['room_night', '每間每晚'], ['night', '每晚（全部房間）'], ['stay', '整趟總共']];

// 依輸入算出房間數與每晚預算
export function plan({ people, perRoom, budget, mode, checkIn, checkOut }) {
  const rooms = Math.max(1, Math.ceil(people / perRoom));
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  let night = 0; // 每晚、全部房間
  if (budget > 0) {
    if (mode === 'room_night') night = budget * rooms;
    else if (mode === 'night') night = budget;
    else if (nights > 0) night = budget / nights;
  }
  return { rooms, nights, night: Math.floor(night), roomNight: Math.floor(night / rooms) };
}

// 各網站搜尋連結；price 參數為各網站目前網址格式，網站改版可能失效，所以畫面上也會顯示預算數字
export function searchLinks(q, { people, checkIn, checkOut }, p) {
  const dated = checkIn && checkOut && p.nights > 0;
  const enc = encodeURIComponent;
  const booking = new URL('https://www.booking.com/searchresults.zh-tw.html');
  booking.search = new URLSearchParams({
    ss: q, group_adults: people, no_rooms: p.rooms, group_children: 0, selected_currency: 'TWD',
    ...(dated ? { checkin: checkIn, checkout: checkOut } : {}),
    ...(p.night ? { nflt: `price=TWD-0-${p.night}-1` } : {}),
  });
  const agoda = new URL('https://www.agoda.com/zh-tw/search');
  agoda.search = new URLSearchParams({
    textToSearch: q, rooms: p.rooms, adults: people, children: 0, currencyCode: 'TWD',
    ...(dated ? { checkIn, checkOut, los: p.nights } : {}),
  });
  const airbnb = new URL(`https://www.airbnb.com.tw/s/${enc(q)}/homes`);
  airbnb.search = new URLSearchParams({
    adults: people,
    ...(dated ? { checkin: checkIn, checkout: checkOut } : {}),
    ...(p.night ? { price_max: p.night } : {}),
  });
  return [
    { name: 'Booking.com', url: booking.href, note: p.night ? '已帶入人數、房數、日期與每晚價格上限' : '已帶入人數、房數與日期' },
    { name: 'Agoda', url: agoda.href, note: `已帶入人數、房數與日期${p.night ? `；價格請在網站上設為每晚 ${money(p.night)} 以下` : ''}` },
    { name: 'Airbnb', url: airbnb.href, note: p.night ? '已帶入人數、日期與每晚價格上限（適合包棟、民宿）' : '已帶入人數與日期（適合包棟、民宿）' },
    { name: 'Google 地圖', url: `https://www.google.com/maps/search/?api=1&query=${enc(`${q} 住宿`)}`, note: '看住宿位置與距離，點進去可比價' },
  ];
}

// 這些網站的搜尋網址需要站內代碼（城市 ID 等），無法直接帶入條件：
// 開啟訂房首頁，搭配「複製搜尋條件」貼上
export const MANUAL_SITES = [
  { name: 'trivago', url: 'https://www.trivago.com.tw/', note: '比價網站，一次比多家訂房網' },
  { name: 'ezTravel 易遊網', url: 'https://hotel.eztravel.com.tw/', note: '台灣在地平台，國內住宿多' },
  { name: 'Trip.com', url: 'https://tw.trip.com/hotels/', note: '亞洲住宿多，常有折扣' },
  { name: 'Klook', url: 'https://www.klook.com/zh-TW/hotels/', note: '可搭配票券、交通一起訂' },
];

// 給手動網站貼上用的文字
export function conditionText(v, p) {
  const fmt = (d) => d.replaceAll('-', '/');
  return [
    v.q,
    v.checkIn && v.checkOut && p.nights > 0 ? `${fmt(v.checkIn)}–${fmt(v.checkOut)}（${p.nights} 晚）` : '',
    `${v.people} 人 ${p.rooms} 間`,
    p.night ? `每晚 NT$${p.night.toLocaleString('zh-TW')} 以下` : '',
  ].filter(Boolean).join('｜');
}

const KEY = (fid) => `pmp001:lodging-search:${fid}`;

export async function openLodgingSearch(festivalId, onAdd) {
  const f = await store.get('festivals', festivalId);
  const saved = JSON.parse(localStorage.getItem(KEY(festivalId)) || 'null');
  const s = saved || {
    q: [f.venue, f.city].filter(Boolean).join(' ') || f.city || f.name,
    checkIn: f.start_date || '',
    checkOut: f.start_date ? addDays(f.end_date || f.start_date, 1) : '',
    people: 2, perRoom: 2, budget: '', mode: 'room_night',
  };

  $dialog.innerHTML = `
    <form class="export-wrap" data-x="form" onsubmit="return false">
      <h2>🔍 找住房：${esc(f.name)}</h2>
      <p class="muted">產生訂房網站的搜尋連結，點了會開新分頁，在該網站上看房與訂房。這裡不處理任何付款。</p>
      <div class="search-grid">
        <label class="field wide"><span>地點（可改成飯店區域或地標）</span><input name="q" value="${esc(s.q)}" required></label>
        <label class="field"><span>入住日</span><input type="date" name="checkIn" value="${esc(s.checkIn)}"></label>
        <label class="field"><span>退房日</span><input type="date" name="checkOut" value="${esc(s.checkOut)}"></label>
        <label class="field"><span>總人數</span><input type="number" name="people" min="1" max="30" value="${esc(s.people)}"></label>
        <label class="field"><span>房型</span><select name="perRoom">${ROOM_TYPES.map(([v, l]) => `<option value="${v}" ${String(s.perRoom) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>預算（選填）</span><input type="number" name="budget" min="0" step="100" placeholder="例如 3000" value="${esc(s.budget)}"></label>
        <label class="field"><span>預算算法</span><select name="mode">${BUDGET_MODES.map(([v, l]) => `<option value="${v}" ${s.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="search-summary" data-x="summary"></div>
      <h3 class="search-h">自動帶入條件</h3>
      <div class="search-links" data-x="links"></div>
      <h3 class="search-h">更多訂房網站 <small class="muted">（開啟後在網站上輸入條件）</small></h3>
      <div class="copy-row"><code data-x="cond"></code><button type="button" class="small" data-x="copy">📋 複製搜尋條件</button></div>
      <div class="search-links">${MANUAL_SITES.map((l) => `<a class="search-link" href="${esc(l.url)}" target="_blank" rel="noopener">
        <b>${esc(l.name)} ↗</b><span class="muted">${esc(l.note)}</span></a>`).join('')}</div>
      <div class="actions-bar">
        <button type="button" data-x="close">關閉</button>
        <button type="button" class="primary" data-x="add">＋ 記下選好的住房</button>
      </div>
    </form>`;

  const $form = $dialog.querySelector('form');
  const read = () => {
    const v = Object.fromEntries(new FormData($form));
    return {
      q: v.q.trim(), checkIn: v.checkIn, checkOut: v.checkOut,
      people: Math.max(1, Math.floor(Number(v.people) || 1)), perRoom: Number(v.perRoom) || 2,
      budget: v.budget === '' ? '' : Math.max(0, Number(v.budget) || 0), mode: v.mode,
    };
  };
  const draw = () => {
    const v = read();
    localStorage.setItem(KEY(festivalId), JSON.stringify(v));
    const p = plan({ ...v, budget: Number(v.budget) || 0 });
    const badDates = v.checkIn && v.checkOut && p.nights <= 0;
    const needNights = v.budget && v.mode === 'stay' && !p.nights;
    $dialog.querySelector('[data-x=summary]').innerHTML = `
      <p>👥 ${v.people} 人・🛏️ ${p.rooms} 間${p.nights ? `・🌙 ${p.nights} 晚` : ''}</p>
      ${p.night ? `<p>💰 每晚上限 <b>${money(p.night)}</b>${p.rooms > 1 ? `（每間約 ${money(p.roomNight)}）` : ''}${p.nights ? `，整趟約 ${money(p.night * p.nights)}` : ''}；平均每人每晚約 ${money(p.night / v.people)}</p>` : ''}
      ${badDates ? '<p class="error">退房日要晚於入住日，日期先不帶入搜尋。</p>' : ''}
      ${needNights ? '<p class="error">「整趟總共」需要填入住日與退房日才能換算每晚預算。</p>' : ''}`;
    $dialog.querySelector('[data-x=links]').innerHTML = v.q
      ? searchLinks(v.q, v, p).map((l) => `<a class="search-link" href="${esc(l.url)}" target="_blank" rel="noopener">
          <b>${esc(l.name)} ↗</b><span class="muted">${esc(l.note)}</span></a>`).join('')
      : '<p class="muted">請先填地點。</p>';
    $dialog.querySelector('[data-x=cond]').textContent = conditionText(v, p);
  };
  draw();
  $dialog.oninput = draw;
  $dialog.onclick = (e) => {
    const x = e.target.closest('button')?.dataset.x;
    if (x === 'close') $dialog.close();
    if (x === 'copy') {
      const btn = e.target.closest('button');
      const text = $dialog.querySelector('[data-x=cond]').textContent;
      const done = (ok) => { btn.textContent = ok ? '✅ 已複製' : '請手動選取複製'; setTimeout(() => { btn.textContent = '📋 複製搜尋條件'; }, 1500); };
      (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => done(true), () => done(false));
    }
    if (x === 'add') {
      const v = read();
      $dialog.close();
      onAdd({ festival_id: festivalId, ...(v.checkIn ? { check_in: v.checkIn } : {}), ...(v.checkOut ? { check_out: v.checkOut } : {}) });
    }
  };
  $dialog.showModal();
}
