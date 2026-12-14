# PMP-001 系統架構說明

## 1. 技術選型

> 預算上限：NT$ 600／月。Phase 1 全部採用免費方案（實際花費 NT$ 0），預算保留給日後需要時升級（例如自訂網域或 Supabase 付費方案）。

| 項目 | 選擇 | 理由（對應章程限制） |
| :--- | :--- | :--- |
| 前端 | 純 HTML / CSS / JavaScript（ES Modules），無建置工具 | 好維護、不需安裝 Node；無管理員權限的電腦也能開發 |
| 靜態託管 | GitHub Pages | 免費、push 即上線 |
| 資料庫 | Supabase（PostgreSQL，免費方案） | 免費、跨裝置同步、內建登入與 RLS 權限 |
| 雛型期儲存 | 瀏覽器 localStorage | M1 試用用；`js/config.js` 改回 `local` 即可離線試玩 |
| 介面 | RWD 響應式 + 深色模式 | 手機與電腦皆可瀏覽、編輯 |

## 2. 目錄結構

```
index.html              入口頁（導覽列 + 主畫面 + 表單對話框）
css/style.css           樣式（RWD、深色模式）
js/
  app.js                路由、各頁面、共用新增/編輯表單
  schema.js             ★ 資料欄位定義（表單、列表、提醒日期都從這裡產生）
  store.js              資料存取層（畫面只呼叫 store，不直接碰資料庫）
  config.js             選擇後端：local / supabase
  adapters/
    local.js            localStorage 實作（M1）
    supabase.js         Supabase REST 實作（M2）
  food-search.js        附近美食：活動場地／住房附近的 Google 地圖美食搜尋連結（依類別）
  fares.js              費用試算：高鐵票價表（離線）、台鐵／捷運（tdx-fare）、開車 ETC（route-km＋國道計程費率）、開車油錢（route-km 總里程 ÷ 我的車油耗 × fuel-price 中油牌價）；票價與里程快取在瀏覽器 30 天、油價 6 小時
supabase/functions/tdx-fare/  Edge Function：用交通部 TDX 金鑰查台鐵／捷運票價（金鑰存在 Supabase Secrets：TDX_CLIENT_ID、TDX_CLIENT_SECRET）
supabase/functions/route-km/  Edge Function：估算開車總里程與走收費國道（1、3、3甲、5 號）的公里數，供油錢與 ETC 試算（TDX 地理編碼＋OSRM 開放地圖路線）；店名、地標 TDX 查不到或 TDX 額度用完時，網頁改在瀏覽器查 OpenStreetMap（Nominatim）再傳座標，仍查不到就用活動城市估算並在畫面提示
supabase/functions/fuel-price/  Edge Function：中油公開牌價（92／95／98 無鉛、超級柴油），免金鑰
db/schema.sql           Supabase 建表 SQL（含 RLS 與 Phase 2 預留欄位）
docs/ARCHITECTURE.md    本文件
```

## 3. 分層設計

```
[ 畫面 app.js ] ──▶ [ store.js ] ──▶ [ adapter: local | supabase ]
        ▲                 ▲
        └── schema.js ────┘   （欄位定義，單一真相來源）
```

- **新增欄位**：改 `js/schema.js` + `db/schema.sql` 兩處，表單會自動出現新欄位。
- **換資料庫**：只要寫一個同介面的 adapter（`list / get / create / update / remove / removeWhere`）。

## 4. 頁面與功能對應

| 路由 | 頁面 | 對應章程需求 |
| :--- | :--- | :--- |
| `#/` | 總覽：關鍵日期倒數、接下來的活動 | 個人資訊彙整 |
| `#/festivals` | 活動列表：規劃中／其他兩區，可依活動類型篩選 | 個人資訊彙整 |
| `#/festivals/:id` | 活動詳情：基本資訊、住房、交通、參加紀錄、匯出行程 | 三大需求整合 |
| `#/plans` | 行前規劃總表：各場次住房／交通完成度 | 行前規劃整理 |
| `#/records` | 參加紀錄（評分、看了誰、心得、相簿連結） | 個人紀錄收集 |
| `#/settings` | 儲存位置說明、JSON 匯出／匯入備份 | 維運 |

## 5. 資料模型

```
festivals   活動（category：音樂祭／演唱會／展覽／運動賽事／旅行／其他）
    │
    ├──< attendances   參加紀錄
    ├──< lodgings      住房
    └──< transports    交通（去程／回程／當地）
```

刪除活動時，其住房、交通、參加紀錄一併刪除。
（2026-12-09 起網站改為記錄各類活動，移除目標藝人；資料表名稱仍沿用 `festivals`。）

### Phase 2 預留

| 擴充項目 | 預留設計 |
| :--- | :--- |
| 推播提醒 | 關鍵日期欄位：`ticket_sale_date`、`start_date`、`booking_deadline`、`cancel_deadline`、`booking_open_date`，及各表 `reminder_note`；`schema.js` 中標 `remind: true`；SQL 的 `upcoming_reminders` view 可直接給排程腳本（如 GitHub Actions + Telegram Bot）查詢 |
| 自動爬蟲 | `festivals.official_url`、`festivals.ticket_url` 統一維護 |

總覽頁的「關鍵日期」區塊已使用同一份 `remind` 標記，等於 Phase 2 推播的畫面版預覽。

## 6. 里程碑對應

- **M1（12/18）**：本架構 + localStorage 雛型 → 確認欄位與畫面後凍結。
- **M2（12/31）**：✅ 2026-12-07 已串接 Supabase 專案 `personlife-music`（首爾 ap-northeast-2），`config.js` 已切換為 `supabase`，手機／電腦跨裝置同步測試通過。
  - 登入：Supabase Auth（Email + 密碼），前端 `js/auth.js` 直接呼叫 REST API（不需 SDK），自動續期 token。不開放註冊，帳號由 Supabase 後台建立。
  - 權限：RLS 政策 `owner_id = auth.uid()`，只授權給 authenticated，anon 無權限（`db/002_login_lockdown.sql`）。
- **M3（1/31）**：輸入正式資料、抽查 10 筆（日期與地點準確率需達 95% 以上）、手機／電腦驗收，GitHub Pages 上線。
