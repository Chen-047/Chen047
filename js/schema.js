// 資料模型定義（前端唯一的「欄位真相來源」）
// - 表單、列表、提醒日期掃描都從這裡讀取，新增欄位只要改這裡 + db/schema.sql
// - 欄位標記 remind: true 者，為 Phase 2 推播提醒預留的關鍵日期
// - min／max／maxlength 跟資料庫的限制一致，表單會先擋下來

export const TABLES = {
  festivals: {
    label: '活動',
    titleField: 'name',
    fields: [
      { key: 'name', label: '名稱', type: 'text', required: true },
      { key: 'category', label: '活動類型', type: 'select', options: [['music_fest', '音樂祭'], ['concert', '演唱會'], ['exhibition', '展覽'], ['sports', '運動賽事'], ['travel', '旅行'], ['other', '其他']], default: 'music_fest' },
      { key: 'category_other', label: '自訂類型名稱', type: 'text', showIf: { category: ['other'] }, hint: '選「其他」時可自己取名，例如 市集、讀書會；會顯示在活動卡片並可用來篩選' },
      { key: 'start_date', label: '開始日', type: 'date', remind: true },
      { key: 'end_date', label: '結束日', type: 'date' },
      { key: 'city', label: '城市', type: 'text' },
      { key: 'venue', label: '場地', type: 'text' },
      { key: 'status', label: '狀態', type: 'select', options: [['watching', '關注中'], ['going', '確定參加'], ['done', '已參加'], ['skip', '不去']], default: 'watching' },
      { key: 'planning', label: '待規劃', type: 'checkbox', text: '放進「規劃中」，在行前規劃安排住房與交通' },
      { key: 'ticket_sale_date', label: '售票日', type: 'date', remind: true },
      { key: 'official_url', label: '官方網站', type: 'url', hint: 'Phase 2 爬蟲讀取來源，請保持乾淨網址' },
      { key: 'ticket_url', label: '售票頁', type: 'url', hint: 'Phase 2 爬蟲讀取來源' },
      { key: 'ticket_price', label: '門票（每人）', type: 'number', min: 0, hint: '列入預算與匯出行程的費用分攤' },
      { key: 'budget', label: '每人預算', type: 'number', min: 0, hint: '這趟自己要花多少；活動頁會用住房、交通、門票、小活動和餐費的估算顯示預算進度' },
      { key: 'friends', label: '同行朋友人數（不含自己）', type: 'number', min: 0, max: 50, step: 1, hint: '住房、開車費用會用「自己＋朋友」平分來算每人花費' },
      { key: 'companions', label: '同行朋友名字', type: 'text', maxlength: 500, hint: '用逗號或頓號分隔，例如 小明、阿華；記實際花費時用來選誰付錢、誰要分' },
      { key: 'reminder_note', label: '提醒備註', type: 'textarea' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
  expenses: {
    label: '花費',
    titleField: 'title',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'title', label: '項目', type: 'text', required: true },
      { key: 'amount', label: '金額', type: 'number', min: 0, max: 10000000, required: true },
      { key: 'spent_on', label: '日期', type: 'date' },
    ],
  },
  attendances: {
    label: '參加紀錄',
    titleField: 'festival_id',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'attended_date', label: '參加日期', type: 'date' },
      { key: 'rating', label: '評分（1-5）', type: 'number', min: 1, max: 5 },
      { key: 'highlights', label: '看了哪些演出', type: 'textarea' },
      { key: 'memo', label: '回憶 / 心得', type: 'textarea' },
    ],
  },
  lodgings: {
    label: '住房',
    titleField: 'name',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'name', label: '住宿名稱', type: 'text', required: true },
      { key: 'address', label: '地址', type: 'text' },
      { key: 'check_in', label: '入住日', type: 'date' },
      { key: 'check_out', label: '退房日', type: 'date' },
      { key: 'price', label: '費用', type: 'number' },
      { key: 'status', label: '狀態', type: 'select', options: [['idea', '候選'], ['booked', '已訂'], ['paid', '已付款'], ['cancelled', '已取消']], default: 'idea' },
      { key: 'booking_deadline', label: '訂房截止日', type: 'date', remind: true },
      { key: 'cancel_deadline', label: '免費取消期限', type: 'date', remind: true },
      { key: 'booking_url', label: '訂房連結', type: 'url' },
      { key: 'reminder_note', label: '提醒備註', type: 'textarea' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
  sub_events: {
    label: '小活動',
    titleField: 'name',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'name', label: '名稱', type: 'text', required: true, hint: '例如 簽名會、慶功宴、順遊景點' },
      { key: 'kind', label: '類型', type: 'select', options: [['show', '表演／演出'], ['meet', '見面／交流'], ['dining', '聚餐／聚會'], ['shopping', '購物／市集'], ['sightseeing', '參觀／景點'], ['workshop', '體驗／課程'], ['other', '其他']], default: 'show' },
      { key: 'kind_other', label: '自訂類型名稱', type: 'text', showIf: { kind: ['other'] }, hint: '選「其他」時可自己填' },
      { key: 'start_at', label: '日期時間', type: 'datetime-local' },
      { key: 'place', label: '地點', type: 'text', hint: '留空表示在主活動場地' },
      { key: 'price', label: '每人費用', type: 'number', min: 0, hint: '匯出行程時列入費用分攤（預設每人各付）' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
  foods: {
    label: '美食',
    titleField: 'name',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'name', label: '店名', type: 'text', required: true },
      { key: 'kind', label: '類型', type: 'select', options: [['snack', '小吃'], ['restaurant', '餐廳'], ['cafe', '咖啡甜點'], ['brunch', '早午餐'], ['late_night', '宵夜'], ['bar', '酒吧'], ['other', '其他']], default: 'snack' },
      { key: 'kind_other', label: '自訂類型名稱', type: 'text', showIf: { kind: ['other'] }, hint: '選「其他」時可自己填，例如 夜市、甜湯' },
      { key: 'address', label: '地址', type: 'text', hint: '可從 Google 地圖複製；會用店名＋地址產生地圖連結' },
      { key: 'budget', label: '每人預算', type: 'number', min: 0, hint: '匯出行程時列入費用分攤（預設每人各付）' },
      { key: 'rating', label: '評分（1-5）', type: 'number', min: 1, max: 5, hint: '吃過再填' },
      { key: 'note', label: '備註', type: 'textarea', hint: '例如推薦菜色、營業時間、要不要訂位' },
    ],
  },
  vehicles: {
    label: '我的車',
    titleField: 'name',
    fields: [
      { key: 'name', label: '名稱', type: 'text', required: true, default: '我的車' },
      { key: 'fuel_economy', label: '平均油耗（公里／公升）', type: 'number', step: '0.1', min: 0.1, max: 99.9, required: true, hint: '建議填平常實際開出來的油耗（儀表板或加油紀錄），原廠標示通常比實際好 10–20%' },
      { key: 'fuel_type', label: '油品', type: 'select', options: [['92', '92 無鉛'], ['95', '95 無鉛'], ['98', '98 無鉛'], ['diesel', '超級柴油']], default: '95' },
    ],
  },
  checklist_items: {
    label: '清單項目',
    titleField: 'text',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'text', label: '內容', type: 'text', required: true },
      { key: 'done', label: '完成', type: 'checkbox', text: '已完成' },
    ],
  },
  transports: {
    label: '交通',
    titleField: 'mode',
    fields: [
      { key: 'festival_id', label: '活動', type: 'ref', ref: 'festivals', required: true },
      { key: 'direction', label: '方向', type: 'select', options: [['go', '去程'], ['back', '回程'], ['round', '去回程']], default: 'go', hint: '去回程：出發地填去程的起點，試算金額自動算來回兩趟' },
      { key: 'mode', label: '交通方式', type: 'select', options: [['hsr', '高鐵'], ['train', '台鐵'], ['metro', '捷運'], ['bus', '客運'], ['flight', '飛機'], ['car', '開車'], ['shuttle', '接駁車'], ['other', '其他']], default: 'hsr' },
      { key: 'mode_other', label: '自訂交通方式', type: 'text', showIf: { mode: ['other'] }, hint: '選「其他」時可自己填，例如 機車、計程車、渡輪' },
      { key: 'depart_at', label: '出發時間', type: 'datetime-local' },
      { key: 'from_place', label: '出發地', type: 'text', hint: '高鐵／台鐵／捷運填站名（例如 台北、市政府），沒填費用時會自動試算票價' },
      { key: 'to_place', label: '目的地', type: 'text', hint: '高鐵／台鐵／捷運填站名或城市即可；開車可以填到達的店名、地標或地址，查不到時會用活動的城市估算里程' },
      { key: 'price', label: '費用', type: 'number', hint: '每人票價（去回程請填來回合計）；開車請填油錢。留空時高鐵／台鐵／捷運票價、開車油錢會自動試算' },
      { key: 'parking_fee', label: '停車費', type: 'number', showIf: { mode: ['car'] }, hint: '有填多個停車場時，填首選那個的停車費（分攤只算一次）' },
      { key: 'etc_fee', label: 'ETC 過路費', type: 'number', showIf: { mode: ['car'] }, hint: '留空會依國道里程自動試算（小型車）' },
      { key: 'freeway_km', label: '收費國道里程（公里）', type: 'number', step: '0.1', min: 0, showIf: { mode: ['car'] }, hint: '留空會用出發地／目的地自動估算；估得不準可自己填' },
      { key: 'fuel_economy', label: '這趟的油耗（公里／公升）', type: 'number', step: '0.1', min: 0.1, max: 99.9, showIf: { mode: ['car'] }, hint: '留空會用「設定 → 我的車」的油耗；借別人的車時再填' },
      { key: 'holiday', label: '連假', type: 'checkbox', text: '連假（單一費率：每公里 0.9 元，沒有 20 公里免費）', showIf: { mode: ['car'] }, hint: '只有高公局公告的國定假日／連假當天才適用，前一天不算' },
      { key: 'parking_place', label: '停車場', type: 'textarea', showIf: { mode: ['car'] }, hint: '怕沒位子可以填多個，一行一個（或用「、」分開）：第一個是首選，其他是備案。可先在活動或住房的「附近停車場」找好再填' },
      { key: 'status', label: '狀態', type: 'select', options: [['idea', '規劃中'], ['booked', '已訂'], ['paid', '已付款']], default: 'idea' },
      { key: 'booking_open_date', label: '開放訂票日', type: 'date', remind: true },
      { key: 'booking_url', label: '訂票連結', type: 'url' },
      { key: 'reminder_note', label: '提醒備註', type: 'textarea' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
};

// 已經不用提醒的日期：「不去」的活動、已取消的住房、已訂好的交通的開放訂票日（總覽、行事曆共用）
export function remindOff(table, r, key) {
  if (table === 'festivals') return r.status === 'skip';
  if (table === 'lodgings') return r.status === 'cancelled';
  if (table === 'transports') return key === 'booking_open_date' && ['booked', 'paid'].includes(r.status);
  return false;
}

// 刪除活動時一併刪除的子資料（對應 SQL 的 ON DELETE CASCADE）
export const CASCADE = {
  festivals: [['attendances', 'festival_id'], ['lodgings', 'festival_id'], ['transports', 'festival_id'], ['foods', 'festival_id'], ['sub_events', 'festival_id'], ['checklist_items', 'festival_id'], ['shares', 'festival_id'], ['expenses', 'festival_id']],
};

// 開車的費用拆成：油錢（price）、停車費、ETC
export const carCosts = (r) => (r.mode === 'car'
  ? [['油錢', r.price], ['停車費', r.parking_fee], ['ETC', r.etc_fee]]
  : [['', r.price]]).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]);

