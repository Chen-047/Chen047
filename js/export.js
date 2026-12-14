// 匯出行程：彙整一場活動的住房、交通與費用分攤，輸出成圖片或 PDF
import { store } from './store.js';
import { TABLES, optionLabel, typeLabel, parkingText } from './schema.js';
import { costParts, costText, prefetchFares } from './fares.js';

const $dialog = document.getElementById('export-dialog');
const $print = document.getElementById('print-area');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opt = (table, key, v) => optionLabel(TABLES[table].fields.find((f) => f.key === key), v);
const money = (n) => `NT$ ${Math.round(n).toLocaleString('zh-TW')}`;
const fmtDT = (d) => (d ? d.replace('T', ' ').slice(0, 16).replace(/ 00:00$/, '') : ''); // 00:00 代表沒填時間
const APP_VERSION = document.querySelector('meta[name=app-version]')?.content || 'dev';
const today = () => new Date().toISOString().slice(0, 10);

// 交通方式預設：自己開車、其他 → 大家平分；買票的 → 每人各付
const SHARED_MODES = ['car', 'other'];

export async function openExport(festivalId) {
  const [f, lodgingsAll, transportsAll, foodsAll, subsAll] = await Promise.all([
    store.get('festivals', festivalId), store.list('lodgings'), store.list('transports'), store.list('foods'), store.list('sub_events'),
  ]);
  const subs = subsAll.filter((r) => r.festival_id === festivalId)
    .sort((a, b) => (a.start_at || '9999').localeCompare(b.start_at || '9999'));
  // 美食只把餐費列入分攤，不放進行程卡片
  const foods = foodsAll.filter((r) => r.festival_id === festivalId && Number(r.budget) > 0);
  const lodgings = lodgingsAll.filter((r) => r.festival_id === festivalId && r.status !== 'cancelled')
    .sort((a, b) => (a.check_in || '9999').localeCompare(b.check_in || '9999'));
  const transports = transportsAll.filter((r) => r.festival_id === festivalId)
    .sort((a, b) => (a.depart_at || '9999').localeCompare(b.depart_at || '9999'));
  await prefetchFares(transports, f?.city); // 台鐵／捷運票價、開車國道里程（查過的會直接用快取）

  // 費用項目：每筆可切換「平分」或「每人各付」
  const items = [
    ...lodgings.map((r) => ({ label: `住房・${r.name}`, price: Number(r.price) || 0, split: true })),
    // 開車拆成油錢、停車費、ETC 各一筆
    ...transports.flatMap((r) => {
      const base = `交通・${opt('transports', 'direction', r.direction)} ${typeLabel('transports', 'mode', r)}`;
      const parts = costParts(r);
      return (parts.length ? parts : [{ label: '', price: 0 }]).map((p) => {
        const k = p.est ? `${p.label}試算` : p.label;
        return { label: k ? `${base}・${k}` : base, price: p.price, split: SHARED_MODES.includes(r.mode) };
      });
    }),
    // 小活動：填的是每人費用，預設每人各付
    ...subs.filter((r) => Number(r.price) > 0).map((r) => ({ label: `小活動・${r.name}`, price: Number(r.price), split: false })),
    // 餐費：填的是每人預算，預設每人各付
    ...foods.map((r) => ({ label: `餐費・${r.name}`, price: Number(r.budget), split: false })),
  ];
  const state = { friends: 0, ticket: 0, items };

  $dialog.innerHTML = `
    <div class="export-wrap">
      <h2>匯出行程：${esc(f.name)}</h2>
      <div class="export-controls">
        <label class="field"><span>同行朋友人數（不含自己）</span>
          <input type="number" min="0" max="50" step="1" value="0" data-x="friends"></label>
        <label class="field"><span>門票或其他每人費用（選填）</span>
          <input type="number" min="0" step="1" placeholder="例如 3200" data-x="ticket"></label>
        ${items.length ? `<div class="field"><span>每筆費用怎麼算</span>
          ${items.map((it, i) => `<div class="split-row">
            <span>${esc(it.label)}　${it.price ? money(it.price) : '<span class="muted">未填費用</span>'}</span>
            <select data-i="${i}">
              <option value="split" ${it.split ? 'selected' : ''}>大家平分</option>
              <option value="each" ${it.split ? '' : 'selected'}>每人各付</option>
            </select></div>`).join('')}
          <small class="muted">「每人各付」表示填的金額是一個人的費用，例如一張高鐵票。</small></div>`
          : '<p class="muted">這場還沒有住房或交通資料，可先到活動頁面新增。</p>'}
      </div>
      <div class="export-preview" id="export-preview"></div>
      <div class="actions-bar">
        <button type="button" data-x="close">關閉</button>
        <button type="button" data-x="pdf">存成 PDF</button>
        <button type="button" class="primary" data-x="png">下載圖片</button>
      </div>
    </div>`;

  const $preview = $dialog.querySelector('#export-preview');
  const draw = () => { $preview.innerHTML = card(f, lodgings, transports, state, subs); };
  draw();

  $dialog.oninput = (e) => {
    const t = e.target;
    if (t.dataset.x === 'friends') state.friends = Math.max(0, Math.floor(Number(t.value) || 0));
    if (t.dataset.x === 'ticket') state.ticket = Math.max(0, Number(t.value) || 0);
    if (t.dataset.i != null) state.items[t.dataset.i].split = t.value === 'split';
    draw();
  };
  $dialog.onclick = async (e) => {
    const x = e.target.closest('button')?.dataset.x;
    if (x === 'close') $dialog.close();
    if (x === 'png') await downloadPng(e.target, $preview.firstElementChild, `${f.name}-行程.png`);
    if (x === 'pdf') printPdf($preview.firstElementChild);
  };
  $dialog.showModal();
}

