// 主程式：hash 路由 + 各頁面 + 共用表單
import { store } from './store.js';
import { TABLES, optionLabel, typeLabel, parkingUrl, driveUrl, parkingList, parkingText, remindOff } from './schema.js';
import { openExport } from './export.js';
import { openLodgingSearch } from './lodging-search.js';
import { openTransitSearch } from './transit-search.js';
import { costText, costDetail, prefetchFares, fuelMissing, routeNote, loadVehicle, myVehicle, fuelPriceInfo, FUEL_LABEL, loadFuelPrice } from './fares.js';
import { openFoodSearch, foodMapUrl } from './food-search.js';
import { openOnboarding, onboardingSeen, tourActive } from './onboarding.js';
import { initTheme } from './theme.js';
import { icon } from './icons.js';
import { suggestions, byOrder, progress } from './checklist.js';
import { prefetchWeather, weatherFor } from './weather.js';
import { budgetStatus } from './budget.js';
import { calendarEvents, gcalUrl, icsFile, monthWeeks, shiftMonth, eventsByDay } from './calendar.js';
import { readMapsLink } from './maps-link.js';
import { nextSteps } from './nextsteps.js';
import { ME, CATEGORIES, categoryLabel, members, parseNames, summary, settleText } from './expenses.js';
import { viewShare } from './share.js';
import { SEARCH_TABLES, KIND_LABEL, buildIndex, search, snippet } from './search.js';
import { planCopy, bumpName, nextYearSameWeekday, COPY_PARTS, tidyPatch, recapList, dismissRecap, endedOn } from './lifecycle.js';
import { auth } from './auth.js';

const $app = document.getElementById('app');
const $dialog = document.getElementById('form-dialog');
const $banner = document.getElementById('banner');

// ---------- 小工具 ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const field = (table, key) => TABLES[table].fields.find((f) => f.key === key);
const opt = (table, key, v) => optionLabel(field(table, key), v);
const today = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); // 台灣日期
const fmtDate = (d) => (d ? d.replace('T', ' ').slice(0, 16).replace(/ 00:00$/, '') : '—'); // 00:00 代表沒填時間
const byDate = (k) => (a, b) => (a[k] || '9999').localeCompare(b[k] || '9999');
const parkingLink = (place) => (place ? `<a class="parking" href="${esc(parkingUrl(place))}" target="_blank" rel="noopener">${icon('parking')}附近停車場</a>` : '');
// 附近美食：開對話框選類別，搜尋 Google 地圖
const foodLink = (fid, place) => (place ? `<button type="button" class="link-btn" data-action="find-food" data-id="${esc(fid)}" data-place="${esc(place)}">${icon('utensils')}附近美食</button>` : '');
const link = (url, text = '連結') => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : '');
const daysUntil = (d) => Math.round((new Date(d) - new Date(today())) / 86400000);
// 票根日期章：月／日＋星期，只用在日期上
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
function stub(d, size = '') {
  const cls = `stub${size ? ` ${size}` : ''}`;
  if (!d) return `<span class="${cls} tbd"><span class="stub-d">未定</span></span>`;
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return `<span class="${cls}"><span class="stub-m">${m}月</span><span class="stub-d">${day}</span><span class="stub-w">週${WEEK[new Date(y, m - 1, day).getDay()]}</span></span>`;
}
// 天氣：每天一個小方塊（圖示、高低溫、降雨機率）；降雨機率高時提醒帶雨具
function weatherHtml(f, { compact = false } = {}) {
  const w = weatherFor(f);
  if (!w) return '';
  if (w.loading) return '<span class="muted">天氣查詢中…</span>';
  if (w.missing) return '<span class="muted">查不到這個地點的天氣</span>';
  if (!w.days.length) return '<span class="muted">預報還沒出來，活動前幾天再來看</span>';
  const wet = w.days.some((d) => d.rain >= 50);
  return `<span class="wx-list">${w.days.map((d) => `<span class="wx" title="${esc(d.date)} ${esc(d.text)}">${icon(d.icon)}${compact ? '' : `<span class="wx-date">${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8))}</span>`}<span>${esc(d.text)}</span><span class="wx-temp">${d.lo}–${d.hi}°</span>${d.rain != null ? `<span class="wx-rain">${icon('umbrella')}${d.rain}%</span>` : ''}</span>`).join('')}</span>${wet ? '<span class="wx-tip">可能下雨，記得帶雨具</span>' : ''}`;
}
// 清單進度：3／8 ＋細長進度條
const checkProgress = (items) => {
  const { done, total } = progress(items);
  return total ? `<span class="check-progress" title="行前清單完成 ${done} 項，共 ${total} 項">${icon('list-checks')}<span>清單 ${done}／${total}</span><span class="bar" aria-hidden="true"><i style="width:${Math.round((done / total) * 100)}%"></i></span></span>` : '';
};
const planMark = (f) => (f.planning ? '<span class="plan-mark">規劃中</span>' : '');
// 預算進度：每人估算花費／每人預算＋進度條；超出預算時變色
const nt = (n) => `NT$${Math.round(n).toLocaleString('zh-TW')}`;
function budgetHtml(f, data, { compact = false } = {}) {
  const b = budgetStatus(f, data);
  const setBtn = (text) => `<button type="button" class="link-btn" data-edit="festivals" data-id="${esc(f.id)}">${text}</button>`;
  const who = b.people > 1 ? `<span class="muted">住房、開車由 ${b.people} 人平分</span>` : '';
  const miss = b.missing ? `<span class="muted">還有 ${b.missing} 筆住房／交通沒填費用</span>` : '';
  if (!b.budget) {
    if (compact) return '';
    return `<span class="budget">${b.spent ? `<span>目前估算每人約 <b>${nt(b.spent)}</b></span>` : '<span class="muted">還沒有費用</span>'}${setBtn('設定預算')}${who}${miss}</span>`;
  }
  const left = b.budget - b.spent;
  const pct = Math.min(100, Math.round(b.ratio * 100));
  return `<span class="budget${b.over ? ' over' : ''}" title="每人估算 ${nt(b.spent)}，預算 ${nt(b.budget)}">
    <span class="budget-amt">${icon('wallet')}每人約 <b>${nt(b.spent)}</b>／預算 ${nt(b.budget)}</span>
    <span class="bar${compact ? '' : ' budget-bar'}" aria-hidden="true"><i style="width:${pct}%"></i></span>
    <span class="budget-left">${b.over ? `超出 ${nt(-left)}` : `還剩 ${nt(left)}`}</span>
    ${compact ? '' : who + miss}</span>`;
}

function festivalRange(f) {
  if (!f.start_date) return '日期未定';
  return f.end_date && f.end_date !== f.start_date ? `${f.start_date} ～ ${f.end_date}` : f.start_date;
}

