// 查時刻表：高鐵／台鐵＋捷運的查詢連結（只導向外部網站，不處理任何訂票付款）
// - Google 地圖：官方 Maps URLs 支援帶入起訖點與「大眾運輸」，會一併規劃高鐵／台鐵與捷運轉乘
// - 高鐵、台鐵、各地捷運官網：沒有公開的網址參數，開啟查詢頁並搭配「複製查詢條件」
import { store } from './store.js';
import { hsrFare, fetchFare } from './fares.js';
const tripsOf = (v) => (v.direction === 'round' ? 2 : 1);

const $dialog = document.getElementById('export-dialog');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HOME_KEY = 'pmp001:transit-home';

// 地點文字 → 縣市（依出現的關鍵字判斷）
const CITIES = [
  ['台北', ['台北', '臺北', '南港', '信義', '大安', '中山區', '松山', '士林', '北投', '內湖']],
  ['新北', ['新北', '板橋', '新莊', '三重', '中和', '永和', '新店', '土城', '淡水', '林口']],
  ['桃園', ['桃園', '中壢', '青埔']],
  ['新竹', ['新竹', '竹北']],
  ['苗栗', ['苗栗']],
  ['台中', ['台中', '臺中']],
  ['彰化', ['彰化']],
  ['雲林', ['雲林', '斗六']],
  ['嘉義', ['嘉義']],
  ['台南', ['台南', '臺南']],
  ['高雄', ['高雄', '左營', '鳳山', '駁二', '鹽埕', '前鎮', '苓雅']],
  ['屏東', ['屏東', '墾丁', '恆春']],
  ['宜蘭', ['宜蘭', '羅東', '礁溪']],
  ['花蓮', ['花蓮']],
  ['台東', ['台東', '臺東']],
];
export const cityOf = (text = '') => CITIES.find(([, keys]) => keys.some((k) => text.includes(k)))?.[0] || null;

// 縣市 → 建議的高鐵站／台鐵站
const HSR = { 台北: '台北', 新北: '板橋', 桃園: '桃園', 新竹: '新竹', 苗栗: '苗栗', 台中: '台中', 彰化: '彰化', 雲林: '雲林', 嘉義: '嘉義', 台南: '台南', 高雄: '左營', 屏東: '左營' };
const TRA = { 台北: '台北', 新北: '板橋', 桃園: '桃園', 新竹: '新竹', 苗栗: '苗栗', 台中: '台中', 彰化: '彰化', 雲林: '斗六', 嘉義: '嘉義', 台南: '台南', 高雄: '高雄', 屏東: '屏東', 宜蘭: '宜蘭', 花蓮: '花蓮', 台東: '台東' };
export function guessStation(mode, place) {
  const c = cityOf(place);
  return c ? ((mode === 'hsr' ? HSR : TRA)[c] || '') : '';
}
// 站名 → Google 地圖可辨識的地點
const stationPlace = (mode, s) => (mode === 'hsr' ? `高鐵${s}站` : `${s}火車站`);

// 各地捷運官網
const METRO = {
  台北: { name: '台北捷運', url: 'https://www.metro.taipei/' },
  新北: { name: '台北捷運', url: 'https://www.metro.taipei/' },
  桃園: { name: '桃園捷運', url: 'https://www.tymetro.com.tw/' },
  台中: { name: '台中捷運', url: 'https://www.tmrt.com.tw/' },
  高雄: { name: '高雄捷運', url: 'https://www.krtc.com.tw/' },
};
const RAIL_SITES = {
  hsr: { name: '台灣高鐵官網', url: 'https://www.thsrc.com.tw/', note: '首頁即可查時刻表與票價' },
  train: { name: '台鐵官網', url: 'https://www.railway.gov.tw/tra-tip-web/tip', note: '時刻表查詢、訂票' },
};

const gmap = (origin, destination) => {
  const u = new URL('https://www.google.com/maps/dir/');
  u.search = new URLSearchParams({ api: '1', ...(origin ? { origin } : {}), destination, travelmode: 'transit' });
  return u.href;
};