// 費用試算：平分 → 金額 ÷ 人數；每人各付 → 金額就是每人的
export function calcShares(state) {
  const people = state.friends + 1;
  const rows = state.items.filter((it) => it.price > 0).map((it) => ({
    ...it,
    perPerson: it.split ? it.price / people : it.price,
    total: it.split ? it.price : it.price * people,
  }));
  if (state.ticket > 0) rows.push({ label: '門票／其他', price: state.ticket, split: false, perPerson: state.ticket, total: state.ticket * people });
  return {
    people, rows,
    perPerson: rows.reduce((s, r) => s + r.perPerson, 0),
    total: rows.reduce((s, r) => s + r.total, 0),
  };
}

function card(f, lodgings, transports, state, subs) {
  const c = calcShares(state);
  const range = f.start_date ? (f.end_date && f.end_date !== f.start_date ? `${f.start_date} ～ ${f.end_date}` : f.start_date) : '日期未定';
  const place = [f.city, f.venue].filter(Boolean).join('・');
  return `<div class="export-card">
    <div class="ec-head">
      <div class="ec-brand"><img src="icons/favicon-64.png" alt="" width="22" height="22">人生紀錄・行程表</div>
      <h1>${esc(f.name)}</h1>
      <p>📅 ${esc(range)}${place ? `　📍 ${esc(place)}` : ''}</p>
      <p>👥 共 ${c.people} 人（我${state.friends ? ` + 朋友 ${state.friends} 人` : ''}）</p>
    </div>
    ${subs.length ? `<h2>🎟️ 小活動</h2>
    ${subs.map((r) => `<div class="ec-item">
      <b>${esc(r.name)}</b>（${esc(typeLabel('sub_events', 'kind', r))}）
      <div>${esc(fmtDT(r.start_at) || '時間未定')}　${esc(String(r.place || '').trim() || '主活動場地')}${Number(r.price) > 0 ? `　每人 ${money(r.price)}` : ''}</div>
    </div>`).join('')}` : ''}
    <h2>🏨 住房</h2>
    ${lodgings.length ? lodgings.map((r) => `<div class="ec-item">
      <b>${esc(r.name)}</b>（${esc(opt('lodgings', 'status', r.status))}）
      <div>${esc(r.check_in || '?')} 入住 → ${esc(r.check_out || '?')} 退房${r.price ? `　${money(r.price)}` : ''}</div>
      ${r.address ? `<div class="ec-sub">${esc(r.address)}</div>` : ''}
      ${r.cancel_deadline ? `<div class="ec-sub">免費取消至 ${esc(r.cancel_deadline)}</div>` : ''}
    </div>`).join('') : '<p class="ec-sub">尚未規劃</p>'}
    <h2>🚄 交通</h2>
    ${transports.length ? transports.map((r) => `<div class="ec-item">
      <b>${esc(opt('transports', 'direction', r.direction))}・${esc(typeLabel('transports', 'mode', r))}</b>（${esc(opt('transports', 'status', r.status))}）
      <div>${esc(fmtDT(r.depart_at) || '時間未定')}　${esc(r.from_place || '?')} → ${esc(r.to_place || '?')}　${esc(costText(r, money))}</div>
      ${r.mode === 'car' && parkingText(r.parking_place) ? `<div class="ec-sub">🅿️ 停車：${esc(parkingText(r.parking_place))}</div>` : ''}
    </div>`).join('') : '<p class="ec-sub">尚未規劃</p>'}
    <h2>💰 費用分攤</h2>
    ${c.rows.length ? `<table>
      <thead><tr><th>項目</th><th>金額</th><th>算法</th><th>每人</th></tr></thead>
      <tbody>${c.rows.map((r) => `<tr><td>${esc(r.label)}</td><td>${money(r.price)}</td>
        <td>${r.split ? `÷ ${c.people} 人` : '每人各付'}</td><td>${money(r.perPerson)}</td></tr>`).join('')}</tbody>
      <tfoot>
        <tr><td colspan="3">每人應付</td><td>${money(c.perPerson)}</td></tr>
        <tr class="ec-sub"><td colspan="3">全部總花費（${c.people} 人）</td><td>${money(c.total)}</td></tr>
      </tfoot></table>
      <p class="ec-sub">金額四捨五入到元，加總可能差 1～2 元。</p>`
    : '<p class="ec-sub">還沒有填任何費用。</p>'}
    <div class="ec-foot">產生日期 ${today()}</div>
  </div>`;
}

