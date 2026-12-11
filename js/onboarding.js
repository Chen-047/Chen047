// 新手導引：第一次進站自動顯示，之後可從右上角「❔ 使用說明」或設定頁重看
// 只記在這個瀏覽器（localStorage），換裝置或清除瀏覽資料會再出現一次
const SEEN_KEY = 'pmp001:onboarded';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STEPS = [
  {
    icon: '<img src="icons/icon-192.png" alt="" width="72" height="72">', title: '歡迎來到人生紀錄',
    text: '把想去的活動、行前規劃和參加回憶記在同一個地方。音樂祭、演唱會、展覽、旅行、朋友聚會都可以。',
    points: ['手機、電腦都能用，資料會自動同步', '接下來用 1 分鐘帶你看一遍，隨時可以按「略過」'],
  },
  {
    icon: '🎪', title: '第一步：新增活動', page: '#/festivals', pageName: '活動',
    text: '到「活動」按「＋ 新增」，填名稱、日期、城市與場地。',
    points: ['活動類型可選音樂祭、演唱會等；選「其他」可以自己取名', '填「售票日」會出現在總覽的「即將到來的關鍵日期」', '在活動頁按「📌 標記待規劃」，就會放進「行前規劃」'],
  },
  {
    icon: '🎟️', title: '主活動裡的小活動',
    text: '一個活動裡常會衍伸出小活動，打開活動頁最上面就是「小活動」。',
    points: ['例如加場演出、見面會、慶功宴、逛市集、順遊景點、手作課', '類型有表演、見面、聚餐、購物、參觀、體驗，選「其他」可以自己填', '地點留空就當作在主活動場地，旁邊有 🗺️ 地圖', '填了每人費用，匯出行程時會自動列入分攤'],
  },
  {
    icon: '🏨', title: '安排住房與交通', page: '#/plans', pageName: '行前規劃',
    text: '活動頁往下是住房、交通、美食三區。',
    points: ['🔍 找住房：輸入預算、人數、房型，一鍵打開各訂房網站', '🚄 查時刻表：高鐵／台鐵時刻與路線，記下這班就能存成交通', '開車會附 Google 地圖路線與 🅿️ 附近停車場', '🍜 附近美食：搜尋場地或住房附近的餐廳，喜歡就記下來', '類型選「其他」時，可以自己填名稱（例如 機車、夜市）'],
    note: '這裡只提供連結與參考資訊，不會處理任何訂房、訂票付款。',
  },
  {
    icon: '💰', title: '費用自動試算', page: '#/settings', pageName: '設定 → 我的車',
    text: '交通沒填費用時，網站會先幫你估一個數字，標示「約 $X（試算）」。',
    points: ['🚄 高鐵標準車廂、台鐵自強號、捷運單程票', '🚗 開車：依出發地到目的地的里程，自動算油錢和 ETC', '⛽ 油錢要先到「設定 → 我的車」填一次油耗，油價自動用中油最新牌價', '國定假日開車記得勾「連假」，ETC 改用單一費率（每公里 0.9 元、沒有 20 公里免費）', '方向選「去回程」會自動算來回兩趟', '你自己填的金額一律不會被覆蓋'],
  },
  {
    icon: '📤', title: '匯出行程、和朋友分攤',
    text: '在活動頁按「📤 匯出行程」，輸入同行人數，就能算出每人要付多少。',
    points: ['住房、交通、小活動、餐費都會自動列進費用', '每筆費用可選「大家平分」或「每人各付」', '可存成圖片傳給朋友，或印成 PDF'],
  },
  {
    icon: '⭐', title: '參加完記得留下回憶', page: '#/records', pageName: '參加紀錄',
    text: '在活動頁新增「參加紀錄」，寫下評分、看了哪些演出和心得。',
    points: ['「設定」可以匯出備份；右上角可切換深色模式', '想再看一次這份說明，按右上角「❔」'],
  },
];

export const onboardingSeen = () => localStorage.getItem(SEEN_KEY) === '1';

// opts.hasData：已經有活動時，最後一步不顯示「新增第一個活動」
// opts.onNewFestival：按「＋ 新增第一個活動」時呼叫
export function openOnboarding({ hasData = false, onNewFestival } = {}) {
  let $d = document.getElementById('onboarding-dialog');
  if (!$d) {
    $d = Object.assign(document.createElement('dialog'), { id: 'onboarding-dialog', className: 'onboarding' });
    document.body.append($d);
  }
  if ($d.open) return;
  let i = 0;
  const draw = () => {
    const s = STEPS[i];
    const last = i === STEPS.length - 1;
    $d.innerHTML = `
      <div class="ob-wrap">
        <div class="ob-top"><span class="muted">${i + 1} / ${STEPS.length}</span><button type="button" class="small" data-ob="skip">略過</button></div>
        <div class="ob-body">
        <div class="ob-icon" aria-hidden="true">${s.icon}</div>
        <h2>${esc(s.title)}</h2>
        <p>${esc(s.text)}</p>
        <ul>${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        ${s.note ? `<p class="muted small-note">${esc(s.note)}</p>` : ''}
        ${s.page ? `<p><button type="button" class="link-btn" data-ob="go" data-page="${esc(s.page)}">👉 前往「${esc(s.pageName)}」看看</button></p>` : ''}
        </div>
        <div class="ob-dots">${STEPS.map((_, k) => `<button type="button" class="ob-dot ${k === i ? 'on' : ''}" data-ob="dot" data-k="${k}" aria-label="第 ${k + 1} 步"></button>`).join('')}</div>
        <div class="ob-nav">
          <button type="button" data-ob="prev" ${i === 0 ? 'disabled' : ''}>上一步</button>
          ${last
            ? `${!hasData && onNewFestival ? '<button type="button" data-ob="new">＋ 新增第一個活動</button>' : ''}<button type="button" class="primary" data-ob="done">開始使用</button>`
            : '<button type="button" class="primary" data-ob="next">下一步</button>'}
        </div>
      </div>`;
    // 重畫後焦點放在主要按鈕，Enter 下一步、方向鍵切換都能用
    $d.querySelector('[data-ob=next], [data-ob=done]')?.focus();
  };
  const finish = () => { localStorage.setItem(SEEN_KEY, '1'); if ($d.open) $d.close(); };
  $d.onclick = (e) => {
    const b = e.target.closest('[data-ob]');
    if (!b) return;
    const a = b.dataset.ob;
    if (a === 'next') { i = Math.min(i + 1, STEPS.length - 1); draw(); }
    if (a === 'prev') { i = Math.max(i - 1, 0); draw(); }
    if (a === 'dot') { i = Number(b.dataset.k); draw(); }
    if (a === 'skip' || a === 'done') finish();
    if (a === 'go') { finish(); location.hash = b.dataset.page; }
    if (a === 'new') { finish(); onNewFestival(); }
  };
  $d.onclose = () => localStorage.setItem(SEEN_KEY, '1'); // 按 Esc 關閉也算看過
  $d.onkeydown = (e) => {
    if (e.key === 'ArrowRight' && i < STEPS.length - 1) { i += 1; draw(); }
    if (e.key === 'ArrowLeft' && i > 0) { i -= 1; draw(); }
  };
  draw();
  $d.showModal();
}
