// 附近美食：用 Google 地圖搜尋活動場地或住房附近的餐廳（只開連結，評分、照片、營業時間看 Google 地圖）
// 看到喜歡的店，按「＋ 記下一間」存進這個活動的美食清單
import { store } from './store.js';

const $dialog = document.getElementById('export-dialog');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 搜尋類別：顯示名稱、Google 地圖搜尋關鍵字、對應美食清單的類型
export const FOOD_CATEGORIES = [
  { name: '全部美食', q: '美食', kind: 'snack' },
  { name: '小吃', q: '小吃', kind: 'snack' },
  { name: '餐廳', q: '餐廳', kind: 'restaurant' },
  { name: '咖啡甜點', q: '咖啡廳 甜點', kind: 'cafe' },
  { name: '早午餐', q: '早午餐', kind: 'brunch' },
  { name: '宵夜', q: '宵夜', kind: 'late_night' },
  { name: '酒吧', q: '酒吧', kind: 'bar' },
];
// 官方 Maps URLs：搜尋「地點 附近 關鍵字」
export const foodSearchUrl = (place, q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place} 附近 ${q}`)}`;
// 美食清單每一筆的地圖連結：店名＋地址
export const foodMapUrl = (r) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([r.name, r.address].filter(Boolean).join(' '))}`;

// 搜尋中心點：活動場地＋這個活動的住房（不含已取消）
async function centers(festivalId) {
  const [f, lodgings] = await Promise.all([store.get('festivals', festivalId), store.list('lodgings')]);
  const venue = [f.city, f.venue].filter(Boolean).join(' ');
  return [
    ...(venue ? [{ label: `🎪 活動場地：${venue}`, place: venue }] : []),
    ...lodgings.filter((r) => r.festival_id === festivalId && r.status !== 'cancelled')
      .map((r) => ({ label: `🏨 住房：${r.name}`, place: r.address || r.name })),
  ];
}

// place：從哪個地點按進來（預設選它）；onAdd(preset)：開新增美食表單
export async function openFoodSearch(festivalId, place, onAdd) {
  const f = await store.get('festivals', festivalId);
  const list = await centers(festivalId);
  if (place && !list.some((c) => c.place === place)) list.unshift({ label: `📍 ${place}`, place });
  const sel = Math.max(0, list.findIndex((c) => c.place === place));

  $dialog.innerHTML = `
    <form class="export-wrap" onsubmit="return false">
      <h2>🍜 附近美食：${esc(f.name)}</h2>
      <p class="muted">點類別會在新分頁打開 Google 地圖，可看評分、照片與營業時間。看到想吃的店，回來按「＋ 記下一間」。</p>
      ${list.length
        ? `<label class="field"><span>搜尋哪裡附近</span><select data-x="center">${list.map((c, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
           <div class="search-links food-links" data-x="links"></div>`
        : '<p class="error">這個活動還沒有填城市／場地，也沒有住房。請先編輯活動填上場地，或新增住房。</p>'}
      <div class="actions-bar">
        <button type="button" data-x="close">關閉</button>
        <button type="button" class="primary" data-x="add">＋ 記下一間</button>
      </div>
    </form>`;

  let kind = 'snack';
  const draw = () => {
    const $links = $dialog.querySelector('[data-x=links]');
    if (!$links) return;
    const c = list[Number($dialog.querySelector('[data-x=center]').value)];
    $links.innerHTML = FOOD_CATEGORIES.map((k) => `<a class="search-link" href="${esc(foodSearchUrl(c.place, k.q))}" target="_blank" rel="noopener" data-kind="${k.kind}">
      <b>${esc(k.name)} ↗</b><span class="muted">${esc(c.place)} 附近</span></a>`).join('');
  };
  draw();
  $dialog.onchange = draw;
  $dialog.onclick = (e) => {
    // 記住最後點的類別，「記下一間」時預先帶入
    const a = e.target.closest('a[data-kind]');
    if (a) kind = a.dataset.kind;
    const x = e.target.closest('button')?.dataset.x;
    if (x === 'close') $dialog.close();
    if (x === 'add') { $dialog.close(); onAdd({ festival_id: festivalId, kind }); }
  };
  $dialog.showModal();
}