// 依輸入產生連結與查詢條件文字
export function buildTransit(v) {
  const modeName = v.mode === 'hsr' ? '高鐵' : '台鐵';
  const fromSt = v.fromStation || guessStation(v.mode, v.from);
  const toSt = v.toStation || guessStation(v.mode, v.to);
  const links = [];
  if (v.to) links.push({ name: 'Google 地圖・全程路線', url: gmap(v.from, v.to), note: `${v.from || '目前位置'} → ${v.to}，含${modeName}／捷運轉乘` });
  if (fromSt && v.from) links.push({ name: `Google 地圖・到${modeName}${fromSt}站`, url: gmap(v.from, stationPlace(v.mode, fromSt)), note: '出發地怎麼到車站（捷運、公車）' });
  if (toSt && v.to) links.push({ name: `Google 地圖・${modeName}${toSt}站出發`, url: gmap(stationPlace(v.mode, toSt), v.to), note: '下車後怎麼到目的地（捷運、公車）' });
  const manual = [{ ...RAIL_SITES[v.mode] }];
  const seen = new Set();
  for (const c of [cityOf(v.from), cityOf(v.to)]) {
    const m = METRO[c];
    if (m && !seen.has(m.name)) { seen.add(m.name); manual.push({ ...m, note: `${c}地區捷運的路線、票價與首末班` }); }
  }
  const when = v.date ? `${v.date.replaceAll('-', '/')}${v.time ? ` ${v.time} 後出發` : ''}` : '';
  const text = [modeName, fromSt && toSt ? `${fromSt} → ${toSt}` : '', when, `${v.people} 人`].filter(Boolean).join('｜');
  const warn = [
    v.mode === 'hsr' && v.from && !fromSt ? `「${v.from}」附近沒有高鐵站或無法判斷，請手動填上車站，或改查台鐵。` : '',
    v.mode === 'hsr' && v.to && !toSt ? `「${v.to}」附近沒有高鐵站或無法判斷，請手動填下車站，或改查台鐵。` : '',
    fromSt && toSt && fromSt === toSt ? '上下車站相同，可能不需要搭車，請確認地點。' : '',
  ].filter(Boolean);
  return { fromSt, toSt, links, manual, text, warn };
}

const money = (n) => `NT$ ${n.toLocaleString('zh-TW')}`;
// 去回程顯示來回合計
const total = (fare, people, n = 1) => `${n > 1 ? `單程 ${money(fare)}，來回 ` : ''}<b>${money(fare * n)}</b>／人${people > 1 ? `，${people} 人共 ${money(fare * n * people)}` : ''}`;
function fareLine(v, r) {
  if (v.mode === 'hsr') {
    const fare = hsrFare(r.fromSt, r.toSt);
    return fare ? `<p>💰 標準車廂對號座全票 ${total(fare, v.people, tripsOf(v))}</p>` : '';
  }
  return r.fromSt && r.toSt ? '<p class="muted" data-x="fare">💰 查詢台鐵票價中…</p>' : '';
}
// 台鐵票價（TDX）：查到後填進畫面；回傳標準票價（自強號）
async function fillTrainFare($box, v, r) {
  const el = $box.querySelector('[data-x=fare]');
  if (!el) return null;
  const f = await fetchFare('train', r.fromSt, r.toSt);
  if (!el.isConnected) return f?.price ?? null;
  el.classList.toggle('muted', !f);
  el.innerHTML = f
    ? `💰 ${esc(f.label)}全票 ${total(f.price, v.people, tripsOf(v))}${f.options.length > 1 ? `<br><small class="muted">其他車種：${f.options.slice(1).map((o) => `${esc(o.label)} ${money(o.price)}`).join('、')}</small>` : ''}`
    : '💰 查不到台鐵票價（站名需為台鐵站，例如 台北、新竹），可在台鐵官網查詢後填入費用。';
  return f?.price ?? null;
}

