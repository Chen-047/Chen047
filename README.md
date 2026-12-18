# 人生紀錄 · 個人活動網頁（PMP-001）

個人使用的活動資訊網頁：**資訊彙整 × 參加紀錄 × 行前住房／交通規劃**。

## 本機執行

ES Modules 不能用 `file://` 直接開啟，需要一個簡單的本機伺服器：

```bash
python3 -m http.server 8000
```

然後打開 <http://localhost:8000>。（或用 VS Code 的 Live Server 擴充套件。）

## 上線（GitHub Pages）

Repo → Settings → Pages → Source 選 `main` 分支根目錄，即可取得網址。

## 資料儲存

- 資料存在 Supabase 雲端資料庫（專案 `personlife-music`），手機與電腦同步。
- 需要**登入**才能使用（Supabase Auth，Email + 密碼，不開放註冊）。資料庫以 RLS 限制只能讀寫自己帳號的資料。
- 忘記密碼：登入頁按「忘記密碼？」，到信箱點連結回網站後，在「設定」頁設新密碼。
- 資料庫結構見 `db/schema.sql`；想離線試玩可把 `js/config.js` 的 `backend` 改成 `'local'`。

架構細節見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 汽車架構 3D 學習頁

[`car/`](car/)：Toyota Yaris Cross 1.5L 汽油版的整車架構 3D 示意模型（獨立頁面，網址加 `/car/`）。測試：`node --test car/tests/*.test.mjs`、`node car/tests/smoke.mjs`。

## 版本號（避免新舊檔案混用）

GitHub Pages 會讓瀏覽器把檔案暫存約 10 分鐘。`index.html` 裡每個 CSS／JS 檔都帶有 `?v=版本號`，版本號一變，瀏覽器就會一次重新下載全部新檔案。

每次改完程式、合併前執行：

```bash
python3 scripts/bump-version.py
```

- 版本號格式為 `日期-流水號`（例如 `2026.12.08-2`），同一天再執行會自動加 1
- 新增 JS 模組時，要在 `index.html` 的 importmap 補上一行，漏了腳本會提醒
- 目前版本可在網站「設定」頁看到
