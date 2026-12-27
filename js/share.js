// 分享行程連結：產生唯讀連結給同行朋友，對方不用登入就能看到最新行程與費用試算
// - 連結代碼是 shares 表的 id（隨機 UUID）；停止分享＝刪掉那一筆，舊連結就打不開
// - 朋友端透過資料庫函式 get_shared_trip 讀取，只拿得到這一場的行程（不含備註、提醒備註）
import { CONFIG } from './config.js';
import { store } from './store.js';
import { card } from './export.js';
import { costItems } from './budget.js';
import { prefetchFares } from './fares.js';
import { icon } from './icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $dialog = document.getElementById('form-dialog');
export const shareUrl = (token) => `${location.origin}${location.pathname}#/share/${token}`;

// ---------- 主人：建立／複製／停止分享 ----------
export async function openShare(fid) {
  const f = await store.get('festivals', fid);
  if (!f) return;
  const existing = (await store.list('shares').catch(() => [])).find((s) => s.festival_id === fid);
  const local = CONFIG.backend !== 'supabase';
  $dialog.innerHTML = `<form method="dialog" class="share-form">
    <h2>分享行程連結</h2>
    <p class="muted">朋友打開連結不用登入，就能看到「${esc(f.name)}」的小活動、住房、交通和費用試算，你之後修改他那邊也會跟著更新。不會顯示備註和提醒備註。</p>
    ${local ? '<p class="notice">目前是本機模式，連結只能在這台裝置的瀏覽器打開。</p>' : ''}
    ${existing ? `<label class="field"><span>分享連結</span>
        <div class="check-add"><input readonly value="${esc(shareUrl(existing.id))}" data-share-url aria-label="分享連結"><button type="button" data-x="copy">${icon('copy')}複製</button></div>
        <small class="muted" data-share-msg>知道連結的人都能看；不想分享了按「停止分享」，舊連結就會失效。</small></label>`
      : '<p>還沒有分享連結。</p>'}
    <div class="actions-bar">${existing ? '<button type="button" class="danger" data-x="stop">停止分享</button>' : ''}<span class="spacer"></span>
      <button value="cancel" formnovalidate>關閉</button>${existing ? '' : `<button type="button" class="primary" data-x="create">${icon('share')}建立分享連結</button>`}</div>
  </form>`;
  const $form = $dialog.querySelector('form');
  $form.onclick = async (e) => {
    const x = e.target.closest('button')?.dataset.x;
    if (x === 'create') { await store.save('shares', null, { festival_id: fid }); reopen(); }
    if (x === 'stop' && confirm('停止分享後，舊的連結就打不開了。確定要停止嗎？')) { await store.remove('shares', existing.id); reopen(); }
    if (x === 'copy') {
      const $u = $form.querySelector('[data-share-url]');
      const $m = $form.querySelector('[data-share-msg]');
      try { await navigator.clipboard.writeText($u.value); $m.className = 'ok'; $m.textContent = '已複製，可以貼給朋友了。'; }
      catch { $u.select(); $m.textContent = '請長按連結手動複製。'; }
    }
  };
  const reopen = () => { $dialog.close(); openShare(fid); };
  $dialog.onclose = null;
  $dialog.returnValue = '';
  if (!$dialog.open) $dialog.showModal();
}

// ---------- 朋友：打開分享連結 ----------
async function fetchTrip(token) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  if (CONFIG.backend !== 'supabase') {
    // 本機模式：從這台裝置的資料組出同樣的內容
    const share = (await store.list('shares')).find((s) => s.id === token);
    if (!share) return null;
    const pick = async (t) => (await store.list(t)).filter((r) => r.festival_id === share.festival_id);
    return {
      festival: await store.get('festivals', share.festival_id),
      lodgings: (await pick('lodgings')).filter((r) => r.status !== 'cancelled'),
      transports: await pick('transports'), sub_events: await pick('sub_events'), foods: await pick('foods'),
      shared_at: share.created_at,
    };
  }
  const base = CONFIG.supabase.url.replace(/\/$/, '');
  const res = await fetch(`${base}/rest/v1/rpc/get_shared_trip`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabase.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  if (!res.ok) throw new Error(`讀取失敗（${res.status}）`);
  return res.json();
}

const byKey = (k) => (a, b) => (a[k] || '9999').localeCompare(b[k] || '9999');

export async function viewShare(token, rerender) {
  const trip = await fetchTrip(token);
  if (!trip?.festival) {
    return `<section class="card share-view"><h1>連結已失效</h1><p class="muted">這個分享連結不存在，或主人已經停止分享。請向分享給你的朋友要新的連結。</p></section>`;
  }
  const f = trip.festival;
  const lodgings = [...trip.lodgings].sort(byKey('check_in'));
  const transports = [...trip.transports].sort(byKey('depart_at'));
  const subs = [...trip.sub_events].sort(byKey('start_at'));
  // 台鐵／捷運票價、開車油錢在背景試算，查到後重畫
  prefetchFares(transports, f.city).then((changed) => { if (changed) rerender(); }).catch(() => {});
  const items = costItems({ lodgings, transports, subs, foods: trip.foods });
  const state = { friends: Math.min(50, Math.max(0, Math.floor(Number(f.friends) || 0))), ticket: Math.max(0, Number(f.ticket_price) || 0), items };
  return `<div class="share-view">
    <p class="notice">${icon('share')}這是朋友分享給你的行程（唯讀），主人修改後重新整理就會看到最新內容。</p>
    <div class="export-preview">${card(f, lodgings, transports, state, subs)}</div>
  </div>`;
}