// opts: { record }（從某筆交通打開）或 { direction }
export async function openTransitSearch(festivalId, { record, onSave } = {}) {
  const f = await store.get('festivals', festivalId);
  const venue = [f.city, f.venue].filter(Boolean).join(' ') || f.name;
  const home = localStorage.getItem(HOME_KEY) || '';
  const direction = record?.direction || 'go';
  const mode = record?.mode === 'train' ? 'train' : 'hsr';
  // 已存的「台北（高鐵）」格式 → 站名欄位＋地圖可辨識的車站名稱
  const fromRecord = (txt) => {
    const m = /^(.+?)（(高鐵|台鐵)）$/.exec(txt || '');
    return m ? { place: stationPlace(m[2] === '高鐵' ? 'hsr' : 'train', m[1]), station: m[1] } : { place: txt || '', station: '' };
  };
  const rf = fromRecord(record?.from_place);
  const rt = fromRecord(record?.to_place);
  const v0 = {
    mode,
    direction,
    from: record ? rf.place : (direction === 'back' ? venue : home),
    to: record ? (rt.place || venue) : (direction === 'back' ? home : venue),
    fromStation: rf.station, toStation: rt.station,
    date: record?.depart_at?.slice(0, 10) || (direction === 'back' ? (f.end_date || f.start_date || '') : (f.start_date || '')),
    time: record?.depart_at?.slice(11, 16) || '',
    people: 1,
  };

  $dialog.innerHTML = `
    <form class="export-wrap" onsubmit="return false">
      <h2>🚄 查時刻表：${esc(f.name)}</h2>
      <p class="muted">產生時刻表與路線查詢連結，點了會開新分頁。這裡不處理任何訂票付款。</p>
      <div class="search-grid">
        <label class="field"><span>交通方式</span><select name="mode"><option value="hsr" ${v0.mode === 'hsr' ? 'selected' : ''}>高鐵</option><option value="train" ${v0.mode === 'train' ? 'selected' : ''}>台鐵</option></select></label>
        <label class="field"><span>方向</span><select name="direction"><option value="go" ${direction === 'go' ? 'selected' : ''}>去程</option><option value="back" ${direction === 'back' ? 'selected' : ''}>回程</option><option value="round" ${direction === 'round' ? 'selected' : ''}>去回程</option></select></label>
        <label class="field"><span>出發地（地址、地標或車站）</span><input name="from" value="${esc(v0.from)}" placeholder="例如 台北市信義區 或 台北車站"></label>
        <label class="field"><span>目的地</span><input name="to" value="${esc(v0.to)}"></label>
        <label class="field"><span>上車站（空白＝自動建議）</span><input name="fromStation" data-x="fromSt" value="${esc(v0.fromStation)}"></label>
        <label class="field"><span>下車站（空白＝自動建議）</span><input name="toStation" data-x="toSt" value="${esc(v0.toStation)}"></label>
        <label class="field"><span>日期</span><input type="date" name="date" value="${esc(v0.date)}"></label>
        <label class="field"><span>幾點後出發（選填）</span><input type="time" name="time" value="${esc(v0.time)}"></label>
        <label class="field"><span>人數</span><input type="number" name="people" min="1" max="30" value="${v0.people}"></label>
      </div>
      <div class="search-summary" data-x="summary"></div>
      <h3 class="search-h">路線規劃（自動帶入起訖點）</h3>
      <div class="search-links" data-x="links"></div>
      <h3 class="search-h">時刻表與捷運官網 <small class="muted">（開啟後在網站上輸入條件）</small></h3>
      <div class="copy-row"><code data-x="cond"></code><button type="button" class="small" data-x="copy">📋 複製查詢條件</button></div>
      <div class="search-links" data-x="manual"></div>
      <div class="actions-bar">
        <button type="button" data-x="close">關閉</button>
        <button type="button" class="primary" data-x="save">${record ? '更新這筆交通' : '＋ 記下這班'}</button>
      </div>
    </form>`;

  const $form = $dialog.querySelector('form');
  const read = () => {
    const x = Object.fromEntries(new FormData($form));
    return { ...x, from: x.from.trim(), to: x.to.trim(), fromStation: x.fromStation.trim(), toStation: x.toStation.trim(), people: Math.max(1, Math.floor(Number(x.people) || 1)) };
  };
  const card = (l) => `<a class="search-link" href="${esc(l.url)}" target="_blank" rel="noopener"><b>${esc(l.name)} ↗</b><span class="muted">${esc(l.note)}</span></a>`;
  const draw = () => {
    const v = read();
    const r = buildTransit(v);
    $form.querySelector('[data-x=fromSt]').placeholder = guessStation(v.mode, v.from) || '請填站名';
    $form.querySelector('[data-x=toSt]').placeholder = guessStation(v.mode, v.to) || '請填站名';
    $dialog.querySelector('[data-x=summary]').innerHTML = `
      <p>${v.mode === 'hsr' ? '🚄 高鐵' : '🚆 台鐵'}：<b>${esc(r.fromSt || '?')}</b> → <b>${esc(r.toSt || '?')}</b>${v.date ? `　📅 ${esc(v.date)}${v.time ? ` ${esc(v.time)} 後` : ''}` : ''}　👥 ${v.people} 人</p>
      ${fareLine(v, r)}
      ${r.warn.map((w) => `<p class="error">${esc(w)}</p>`).join('')}`;
    if (v.mode === 'train') fillTrainFare($dialog.querySelector('[data-x=summary]'), v, r);
    $dialog.querySelector('[data-x=links]').innerHTML = r.links.length ? r.links.map(card).join('') : '<p class="muted">請先填目的地。</p>';
    $dialog.querySelector('[data-x=manual]').innerHTML = r.manual.map(card).join('');
    $dialog.querySelector('[data-x=cond]').textContent = r.text;
    return { v, r };
  };
  draw();
  let lastDir = direction;
  $dialog.oninput = (e) => {
    // 去程／去回程是「家 → 活動」，回程相反；方向在這兩組之間切換才對調
    if (e.target.name === 'direction' && (e.target.value === 'back') !== (lastDir === 'back')) {
      const a = $form.elements.from.value; $form.elements.from.value = $form.elements.to.value; $form.elements.to.value = a;
    }
    if (e.target.name === 'direction') lastDir = e.target.value;
    draw();
  };
  $dialog.onclick = async (e) => {
    const btn = e.target.closest('button');
    const x = btn?.dataset.x;
    if (x === 'close') $dialog.close();
    if (x === 'copy') {
      const done = (ok) => { btn.textContent = ok ? '✅ 已複製' : '請手動選取複製'; setTimeout(() => { btn.textContent = '📋 複製查詢條件'; }, 1500); };
      (navigator.clipboard?.writeText($dialog.querySelector('[data-x=cond]').textContent) || Promise.reject()).then(() => done(true), () => done(false));
    }
    if (x === 'save') {
      const { v, r } = draw();
      // 記住家裡（去程出發地／回程目的地），下次預設帶入
      const homeVal = v.direction === 'back' ? v.to : v.from;
      if (homeVal && !record) localStorage.setItem(HOME_KEY, homeVal);
      const values = {
        mode: v.mode, direction: v.direction,
        from_place: r.fromSt ? `${r.fromSt}${v.mode === 'hsr' ? '（高鐵）' : '（台鐵）'}` : v.from,
        to_place: r.toSt ? `${r.toSt}${v.mode === 'hsr' ? '（高鐵）' : '（台鐵）'}` : v.to,
        depart_at: v.date ? `${v.date}T${v.time || '00:00'}` : null,
      };
      // 票價：新增時帶入；更新既有交通時只在還沒填費用時帶入，避免蓋掉自己填的金額
      const fare = v.mode === 'hsr' ? hsrFare(r.fromSt, r.toSt) : (await fetchFare('train', r.fromSt, r.toSt))?.price;
      if (fare && (!record || !record.price)) values.price = fare * tripsOf(v);
      $dialog.close();
      await onSave(values);
    }
  };
  $dialog.showModal();
}