// Google 地圖開車路線（官方 Maps URLs 格式）；沒填出發地時由 Google 地圖用目前位置
export const driveUrl = (from, to) => {
  const u = new URL('https://www.google.com/maps/dir/');
  u.search = new URLSearchParams({ api: '1', ...(from ? { origin: from } : {}), destination: to, travelmode: 'driving' });
  return u.href;
};

// 停車場可以填多個（換行、「、」或分號分開）：第一個是首選，其他是備案
export const parkingList = (text) => String(text || '').split(/[\n、；;]+/).map((x) => x.trim()).filter(Boolean);
export const parkingText = (text) => {
  const [first, ...rest] = parkingList(text);
  return first ? `${first}${rest.length ? `（備案：${rest.join('、')}）` : ''}` : '';
};
// Google 地圖搜尋附近停車場（免費、免金鑰，可看即時資訊與導航）
export const parkingUrl = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place} 附近停車場`)}`;

export function optionLabel(field, value) {
  const hit = (field.options || []).find(([v]) => v === value);
  return hit ? hit[1] : value ?? '';
}

// 選項是「其他」且有填自訂名稱（欄位名＋_other）時，顯示自訂名稱
export function typeLabel(table, key, r) {
  const custom = r[key] === 'other' ? String(r[`${key}_other`] || '').trim() : '';
  return custom || optionLabel(TABLES[table].fields.find((f) => f.key === key), r[key]);
}
