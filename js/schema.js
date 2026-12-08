// 資料模型定義（前端唯一的「欄位真相來源」）
// - 表單、列表、提醒日期掃描都從這裡讀取，新增欄位只要改這裡 + db/schema.sql
// - 欄位標記 remind: true 者，為 Phase 2 推播提醒預留的關鍵日期

export const TABLES = {
  festivals: {
    label: '音樂祭',
    titleField: 'name',
    fields: [
      { key: 'name', label: '名稱', type: 'text', required: true },
      { key: 'scale', label: '規模', type: 'select', options: [['large', '大型'], ['medium', '中型（Phase 2）']], default: 'large' },
      { key: 'start_date', label: '開始日', type: 'date', remind: true },
      { key: 'end_date', label: '結束日', type: 'date' },
      { key: 'city', label: '城市', type: 'text' },
      { key: 'venue', label: '場地', type: 'text' },
      { key: 'status', label: '狀態', type: 'select', options: [['watching', '關注中'], ['going', '確定參加'], ['done', '已參加'], ['skip', '不去']], default: 'watching' },
      { key: 'planning', label: '📌 待規劃', type: 'checkbox', text: '放進「規劃中」，在行前規劃安排住房與交通' },
      { key: 'ticket_sale_date', label: '售票日', type: 'date', remind: true },
      { key: 'official_url', label: '官方網站', type: 'url', hint: 'Phase 2 爬蟲讀取來源，請保持乾淨網址' },
      { key: 'ticket_url', label: '售票頁', type: 'url', hint: 'Phase 2 爬蟲讀取來源' },
      { key: 'artist_ids', label: '目標藝人陣容', type: 'multiref', ref: 'artists', link: { table: 'festival_artists', self: 'festival_id', other: 'artist_id' } },
      { key: 'reminder_note', label: '提醒備註', type: 'textarea' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
  artists: {
    label: '目標藝人',
    titleField: 'name',
    fields: [
      { key: 'name', label: '藝人名稱', type: 'text', required: true },
      { key: 'priority', label: '關注程度', type: 'select', options: [['high', '必看'], ['mid', '想看'], ['low', '有空再看']], default: 'mid' },
      { key: 'official_url', label: '官方連結', type: 'url' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
  attendances: {
    label: '參加紀錄',
    titleField: 'festival_id',
    fields: [
      { key: 'festival_id', label: '音樂祭', type: 'ref', ref: 'festivals', required: true },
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
      { key: 'festival_id', label: '音樂祭', type: 'ref', ref: 'festivals', required: true },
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
  transports: {
    label: '交通',
    titleField: 'mode',
    fields: [
      { key: 'festival_id', label: '音樂祭', type: 'ref', ref: 'festivals', required: true },
      { key: 'direction', label: '方向', type: 'select', options: [['go', '去程'], ['back', '回程'], ['local', '當地移動']], default: 'go' },
      { key: 'mode', label: '交通方式', type: 'select', options: [['hsr', '高鐵'], ['train', '台鐵'], ['bus', '客運'], ['flight', '飛機'], ['car', '開車'], ['shuttle', '接駁車'], ['other', '其他']], default: 'hsr' },
      { key: 'depart_at', label: '出發時間', type: 'datetime-local' },
      { key: 'from_place', label: '出發地', type: 'text' },
      { key: 'to_place', label: '目的地', type: 'text' },
      { key: 'price', label: '費用', type: 'number', hint: '開車請填油錢' },
      { key: 'parking_fee', label: '停車費', type: 'number', showIf: { mode: ['car'] } },
      { key: 'etc_fee', label: 'ETC 過路費', type: 'number', showIf: { mode: ['car'] } },
      { key: 'parking_place', label: '停車場', type: 'text', showIf: { mode: ['car'] }, hint: '可先在音樂祭或住房的「🅿️ 附近停車場」找好再填' },
      { key: 'status', label: '狀態', type: 'select', options: [['idea', '規劃中'], ['booked', '已訂'], ['paid', '已付款']], default: 'idea' },
      { key: 'booking_open_date', label: '開放訂票日', type: 'date', remind: true },
      { key: 'booking_url', label: '訂票連結', type: 'url' },
      { key: 'reminder_note', label: '提醒備註', type: 'textarea' },
      { key: 'note', label: '備註', type: 'textarea' },
    ],
  },
  festival_artists: { label: '陣容關聯', internal: true, fields: [] },
};

// 刪除音樂祭時一併刪除的子資料（對應 SQL 的 ON DELETE CASCADE）
export const CASCADE = {
  festivals: [['festival_artists', 'festival_id'], ['attendances', 'festival_id'], ['lodgings', 'festival_id'], ['transports', 'festival_id']],
  artists: [['festival_artists', 'artist_id']],
};

// 開車的費用拆成：油錢（price）、停車費、ETC
export const carCosts = (r) => (r.mode === 'car'
  ? [['油錢', r.price], ['停車費', r.parking_fee], ['ETC', r.etc_fee]]
  : [['', r.price]]).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]);

// Google 地圖搜尋附近停車場（免費、免金鑰，可看即時資訊與導航）
export const parkingUrl = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place} 附近停車場`)}`;

export function optionLabel(field, value) {
  const hit = (field.options || []).find(([v]) => v === value);
  return hit ? hit[1] : value ?? '';
}
