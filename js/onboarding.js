// 新手導覽（聚焦式）：畫面變暗、只亮出要介紹的地方，旁邊放說明卡，實際帶著走過各頁
// 第一次進站自動開始；之後可從右上角「使用說明」或設定頁重看。隨時可以按「略過」
// 只記在這個瀏覽器（localStorage），換裝置或清除瀏覽資料會再出現一次
const SEEN_KEY = 'pmp001:onboarded';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// route：導覽到這步時切到哪一頁（'detail' ＝ 拿來示範的活動頁）；target：要亮出來的元素
const STEPS = [
  {
    icon: '<img src="icons/icon-192.png" alt="" width="64" height="64">', title: '歡迎來到人生紀錄',
    text: '把想去的活動、行前規劃和參加回憶記在同一個地方。接下來帶你實際走一遍，隨時可以按「略過」。',
  },
  {
    route: '#/festivals', target: 'header nav a[href="#/festivals"]', title: '活動',
    text: '所有活動都在這裡，可以依類型篩選。音樂祭、演唱會、展覽、旅行、朋友聚會都能記。手機上這排選單在畫面最下方，大拇指就按得到。',
  },
  {
    route: '#/festivals', target: '[data-new="festivals"]', title: '新增活動',
    text: '按這裡新增活動，填名稱、日期、城市與場地。選「其他」類型可以自己取名；填了售票日，總覽會提醒你。活動前兩週，總覽和活動頁會顯示當地天氣預報。',
  },
  {
    route: '#/festivals', target: 'a[href="#/calendar"]', title: '月曆',
    text: '按這裡切換成月曆，所有活動、售票日、取消期限、開放訂票、交通和小活動排在同一張月曆上，哪個週末有空、哪天要搶票一眼就看到。點一天會列出那天的事。',
  },
  {
    route: 'detail', target: '[data-action="toggle-planning"]', title: '標記待規劃',
    text: '打開一個活動，按這裡就會放進「行前規劃」，要準備的活動集中在一起。標記之後這裡會多一個「完成活動」，去完了按它就會改成已參加、移出規劃中。',
  },
  {
    route: 'detail', target: '.jump', title: '快速跳轉、下一步',
    text: '活動頁很長時，點上面這排就跳到清單、住房、交通等區塊。下面的「下一步」會提醒還沒訂的住房、快開賣的門票、還沒勾的清單，點一下就跳過去；行前規劃頁也看得到。',
  },
  {
    route: 'detail', target: '[data-section="checklist"]', title: '行前清單',
    text: '要準備的事和要帶的東西列在這裡，勾選就會記下。按「自動產生清單」（已經有項目時是「依活動補充」）會依這個活動的類型、天氣、售票日、住房、交通和小活動整理一份，每項都寫了原因；常帶的東西存進「我的範本」，每個活動一鍵加入。長按一項就能拖曳排順序。總覽會顯示完成幾項。',
  },
  {
    route: 'detail', target: '[data-section="sub_events"]', title: '小活動',
    text: '主活動裡衍伸的演出、見面會、聚餐、順遊景點都記在這。地點留空就是主活動場地，費用會列入匯出分攤。',
  },
  {
    route: 'detail', target: '[data-section="lodgings"]', title: '住房',
    text: '按「找住房」輸入預算、人數、房型，一鍵打開各訂房網站；新增住房時貼上 Google 地圖連結會自動填名稱和地址。住房旁邊還有「附近停車場」「附近美食」。只提供連結，不處理付款。',
  },
  {
    route: 'detail', target: '[data-section="transports"]', title: '交通',
    text: '「查時刻表」查高鐵／台鐵班次，記下就存成交通；大眾運輸填站名或城市，票價會自動試算。開車目的地填到達的店名或地址，會算油錢和 ETC，選「去回程」算兩趟；停車場可以填多個，第一個是首選、其他當備案。',
  },
  {
    route: 'detail', target: '[data-section="foods"]', title: '美食',
    text: '「附近美食」搜尋場地或住房附近的店，喜歡就記下來；在 Google 地圖按「分享」複製連結，貼到新增美食的表單會自動填店名和地址。填了每人預算會列入匯出。',
  },
  {
    route: 'detail', target: '[data-tour="budget"]', title: '預算',
    text: '在活動的「編輯」填門票、每人預算和同行朋友人數，這裡會把住房、交通、小活動、餐費和門票加起來，顯示每人大約花多少；住房和開車由大家平分，超出預算時進度條會變紅。行前規劃也看得到。',
  },
  {
    route: 'detail', target: '[data-tour="expenses"]', title: '實際花費、分帳',
    text: '活動中按「記一筆」，記下項目、金額、誰付的、誰要分。會算出你實際花了多少、跟預算比還剩多少，以及誰該給誰多少；按「複製結算」就能貼到 LINE 給朋友。',
  },
  {
    route: 'detail', target: '[data-action="add-calendar"]', title: '加入行事曆',
    text: '把活動、售票日、免費取消期限、開放訂票、交通和小活動加進行事曆：每一項可以按「Google 日曆」，或按「下載全部」一次匯入 iPhone 行事曆、Outlook，期限的前一天早上 9 點會提醒。',
  },
  {
    route: 'detail', target: '[data-action="copy-festival"]', title: '複製活動',
    text: '每年都去的活動，按這裡複製成下一次：預設明年同一個星期幾，日期和名稱裡的年份會自動換，住房、交通、小活動、美食、清單可以勾選一起帶過來，改改細節就好。',
  },
  {
    route: 'detail', target: '[data-action="export-trip"]', title: '匯出行程、分攤費用',
    text: '會帶入活動裡填的同行人數和門票，住房、交通、小活動、餐費自動算出每人要付多少，可存成圖片或 PDF；按「分享連結」產生唯讀網址，朋友不用登入就能看到最新行程。',
  },
  {
    route: 'detail', target: '[data-section="attendances"]', title: '參加紀錄',
    text: '活動結束後，「確定參加」會自動改成「已參加」並移出規劃中，總覽也會提醒你寫紀錄。寫下評分、看了哪些演出和心得，「參加紀錄」頁會幫你整理成回憶。',
  },
  {
    route: '#/settings', target: '[data-tour="car"]', title: '我的車',
    text: '開車的話先在這裡填一次油耗，油錢會用中油最新牌價自動試算。國定假日記得在交通勾「連假」。',
  },
  {
    route: '#/settings', target: '.search-btn', title: '搜尋',
    text: '忘記某間店、某個住宿記在哪一場？按放大鏡輸入關鍵字，活動、小活動、住房、交通、美食、參加紀錄和清單會一起找。',
  },
  {
    route: '#/settings', target: '#help-btn', title: '想再看一次？',
    text: '隨時按這裡重看導覽。刪錯東西別擔心，畫面下方會出現「復原」；表單填到一半按取消，也會先問你要不要放棄。設定頁可以匯出備份，右上角可以切換深色模式。',
  },
];

