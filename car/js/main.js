// 進入點：載入 3D 場景（失敗時顯示訊息），接上介面與點選
import { initUI } from './ui.js';

const DRAG_THRESHOLD = 5; // 指標移動超過這個像素就當作拖曳旋轉，不算點選

function showError(msg) {
  const box = document.getElementById('error');
  box.textContent = msg;
  box.hidden = false;
}

async function start() {
  let createScene;
  try {
    ({ createScene } = await import('./scene.js'));
  } catch (e) {
    console.warn(e);
    showError('3D 函式庫載入失敗，請檢查網路後重新整理頁面。');
    return;
  }

  const canvas = document.querySelector('#stage canvas');
  let scene;
  try {
    scene = createScene(canvas);
  } catch (e) {
    console.warn(e);
    showError('這個瀏覽器無法顯示 3D（WebGL 載入失敗），請換用新版 Chrome、Safari 或 Edge。');
    return;
  }

  const ui = initUI(scene);

  // 只有「單指、幾乎沒移動」才算點選；過程中曾有第二根手指（雙指縮放）就整個取消
  const active = new Map(); // pointerId → { x, y }
  let tap = null; // { id, x, y, maxMove, cancelled }
  canvas.addEventListener('pointerdown', (e) => {
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (active.size === 1) tap = { id: e.pointerId, x: e.clientX, y: e.clientY, maxMove: 0, cancelled: false };
    else if (tap) tap.cancelled = true;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (tap && e.pointerId === tap.id) {
      tap.maxMove = Math.max(tap.maxMove, Math.hypot(e.clientX - tap.x, e.clientY - tap.y));
    }
  });
  const release = (e) => {
    active.delete(e.pointerId);
    if (!tap || e.pointerId !== tap.id) return;
    const t = tap;
    tap = null;
    if (e.type !== 'pointerup' || t.cancelled) return;
    const moved = Math.max(t.maxMove, Math.hypot(e.clientX - t.x, e.clientY - t.y));
    if (moved > DRAG_THRESHOLD) return;
    const id = scene.pick(e.clientX, e.clientY);
    if (id) ui.showPart(id);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  window.__car = scene;
}

start();
