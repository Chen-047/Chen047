// 顯示模式：跟隨系統 → 淺色 → 深色，選擇存在此瀏覽器
const KEY = 'pmp001:theme';
import { icon } from './icons.js';

const MODES = [
  ['auto', 'monitor', '跟隨系統'],
  ['light', 'sun', '淺色'],
  ['dark', 'moon', '深色'],
];

function current() {
  const t = localStorage.getItem(KEY);
  return t === 'light' || t === 'dark' ? t : 'auto';
}

function apply(mode) {
  if (mode === 'auto') {
    localStorage.removeItem(KEY);
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem(KEY, mode);
    document.documentElement.dataset.theme = mode;
  }
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    const [, name, label] = MODES.find(([m]) => m === mode);
    btn.innerHTML = icon(name);
    btn.title = `顯示模式：${label}（點一下切換）`;
    btn.setAttribute('aria-label', `顯示模式：${label}（點一下切換）`);
  }
}

export function initTheme() {
  apply(current());
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const i = MODES.findIndex(([m]) => m === current());
    apply(MODES[(i + 1) % MODES.length][0]);
  });
}