let active = false;
export const tourActive = () => active;
export const onboardingSeen = () => localStorage.getItem(SEEN_KEY) === '1';

// 等頁面畫好、目標出現（換頁是非同步的）
async function waitFor(sel, ms = 4000) {
  const end = Date.now() + ms;
  for (;;) {
    const el = document.querySelector(sel);
    if (el) return el;
    if (Date.now() > end) return null;
    await sleep(60);
  }
}

// opts.hasData：已經有活動時，最後一步不顯示「新增第一個活動」
// opts.detailHash：拿來示範的活動頁（預設不存檔的範例頁 #/tour-demo）
// opts.onNewFestival：按「＋ 新增第一個活動」時呼叫
export function openOnboarding({ hasData = false, detailHash = '#/tour-demo', onNewFestival } = {}) {
  if (active) return;
  active = true;
  const startHash = location.hash || '#/';
  const steps = STEPS.map((s) => ({ ...s, route: s.route === 'detail' ? detailHash : s.route }));
  const $t = Object.assign(document.createElement('div'), { id: 'tour', className: 'tour' });
  $t.setAttribute('role', 'dialog');
  $t.setAttribute('aria-modal', 'true');
  $t.innerHTML = '<div class="tour-hole"></div><div class="tour-card" aria-live="polite"></div>';
  document.body.append($t);
  document.body.classList.add('touring');
  const $hole = $t.querySelector('.tour-hole');
  const $card = $t.querySelector('.tour-card');
  let i = 0;
  let token = 0;
  let target = null;

  const draw = () => {
    const s = steps[i];
    const last = i === steps.length - 1;
    $card.innerHTML = `
      <div class="tour-arrow"></div>
      ${s.icon ? `<div class="tour-icon">${s.icon}</div>` : ''}
      <h3>${esc(s.title)}</h3>
      <p>${esc(s.text)}</p>
      <div class="tour-foot">
        <span class="tour-count">${i + 1} / ${steps.length}</span>
        ${last ? '' : '<button type="button" class="tour-skip" data-t="skip">略過</button>'}
        ${i > 0 ? '<button type="button" data-t="prev">上一步</button>' : ''}
        ${last
          ? `${!hasData && onNewFestival ? '<button type="button" data-t="new">新增第一個活動</button>' : ''}<button type="button" class="primary" data-t="done">開始使用</button>`
          : '<button type="button" class="primary" data-t="next">下一步</button>'}
      </div>`;
    $card.querySelector('[data-t=next], [data-t=done]')?.focus({ preventScroll: true });
  };

  // 依目標位置擺放亮框與說明卡（換頁、捲動、視窗大小改變、頁面重畫都會重算）
  const place = () => {
    const s = steps[i];
    if (s.target && !target?.isConnected) target = document.querySelector(s.target);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = $card.offsetWidth;
    const ch = $card.offsetHeight;
    if (!s.target || !target) {
      // 沒有目標：整個畫面變暗，說明卡放中間
      Object.assign($hole.style, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px' });
      $hole.classList.add('none');
      $card.className = 'tour-card center';
      Object.assign($card.style, { left: `${(vw - cw) / 2}px`, top: `${Math.max(12, (vh - ch) / 2)}px` });
      return;
    }
    $hole.classList.remove('none');
    // 很高的區塊只亮出標題列，說明卡才不會蓋住
    let el = target;
    if (el.getBoundingClientRect().height > vh * 0.45) el = el.querySelector('.head') || el;
    const r = el.getBoundingClientRect();
    const pad = 6;
    const box = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
    Object.assign($hole.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    const gap = 14;
    const below = box.top + box.height + gap;
    const above = box.top - gap - ch;
    let top;
    let side;
    if (below + ch <= vh - 12) { top = below; side = 'below'; }
    else if (above >= 12) { top = above; side = 'above'; }
    else { top = Math.max(12, vh - ch - 12); side = 'over'; }
    const left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), vw - cw - 12);
    $card.className = `tour-card ${side}`;
    Object.assign($card.style, { left: `${left}px`, top: `${top}px` });
    const $arrow = $card.querySelector('.tour-arrow');
    if ($arrow) $arrow.style.left = `${Math.min(Math.max(16, r.left + r.width / 2 - left - 7), cw - 30)}px`;
  };

  const show = async (k) => {
    i = k;
    const mine = ++token;
    const s = steps[i];
    target = null;
    draw();
    place();
    if (s.route && location.hash !== s.route) location.hash = s.route;
    if (s.target) {
      const el = await waitFor(s.target);
      if (mine !== token) return;
      target = el;
      if (el) {
        // 置中後說明卡放得下（上或下）就置中；放不下就把區塊貼齊頁首下方，讓說明卡接在下面
        const vh = window.innerHeight;
        const r = el.getBoundingClientRect();
        const h = Math.min(r.height, vh * 0.45);
        const ch = $card.offsetHeight + 30;
        const headH = document.querySelector('header')?.getBoundingClientRect().bottom || 0;
        const fitsCentered = vh / 2 + h / 2 + ch <= vh || vh / 2 - h / 2 - ch >= headH;
        if (fitsCentered) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
        else window.scrollTo({ top: Math.max(0, window.scrollY + r.top - headH - 16), behavior: 'smooth' });
        await sleep(350);
        if (mine !== token) return;
      }
    }
    place();
  };

  const onMove = () => requestAnimationFrame(place);
  const tick = setInterval(place, 400); // 頁面在背景重畫（例如票價查好）時跟著更新
  const onKey = (e) => {
    if (e.key === 'ArrowRight' && i < steps.length - 1) { e.preventDefault(); show(i + 1); }
    if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); show(i - 1); }
    if (e.key === 'Escape') finish();
  };
  const finish = (after) => {
    token += 1;
    active = false;
    localStorage.setItem(SEEN_KEY, '1');
    clearInterval(tick);
    window.removeEventListener('resize', onMove);
    window.removeEventListener('scroll', onMove, true);
    document.removeEventListener('keydown', onKey, true);
    $t.remove();
    document.body.classList.remove('touring');
    if (after) { after(); return; }
    // 回到開始導覽前的頁面（範例頁不留）
    const back = startHash === '#/tour-demo' ? '#/' : startHash;
    if (location.hash !== back) location.hash = back;
  };
  $t.addEventListener('click', (e) => {
    const a = e.target.closest('[data-t]')?.dataset.t;
    if (a === 'next') show(Math.min(i + 1, steps.length - 1));
    if (a === 'prev') show(Math.max(i - 1, 0));
    if (a === 'skip' || a === 'done') finish();
    if (a === 'new') finish(onNewFestival);
  });
  window.addEventListener('resize', onMove);
  window.addEventListener('scroll', onMove, true);
  document.addEventListener('keydown', onKey, true);
  show(0);
}