// ---------- 路由 ----------
const routes = [
  [/^#?\/?$/, viewDashboard],
  [/^#\/festivals$/, viewFestivals],
  [/^#\/festivals\/(.+)$/, viewFestivalDetail],
  [/^#\/records$/, viewRecords],
  [/^#\/plans$/, viewPlans],
  [/^#\/settings$/, viewSettings],
  [/^#\/tour-demo$/, viewTourDemo],
  [/^#\/search(?:\?q=(.*))?$/, viewSearch],
  [/^#\/calendar(?:\?m=(\d{4}-\d{2}))?$/, viewCalendar],
];

async function render() {
  // 分享連結：朋友不用登入，只顯示唯讀行程
  const share = location.hash.match(/^#\/share\/([^/?]+)/);
  document.body.classList.toggle('shared', !!share);
  if (share) {
    $banner.hidden = true;
    try { $app.innerHTML = await viewShare(share[1], render); }
    catch (e) { $app.innerHTML = `<p class="error">載入失敗：${esc(e.message)}</p>`; }
    return;
  }
  // 訪客模式下每次換頁都重新確認開關，主人重新開啟保護後會立刻回到登入畫面
  if (auth.enabled && !auth.signedIn) await auth.loadSettings();
  const paused = auth.enabled && !auth.loginRequired;
  $banner.hidden = !paused;
  $banner.innerHTML = paused ? `${icon('unlock')}登入保護已暫停（測試模式）：知道網址的人都能看到和修改資料。${auth.signedIn ? '<a href="#/settings">到設定重新開啟</a>' : '<a href="#/login">登入</a>'}` : '';
  if (location.hash === '#/login' && auth.signedIn) { location.hash = '#/'; return; }
  // 未登入且需要登入（或主動要登入）：只顯示登入畫面
  const showLogin = auth.enabled && !auth.signedIn && (!auth.guest || location.hash === '#/login');
  document.body.classList.toggle('logged-out', showLogin);
  if (showLogin) { $app.innerHTML = viewLogin(); return; }
  await tidyEnded();
  const hash = location.hash || '#/';
  document.querySelector('.search-btn')?.classList.toggle('active', hash.startsWith('#/search'));
  document.querySelectorAll('nav a').forEach((a) => {
    const target = a.getAttribute('href');
    a.classList.toggle('active', target === '#/' ? hash === '#/' : hash.startsWith(target) || (target === '#/festivals' && hash.startsWith('#/calendar')));
  });
  for (const [re, view] of routes) {
    const m = hash.match(re);
    if (m) {
      const loading = setTimeout(() => { $app.innerHTML = '<p class="muted">載入中…</p>'; }, 150);
      try { $app.innerHTML = await view(...m.slice(1)); }
      catch (e) {
        if (e.auth) { auth.clear(); auth.loginRequired = true; loginNotice = e.message; return render(); }
        $app.innerHTML = `<p class="error">載入失敗：${esc(e.message)}</p>`;
      }
      finally { clearTimeout(loading); }
      maybeOnboarding(); // 第一次看到主畫面（包含剛登入）時打開新手導引
      return;
    }
  }
  $app.innerHTML = '<p>找不到頁面</p>';
}
// 換頁（含手機按返回）時關掉還開著的視窗，免得視窗蓋在新頁面上
// 表單填到一半就先問；不離開的話把網址放回去（pushState 不會再觸發 hashchange），視窗和內容都不動
window.addEventListener('hashchange', (e) => {
  if ($dialog.open && $dialog.dirty?.() && !confirm('還沒儲存，確定要離開？')) {
    e.stopImmediatePropagation();
    history.pushState(null, '', e.oldURL);
    return;
  }
  for (const d of document.querySelectorAll('dialog[open]')) d.close('cancel');
  render();
});

// ---------- 頁面：登入 ----------
let loginNotice = '';
function viewLogin() {
  const notice = loginNotice; loginNotice = '';
  return `<section class="card login-card">
    <img class="login-icon" src="icons/icon-192.png" alt="" width="96" height="96">
    <h1>登入人生紀錄</h1>
    ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
    <form data-form="login">
      <label class="field"><span>Email</span><input type="email" name="email" autocomplete="username" value="${esc(auth.lastEmail)}" required></label>
      <label class="field"><span>密碼</span><input type="password" name="password" autocomplete="current-password" required></label>
      <label class="check-line"><input type="checkbox" name="remember" checked><span>保持登入<small class="muted">下次打開不用再輸入；共用電腦請取消勾選</small></span></label>
      <p class="error" data-msg></p>
      <button class="primary" type="submit">登入</button>
      <button type="button" class="linkish" data-action="forgot">忘記密碼？</button>
    </form>
    <p class="muted">這是個人網站，不開放註冊。</p>
  </section>`;
}

// ---------- 頁面：總覽 ----------
// 結束的活動自動整理：確定參加 → 已參加、移出規劃中（每次開網站做一次）
let tidied = false;
async function tidyEnded() {
  if (tidied) return;
  tidied = true;
  try {
    for (const f of await store.list('festivals')) {
      const patch = tidyPatch(f, today());
      if (patch) await store.save('festivals', f.id, patch);
    }
  } catch { /* 整理失敗不影響畫面，下次開網站再試 */ }
}

// 總覽：最近結束的活動，提醒寫參加紀錄（關注中的先問有沒有去）
function recapSection(list) {
  if (!list.length) return '';
  return `<section class="card recap">
    <h2>活動結束了</h2>
    <ul class="recap-list">${list.map((f) => `<li>
      <div><a href="#/festivals/${esc(f.id)}"><b>${esc(f.name)}</b></a><small class="muted">${esc(endedOn(f))} 結束</small></div>
      <span class="btn-row">${f.status === 'done'
        ? `<button class="small" data-action="recap-write" data-id="${esc(f.id)}">${icon('star')}寫參加紀錄</button>`
        : `<span class="muted">有去嗎？</span><button class="small" data-action="recap-went" data-id="${esc(f.id)}">有去</button><button class="small" data-action="recap-skip" data-id="${esc(f.id)}">沒去</button>`}
        <button class="small linkish" data-action="recap-dismiss" data-id="${esc(f.id)}">不用了</button></span>
    </li>`).join('')}</ul>
  </section>`;
}

async function viewDashboard() {
  const [festivals, lodgings, transports, checks, records] = await Promise.all(['festivals', 'lodgings', 'transports', 'checklist_items', 'attendances'].map((t) => store.list(t)));
  const fName = Object.fromEntries(festivals.map((f) => [f.id, f.name]));
  const upcoming = festivals.filter((f) => f.status !== 'skip' && (f.end_date || f.start_date || '9999') >= today()).sort(byDate('start_date'));

  // 關鍵日期：Phase 2 推播會用同一份邏輯（掃描 remind: true 欄位）；不去的活動底下的也不列
  const keyDates = [];
  const skipped = new Set(festivals.filter((f) => remindOff('festivals', f)).map((f) => f.id));
  for (const [table, rows] of [['festivals', festivals], ['lodgings', lodgings], ['transports', transports]]) {
    for (const r of rows) {
      if (skipped.has(table === 'festivals' ? r.id : r.festival_id)) continue;
      for (const f of TABLES[table].fields.filter((x) => x.remind)) {
        if (r[f.key] && r[f.key] >= today() && !remindOff(table, r, f.key)) {
          keyDates.push({ date: r[f.key], what: f.label, who: table === 'festivals' ? r.name : `${fName[r.festival_id] || ''}・${TABLES[table].label}`, fid: table === 'festivals' ? r.id : r.festival_id });
        }
      }
    }
  }
  keyDates.sort(byDate('date'));
  const [next, ...later] = upcoming;
  if (next) { const here = location.hash; prefetchWeather([next]).then((changed) => { if (changed && location.hash === here) render(); }); }
  const dayText = (n) => (n === 0 ? '今天' : `${n} 天`);

  return `
    <h1>總覽</h1>
    ${next ? hero(next, checks.filter((c) => c.festival_id === next.id)) : ''}
    ${recapSection(recapList(festivals, records, today()))}
    <section class="card">
      <h2>即將到來的關鍵日期</h2>
      ${keyDates.length ? `<ul class="timeline">${keyDates.slice(0, 10).map((k) => `
        <li>${stub(k.date, 'sm')}
          <div class="tl-body"><span class="tl-what">${esc(k.what)}</span><a href="#/festivals/${esc(k.fid)}">${esc(k.who)}</a></div>
          <span class="badge ${daysUntil(k.date) <= 7 ? 'hot' : ''}">${dayText(daysUntil(k.date))}</span></li>`).join('')}</ul>`
        : '<p class="muted">目前沒有關鍵日期。新增活動時填入售票日、訂房截止日即可出現在這裡。</p>'}
    </section>
    <section class="card">
      <div class="head"><h2>接下來的活動</h2><button class="primary" data-new="festivals">${icon('plus')}新增活動</button></div>
      ${later.length ? festivalCards(later) : `<p class="muted">${next ? '之後沒有其他排定的活動。' : '尚未新增活動。'}</p>`}
    </section>`;
}

// 總覽最上方：下一個活動，日期與倒數放大
function hero(f, items = []) {
  const n = f.start_date ? daysUntil(f.start_date) : null;
  const count = n == null ? '<b>—</b><span>日期未定</span>' : n > 0 ? `<b>${n}</b><span>天後</span>` : n === 0 ? '<b>今天</b><span>就是今天</span>' : '<b>進行中</b><span>活動期間</span>';
  return `<a class="hero" href="#/festivals/${esc(f.id)}">
    ${stub(f.start_date, 'lg')}
    <div class="hero-body">
      <p class="hero-label">下一個活動</p>
      <h2>${esc(f.name)}</h2>
      <p class="muted">${esc(festivalRange(f))}${f.city || f.venue ? `・${esc([f.city, f.venue].filter(Boolean).join('・'))}` : ''}</p>
      <p class="tile-meta"><span class="pill cat">${esc(catLabel(f))}</span><span class="pill s-${esc(f.status)}">${esc(opt('festivals', 'status', f.status))}</span>${planMark(f)}</p>
      ${weatherFor(f) || items.length ? `<div class="hero-extra">${weatherHtml(f)}${checkProgress(items)}</div>` : ''}
    </div>
    <div class="countdown">${count}</div>
  </a>`;
}

// 活動類型：選「其他」並填了自訂名稱時，顯示與篩選都用自訂名稱
const customCat = (f) => (f.category === 'other' ? String(f.category_other || '').trim() : '');
const catKey = (f) => (customCat(f) ? `other:${customCat(f)}` : f.category);
const catLabel = (f) => customCat(f) || opt('festivals', 'category', f.category);

function festivalCards(list) {
  return `<div class="grid">${list.map((f) => `
    <a class="tile" href="#/festivals/${esc(f.id)}">
      ${stub(f.start_date)}
      <div class="tile-body">
        <p class="tile-meta"><span class="pill cat">${esc(catLabel(f))}</span><span class="pill s-${esc(f.status)}">${esc(opt('festivals', 'status', f.status))}</span>${planMark(f)}</p>
        <h3>${esc(f.name)}</h3>
        <p class="muted">${esc(festivalRange(f))}</p>
        ${f.city || f.venue ? `<p class="muted">${esc([f.city, f.venue].filter(Boolean).join('・'))}</p>` : ''}
      </div>
    </a>`).join('')}</div>`;
}

// ---------- 頁面：活動 ----------
let typeFilter = 'all'; // 活動頁的類型篩選（只記在這次瀏覽）
async function viewFestivals() {
  const all = (await store.list('festivals')).sort(byDate('start_date'));
  const addBtn = `<span class="head-actions"><a class="button" href="#/calendar">${icon('calendar')}月曆</a><button class="primary" data-new="festivals">${icon('plus')}新增活動</button></span>`;
  if (!all.length) return `<div class="head"><h1>活動</h1>${addBtn}</div><p class="muted">尚未新增活動。</p>`;
  // 只列出有資料的類型
  // 依選項順序列出有資料的類型；自訂名稱排在「其他」前面
  const types = field('festivals', 'category').options.flatMap(([v, l]) => {
    if (v !== 'other') return all.some((f) => f.category === v) ? [[v, l]] : [];
    const custom = [...new Set(all.map(customCat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-TW')).map((n) => [`other:${n}`, n]);
    return [...custom, ...(all.some((f) => catKey(f) === 'other') ? [[v, l]] : [])];
  });
  if (typeFilter !== 'all' && !types.some(([v]) => v === typeFilter)) typeFilter = 'all';
  const list = typeFilter === 'all' ? all : all.filter((f) => catKey(f) === typeFilter);
  const planning = list.filter((f) => f.planning);
  const others = list.filter((f) => !f.planning);
  const chip = (v, label, n) => `<button type="button" class="chip ${typeFilter === v ? 'on' : ''}" data-action="filter-type" data-type="${esc(v)}">${esc(label)} <span class="count">${n}</span></button>`;
  return `
    <div class="head"><h1>活動</h1>${addBtn}</div>
    ${types.length > 1 ? `<div class="chips">${chip('all', '全部', all.length)}${types.map(([v, l]) => chip(v, l, all.filter((f) => catKey(f) === v).length)).join('')}</div>` : ''}
    <section class="group">
      <h2><span class="plan-mark">規劃中</span> <span class="count">${planning.length}</span></h2>
      ${planning.length ? festivalCards(planning) : '<p class="muted">還沒有標記待規劃的活動。進入活動頁面按「標記待規劃」即可放進這裡。</p>'}
    </section>
    <section class="group">
      <h2>其他活動 <span class="count">${others.length}</span></h2>
      ${others.length ? festivalCards(others) : '<p class="muted">全部都在規劃中。</p>'}
    </section>`;
}

async function viewFestivalDetail(id) {
  const f = await store.get('festivals', id);
  if (!f) return '<p>找不到這筆活動。<a href="#/festivals">回列表</a></p>';
  const [records, lodgings, transports, foods, subs, checks, templates, expenses] = await Promise.all(['attendances', 'lodgings', 'transports', 'foods', 'sub_events', 'checklist_items', 'checklist_templates', 'expenses'].map((t) => store.list(t).catch(() => [])));
  const mine = (rows) => rows.filter((r) => r.festival_id === id);
  // 台鐵／捷運票價、開車國道里程在背景查，查到後重畫這頁
  const here = location.hash;
  prefetchFares(mine(transports), f.city).then((changed) => { if (changed && location.hash === here) render(); });
  prefetchWeather([f]).then((changed) => { if (changed && location.hash === here) render(); });
  return detailHtml(f, { records: mine(records), lodgings: mine(lodgings), transports: mine(transports), foods: mine(foods), subs: mine(subs), checks: mine(checks), templates, expenses: mine(expenses) });
}

// 活動頁內容（新手導覽的範例頁也用這個）
// 完成活動：規劃中的活動一鍵改成「已參加」並移出規劃中，下方可以復原
const canFinish = (f) => f.planning && !['done', 'skip'].includes(f.status);
const finishBtn = (f, cls = '') => `<button class="${cls}" data-action="finish-festival" data-id="${esc(f.id)}">${icon('circle-check')}完成活動</button>`;
function detailHtml(f, { records, lodgings, transports, foods, subs, checks = [], templates = [], expenses = [] }, banner = '') {
  const id = f.id;
  return `${banner}
    <p class="back"><a href="#/festivals">${icon('arrow-left')}活動列表</a></p>
    <div class="head detail-head">
      <div><h1>${esc(f.name)}</h1>
        <p class="tile-meta"><span class="pill s-${esc(f.status)}">${esc(opt('festivals', 'status', f.status))}</span>${planMark(f)}</p></div>
      <span class="head-actions">${canFinish(f) ? finishBtn(f) : ''}<button data-action="toggle-planning" data-id="${esc(f.id)}" data-on="${f.planning ? '1' : ''}" class="${f.planning ? 'plan-on' : ''}">${icon('pin')}${f.planning ? '取消規劃' : '標記待規劃'}</button>
      <button class="primary" data-action="export-trip" data-id="${esc(f.id)}">${icon('share')}匯出行程</button>
      <button data-action="add-calendar" data-id="${esc(f.id)}">${icon('calendar')}加入行事曆</button>
      <button data-action="copy-festival" data-id="${esc(f.id)}">${icon('copy')}複製活動</button>
      <button data-edit="festivals" data-id="${esc(f.id)}">編輯</button>
      <button class="danger" data-del="festivals" data-id="${esc(f.id)}">刪除</button></span>
    </div>
    ${jumpBar({ checks, subs, lodgings, transports, foods, records, expenses })}
    ${nextHtml(nextSteps(f, { lodgings, transports, checks }, today()))}
    <section class="card">
      <dl class="kv">
        <dt>類型</dt><dd>${esc(catLabel(f))}</dd>
        <dt>日期</dt><dd>${esc(festivalRange(f))}</dd>
        <dt>地點</dt><dd>${esc([f.city, f.venue].filter(Boolean).join('・') || '—')} ${parkingLink([f.city, f.venue].filter(Boolean).join(''))} ${foodLink(f.id, [f.city, f.venue].filter(Boolean).join(' '))}</dd>
        ${weatherFor(f) ? `<dt>天氣</dt><dd class="wx-dd">${weatherHtml(f)}</dd>` : ''}
        <dt>售票日</dt><dd>${esc(f.ticket_sale_date || '—')}</dd>
        <dt>預算</dt><dd data-tour="budget">${budgetHtml(f, { lodgings, transports, subs, foods })}</dd>
        <dt>連結</dt><dd>${f.official_url || f.ticket_url ? `${link(f.official_url, '官網')} ${link(f.ticket_url, '售票')}` : '—'}</dd>
        ${f.note ? `<dt>備註</dt><dd class="pre">${esc(f.note)}</dd>` : ''}
      </dl>
    </section>
    ${checklistSection(f, checks, { lodgings, transports, subs, weather: weatherFor(f) }, templates)}
    ${section('小活動', 'sub_events', [...subs].sort(byDate('start_at')), id, (r) => subEventRow(r, f))}
    ${section('住房', 'lodgings', [...lodgings].sort(byDate('check_in')), id, lodgingRow, `<button data-action="find-lodging" data-id="${esc(id)}">${icon('search')}找住房</button>`)}
    ${section('交通', 'transports', [...transports].sort(byDate('depart_at')), id, transportRow, `<button data-action="find-transit" data-id="${esc(id)}">${icon('train')}查時刻表</button>`)}
    ${section('美食', 'foods', foods, id, foodRow, `<button data-action="find-food" data-id="${esc(id)}">${icon('utensils')}附近美食</button>`)}
    ${expensesSection(f, expenses)}
    ${section('參加紀錄', 'attendances', [...records].sort(byDate('attended_date')), id, recordRow)}`;
}

// 新手導覽用的範例活動頁：只在畫面上顯示，不會存進資料庫；導覽結束後進來就回活動列表
function viewTourDemo() {
  if (!tourActive()) { setTimeout(() => { location.hash = '#/festivals'; }); return ''; }
  const day = (n) => new Date(Date.now() + 8 * 3600 * 1000 + n * 86400000).toISOString().slice(0, 10);
  const f = { id: 'tour-demo', name: '範例：夏日音樂祭', category: 'music_fest', status: 'watching', planning: false, start_date: day(30), end_date: day(31), city: '台北市', venue: '臺北流行音樂中心', ticket_sale_date: day(5), ticket_price: 2800, budget: 8000, friends: 1, companions: '小明' };
  return detailHtml(f, {
    subs: [{ id: 'd1', festival_id: f.id, name: '見面會', kind: 'meet', start_at: `${day(30)}T19:30`, price: 300 }],
    lodgings: [{ id: 'd2', festival_id: f.id, name: '範例旅店', status: 'booked', check_in: day(30), check_out: day(31), price: 3200, address: '台北市南港區' }],
    transports: [{ id: 'd3', festival_id: f.id, direction: 'round', mode: 'hsr', status: 'idea', booking_open_date: day(2), depart_at: `${day(30)}T09:00`, from_place: '台中', to_place: '南港', price: 1400 }],
    foods: [{ id: 'd4', festival_id: f.id, name: '範例小吃', kind: 'snack', address: '台北市南港區', budget: 150 }],
    expenses: [
      { id: 'e1', festival_id: f.id, title: '門票', category: 'ticket', amount: 5600, payer: '我', split_among: [], spent_on: day(-20) },
      { id: 'e2', festival_id: f.id, title: '晚餐', category: 'food', amount: 860, payer: '小明', split_among: [], spent_on: day(30) },
    ],
    records: [{ id: 'd5', festival_id: f.id, attended_date: day(-334), rating: 5, highlights: '去年的夏日音樂祭：壓軸樂團、煙火', memo: '範例：去年下大雨，今年記得帶雨衣！' }],
    checks: [
      { id: 'c1', festival_id: f.id, text: '確認票券／電子票', done: true, sort: 0 },
      { id: 'c2', festival_id: f.id, text: '行動電源', done: true, sort: 1 },
      { id: 'c3', festival_id: f.id, text: '輕便雨衣', done: false, sort: 2 },
      { id: 'c4', festival_id: f.id, text: '防曬乳', done: false, sort: 3 },
    ],
  }, '<p class="notice">這是導覽用的範例畫面，不會存檔。</p>');
}

// 行前清單：直接在頁面上勾選、新增、刪除，不用開表單
const normText = (t) => String(t || '').trim().toLowerCase();

// 刪除後在畫面下方顯示「已刪除・復原」，8 秒內按復原就原樣放回（含一起刪掉的子資料）
let toastTimer;
function toast(html, { action, ms = 8000 } = {}) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  clearTimeout(toastTimer);
  el.innerHTML = `<span>${html}</span>${action ? `<button type="button" class="linkish" data-toast-act>${icon('undo')}${esc(action.label)}</button>` : ''}<button type="button" class="icon-btn sm" data-toast-close aria-label="關閉">${icon('x')}</button>`;
  el.hidden = false;
  const hide = () => { el.hidden = true; clearTimeout(toastTimer); };
  el.querySelector('[data-toast-close]').onclick = hide;
  if (action) el.querySelector('[data-toast-act]').onclick = async (e) => { e.currentTarget.disabled = true; hide(); await action.run(); };
  toastTimer = setTimeout(hide, ms);
}
async function removeWithUndo(table, id) {
  const snap = await store.snapshot(table, id).catch(() => null);
  const first = snap?.[0]?.[1]?.[0] || {};
  const name = first.name || first.text || first.title || '';
  await store.remove(table, id);
  toast(`已刪除${TABLES[table]?.label || ''}${name ? `「${esc(name)}」` : ''}`, snap ? { action: {
    label: '復原',
    run: async () => {
      try { await store.restore(snap); toast('已復原', { ms: 2500 }); } catch (err) { toast(`復原失敗：${esc(err.message)}`); }
      if (table === 'festivals' && location.hash === '#/festivals') location.hash = `#/festivals/${id}`; else render();
    },
  } } : {});
}

// 行前清單排序（像手機主畫面排 App）：長按一項就浮起來跟著手指走，其他項目滑開讓位，放開就放到新位置
// 電腦：按住左邊的點點拖曳；鍵盤：聚焦點點後按上下鍵
async function saveOrder(ids) {
  const rows = await store.list('checklist_items');
  const cur = new Map(rows.map((r) => [r.id, r.sort ?? 0]));
  for (const [i, id] of ids.entries()) if (cur.get(id) !== (i + 1) * 10) await store.save('checklist_items', id, { sort: (i + 1) * 10 });
}
const orderOf = (ul) => [...ul.children].map((li) => li.dataset.id);
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function startDrag(li, x, y) {
  const ul = li.parentElement;
  const before = orderOf(ul).join();
  const r0 = li.getBoundingClientRect();
  const ghost = li.cloneNode(true);
  ghost.className = `${li.className} drag-ghost`; ghost.removeAttribute('data-id'); ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${r0.left}px`, top: `${r0.top}px`, width: `${r0.width}px`, height: `${r0.height}px` });
  document.body.append(ghost);
  li.classList.add('drag-slot');
  document.body.classList.add('dragging-list');
  navigator.vibrate?.(10);
  const off = { x: x - r0.left, y: y - r0.top };
  let px = x; let py = y; let raf = 0;
  const follow = () => { ghost.style.transform = `translate(${px - off.x - r0.left}px, ${py - off.y - r0.top}px) scale(1.04)`; };
  requestAnimationFrame(follow);
  // 用排版位置（不含動畫中的位移）判斷手指在哪一格上，才不會跳來跳去
  const slotAt = () => {
    const u = ul.getBoundingClientRect();
    return [...ul.children].find((k) => {
      const l = u.left + k.offsetLeft; const t = u.top + k.offsetTop;
      return px >= l && px < l + k.offsetWidth && py >= t && py < t + k.offsetHeight;
    });
  };
  const reorder = () => {
    const over = slotAt();
    if (!over || over === li) return;
    const kids = [...ul.children]; const i = kids.indexOf(li); const j = kids.indexOf(over);
    const was = new Map(kids.map((k) => [k, k.getBoundingClientRect()]));
    if (j < i) li.after(...kids.slice(j, i)); else li.before(...kids.slice(i + 1, j + 1)); // 拖曳中的那一項不離開清單（手機才不會放掉手指）
    if (reduceMotion()) return;
    for (const k of kids) {
      if (k === li) continue;
      const a = was.get(k); const b = k.getBoundingClientRect();
      const dx = a.left - b.left; const dy = a.top - b.top;
      if (!dx && !dy) continue;
      k.style.transition = 'none'; k.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { k.style.transition = 'transform .2s cubic-bezier(.2,.7,.3,1)'; k.style.transform = ''; }));
    }
  };
  // 拖到畫面上下緣會自動捲動（手機底部有選單，留多一點）
  const edge = () => {
    const bottom = innerHeight - (matchMedia('(max-width: 600px)').matches ? 110 : 50);
    const v = py < 90 ? -Math.ceil((90 - py) / 6) : py > bottom ? Math.ceil((py - bottom) / 6) : 0;
    if (v) { scrollBy(0, v); reorder(); }
    raf = requestAnimationFrame(edge);
  };
  raf = requestAnimationFrame(edge);
  return {
    move(nx, ny) { px = nx; py = ny; follow(); reorder(); },
    async end() {
      cancelAnimationFrame(raf);
      const r = li.getBoundingClientRect();
      const done = async () => {
        ghost.remove(); li.classList.remove('drag-slot'); document.body.classList.remove('dragging-list');
        for (const k of ul.children) { k.style.transition = ''; k.style.transform = ''; }
        if (orderOf(ul).join() !== before) { await saveOrder(orderOf(ul)); render(); }
      };
      if (reduceMotion()) return done();
      ghost.style.transition = 'transform .18s cubic-bezier(.2,.7,.3,1), box-shadow .18s';
      ghost.style.transform = `translate(${r.left - r0.left}px, ${r.top - r0.top}px) scale(1)`;
      ghost.style.boxShadow = 'none';
      setTimeout(done, 190);
    },
  };
}

// 手機：長按整列（或直接按住點點）開始拖曳；還沒開始前手指一動就當成捲動
document.addEventListener('touchstart', (e) => {
  const li = e.target.closest('[data-sortable] > li');
  if (!li || e.touches.length > 1 || e.target.closest('[data-action="check-del"]')) return;
  const t0 = e.touches[0]; const id = t0.identifier;
  let drag = null; let timer = 0;
  const begin = () => { drag = startDrag(li, t0.clientX, t0.clientY); };
  const find = (ev) => [...ev.changedTouches].find((t) => t.identifier === id);
  const move = (ev) => {
    const t = find(ev); if (!t) return;
    if (drag) { ev.preventDefault(); drag.move(t.clientX, t.clientY); return; }
    if (Math.hypot(t.clientX - t0.clientX, t.clientY - t0.clientY) > 8) stop(); // 想捲動，不是拖曳
  };
  const end = (ev) => {
    if (!find(ev)) return;
    if (drag) { ev.preventDefault(); drag.end(); } // 不要讓放開時誤勾選
    stop();
  };
  const stop = () => {
    clearTimeout(timer);
    document.removeEventListener('touchmove', move); document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', end);
  };
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
  if (e.target.closest('[data-drag]')) begin(); else timer = setTimeout(begin, 350);
}, { passive: true });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-sortable] > li')) e.preventDefault(); });

// 電腦：按住點點拖曳
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const grip = e.target.closest('[data-drag]');
  if (!grip) return;
  e.preventDefault();
  const drag = startDrag(grip.closest('li'), e.clientX, e.clientY);
  const move = (ev) => drag.move(ev.clientX, ev.clientY);
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); drag.end(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
});
document.addEventListener('keydown', async (e) => {
  const grip = e.target.closest?.('[data-drag]');
  if (!grip || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const li = grip.closest('li'); const sib = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling;
  if (!sib) return;
  sib[e.key === 'ArrowUp' ? 'before' : 'after'](li);
  grip.focus();
  const ul = li.parentElement; const id = li.dataset.id;
  await saveOrder(orderOf(ul)); await render();
  document.querySelector(`[data-sortable] > li[data-id="${CSS.escape(id)}"] [data-drag]`)?.focus();
});

// 月曆：所有活動、售票日、訂房／取消期限、開放訂票、交通、小活動排在同一張月曆上
const CAL_KIND = { 活動: 'main', 售票日: 'due', 訂房截止: 'due', 免費取消期限: 'due', 開放訂票: 'due', 交通: 'move', 小活動: 'sub' };
let calDay = '';
async function viewCalendar(ym) {
  const t = today();
  ym ||= t.slice(0, 7);
  const [festivals, lodgings, transports, subs] = await Promise.all(['festivals', 'lodgings', 'transports', 'sub_events'].map((x) => store.list(x)));
  const weeks = monthWeeks(ym);
  const from = weeks[0][0].date; const to = weeks.at(-1)[6].date;
  const of = (rows, f) => rows.filter((r) => r.festival_id === f.id);
  const events = festivals.filter((f) => f.status !== 'skip').flatMap((f) => calendarEvents(f, { lodgings: of(lodgings, f), transports: of(transports, f), subs: of(subs, f) }, '0000-00-00').map((e) => ({ ...e, fid: f.id })));
  const byDay = eventsByDay(events, from, to);
  if (!calDay.startsWith(ym)) calDay = '';
  const [y, m] = ym.split('-');
  const chip = (e) => `<a class="cal-ev ${CAL_KIND[e.kind] || 'sub'}" href="#/festivals/${esc(e.fid)}" title="${esc(e.title)}">${esc(e.kind === '活動' ? e.title : `${e.kind}・${e.title.replace(/^[^：]*：/, '')}`)}</a>`;
  const cell = (c) => {
    const evs = byDay[c.date] || [];
    return `<td class="${c.inMonth ? '' : 'out'} ${c.date === t ? 'today' : ''} ${c.date === calDay ? 'sel' : ''}">
      <button type="button" class="cal-day" data-cal-day="${c.date}" aria-label="${c.date}${evs.length ? `，${evs.length} 件事` : ''}"><span>${Number(c.date.slice(8))}</span>${evs.length ? `<i class="cal-dots">${evs.slice(0, 4).map((e) => `<b class="${CAL_KIND[e.kind] || 'sub'}"></b>`).join('')}</i>` : ''}</button>
      <div class="cal-evs">${evs.slice(0, 3).map(chip).join('')}${evs.length > 3 ? `<button type="button" class="linkish cal-more" data-cal-day="${c.date}">還有 ${evs.length - 3} 件</button>` : ''}</div></td>`;
  };
  // 下方清單：選了某天就列那天，沒選就列整個月
  const days = Object.keys(byDay).filter((d) => (calDay ? d === calDay : d.startsWith(ym))).sort();
  const agenda = days.length ? days.map((d) => `<li><h3>${d.slice(5).replace('-', '/')}（${'日一二三四五六'[new Date(`${d}T00:00:00Z`).getUTCDay()]}）${d === t ? '<span class="pill">今天</span>' : ''}</h3>
      <ul>${byDay[d].map((e) => `<li><a href="#/festivals/${esc(e.fid)}"><span class="cal-tag ${CAL_KIND[e.kind] || 'sub'}">${esc(e.kind)}</span><span>${esc(e.title)}</span>${e.start ? `<small class="muted">${e.start.slice(11, 16)}</small>` : ''}</a></li>`).join('')}</ul></li>`).join('')
    : `<li class="muted">${calDay ? '這天沒有安排。' : '這個月沒有安排。'}</li>`;
  return `<div class="head"><h1>月曆</h1><span class="head-actions"><a class="button" href="#/festivals">${icon('list-checks')}列表</a></span></div>
    <div class="cal-bar">
      <a class="icon-btn" href="#/calendar?m=${shiftMonth(ym, -1)}" aria-label="上個月">${icon('arrow-left')}</a>
      <h2>${y} 年 ${Number(m)} 月</h2>
      <a class="icon-btn flip" href="#/calendar?m=${shiftMonth(ym, 1)}" aria-label="下個月">${icon('arrow-left')}</a>
      ${ym !== t.slice(0, 7) ? `<a class="button small" href="#/calendar">今天</a>` : ''}
      <span class="cal-legend"><span class="cal-tag main">活動</span><span class="cal-tag due">期限・售票・訂票</span><span class="cal-tag move">交通</span><span class="cal-tag sub">小活動</span></span>
    </div>
    <table class="cal"><thead><tr>${[...'日一二三四五六'].map((d) => `<th>${d}</th>`).join('')}</tr></thead>
      <tbody>${weeks.map((w) => `<tr>${w.map(cell).join('')}</tr>`).join('')}</tbody></table>
    <section class="cal-agenda"><div class="head"><h2>${calDay ? `${Number(calDay.slice(5, 7))} 月 ${Number(calDay.slice(8))} 日` : '這個月'}</h2>${calDay ? '<button type="button" class="linkish" data-cal-day="">看整個月</button>' : ''}</div><ul>${agenda}</ul></section>`;
}

// 實際花費：誰付了什麼 → 每人實際花多少、誰該給誰多少
const money = (n) => `NT$${Math.round(Number(n) || 0).toLocaleString()}`;
function expensesSection(f, expenses) {
  const all = members(f, expenses);
  const solo = all.length === 1;
  const s = summary(f, expenses);
  const rows = [...expenses].sort((a, b) => String(b.spent_on || '').localeCompare(String(a.spent_on || '')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const splitText = (e) => { const who = (e.split_among || []).filter((n) => all.includes(n)); return !who.length || who.length === all.length ? `${all.length} 人分` : `${who.join('、')} 分`; };
  const budget = Number(f.budget) || 0;
  const pct = budget ? Math.min(100, Math.round((s.mine / budget) * 100)) : 0;
  return `<section class="card" data-section="expenses" data-tour="expenses">
    <div class="head"><h2>實際花費 ${expenses.length ? `<span class="count">${money(s.total)}</span>` : ''}</h2><span class="head-actions"><button data-action="expense-new" data-id="${esc(f.id)}">${icon('plus')}記一筆</button></span></div>
    ${!expenses.length ? `<p class="muted empty">活動中隨手記下誰付了什麼（住宿、車資、餐費…），會自動算出每人實際花多少${solo ? '' : '、誰該給誰多少'}。${solo && !f.companions ? '跟朋友一起去的話，在活動「編輯」填同行朋友名字。' : ''}</p>` : `
    <ul class="rows exp-rows">${rows.map((e) => `<li><div class="exp-main"><b>${esc(e.title)}</b> <span class="pill">${esc(categoryLabel(e.category))}</span>
        <div class="muted small">${[e.spent_on, !solo && `${esc(e.payer || ME)}付・${esc(splitText(e))}`].filter(Boolean).join('・')}</div></div>
      <span class="exp-amt">${money(e.amount)}</span>
      <span class="actions"><button class="small" data-action="expense-edit" data-festival="${esc(f.id)}" data-id="${esc(e.id)}">編輯</button><button class="small danger" data-del="expenses" data-id="${esc(e.id)}">刪除</button></span></li>`).join('')}</ul>
    <div class="exp-sum">
      <p class="exp-total">${s.byCat.map(([l, v]) => `<span>${esc(l)} ${money(v)}</span>`).join('')}</p>
      <p>我的實際花費 <b>${money(s.mine)}</b>${budget ? `／預算 ${money(budget)} <span class="bar ${s.mine > budget ? 'over' : ''}" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="muted small">${s.mine > budget ? `超出 ${money(s.mine - budget)}` : `還剩 ${money(budget - s.mine)}`}</span>` : ''}</p>
      ${solo ? '' : `<table class="exp-table"><thead><tr><th>誰</th><th>付了</th><th>應分攤</th><th>差額</th></tr></thead><tbody>${s.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${money(r.paid)}</td><td>${money(r.owe)}</td><td class="${r.net > 0.5 ? 'pos' : r.net < -0.5 ? 'neg' : ''}">${r.net > 0.5 ? '+' : ''}${Math.abs(r.net) < 0.5 ? '0' : Math.round(r.net).toLocaleString()}</td></tr>`).join('')}</tbody></table>
      <div class="exp-settle"><h3>結算</h3>${s.transfers.length ? `<ul>${s.transfers.map((t) => `<li><b>${esc(t.from)}</b> 給 <b>${esc(t.to)}</b> ${money(t.amount)}</li>`).join('')}</ul>` : '<p class="muted">大家都結清了。</p>'}
</div>`}
      ${solo ? '<p class="muted small">跟朋友分帳：按「記一筆」裡的「加人」，或在活動「編輯」填同行朋友名字。</p>' : ''}
      <p><button class="small" data-action="expense-copy" data-id="${esc(f.id)}">${icon('copy')}${solo ? '複製花費明細' : '複製結算（貼到 LINE）'}</button></p>
    </div>`}
  </section>`;
}

async function openExpense(fid, id = null) {
  const [f, list] = await Promise.all([store.get('festivals', fid), store.list('expenses')]);
  if (!f) return;
  const mine = list.filter((e) => e.festival_id === fid);
  const rec = id ? mine.find((e) => e.id === id) : null;
  let fest = f;
  const t = today();
  const defDate = f.start_date && t >= f.start_date && t <= (f.end_date || f.start_date) ? t : (f.start_date || t);
  const v = rec || { title: '', amount: '', category: 'food', spent_on: defDate, payer: ME, split_among: [] };
  const draw = (keep) => {
    const all = members(fest, mine);
    const split = keep?.split ?? ((v.split_among || []).length ? v.split_among : all);
    const payer = keep?.payer ?? v.payer ?? ME;
    $dialog.querySelector('[data-x=people]').innerHTML = all.length > 1 || keep ? `
      <label>誰付的</label>
      <div class="chips">${all.map((n) => `<label class="chip-radio"><input type="radio" name="payer" value="${esc(n)}" ${n === payer ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div>
      <label>誰要分 <small class="muted">（平分）</small></label>
      <div class="chips">${all.map((n) => `<label class="chip-radio"><input type="checkbox" name="split" value="${esc(n)}" ${split.includes(n) ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div>` : '';
  };
  $dialog.innerHTML = `<form method="dialog" class="exp-form">
    <h2>${rec ? '編輯花費' : '記一筆花費'}</h2>
    <p class="muted">${esc(f.name)}</p>
    <label>項目 *<input name="title" required maxlength="100" value="${esc(v.title)}" placeholder="例如 晚餐、計程車、民宿" autocomplete="off"></label>
    <div class="exp-grid">
      <label>金額 *<input name="amount" type="number" inputmode="numeric" min="0" max="${field('expenses', 'amount').max}" step="1" required value="${esc(v.amount ?? '')}" placeholder="NT$"></label>
      <label>日期<input name="spent_on" type="date" value="${esc(v.spent_on || '')}"></label>
    </div>
    <label>類別</label>
    <div class="chips">${CATEGORIES.map(([k, l]) => `<label class="chip-radio"><input type="radio" name="category" value="${k}" ${(v.category || 'other') === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div data-x="people"></div>
    <div class="exp-add"><input data-x="new-name" maxlength="40" placeholder="加一位同行的人，例如 小明" aria-label="加一位同行的人" autocomplete="off"><button type="button" data-x="add-name">${icon('plus')}加人</button></div>
    <p class="hint muted small">加的名字會存到活動的「同行朋友名字」，之後每筆都能選。</p>
    <p class="error" data-x="err" hidden></p>
    <div class="actions-bar"><button type="button" value="cancel">取消</button><button value="ok" class="primary" data-x="ok">${rec ? '儲存' : '記下來'}</button></div>
  </form>`;
  const $form = $dialog.querySelector('form');
  draw();
  const state = () => ({ payer: $form.querySelector('[name=payer]:checked')?.value, split: [...$form.querySelectorAll('[name=split]:checked')].map((x) => x.value) });
  const addName = async () => {
    const $n = $form.querySelector('[data-x=new-name]');
    const name = $n.value.trim();
    if (!name) return;
    const names = parseNames(fest.companions);
    if (name !== ME && !names.includes(name)) {
      const keep = state();
      // 原本只填人數（朋友 1、朋友 2…）時，換成真的名字
      try { fest = await store.save('festivals', fid, { companions: [...names, name].join('、') }); } catch (err) { saveFailed(err, $form); return; }
      draw({ payer: keep.payer || ME, split: [...(keep.split.length ? keep.split.filter((n) => members(fest, mine).includes(n)) : [ME]), name] });
    }
    $n.value = ''; $n.focus();
  };
  $form.querySelector('[data-x=add-name]').onclick = addName;
  $form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    if (e.target.dataset.x === 'new-name') addName(); else $form.querySelector('[data-x=ok]').click();
  });
  const snap = () => JSON.stringify([...new FormData($form)].map(([k, x]) => [k, String(x)]));
  const initial = snap();
  const discard = () => snap() === initial || confirm('還沒儲存，確定要放棄這次的修改？');
  $dialog.oncancel = (e) => { if (!discard()) e.preventDefault(); };
  $form.querySelector('button[value=cancel]').onclick = () => { if (discard()) $dialog.close('cancel'); };
  $dialog.dirty = () => snap() !== initial;
  $form.querySelector('[data-x=ok]').onclick = (e) => {
    const err = $form.querySelector('[data-x=err]');
    const all = members(fest, mine);
    if (all.length > 1 && !state().split.length) { e.preventDefault(); err.hidden = false; err.textContent = '至少要選一個人分攤'; }
  };
  $dialog.returnValue = '';
  $dialog.showModal();
  $dialog.onclose = () => {
    $dialog.oncancel = null; $dialog.dirty = null;
    if ($dialog.returnValue !== 'ok') render();
  };
  // 先存檔、存好才關視窗；存不進去就留著視窗和填的內容，顯示原因
  $form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData($form);
    const split = fd.getAll('split');
    const ok = $form.querySelector('[data-x=ok]');
    ok.disabled = true;
    try {
      // 一律存下勾選的名字（只有自己時就是「我」）：之後再加人，舊的花費不會被重新分攤
      await store.save('expenses', id, {
        festival_id: fid, title: String(fd.get('title')).trim(), amount: Math.round(Number(fd.get('amount')) || 0),
        category: fd.get('category') || 'other', spent_on: fd.get('spent_on') || null, payer: fd.get('payer') || ME,
        split_among: split.length ? split : members(fest, mine),
      });
    } catch (err) { ok.disabled = false; saveFailed(err, $form); return; }
    $dialog.close('ok');
    render();
  };
}

// 活動頁上方：跳到各區塊（手機上不用一直往下滑）
function jumpBar({ checks, subs, lodgings, transports, foods, records, expenses = [] }) {
  const items = [['checklist', '清單', checks.length], ['sub_events', '小活動', subs.length], ['lodgings', '住房', lodgings.length], ['transports', '交通', transports.length], ['foods', '美食', foods.length], ['expenses', '花費', expenses.length], ['attendances', '紀錄', records.length]];
  return `<nav class="jump" aria-label="跳到區塊">${items.map(([k, label, n]) => `<button type="button" class="chip" data-jump="${k}">${label}${n ? ` <span class="count">${n}</span>` : ''}</button>`).join('')}</nav>`;
}
// 下一步提示：越急的越前面，點一下跳到相關區塊
function nextHtml(steps, { compact = false } = {}) {
  if (!steps.length) return '';
  const list = compact ? steps.slice(0, 2) : steps;
  const li = (x) => `<li class="${x.days <= 3 ? 'hot' : ''}">${icon(x.days <= 3 ? 'alarm' : 'circle-dot')}${x.section && !compact ? `<button type="button" class="linkish" data-jump="${x.section}">${esc(x.text)}</button>` : `<span>${esc(x.text)}</span>`}</li>`;
  return compact
    ? `<ul class="next-list compact">${list.map(li).join('')}${steps.length > 2 ? `<li class="muted">還有 ${steps.length - 2} 項</li>` : ''}</ul>`
    : `<section class="card next-card" data-tour="next"><h2>下一步</h2><ul class="next-list">${list.map(li).join('')}</ul></section>`;
}
function checklistSection(f, items, data, templates = []) {
  const list = [...items].sort(byOrder);
  const { done, total } = progress(list);
  const more = suggestions(f, data, list).length;
  const label = total ? `依活動補充（${more}）` : '自動產生清單';
  const have = new Set(list.map((r) => normText(r.text)));
  const fromTpl = templates.filter((t) => !have.has(normText(t.text))).length;
  return `<section class="card" data-section="checklist">
    <div class="head"><h2>行前清單 ${total ? `<span class="count">${done}／${total}</span>` : ''}</h2>
      <span class="head-actions">${list.some((r, i) => r.done && list.slice(i + 1).some((x) => !x.done)) ? `<button data-action="check-done-last" data-id="${esc(f.id)}" title="已勾選的移到清單最後">${icon('arrow-down')}已完成移到最後</button>` : ''}<button data-action="check-template" data-id="${esc(f.id)}">${icon('clipboard')}我的範本${fromTpl ? `（${fromTpl}）` : ''}</button>${more ? `<button data-action="check-suggest" data-id="${esc(f.id)}">${icon('sparkles')}${label}</button>` : ''}</span></div>
    ${total ? `<div class="bar wide" aria-hidden="true"><i style="width:${Math.round((done / total) * 100)}%"></i></div>
    <ul class="checklist" data-sortable="${esc(f.id)}">${list.map((r) => `<li class="${r.done ? 'done' : ''}" data-id="${esc(r.id)}">
      <button type="button" class="icon-btn sm grip" data-drag title="按住拖曳調整順序（也可用方向鍵）" aria-label="調整「${esc(r.text)}」的順序">${icon('grip')}</button>
      <label><input type="checkbox" data-check="${esc(r.id)}" ${r.done ? 'checked' : ''}><span>${esc(r.text)}</span></label>
      <button type="button" class="icon-btn sm" data-action="check-del" data-id="${esc(r.id)}" title="刪除" aria-label="刪除「${esc(r.text)}」">${icon('x')}</button></li>`).join('')}</ul>`
    : '<p class="muted empty">還沒有項目。按「自動產生清單」會依這個活動的類型、天氣、住房、交通和小活動整理一份，再自己增減。</p>'}
    <form class="check-add" data-check-add="${esc(f.id)}"><input name="text" maxlength="200" placeholder="新增一項，例如 雨衣、確認集合時間" aria-label="新增清單項目" autocomplete="off"><button type="submit">${icon('plus')}新增</button></form>
  </section>`;
}

function section(title, table, rows, fid, rowFn, extra = '') {
  return `<section class="card" data-section="${table}">
    <div class="head"><h2>${title}</h2><span class="head-actions">${extra}<button data-new="${table}" data-festival="${esc(fid)}">${icon('plus')}新增${title}</button></span></div>
    ${rows.length ? `<ul class="rows">${rows.map((r) => `<li>${rowFn(r)}${rowActions(table, r.id)}</li>`).join('')}</ul>` : '<p class="muted empty">尚無資料</p>'}
  </section>`;
}
const rowActions = (table, id) => `<span class="actions"><button class="small" data-edit="${table}" data-id="${esc(id)}">編輯</button><button class="small danger" data-del="${table}" data-id="${esc(id)}">刪除</button></span>`;

const lodgingRow = (r) => `<div><b>${esc(r.name)}</b> <span class="pill">${esc(opt('lodgings', 'status', r.status))}</span>
  <div class="muted">${esc(r.check_in || '?')} → ${esc(r.check_out || '?')}${r.price ? `・$${esc(r.price)}` : ''}${r.cancel_deadline ? `・免費取消至 ${esc(r.cancel_deadline)}` : ''} ${link(r.booking_url, '訂房頁')} ${parkingLink(r.address || r.name)} ${r.status !== 'cancelled' ? foodLink(r.festival_id, r.address || r.name) : ''}</div></div>`;
// 小活動：沒填地點就是在主活動場地
const subEventRow = (r, f) => {
  const where = String(r.place || '').trim();
  const mapQ = where || [f.city, f.venue].filter(Boolean).join(' ');
  return `<div><b>${esc(r.name)}</b> <span class="pill">${esc(typeLabel('sub_events', 'kind', r))}</span>
  <div class="muted">${esc(r.start_at ? fmtDate(r.start_at) : '時間未定')}・${esc(where || '主活動場地')}${Number(r.price) > 0 ? `・每人 $${Number(r.price).toLocaleString('zh-TW')}` : ''}${mapQ ? ` <a href="https://www.google.com/maps/search/?api=1&amp;query=${esc(encodeURIComponent(mapQ))}" target="_blank" rel="noopener">${icon('map')}地圖</a>` : ''}</div>
  ${r.note ? `<div class="muted pre">${esc(r.note)}</div>` : ''}</div>`;
};
const foodRow = (r) => `<div><b>${esc(r.name)}</b> <span class="pill">${esc(typeLabel('foods', 'kind', r))}</span>${r.rating ? ` <span class="stars" aria-label="${Number(r.rating)} 顆星">${'★'.repeat(Number(r.rating))}</span>` : ''}
  <div class="muted">${esc(r.address || '地址未填')}${Number(r.budget) > 0 ? `・每人約 $${Number(r.budget).toLocaleString('zh-TW')}` : ''} <a href="${esc(foodMapUrl(r))}" target="_blank" rel="noopener">${icon('map')}地圖</a></div>
  ${r.note ? `<div class="muted pre">${esc(r.note)}</div>` : ''}</div>`;
const transportRow = (r) => `<div><b>${esc(opt('transports', 'direction', r.direction))}・${esc(typeLabel('transports', 'mode', r))}</b> <span class="pill">${esc(opt('transports', 'status', r.status))}</span>
  ${['hsr', 'train'].includes(r.mode) ? `<button class="small" data-action="find-transit" data-id="${esc(r.festival_id)}" data-record="${esc(r.id)}">${icon('search')}查時刻</button>` : ''}
  <div class="muted">${esc(fmtDate(r.depart_at))}・${esc(r.from_place || '?')} → ${esc(r.to_place || '?')}${costText(r) ? `・<span ${costDetail(r) ? `title="${esc(costDetail(r))}"` : ''}>${esc(costText(r))}</span>` : ''} ${link(r.booking_url, '訂票頁')}</div>
  ${fuelMissing(r) ? `<div class="muted note">${icon('fuel')}<span>到 <a href="#/settings">設定 → 我的車</a> 填油耗，就能自動試算油錢</span></div>` : ''}
  ${routeHint(r)}
  ${r.mode === 'car' && parkingText(r.parking_place) ? `<div class="muted note">${icon('parking')}<span>停車：${esc(parkingText(r.parking_place))}</span></div>` : ''}
  ${r.mode === 'car' ? driveLinks(r) : ''}</div>`;
// 開車：地點查不到確切位置時的提示（用縣市估算，或完全找不到）
const routeHint = (r) => {
  const n = routeNote(r);
  if (!n) return '';
  return n.note
    ? `<div class="muted note">${icon('map-pin')}<span>${esc(n.note)}，油錢、ETC 可能不準；地點可改填地址</span></div>`
    : `<div class="muted note">${icon('map-pin')}<span>${esc(n.error || '找不到地點')}，油錢、ETC 無法試算；請改填地址或在前面加上縣市</span></div>`;
};
// 開車：Google 地圖路線連結（有填停車場時，每個停車場各給一條直接開過去的路線；多個時標首選／備案）
const driveLinks = (r) => {
  const from = String(r.from_place || '').trim(), to = String(r.to_place || '').trim();
  const parks = parkingList(r.parking_place);
  const parkLabel = (p, k) => (parks.length === 1 ? '直接開到停車場' : `${k === 0 ? '首選' : '備案'}：${p}`);
  const links = [
    to ? `<a href="${esc(driveUrl(from, to))}" target="_blank" rel="noopener">${icon('route')}Google 地圖路線${from ? '' : '（從目前位置）'}</a>` : '',
    ...parks.map((p, k) => `<a href="${esc(driveUrl(from, p))}" target="_blank" rel="noopener">${icon('parking')}${esc(parkLabel(p, k))}</a>`),
  ].filter(Boolean);
  return links.length ? `<div class="drive-links">${links.join('')}</div>` : '';
};
const recordRow = (r) => `<div><b>${esc(r.attended_date || '日期未填')}</b> ${r.rating ? `<span class="stars" aria-label="${Number(r.rating)} 顆星">${'★'.repeat(Number(r.rating))}</span>` : ''}
  ${r.highlights ? `<div class="muted pre">${esc(r.highlights)}</div>` : ''}${r.memo ? `<div class="pre">${esc(r.memo)}</div>` : ''}</div>`;

// ---------- 頁面：參加紀錄 ----------
async function viewRecords() {
  const [records, festivals] = await Promise.all([store.list('attendances'), store.list('festivals')]);
  const fmap = Object.fromEntries(festivals.map((f) => [f.id, f]));
  records.sort((a, b) => (b.attended_date || '').localeCompare(a.attended_date || ''));
  return `
    <div class="head"><h1>參加紀錄</h1><button class="primary" data-new="attendances">${icon('plus')}新增紀錄</button></div>
    <p class="muted">共 ${records.length} 筆紀錄</p>
    ${records.length ? `<ul class="rows card">${records.map((r) => `<li><div>
      <a href="#/festivals/${esc(r.festival_id)}"><b>${esc(fmap[r.festival_id]?.name || '(已刪除)')}</b></a>
      ${recordRow(r)}</div>${rowActions('attendances', r.id)}</li>`).join('')}</ul>` : ''}`;
}

// ---------- 頁面：行前規劃 ----------
async function viewPlans() {
  const [festivals, lodgings, transports, checks, subs, foods] = await Promise.all(['festivals', 'lodgings', 'transports', 'checklist_items', 'sub_events', 'foods'].map((t) => store.list(t)));
  const active = festivals.filter((f) => f.planning).sort(byDate('start_date'));
  // 預算要用到台鐵／捷運票價、開車油錢的試算：背景查好再重畫
  const here = location.hash;
  const ids = new Set(active.map((f) => f.id));
  prefetchFares(transports.filter((r) => ids.has(r.festival_id))).then((changed) => { if (changed && location.hash === here) render(); });
  const done = (rows) => rows.some((r) => ['booked', 'paid'].includes(r.status));
  if (!active.length) return '<h1>行前規劃</h1><p class="muted">還沒有標記待規劃的活動。到活動頁面按「標記待規劃」，就會出現在這裡。</p>';
  const st = (rows, part) => (done(rows) ? `<span class="st done">${icon('circle-check')}已訂</span>`
    : rows.length ? `<span class="st part">${icon('circle-dot')}${part}</span>` : `<span class="st none">${icon('circle')}未規劃</span>`);
  return `<h1>行前規劃 <span class="count">${active.length}</span></h1>
    ${active.map((f) => {
      const L = lodgings.filter((r) => r.festival_id === f.id);
      const T = transports.filter((r) => r.festival_id === f.id);
      return `<section class="card plan-card">
        ${stub(f.start_date)}
        <div class="plan-body">
          <div class="head"><h2><a href="#/festivals/${esc(f.id)}">${esc(f.name)}</a></h2><span class="muted">${esc(festivalRange(f))}</span></div>
          <p class="plan-status"><span>住房 ${st(L, '候選中')}<span class="muted">${L.length} 筆</span></span><span>交通 ${st(T, '規劃中')}<span class="muted">${T.length} 筆</span></span>${checkProgress(checks.filter((c) => c.festival_id === f.id))}${budgetHtml(f, { lodgings: L, transports: T, subs: subs.filter((r) => r.festival_id === f.id), foods: foods.filter((r) => r.festival_id === f.id) }, { compact: true })}</p>
          ${nextHtml(nextSteps(f, { lodgings: L, transports: T, checks: checks.filter((c) => c.festival_id === f.id) }, today()), { compact: true })}
          <p class="btn-row">
            ${finishBtn(f, 'small')}
            <button class="small" data-new="lodgings" data-festival="${esc(f.id)}">${icon('plus')}住房</button>
            <button class="small" data-new="transports" data-festival="${esc(f.id)}">${icon('plus')}交通</button>
            <button class="small" data-new="sub_events" data-festival="${esc(f.id)}">${icon('plus')}小活動</button>
            <button class="small" data-new="foods" data-festival="${esc(f.id)}">${icon('plus')}美食</button>
          </p>
        </div>
      </section>`;
    }).join('')}`;
}

// ---------- 頁面：搜尋 ----------
let searchIndex = [];
async function viewSearch(q = '') {
  const all = await Promise.all(SEARCH_TABLES.map((t) => store.list(t).catch(() => [])));
  searchIndex = buildIndex(Object.fromEntries(SEARCH_TABLES.map((t, i) => [t, all[i]])));
  const query = (() => { try { return decodeURIComponent(q); } catch { return q; } })();
  setTimeout(() => { const el = document.getElementById('search-q'); if (el && !tourActive()) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
  return `<h1>搜尋</h1>
    <div class="search-box">${icon('search')}<input id="search-q" type="search" value="${esc(query)}" placeholder="店名、地址、活動、備註、清單…" aria-label="搜尋" autocomplete="off" enterkeyhint="search"></div>
    <div id="search-results">${searchResults(query)}</div>`;
}
function searchResults(q) {
  if (!q.trim()) return '<p class="muted">輸入關鍵字，會一起找活動、小活動、住房、交通、美食、參加紀錄和行前清單。用空白分開多個關鍵字，例如「台南 牛肉湯」。</p>';
  const hits = search(searchIndex, q);
  if (!hits.length) return `<p class="muted">找不到「${esc(q)}」。</p>`;
  return `<p class="muted">找到 ${hits.length} 筆${hits.length >= 100 ? '（只列前 100 筆）' : ''}</p>
    <ul class="search-list">${hits.map((h) => {
      const sn = snippet(h, q);
      return `<li><a href="#/festivals/${esc(h.fid)}"><span class="pill">${esc(KIND_LABEL[h.kind])}</span><span class="sr-main"><b>${esc(h.title)}</b>${h.festival ? `<small class="muted">${esc(h.festival)}</small>` : ''}${sn ? `<small class="sr-snip">${esc(sn)}</small>` : ''}</span></a></li>`;
    }).join('')}</ul>`;
}
// 打字時只更新結果，不重畫整頁（輸入框不會失去焦點）；網址記住關鍵字，返回時還在
document.addEventListener('input', (e) => {
  if (e.target.id !== 'search-q') return;
  const q = e.target.value;
  document.getElementById('search-results').innerHTML = searchResults(q);
  history.replaceState(null, '', `#/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
});

// ---------- 頁面：設定（備份） ----------
async function viewSettings() {
  await loadVehicle();
  // 油價不擋畫面：先用上次存的牌價顯示，背景向中油更新，有新價格再重畫
  const here = location.hash;
  loadFuelPrice().then((changed) => {
    if (location.hash !== here) return;
    if (changed) render();
    else if (!fuelPriceInfo()) { const el = document.querySelector('[data-fuel-price]'); if (el) el.textContent = '暫時讀不到中油牌價，油錢試算會等查到後再算。'; }
  });
  const car = myVehicle();
  const fp = fuelPriceInfo();
  return `<h1>設定與備份</h1>
    <section class="card" data-tour="car">
      <h2>我的車</h2>
      ${car && Number(car.fuel_economy) > 0
        ? `<p><b>${esc(car.name)}</b>・平均油耗 <b>${esc(car.fuel_economy)}</b> 公里／公升・${esc(FUEL_LABEL[car.fuel_type] || car.fuel_type)}</p>`
        : '<p class="muted">還沒設定。填好油耗後，開車的交通沒填油錢時會自動試算：總里程 ÷ 油耗 × 中油最新牌價。</p>'}
      <p class="muted" data-fuel-price>${fp ? `目前中油牌價（${esc(fp.effective)} 起）：${Object.entries(fp.prices).map(([k, v]) => `${esc(FUEL_LABEL[k] || k)} ${esc(v)}`).join('・')} 元／公升` : '中油牌價讀取中…'}</p>
      <button ${car ? `data-edit="vehicles" data-id="${esc(car.id)}"` : 'data-new="vehicles"'}>${car ? '編輯' : `${icon('plus')}設定我的車`}</button>
    </section>
    ${auth.enabled ? `<section class="card ${auth.loginRequired ? '' : 'warn'}">
      <h2>登入保護</h2>
      <p class="note">${icon(auth.loginRequired ? 'lock' : 'unlock')}<span>目前：<b>${auth.loginRequired ? '開啟（需要登入才能使用）' : '暫停中（不用登入就能使用）'}</b></span></p>
      ${auth.signedIn
        ? `<button data-action="toggle-login" class="${auth.loginRequired ? '' : 'primary'}">${auth.loginRequired ? '暫停登入保護' : '重新開啟登入保護'}</button>`
        : '<p class="muted">要重新開啟，請先 <a href="#/login">登入</a>。</p>'}
      <p class="muted">測試時可暫時關閉。暫停期間任何知道網址的人都能看到和修改資料，新增的資料仍歸你的帳號，重新開啟後不會遺失。</p>
    </section>` : ''}
    ${auth.enabled && auth.signedIn ? `<section class="card ${auth.recovering ? 'highlight' : ''}">
      <h2>帳號</h2>
      ${auth.recovering ? '<p class="notice">請設定新的密碼。</p>' : ''}
      <p>登入帳號：<b>${esc(auth.user?.email || '')}</b></p>
      <form data-form="password" class="pw-form">
        <label class="field"><span>新密碼（至少 8 個字元）</span><input type="password" name="password" minlength="8" autocomplete="new-password" required></label>
        <label class="field"><span>再輸入一次</span><input type="password" name="confirm" minlength="8" autocomplete="new-password" required></label>
        <p class="error" data-msg></p>
        <button type="submit">更改密碼</button>
      </form>
      <hr>
      <button class="danger" data-action="logout">登出</button>
    </section>` : ''}
    <section class="card">
      <p>目前資料儲存位置：<b>${store.backend === 'local' ? '此瀏覽器（localStorage）' : 'Supabase 雲端'}</b></p>
      ${store.backend === 'local' ? '<p class="muted">資料只存在這台裝置的瀏覽器，清除瀏覽資料會遺失，請定期匯出備份。</p>' : '<p class="muted">資料存在雲端，換手機、換電腦都看得到。想多一份保險，可以偶爾匯出備份檔。</p>'}
      <button data-action="export">匯出 JSON</button>
      <label class="button">匯入 JSON<input type="file" accept="application/json" data-action="import" hidden></label>
    </section>
    <section class="card">
      <p><button data-action="onboarding">${icon('help')}重看新手導引</button></p>
      <p>網站版本：<b>${esc(document.querySelector('meta[name=app-version]')?.content || '開發版')}</b></p>
      <p class="muted">更新後若畫面怪怪的（新舊功能混在一起），重新整理一次即可；版本號變了代表已載入最新版。</p>
    </section>`;
}

// ---------- 共用表單 ----------
const MAPS_FILL = { foods: { name: 'name', label: '店名' }, lodgings: { name: 'name', label: '住宿名稱' } };
async function openForm(table, id, preset = {}) {
  const def = TABLES[table];
  const rec = id ? await store.get(table, id) : { ...Object.fromEntries(def.fields.filter((f) => f.default).map((f) => [f.key, f.default])), ...preset };
  const refs = {};
  for (const f of def.fields.filter((x) => x.ref)) refs[f.ref] ||= await store.list(f.ref);

  const input = (f) => {
    const v = rec[f.key] ?? '';
    const req = f.required ? 'required' : '';
    switch (f.type) {
      case 'checkbox': return `<label class="check-line"><input type="checkbox" name="${f.key}" ${v ? 'checked' : ''}> ${esc(f.text || '')}</label>`;
      case 'textarea': return `<textarea name="${f.key}" rows="3">${esc(v)}</textarea>`;
      case 'select': return `<select name="${f.key}">${f.options.map(([val, lab]) => `<option value="${val}" ${val === v ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
      case 'ref': return `<select name="${f.key}" ${req}><option value="">— 請選擇 —</option>${refs[f.ref].map((r) => `<option value="${esc(r.id)}" ${r.id === v ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>`;
      case 'multiref': return refs[f.ref].length
        ? `<div class="checks">${refs[f.ref].map((r) => `<label><input type="checkbox" name="${f.key}" value="${esc(r.id)}" ${(v || []).includes(r.id) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('')}</div>`
        : '<p class="muted">沒有可選的項目</p>';
      default: return `<input type="${f.type}" name="${f.key}" value="${esc(v)}" ${req} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : ''}>`;
    }
  };

  // 美食、住房：貼上 Google 地圖連結自動填名稱和地址
  const mapsFill = MAPS_FILL[table];
  $dialog.innerHTML = `<form method="dialog">
    <h2>${id ? '編輯' : '新增'}${def.label}</h2>
    ${mapsFill ? `<div class="field maps-paste"><span>${icon('map-pin')}貼上 Google 地圖連結</span>
      <div class="check-add"><input data-maps-paste placeholder="在 Google 地圖按「分享」→ 複製連結，貼在這裡" aria-label="Google 地圖連結" autocomplete="off" inputmode="url"><button type="button" data-maps-fill>自動填</button></div>
      <small class="muted" data-maps-msg>會自動填好${esc(mapsFill.label)}和地址，貼上就會開始讀。</small></div>` : ''}
    ${def.fields.map((f) => `<${f.type === 'checkbox' ? 'div' : 'label'} class="field" ${f.showIf ? `data-show-if='${esc(JSON.stringify(f.showIf))}'` : ''}><span>${esc(f.label)}${f.required ? ' *' : ''}${f.remind ? ` <small class="remind">${icon('alarm')}提醒日</small>` : ''}</span>${input(f)}${f.hint ? `<small class="muted">${esc(f.hint)}</small>` : ''}</${f.type === 'checkbox' ? 'div' : 'label'}>`).join('')}
    <p class="error" data-x="err" hidden></p>
    <div class="actions-bar"><button type="button" value="cancel">取消</button><button value="ok" class="primary">儲存</button></div>
  </form>`;
  // 依其他欄位決定是否顯示（例如開車才有停車費、ETC）；藏起來的欄位停用，填錯也不會擋住儲存
  const $form = $dialog.querySelector('form');
  const applyShowIf = () => $form.querySelectorAll('[data-show-if]').forEach((el) => {
    el.hidden = !Object.entries(JSON.parse(el.dataset.showIf)).every(([k, vals]) => vals.includes($form.elements[k]?.value));
    el.querySelectorAll('input, select, textarea').forEach((c) => { c.disabled = el.hidden; });
  });
  $form.onchange = applyShowIf;
  applyShowIf();
  // 欄位之間的檢查：結束日不能早於開始日、每個朋友名字最多 40 個字
  const checkFields = () => {
    const el = $form.elements;
    const notBefore = (a, b, msg) => el[b]?.setCustomValidity(el[a]?.value && el[b].value && el[b].value < el[a].value ? msg : '');
    notBefore('start_date', 'end_date', '結束日不能早於開始日');
    notBefore('check_in', 'check_out', '退房日不能早於入住日');
    const long = parseNames(el.companions?.value).find((n) => n.length > 40);
    el.companions?.setCustomValidity(long ? `「${long.slice(0, 10)}…」太長了，每個名字最多 40 個字` : '');
  };
  $form.addEventListener('input', checkFields);
  checkFields();
  if (mapsFill) {
    const $in = $form.querySelector('[data-maps-paste]');
    const $msg = $form.querySelector('[data-maps-msg]');
    const fill = async () => {
      if (!$in.value.trim()) return;
      $msg.className = 'muted'; $msg.textContent = '讀取中…（查地址可能要幾秒）';
      try {
        const r = await readMapsLink($in.value);
        if (r.name) $form.elements[mapsFill.name].value = r.name;
        if (r.address) $form.elements.address.value = r.address;
        $msg.className = 'ok'; $msg.textContent = `已填入${[r.name && mapsFill.label, r.address && '地址'].filter(Boolean).join('和')}，請確認一下。${!r.address ? '這個連結沒有地址，可以再補。' : r.approx ? '地址是用地圖座標查的，可能是附近的門牌。' : ''}`;
      } catch (e) { $msg.className = 'error'; $msg.textContent = e.message; }
    };
    $in.onpaste = () => setTimeout(fill);
    $in.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fill(); } }; // 不要送出表單
    $form.querySelector('[data-maps-fill]').onclick = fill;
  }
  $dialog.returnValue = '';
  $dialog.showModal();
  // 填到一半按取消或 Esc：有改過就先問一聲，避免辛苦填的內容不見
  const snap = () => JSON.stringify([...new FormData($form)].map(([k, v]) => [k, String(v)]));
  const initial = snap();
  const discard = () => snap() === initial || confirm('還沒儲存，確定要放棄這次的修改？');
  $dialog.oncancel = (e) => { if (!discard()) e.preventDefault(); };
  $form.querySelector('button[value=cancel]').onclick = () => { if (discard()) $dialog.close('cancel'); };
  $dialog.dirty = () => snap() !== initial;
  $dialog.onclose = () => { $dialog.oncancel = null; $dialog.dirty = null; };
  // 先存檔、存好才關視窗；存不進去就留著視窗和填的內容，顯示原因
  $form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData($form);
    const values = {};
    for (const f of def.fields) {
      if (f.type === 'multiref') { values[f.key] = fd.getAll(f.key); continue; }
      if (f.type === 'checkbox') { values[f.key] = fd.get(f.key) === 'on'; continue; }
      if ($form.querySelector(`[name="${f.key}"]`)?.closest('[hidden]')) { values[f.key] = null; continue; } // 隱藏的欄位清空
      const raw = fd.get(f.key);
      values[f.key] = raw === '' || raw == null ? null : f.type === 'number' ? Number(raw) : raw;
    }
    const ok = e.submitter || $form.querySelector('button[value=ok]');
    ok.disabled = true;
    let saved;
    try { saved = await store.save(table, id, values); } catch (err) { ok.disabled = false; saveFailed(err, $form); return; }
    $dialog.close('ok');
    if (!id && table === 'festivals') location.hash = `#/festivals/${saved.id}`;
    else render();
  };
}
// 存檔失敗：視窗和填的內容留著，把原因寫在視窗裡；登入過期就回登入畫面（跟換頁時一樣）
function saveFailed(err, $form) {
  if (err.auth) {
    Object.assign($dialog, { onclose: null, oncancel: null, dirty: null }); // 只重畫一次，登入畫面的提醒才不會被洗掉
    $dialog.close();
    auth.clear(); auth.loginRequired = true;
    loginNotice = '登入已過期，剛剛填的內容沒有存到，請重新登入後再填一次';
    render();
    return;
  }
  const $err = $form.querySelector('[data-x=err]');
  $err.hidden = false;
  $err.textContent = `存檔失敗：${err.message}`;
}

// 自動產生清單：先列出建議和原因，勾掉不要的再加入
async function openSuggestions(fid) {
  const [festivals, lodgings, transports, subs, checks] = await Promise.all(['festivals', 'lodgings', 'transports', 'sub_events', 'checklist_items'].map((t) => store.list(t)));
  const f = festivals.find((x) => x.id === fid);
  if (!f) return;
  const mine = (rows) => rows.filter((r) => r.festival_id === fid);
  const items = mine(checks);
  const list = suggestions(f, { lodgings: mine(lodgings), transports: mine(transports), subs: mine(subs), weather: weatherFor(f) }, items);
  if (!list.length) { render(); return; }
  $dialog.innerHTML = `<form method="dialog">
    <h2>自動產生清單</h2>
    <p class="muted">依「${esc(f.name)}」的類型、日期、天氣、住房、交通和小活動整理。勾掉不需要的，再按加入。</p>
    <ul class="suggest-list">${list.map((x, i) => `<li><label><input type="checkbox" name="pick" value="${i}" checked><span><span class="sg-text">${esc(x.text)}</span><small class="sg-why">${esc(x.why)}</small></span></label></li>`).join('')}</ul>
    <div class="actions-bar"><button type="button" class="linkish" data-x="toggle-all">全部取消勾選</button><span class="spacer"></span><button value="cancel" formnovalidate>取消</button><button value="ok" class="primary" data-x="ok">加入 ${list.length} 項</button></div>
  </form>`;
  const $form = $dialog.querySelector('form');
  const sync = () => {
    const n = $form.querySelectorAll('input[name=pick]:checked').length;
    const ok = $form.querySelector('[data-x=ok]');
    ok.textContent = `加入 ${n} 項`; ok.disabled = !n;
    $form.querySelector('[data-x=toggle-all]').textContent = n ? '全部取消勾選' : '全部勾選';
  };
  $form.onchange = sync;
  $form.querySelector('[data-x=toggle-all]').onclick = () => {
    const on = !$form.querySelectorAll('input[name=pick]:checked').length;
    $form.querySelectorAll('input[name=pick]').forEach((c) => { c.checked = on; });
    sync();
  };
  $dialog.returnValue = '';
  $dialog.showModal();
  $dialog.onclose = async () => {
    if ($dialog.returnValue !== 'ok') return;
    const picks = [...$form.querySelectorAll('input[name=pick]:checked')].map((c) => list[Number(c.value)]);
    let sort = items.reduce((m, r) => Math.max(m, r.sort ?? 0), -1);
    for (const x of picks) await store.save('checklist_items', null, { festival_id: fid, text: x.text, done: false, sort: ++sort });
    render();
  };
}

// 我的清單範本：常帶的東西存一次，每個活動都能一鍵加入；也可以把這份清單存成範本
async function openTemplates(fid) {
  const [tplAll, checks] = await Promise.all([store.list('checklist_templates'), store.list('checklist_items')]);
  const tpl = [...tplAll].sort(byOrder);
  const items = checks.filter((r) => r.festival_id === fid);
  const have = new Set(items.map((r) => normText(r.text)));
  const inTpl = new Set(tpl.map((t) => normText(t.text)));
  const fresh = [...new Map(items.filter((r) => !inTpl.has(normText(r.text))).map((r) => [normText(r.text), r])).values()];
  $dialog.innerHTML = `<form method="dialog" class="tpl-form">
    <h2>我的清單範本</h2>
    <p class="muted">常帶的東西存在這裡，每個活動都能勾選加入。按 ${icon('x')} 從範本移除，不影響已經加進清單的項目。</p>
    ${tpl.length ? `<ul class="suggest-list tpl-list">${tpl.map((t) => {
      const dup = have.has(normText(t.text));
      return `<li><label><input type="checkbox" name="pick" value="${esc(t.id)}" ${dup ? 'disabled' : 'checked'}><span><span class="sg-text">${esc(t.text)}</span>${dup ? '<small class="sg-why">已在清單</small>' : ''}</span></label>
        <button type="button" class="icon-btn sm" data-x="del" data-id="${esc(t.id)}" title="從範本移除" aria-label="從範本移除「${esc(t.text)}」">${icon('x')}</button></li>`;
    }).join('')}</ul>` : '<p class="muted empty">範本還是空的。下面可以新增，或把這個活動目前的清單存進來。</p>'}
    <div class="check-add"><input data-x="new" maxlength="200" placeholder="新增到範本，例如 行動電源、證件" aria-label="新增範本項目" autocomplete="off"><button type="button" data-x="add">${icon('plus')}新增</button></div>
    ${fresh.length ? `<p><button type="button" class="linkish" data-x="save-all">${icon('upload')}把這個活動的清單存進範本（${fresh.length} 項）</button></p>` : ''}
    <div class="actions-bar"><span class="spacer"></span><button value="cancel" formnovalidate>關閉</button><button value="ok" class="primary" data-x="ok">加入清單</button></div>
  </form>`;
  const $form = $dialog.querySelector('form');
  const sync = () => {
    const n = $form.querySelectorAll('input[name=pick]:checked').length;
    const ok = $form.querySelector('[data-x=ok]');
    ok.textContent = n ? `加入 ${n} 項` : '加入清單'; ok.disabled = !n;
  };
  sync();
  $form.onchange = sync;
  let maxSort = tpl.reduce((m, t) => Math.max(m, t.sort ?? 0), -1);
  const reopen = () => { $dialog.onclose = null; $dialog.close(); openTemplates(fid); };
  const addNew = async () => {
    const input = $form.querySelector('[data-x=new]');
    const text = input.value.trim();
    if (!text || inTpl.has(normText(text))) { input.value = ''; return; }
    await store.save('checklist_templates', null, { text, sort: ++maxSort });
    reopen();
  };
  $form.querySelector('[data-x=new]').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } };
  $form.onclick = async (e) => {
    const x = e.target.closest('button')?.dataset.x;
    if (x === 'add') addNew();
    if (x === 'del') { await store.remove('checklist_templates', e.target.closest('button').dataset.id); reopen(); }
    if (x === 'save-all') {
      for (const r of [...fresh].sort(byOrder)) await store.save('checklist_templates', null, { text: r.text.trim(), sort: ++maxSort });
      reopen();
    }
  };
  $dialog.returnValue = '';
  // 關掉時一律重畫：範本可能改過，清單按鈕上的數字要更新
  $dialog.onclose = async () => {
    if ($dialog.returnValue === 'ok') {
      const ids = [...$form.querySelectorAll('input[name=pick]:checked')].map((c) => c.value);
      let sort = items.reduce((m, r) => Math.max(m, r.sort ?? 0), -1);
      for (const t of tpl.filter((x) => ids.includes(x.id))) await store.save('checklist_items', null, { festival_id: fid, text: t.text, done: false, sort: ++sort });
    }
    render();
  };
  $dialog.showModal();
}

// 複製活動：每年都去的活動，連住房、交通、小活動、美食、清單一起複製，日期往後移
async function openCopy(fid) {
  const f = await store.get('festivals', fid);
  if (!f) return;
  const all = await Promise.all(COPY_PARTS.map(([t]) => store.list(t)));
  const data = Object.fromEntries(COPY_PARTS.map(([t], i) => [t, all[i].filter((r) => r.festival_id === fid)]));
  const count = (t) => (t === 'lodgings' ? data[t].filter((r) => r.status !== 'cancelled') : data[t]).length;
  const start0 = f.start_date ? nextYearSameWeekday(f.start_date) : '';
  $dialog.innerHTML = `<form method="dialog" class="copy-form">
    <h2>複製活動</h2>
    <p class="muted">複製成下一次的「${esc(f.name)}」。日期會跟著開始日一起往後移，住房和交通改回「候選／規劃中」，清單全部取消勾選；參加紀錄不會複製。</p>
    <label class="field"><span>名稱</span><input name="name" required value="${esc(bumpName(f.name, f.start_date, start0))}"></label>
    <label class="field"><span>新的開始日</span><input type="date" name="start" value="${esc(start0)}" ${f.start_date ? 'required' : ''}>
      <small class="muted">${f.start_date ? `預設是明年同一個星期幾；原本 ${esc(f.start_date)}` : '原本的活動沒有日期，可以先留空'}</small></label>
    <div class="field"><span>一起複製</span>
      ${COPY_PARTS.map(([t, label]) => `<label class="check-line"><input type="checkbox" name="part" value="${t}" ${count(t) ? 'checked' : 'disabled'}><span>${label}<small class="muted">${count(t)} 筆</small></span></label>`).join('')}
    </div>
    <p class="error" data-msg></p>
    <div class="actions-bar"><span class="spacer"></span><button type="button" value="cancel">取消</button><button value="ok" class="primary">${icon('copy')}複製</button></div>
  </form>`;
  const $form = $dialog.querySelector('form');
  $form.querySelector('button[value=cancel]').onclick = () => $dialog.close('cancel'); // 不是送出鈕，按 Enter 才會複製
  // 改日期時，名稱裡的年份跟著換（使用者自己改過名稱就不動）
  let autoName = $form.elements.name.value;
  $form.elements.start.onchange = () => {
    if ($form.elements.name.value !== autoName) return;
    autoName = $form.elements.name.value = bumpName(f.name, f.start_date, $form.elements.start.value);
  };
  $dialog.returnValue = '';
  $dialog.onclose = async () => {
    if ($dialog.returnValue !== 'ok') return;
    const parts = [...$form.querySelectorAll('input[name=part]:checked')].map((c) => c.value);
    const { festival, children } = planCopy(f, data, { start: $form.elements.start.value, name: $form.elements.name.value.trim(), parts });
    try {
      const saved = await store.save('festivals', null, festival);
      for (const [t, rows] of Object.entries(children)) for (const v of rows) await store.save(t, null, { ...v, festival_id: saved.id });
      location.hash = `#/festivals/${saved.id}`;
    } catch (e) { alert(`複製失敗：${e.message}`); }
  };
  $dialog.showModal();
}

// 加入行事曆：每個日期一個 Google 日曆連結，或一次下載 .ics
async function openCalendar(fid) {
  const f = await store.get('festivals', fid);
  if (!f) return;
  const [lodgings, transports, subs] = await Promise.all(['lodgings', 'transports', 'sub_events'].map((t) => store.list(t)));
  const mine = (rows) => rows.filter((r) => r.festival_id === fid);
  const evs = calendarEvents(f, { lodgings: mine(lodgings), transports: mine(transports), subs: mine(subs) });
  const when = (e) => (e.start ? fmtDate(e.start) : e.endDate && e.endDate !== e.date ? `${e.date} ～ ${e.endDate}` : e.date);
  $dialog.innerHTML = `<form method="dialog">
    <h2>加入行事曆</h2>
    ${evs.length ? `<p class="muted">按「Google 日曆」會開新分頁，確認後按儲存。iPhone 或 Outlook 可以按「下載全部」，一次匯入，期限類的會在前一天早上 9 點提醒。</p>
    <ul class="cal-list">${evs.map((e) => `<li><span class="cal-main"><span class="pill">${esc(e.kind)}</span><span class="cal-title">${esc(e.title)}</span><small class="muted">${esc(when(e))}</small></span>
      <a class="cal-link" href="${esc(gcalUrl(e))}" target="_blank" rel="noopener">${icon('external')}Google 日曆</a></li>`).join('')}</ul>`
    : '<p class="muted">這個活動沒有今天以後的日期。先填開始日、售票日，或住房的免費取消期限，再來加入。</p>'}
    <div class="actions-bar"><span class="spacer"></span><button value="cancel" formnovalidate>關閉</button>${evs.length ? `<button type="button" class="primary" data-x="ics">${icon('download')}下載全部（${evs.length} 個）</button>` : ''}</div>
  </form>`;
  const ics = $dialog.querySelector('[data-x=ics]');
  if (ics) ics.onclick = () => {
    const blob = new Blob([icsFile(evs)], { type: 'text/calendar;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${f.name}.ics` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  $dialog.onclose = null;
  $dialog.showModal();
}

// ---------- 事件委派 ----------
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (b && 'calDay' in b.dataset) {
    const day = b.dataset.calDay; const cur = location.hash.match(/m=(\d{4}-\d{2})/)?.[1] || today().slice(0, 7);
    calDay = calDay === day ? '' : day;
    if (day && !day.startsWith(cur)) location.hash = `#/calendar?m=${day.slice(0, 7)}`; // 點到灰色的上／下個月日期就換月
    else render();
    return;
  }
  if (b?.dataset.jump) {
    const el = document.querySelector(`[data-section="${CSS.escape(b.dataset.jump)}"]`);
    if (el) { el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); }
    return;
  }
  if (!b) return;
  if (b.dataset.new) openForm(b.dataset.new, null, b.dataset.festival ? { festival_id: b.dataset.festival } : {});
  else if (b.dataset.edit) openForm(b.dataset.edit, b.dataset.id);
  else if (b.dataset.del) {
    const t = b.dataset.del;
    // 整場活動連同底下資料一起刪，先確認；其他的直接刪，下方可按「復原」
    if (t === 'festivals' && !confirm(`確定刪除這筆${TABLES[t].label}？\n（相關的住房、交通、參加紀錄也會一併刪除，刪除後幾秒內可以復原）`)) return;
    await removeWithUndo(t, b.dataset.id);
    if (location.hash.startsWith('#/festivals/') && t === 'festivals') location.hash = '#/festivals';
    else render();
  } else if (b.dataset.action === 'toggle-login') {
    const pause = auth.loginRequired;
    if (pause && !confirm('暫停登入保護後，任何知道網址的人都能看到和修改你的資料。\n測試完請記得回來重新開啟。\n\n確定暫停？')) return;
    b.disabled = true;
    try { await auth.setLoginRequired(!pause); } catch (err) { alert(err.message); }
    render();
  } else if (b.dataset.action === 'logout') {
    if (!confirm('確定登出？')) return;
    await auth.signOut();
    location.hash = '#/';
    render();
  } else if (b.dataset.action === 'forgot') {
    const form = b.closest('form');
    const email = form.elements.email.value.trim();
    const $msg = form.querySelector('[data-msg]');
    if (!email) { $msg.textContent = '請先在上方輸入 Email'; return; }
    b.disabled = true;
    try { await auth.sendReset(email); $msg.className = 'ok'; $msg.textContent = '如果這個 Email 有帳號，重設密碼的信已寄出，請到信箱點連結。'; }
    catch (err) { $msg.className = 'error'; $msg.textContent = err.message; }
    finally { b.disabled = false; }
  } else if (b.dataset.action === 'filter-type') {
    typeFilter = b.dataset.type;
    render();
  } else if (b.dataset.action === 'finish-festival') {
    b.disabled = true;
    const f = await store.get('festivals', b.dataset.id);
    if (!f) return;
    const before = { status: f.status, planning: f.planning };
    await store.save('festivals', f.id, { status: 'done', planning: false });
    toast(`已完成「${esc(f.name)}」，移到已參加`, { action: { label: '復原', run: async () => { await store.save('festivals', f.id, before); toast('已復原', { ms: 2500 }); render(); } } });
    render();
  } else if (b.dataset.action === 'toggle-planning') {
    b.disabled = true;
    await store.save('festivals', b.dataset.id, { planning: !b.dataset.on });
    render();
  } else if (b.dataset.action === 'find-transit') {
    const fid = b.dataset.id;
    const record = b.dataset.record ? await store.get('transports', b.dataset.record) : null;
    openTransitSearch(fid, {
      record,
      onSave: async (values) => {
        if (record) { await store.save('transports', record.id, values); render(); }
        else openForm('transports', null, { festival_id: fid, ...values });
      },
    });
  } else if (b.dataset.action === 'check-suggest') {
    openSuggestions(b.dataset.id);
  } else if (b.dataset.action === 'expense-new') {
    openExpense(b.dataset.id);
  } else if (b.dataset.action === 'expense-edit') {
    openExpense(b.dataset.festival, b.dataset.id);
  } else if (b.dataset.action === 'expense-copy') {
    const [f, list] = await Promise.all([store.get('festivals', b.dataset.id), store.list('expenses')]);
    const text = settleText(f, summary(f, list.filter((e) => e.festival_id === f.id)));
    try { await navigator.clipboard.writeText(text); toast('已複製結算，可以貼到 LINE 給朋友', { ms: 3000 }); } catch { prompt('複製下面的文字：', text); }
  } else if (b.dataset.action === 'check-done-last') {
    b.disabled = true;
    const ids = [...document.querySelectorAll(`[data-sortable="${CSS.escape(b.dataset.id)}"] > li`)];
    await saveOrder([...ids.filter((li) => !li.classList.contains('done')), ...ids.filter((li) => li.classList.contains('done'))].map((li) => li.dataset.id));
    render();
  } else if (b.dataset.action === 'check-del') {
    b.disabled = true;
    await removeWithUndo('checklist_items', b.dataset.id);
    render();
  } else if (b.dataset.action === 'onboarding') {
    showOnboarding();
  } else if (b.dataset.action === 'find-food') {
    openFoodSearch(b.dataset.id, b.dataset.place || '', (preset) => openForm('foods', null, preset));
  } else if (b.dataset.action === 'find-lodging') {
    openLodgingSearch(b.dataset.id, (preset) => openForm('lodgings', null, preset));
  } else if (b.dataset.action === 'export-trip') {
    openExport(b.dataset.id);
  } else if (b.dataset.action === 'add-calendar') {
    openCalendar(b.dataset.id);
  } else if (b.dataset.action === 'check-template') {
    openTemplates(b.dataset.id);
  } else if (b.dataset.action === 'copy-festival') {
    openCopy(b.dataset.id);
  } else if (b.dataset.action === 'recap-write') {
    const f = await store.get('festivals', b.dataset.id);
    openForm('attendances', null, { festival_id: b.dataset.id, attended_date: f?.start_date || '' });
  } else if (b.dataset.action === 'recap-went' || b.dataset.action === 'recap-skip') {
    await store.save('festivals', b.dataset.id, { status: b.dataset.action === 'recap-went' ? 'done' : 'skip' });
    render();
  } else if (b.dataset.action === 'recap-dismiss') {
    dismissRecap(b.dataset.id);
    render();
  } else if (b.dataset.action === 'export') {
    try {
      const blob = new Blob([JSON.stringify(await store.exportAll(), null, 2)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `人生紀錄-備份-${today()}.json` });
      a.click();
      toast('已下載備份檔，請存到安全的地方');
    } catch (err) { alert(`匯出失敗：${err.message}`); }
  }
});
// 登入、改密碼表單
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const $msg = form.querySelector('[data-msg]');
  const btn = form.querySelector('button[type=submit]');
  $msg.className = 'error'; $msg.textContent = '';
  btn.disabled = true;
  try {
    if (form.dataset.form === 'login') {
      await auth.signIn(form.elements.email.value.trim(), form.elements.password.value, form.elements.remember.checked);
      await auth.loadSettings();
      if (location.hash === '#/login') location.hash = '#/'; else render();
    } else if (form.dataset.form === 'password') {
      if (form.elements.password.value !== form.elements.confirm.value) throw new Error('兩次輸入的密碼不一樣');
      await auth.changePassword(form.elements.password.value);
      auth.recovering = false;
      form.reset();
      $msg.className = 'ok'; $msg.textContent = '密碼已更新';
    }
  } catch (err) {
    $msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// 行前清單：勾選即存；新增一項後游標留在輸入框，方便連續輸入
document.addEventListener('change', async (e) => {
  const id = e.target.dataset?.check;
  if (!id) return;
  e.target.closest('li')?.classList.toggle('done', e.target.checked);
  await store.save('checklist_items', id, { done: e.target.checked });
  render();
});
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-check-add]');
  if (!form) return;
  e.preventDefault();
  const text = form.elements.text.value.trim();
  if (!text) return;
  form.elements.text.value = '';
  const fid = form.dataset.checkAdd;
  const items = (await store.list('checklist_items')).filter((r) => r.festival_id === fid);
  await store.save('checklist_items', null, { festival_id: fid, text, done: false, sort: items.reduce((m, r) => Math.max(m, r.sort ?? 0), -1) + 1 });
  await render();
  document.querySelector(`form[data-check-add="${CSS.escape(fid)}"] input`)?.focus();
});

// 備份檔檢查（本機、雲端都一樣）：認得的資料表都要是「每筆都是有 id 的資料」的陣列，有一張不對就整份不收
const BACKUP_TABLES = [...Object.keys(TABLES), 'checklist_templates', 'shares'];
const isRow = (r) => !!r && typeof r === 'object' && !Array.isArray(r) && typeof r.id === 'string' && r.id !== '';
const isBackup = (d) => !!d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.festivals)
  && BACKUP_TABLES.every((t) => !(t in d) || (Array.isArray(d[t]) && d[t].every(isRow)));
document.addEventListener('change', async (e) => {
  if (e.target.dataset.action !== 'import' || !e.target.files[0]) return;
  const file = e.target.files[0];
  e.target.value = '';
  const msg = store.backend === 'local' ? '匯入會覆蓋目前所有資料，確定？' : '匯入會把備份裡的資料放回去：同一筆會被備份蓋過，其他資料不會刪掉。確定？';
  if (!confirm(msg)) return;
  try {
    const data = JSON.parse(await file.text());
    if (!isBackup(data)) throw new Error('這不是人生紀錄的備份檔');
    await store.importAll(data);
    alert('匯入完成');
  } catch (err) { alert(`匯入失敗：${err.message}`); }
  render();
});

// 新手導引：右上角按鈕、設定頁按鈕、第一次進站（看得到主畫面時）自動打開
async function showOnboarding() {
  if (tourActive()) return;
  const all = await store.list('festivals').catch(() => []);
  // 活動頁一律用不存檔的範例資料示範：每一區都有內容、按鈕狀態也跟說明對得上，不會動到真的活動
  openOnboarding({
    hasData: all.length > 0,
    detailHash: '#/tour-demo',
    onNewFestival: () => {
      // 先換頁、換好再開表單（換頁時會關掉開著的視窗）
      if (location.hash === '#/festivals') return openForm('festivals', null);
      addEventListener('hashchange', () => openForm('festivals', null), { once: true });
      location.hash = '#/festivals';
    },
  });
}
document.getElementById('help-btn').addEventListener('click', showOnboarding);
function maybeOnboarding() {
  if (document.body.classList.contains('shared')) return;
  if (onboardingSeen() || tourActive() || document.body.classList.contains('logged-out') || document.querySelector('dialog[open]')) return;
  showOnboarding();
}

initTheme();
(async () => {
  if (auth.enabled) await auth.loadSettings();
  if (auth.signedIn && !auth.user?.email) await auth.loadUser().catch(() => {});
  if (auth.linkError) toast(auth.linkError);
  render();
})();
