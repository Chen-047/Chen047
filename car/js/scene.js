// 3D 場景：把 parts.js 的資料變成可點選、可拆解的 Three.js 模型
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { PARTS, SYSTEMS, POWER_ROUTES } from './parts.js';

const DIM_OPACITY = 0.1;
const TIRE_COLOR = 0x2a2c30;
const RIM_COLOR = 0xc9ccd1;

function geometryFor(part) {
  const s = part.size;
  switch (part.shape) {
    case 'box': return new THREE.BoxGeometry(s[0], s[1], s[2]);
    case 'cyl': return new THREE.CylinderGeometry(s[0], s[0], s[1], 28);
    case 'torus': return new THREE.TorusGeometry(s[0], s[1], 12, 40);
    case 'sphere': return new THREE.SphereGeometry(s[0], 24, 16);
    default: throw new Error(`未知形狀：${part.shape}`);
  }
}

// 車殼：側面輪廓擠出成立體，輪拱用圓弧挖出
function buildShell() {
  const r = 0.42, fx = 1.28, rx = -1.28, cy = 0.34;
  const a0 = Math.atan2(0.06, -0.42), a1 = Math.atan2(0.06, 0.42);
  const s = new THREE.Shape();
  s.moveTo(-2.06, 0.4);
  s.lineTo(rx - 0.42, 0.4);
  s.absarc(rx, cy, r, a0, a1, true);
  s.lineTo(fx - 0.42, 0.4);
  s.absarc(fx, cy, r, a0, a1, true);
  s.lineTo(2.06, 0.4);
  s.lineTo(2.09, 0.72);
  s.lineTo(1.9, 0.94);
  s.lineTo(0.9, 1.08);
  s.lineTo(0.15, 1.58);
  s.lineTo(-1.55, 1.59);
  s.lineTo(-1.88, 1.48);
  s.lineTo(-2.06, 1.02);
  s.closePath();
  const depth = 1.62;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xd8dde4, roughness: 0.35, metalness: 0.1, clearcoat: 0.6,
    transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 10;
  return mesh;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
  const HOME_TARGET = new THREE.Vector3(0, 0.65, 0);
  const HOME_OFFSET = new THREE.Vector3(4.6, 2.05, 4.8);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.minDistance = 1.5;
  controls.maxDistance = 14;
  controls.maxPolarAngle = Math.PI * 0.495;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f98, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(7, 64),
    new THREE.ShadowMaterial({ opacity: 0.16 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(10, 20, 0x888888, 0x888888);
  grid.material.transparent = true;
  grid.material.opacity = 0.12;
  scene.add(grid);

  const sysColor = Object.fromEntries(SYSTEMS.map((s) => [s.id, new THREE.Color(s.color)]));

  // 每個零件 → 一或多個 mesh（mirror、輪胎＋輪框）
  const entries = new Map(); // id → { part, items: [{mesh, base, explode}] }
  const pickables = [];

  function addMesh(part, geo, color, mirror) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15 });
    const mesh = new THREE.Mesh(geo, mat);
    const [rx, ry, rz] = part.rot || [0, 0, 0];
    const k = mirror ? -1 : 1;
    mesh.rotation.set(rx * k, ry * k, rz, part.rotOrder || 'XYZ');
    mesh.castShadow = true;
    mesh.userData.partId = part.id;
    const base = new THREE.Vector3(part.pos[0], part.pos[1], part.pos[2] * k);
    const explode = new THREE.Vector3(part.explode[0], part.explode[1], part.explode[2] * k);
    mesh.position.copy(base);
    scene.add(mesh);
    pickables.push(mesh);
    return { mesh, base, explode, color: mat.color.clone() };
  }

  for (const part of PARTS) {
    const items = [];
    for (const mirror of part.mirror ? [false, true] : [false]) {
      if (part.id.startsWith('wheel-')) {
        items.push(addMesh(part, geometryFor(part), TIRE_COLOR, mirror));
        const rim = { ...part, size: [part.size[0] * 0.62, part.size[1] + 0.01] };
        items.push(addMesh(rim, geometryFor(rim), RIM_COLOR, mirror));
      } else {
        items.push(addMesh(part, geometryFor(part), sysColor[part.system], mirror));
      }
    }
    entries.set(part.id, { part, items });
  }

  const shell = buildShell();
  scene.add(shell);

  // 動力流動光點
  const flowGroup = new THREE.Group();
  scene.add(flowGroup);
  const flowMat = new THREE.MeshBasicMaterial({ color: 0xffc233 });
  const DOTS_PER_ROUTE = 7;
  for (const route of POWER_ROUTES) {
    for (let i = 0; i < DOTS_PER_ROUTE; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), flowMat);
      dot.userData = { route, offset: i / DOTS_PER_ROUTE };
      flowGroup.add(dot);
    }
  }
  flowGroup.visible = false;

  let focused = null;
  let selected = null;
  let explodeT = 0;
  const targetGoal = controls.target.clone();

  function partCenter(id) {
    const { items } = entries.get(id);
    return items[0].mesh.position.clone();
  }

  function applyLook() {
    for (const { part, items } of entries.values()) {
      const inFocus = !focused || part.system === focused || part.id === selected;
      for (const it of items) {
        const m = it.mesh.material;
        if (m.transparent === inFocus) m.needsUpdate = true; // 切換透明要重新編譯材質才會生效
        m.transparent = !inFocus;
        m.opacity = inFocus ? 1 : DIM_OPACITY;
        m.depthWrite = inFocus;
        it.mesh.castShadow = inFocus;
        m.emissive.setHex(0x000000);
      }
    }
  }

  // 鏡頭中心往選取的零件靠一半，不完全跳過去，比較不會暈
  function aimAt(id) {
    targetGoal.copy(HOME_TARGET);
    if (id) targetGoal.lerp(partCenter(id), 0.5);
  }

  function routePoint(route, t) {
    const pts = route.map(partCenter);
    const segs = pts.length - 1;
    const f = t * segs;
    const i = Math.min(Math.floor(f), segs - 1);
    return pts[i].clone().lerp(pts[i + 1], f - i);
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const clock = new THREE.Clock();

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // 畫面越窄，鏡頭拉越遠，整台車才放得進畫面
    const far = Math.max(1, 1.45 / camera.aspect);
    camera.position.copy(controls.target).addScaledVector(HOME_OFFSET, far);
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  renderer.setAnimationLoop(() => {
    const t = clock.getElapsedTime();
    controls.target.lerp(targetGoal, 0.08);
    controls.update();
    if (selected) {
      const glow = 0.25 + 0.2 * Math.sin(t * 4);
      for (const it of entries.get(selected).items) it.mesh.material.emissive.copy(it.color).multiplyScalar(glow);
    }
    if (flowGroup.visible) {
      for (const dot of flowGroup.children) {
        const { route, offset } = dot.userData;
        dot.position.copy(routePoint(route, (t * 0.35 + offset) % 1));
      }
    }
    renderer.render(scene, camera);
  });

  return {
    pick(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const targets = pickables.filter((m) => m.material.opacity > DIM_OPACITY);
      // 車殼幾乎不透明時，點到車殼就不算點到裡面的零件
      if (shell.material.opacity >= 0.95) targets.push(shell);
      const hit = raycaster.intersectObjects(targets, false)[0];
      return hit?.object.userData.partId ?? null;
    },
    focusSystem(id) {
      focused = id;
      applyLook();
    },
    select(id) {
      selected = id && entries.has(id) ? id : null;
      applyLook();
      aimAt(selected);
    },
    setShellOpacity(v) {
      shell.material.opacity = v;
      shell.material.depthWrite = v >= 0.95;
      shell.visible = v > 0.01;
    },
    setExplode(t) {
      explodeT = t;
      for (const { items } of entries.values()) {
        for (const it of items) it.mesh.position.copy(it.base).addScaledVector(it.explode, explodeT);
      }
      aimAt(selected);
    },
    playPowerFlow(on) {
      flowGroup.visible = on;
    },
    // 測試用：目前被淡化的零件數
    dimmedCount() {
      return [...entries.values()].filter((e) => e.items[0].mesh.material.opacity < 1).length;
    },
    // 測試用：零件在螢幕上的位置（client 座標）
    screenPos(id) {
      controls.update();
      camera.updateMatrixWorld();
      const p = partCenter(id).project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
    },
  };
}
