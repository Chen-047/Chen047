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

- **目前（M1 雛型）**：資料存在瀏覽器 localStorage，請在「設定」頁定期匯出 JSON 備份。
- **M2 之後**：在 Supabase 執行 `db/schema.sql`，並在 `js/config.js` 填入 URL / key、把 `backend` 改成 `'supabase'`。

架構細節見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。
