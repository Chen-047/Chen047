// 介面：系統清單、說明卡、控制列
import { SYSTEMS, PARTS } from './parts.js';

const SYSTEM_INTRO = {
  all: '這是一台前置引擎、前輪驅動的小型跨界休旅。引擎橫放在車頭，動力經過 CVT 變速箱送到兩個前輪；油箱放在後座下方，車身是沒有大樑的單體式結構。從左邊挑一個系統開始，或直接點模型上的零件。',
  power: '產生動力並送到輪子：引擎燃燒汽油產生扭力，CVT 把轉速調到合適的比例，再由左右傳動軸送到前輪。按下方「播放動力傳遞」可以看到動力的路線。',
  chassis: '支撐車身、吸收路面起伏、負責轉向和煞車。前輪用麥花臣獨立懸吊，後輪用扭力樑半獨立懸吊，這是小型車常見的組合，兼顧舒適、空間和成本。',
  body: '車子的骨架。單體式車身把地板、柱子和車頂焊成一個籠子，撞擊時由前後的潰縮區吸收能量，中間的乘員艙則盡量保持不變形。',
  electric: '12V 電系供電給啟動、照明、電腦和各種電子設備。熄火時靠電瓶，發動後由發電機供電。',
  fuel: '汽油從後座下方的油箱沿車底送到引擎；燃燒後的廢氣經過觸媒淨化、消音器降噪，最後從車尾排出。',
  cooling: '引擎燃燒產生的熱有很大一部分要靠冷卻水帶走。冷卻水在引擎和車頭的水箱之間循環，由風扇和迎面的風散熱。',
};

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'type' || k === 'style') node.setAttribute(k, v);
    else node[k] = v;
  }
  node.append(...children.filter((c) => c != null));
  return node;
};

const sysById = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));
const partById = Object.fromEntries(PARTS.map((p) => [p.id, p]));

export function initUI(scene) {
  const nav = document.getElementById('systems');
  const info = document.getElementById('info');
  let currentSystem = 'all';

  const partButton = (id) => {
    const p = partById[id];
    return el('button', { type: 'button', class: 'part-chip', 'data-part': id, style: `--c:${sysById[p.system].color}` }, p.name);
  };

  const navButtons = [
    { id: 'all', name: '全部', color: '#8a8580' },
    ...SYSTEMS,
  ].map((s) => {
    const count = s.id === 'all' ? PARTS.length : PARTS.filter((p) => p.system === s.id).length;
    const b = el('button', { type: 'button', 'data-system': s.id, style: `--c:${s.color}` },
      el('span', { class: 'dot' }), el('span', { class: 'label' }, s.name), el('span', { class: 'count' }, String(count)));
    b.addEventListener('click', () => showSystem(s.id));
    return b;
  });
  nav.append(...navButtons);

  function markNav() {
    for (const b of navButtons) b.setAttribute('aria-current', b.dataset.system === currentSystem ? 'true' : 'false');
  }

  function showSystem(id) {
    currentSystem = id;
    markNav();
    scene.focusSystem(id === 'all' ? null : id);
    scene.select(null);
    info.removeAttribute('data-part');
    const parts = id === 'all' ? PARTS : PARTS.filter((p) => p.system === id);
    const title = id === 'all' ? '整車架構總覽' : sysById[id].name;
    info.replaceChildren(
      el('h2', {}, title),
      el('p', {}, SYSTEM_INTRO[id]),
      el('h3', {}, id === 'all' ? '所有零件' : '這個系統的零件'),
      el('div', { class: 'chips' }, ...parts.map((p) => partButton(p.id))),
    );
    info.scrollTop = 0;
  }

  function showPart(id) {
    if (!id) return;
    const p = partById[id];
    const sys = sysById[p.system];
    scene.select(id);
    info.dataset.part = id;
    info.replaceChildren(
      el('button', { type: 'button', class: 'back-link' }, `← ${currentSystem === 'all' ? '總覽' : sysById[currentSystem].name}`),
      el('span', { class: 'tag', style: `--c:${sys.color}` }, sys.name),
      el('h2', {}, p.name),
      el('p', {}, p.desc),
      p.links.length ? el('h3', {}, '連動零件') : null,
      p.links.length ? el('div', { class: 'chips' }, ...p.links.map(partButton)) : null,
      p.care ? el('div', { class: 'care' }, el('h3', {}, '保養重點'), el('p', {}, p.care)) : null,
    );
    info.querySelector('.back-link').addEventListener('click', () => showSystem(currentSystem));
    info.scrollTop = 0;
  }

  info.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-part]');
    if (b) showPart(b.dataset.part);
  });

  document.getElementById('shell').addEventListener('input', (e) => scene.setShellOpacity(Number(e.target.value)));
  document.getElementById('explode').addEventListener('input', (e) => scene.setExplode(Number(e.target.value)));
  const flow = document.getElementById('flow');
  flow.addEventListener('click', () => {
    const on = flow.getAttribute('aria-pressed') !== 'true';
    flow.setAttribute('aria-pressed', String(on));
    flow.textContent = on ? '停止動力傳遞' : '播放動力傳遞';
    scene.playPowerFlow(on);
    if (on && currentSystem !== 'power') showSystem('power');
  });

  showSystem('all');
  return { showPart };
}