// 圖片：第一次使用時才載入 html2canvas（js/vendor，MIT 授權）
function loadHtml2canvas() {
  if (window.html2canvas) return Promise.resolve(window.html2canvas);
  return new Promise((resolve, reject) => {
    const s = Object.assign(document.createElement('script'), { src: `js/vendor/html2canvas.min.js?v=${APP_VERSION}` });
    s.onload = () => resolve(window.html2canvas);
    s.onerror = () => reject(new Error('圖片工具載入失敗'));
    document.head.appendChild(s);
  });
}

async function downloadPng(btn, el, filename) {
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = '產生中…';
  // 複製到畫面外完整繪製，避免對話框捲動把卡片截掉
  const holder = Object.assign(document.createElement('div'), { className: 'export-offscreen' });
  holder.appendChild(el.cloneNode(true));
  document.body.appendChild(holder);
  try {
    const h2c = await loadHtml2canvas();
    const canvas = await h2c(holder.firstElementChild, { scale: 2, backgroundColor: '#ffffff' });
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const file = new File([blob], filename, { type: 'image/png' });
    // 手機：用分享選單（可存到相簿或傳 LINE）；電腦：直接下載
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ files: [file], title: filename }).catch(() => {});
    } else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
      document.body.appendChild(a); // 部分瀏覽器要掛在頁面上才會套用檔名
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } catch (e) {
    alert(`圖片產生失敗：${e.message}`);
  } finally {
    holder.remove();
    btn.disabled = false; btn.textContent = label;
  }
}

// PDF：用瀏覽器的列印功能，選「另存為 PDF」
function printPdf(el) {
  $print.innerHTML = '';
  $print.appendChild(el.cloneNode(true));
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); $print.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}
