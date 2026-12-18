# Yaris Cross 3D 架構學習頁 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `car/` 做一個獨立靜態頁，用 Three.js 示意模型學習 Yaris Cross 1.5L 汽油版整車架構。

**Architecture:** 零件知識（名稱、系統、位置尺寸、說明）是純資料 `car/js/parts.js`，與 3D 場景 `car/js/scene.js`、介面 `car/js/ui.js` 分開；`car/js/main.js` 串起來。資料可用 `node --test` 驗證，整頁用 Playwright 煙霧測試。

**Tech Stack:** 原生 ES modules、Three.js r16x（importmap 從 jsdelivr 載入，含 OrbitControls）、node:test、Playwright（環境已預裝）。

**Spec:** `docs/superpowers/specs/2026-12-18-yaris-cross-3d-design.md`

## Global Constraints
- 車型：Yaris Cross **1.5L 汽油**、前置引擎橫置、前輪驅動、CVT；不含任何油電高壓零件。
- 不做小測驗。
- 不修改既有網站檔案（`index.html`、`js/`、`css/`）。
- 介面文字為繁體中文；規格不確定處寫「以車主手冊為準」。
- 座標：單位公尺，x＝車長方向（+x 朝車頭），y＝高，z＝車寬；車長 4.18、寬 1.765、高 1.59、軸距 2.56。

## Review Focus
1. 手機觸控：拖曳旋轉與點零件不能互相誤觸（指標移動 > 5px 視為拖曳，不觸發選取）。→ Task 3 煙霧測試以短點擊選取。
2. CDN 載入失敗：顯示「3D 函式庫載入失敗，請檢查網路」而不是白畫面。→ Task 3。
3. 爆炸拆開時再點零件，說明卡仍對應正確零件。→ Task 3 測試爆炸後點選。
4. 切換系統後再點「全部」，所有零件恢復不透明。→ Task 3。
5. 零件資料錯誤（系統 id 拼錯、連動零件不存在）。→ Task 1 資料測試。

---

### Task 1: 零件資料

**Files:**
- Create: `car/js/parts.js`
- Test: `car/tests/parts.test.mjs`

**Interfaces:**
- Produces: `export const SYSTEMS: {id, name, color}[]`（id：`power`,`chassis`,`body`,`electric`,`fuel`,`cooling`）；`export const PARTS: {id, name, system, shape:'box'|'cyl'|'torus'|'sphere', pos:[x,y,z], size:number[], rot?:[x,y,z], explode:[x,y,z], desc, links:string[], care?}[]`；`export const POWER_PATH: string[]`（零件 id 依序：engine→cvt→driveshaft-l/r→wheel-fl/fr）。

- [ ] Step 1: 測試：每個 `part.system` 在 SYSTEMS 中；id 唯一；`links` 與 `POWER_PATH` 都指向存在的零件；每個系統至少 2 個零件；不含 id 或名稱帶「hybrid／高壓／馬達電池」的零件；引擎 `pos[0] > 1`（在前軸前方附近）、油箱 `pos[0]` 介於兩軸之間。
- [ ] Step 2: `node --test car/tests/*.test.mjs` → FAIL（模組不存在）。
- [ ] Step 3: 寫資料：約 30 個零件，涵蓋引擎、CVT、傳動軸、四輪、前麥花臣×2、後扭力樑、碟煞、轉向機/方向盤柱、底盤樑、A/B/C 柱、前後防撞樑、12V 電瓶、保險絲盒、ECU、油箱、油管、排氣管與觸媒、消音器、水箱、冷卻風扇、水管。
- [ ] Step 4: `node --test car/tests/*.test.mjs` → PASS。
- [ ] Step 5: Commit。

### Task 2: 3D 場景

**Files:**
- Create: `car/js/scene.js`

**Interfaces:**
- Consumes: `PARTS`, `SYSTEMS`, `POWER_PATH`。
- Produces: `createScene(canvas) → { pick(clientX, clientY): partId|null, focusSystem(id|null), select(partId|null), setShellOpacity(0..1), setExplode(0..1), playPowerFlow(on:boolean) }`。

- [ ] Step 1: 依資料建零件 mesh（`userData.partId`）＋簡化車殼（半透明 mesh 組，`body-shell` 不可點）、OrbitControls、地面陰影；`focusSystem` 其他零件透明度 0.12；`setExplode(t)` 位移 `pos + explode*t`；`playPowerFlow` 沿 POWER_PATH 位置跑光點。
- [ ] Step 2: 在瀏覽器中手動載入確認無 console error（Task 3 自動化）。
- [ ] Step 3: Commit。

### Task 3: 介面與整頁

**Files:**
- Create: `car/index.html`, `car/css/car.css`, `car/js/ui.js`, `car/js/main.js`
- Test: `car/tests/smoke.mjs`（Playwright）

**Interfaces:**
- Consumes: `createScene`、`SYSTEMS`、`PARTS`。
- Produces: DOM — `#systems button[data-system]`（含 `data-system="all"`）、`#info`（說明卡，`data-part` 為目前零件）、`#shell`（range）、`#explode`（range）、`#flow`（按鈕）、`#error`。`window.__car` 暴露 scene API 供測試。

- [ ] Step 1: 煙霧測試：以 `python3 -m http.server` 起站；開 `/car/`；無 page error；點「動力系統」後 `#info` 列出該系統零件；呼叫 `__car.select('engine')` 後 `#info[data-part=engine]` 含「引擎」；`#explode` 設 1 後以 `__car` 取得引擎螢幕座標點擊仍選到 engine；點「全部」恢復；手機尺寸 390×844 下面板不遮住整個畫布；阻擋 jsdelivr 時 `#error` 顯示。
- [ ] Step 2: 執行 → FAIL。
- [ ] Step 3: 實作頁面：桌機左側系統清單＋右側說明卡；手機改底部抽屜。拖曳閾值 5px。
- [ ] Step 4: 執行 → PASS；截圖目視檢查。
- [ ] Step 5: 在根目錄 README 加一行連結 `car/`；Commit、push。
