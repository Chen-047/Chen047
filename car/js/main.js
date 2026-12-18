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

  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > DRAG_THRESHOLD) return;
    const id = scene.pick(e.clientX, e.clientY);
    if (id) ui.showPart(id);
  });
  canvas.addEventListener('pointercancel', () => { down = null; });

  window.__car = scene;
}

start();
