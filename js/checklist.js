// 行前清單：每個活動的待辦／打包清單。建議清單（範本）寫在這裡，依活動類型加上專屬項目
const BASE = ['確認票券／電子票', '身分證件', '手機充電線', '行動電源', '錢包、悠遊卡'];
const BY_CATEGORY = {
  music_fest: ['輕便雨衣', '防曬乳', '帽子', '毛巾', '水壺', '輕便坐墊', '耳塞'],
  concert: ['應援物', '望遠鏡', '耳塞', '外套（場內冷氣強）'],
  exhibition: ['預約入場時段', '舒適好走的鞋'],
  sports: ['加油道具', '防曬乳', '帽子', '水壺'],
  travel: ['換洗衣物', '盥洗用品', '常備藥', '雨傘', '充電頭'],
};
// 有住房、交通時多提醒一句
const BY_DATA = [
  [(d) => d.lodgings.some((r) => r.status === 'idea'), '確定住房並完成訂房'],
  [(d) => d.transports.some((r) => r.status === 'idea' && ['hsr', 'train', 'flight', 'bus'].includes(r.mode)), '訂好車票／機票'],
];

// 建議清單：已經有的（同樣文字）不重複加
export function suggestions(f, data, existing = []) {
  const have = new Set(existing.map((r) => String(r.text || '').trim()));
  const list = [...BASE, ...(BY_CATEGORY[f.category] || []), ...BY_DATA.filter(([ok]) => ok(data)).map(([, t]) => t)];
  return [...new Set(list)].filter((t) => !have.has(t));
}

export const byOrder = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
export const progress = (items) => ({ done: items.filter((r) => r.done).length, total: items.length });
