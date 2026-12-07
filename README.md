# 人生音樂 · 個人音樂祭網頁（PMP-001）

個人使用的音樂祭資訊網頁：**資訊彙整 × 參加紀錄 × 行前住房／交通規劃**。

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
- 目前**沒有登入**：知道網址的人都能看到、修改資料，請勿存放敏感個資。
- 資料庫結構見 `db/schema.sql`；想離線試玩可把 `js/config.js` 的 `backend` 改成 `'local'`。

架構細節見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。
