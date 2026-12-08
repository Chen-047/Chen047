// 顯示模式：跟隨系統 → 淺色 → 深色，選擇存在此瀏覽器
const KEY = 'pmp001:theme';
const MODES = [
  ['auto', '🖥️ 跟隨系統'],
  ['light', '☀️ 淺色'],
  ['dark', '🌙 深色'],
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
    const [icon, ...words] = MODES.find(([m]) => m === mode)[1].split(' ');
    btn.innerHTML = `<span aria-hidden="true">${icon}</span><span class="theme-label"> ${words.join(' ')}</span>`;
    btn.setAttribute('aria-label', `顯示模式：${words.join(' ')}（點一下切換）`);
  }
}

export function initTheme() {
  apply(current());
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const i = MODES.findIndex(([m]) => m === current());
    apply(MODES[(i + 1) % MODES.length][0]);
  });
}
