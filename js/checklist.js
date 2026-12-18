// 行前清單：依這個活動的資料自動產生建議（不用連網、不用 AI）
// 看的資料：活動類型、日期、售票日、天氣預報、住房、交通、小活動；每一項都附上「為什麼」
import { parkingList } from './schema.js';

const BASE = ['身分證件', '手機充電線', '行動電源', '錢包、悠遊卡'];
const BY_CATEGORY = {
  music_fest: ['輕便雨衣', '防曬乳', '帽子', '毛巾', '水壺', '輕便坐墊', '耳塞'],
  concert: ['應援物', '望遠鏡', '耳塞', '外套（場內冷氣強）'],
  exhibition: ['預約入場時段', '舒適好走的鞋'],
  sports: ['加油道具', '防曬乳', '帽子', '水壺'],
  travel: ['換洗衣物', '盥洗用品', '常備藥', '雨傘', '充電頭'],
  other: ['確認預約／集合時間', '確認地點與交通方式'],
};
const CAT_WHY = { music_fest: '音樂祭常用', concert: '演唱會常用', exhibition: '展覽常用', sports: '運動賽事常用', travel: '旅行常用', other: '外出常用' };
const TICKETED = ['music_fest', 'concert', 'exhibition', 'sports'];
const SUB_KIND = {
  show: [['確認演出時間與入場方式', '有演出']],
  dining: [['預訂餐廳座位', '有聚餐']],
  shopping: [['購物袋、購物預算', '有購物／市集']],
  sightseeing: [['確認景點開放時間', '有參觀行程']],
  workshop: [['確認課程預約與集合時間', '有體驗課程']],
};
const PUBLIC = ['hsr', 'train', 'bus', 'flight'];
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const todayTW = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

// data：{ lodgings, transports, subs, weather }（weather 是 weatherFor() 的結果，可省略）
// 回傳 [{ text, why }]；已經在清單裡的（同樣文字）不會出現；同一項有多個原因時合併
export function suggestions(f, data, existing = []) {
  const out = new Map();
  const add = (text, why) => {
    const cur = out.get(text);
    if (!cur) out.set(text, { text, why: [why] });
    else if (!cur.why.includes(why)) cur.why.push(why);
  };
  const lodgings = (data.lodgings || []).filter((r) => r.status !== 'cancelled');
  const transports = data.transports || [];
  const subs = data.subs || [];

  // 票券、售票日
  if (TICKETED.includes(f.category) || f.ticket_url || f.ticket_sale_date) add('確認票券／電子票', '需要門票');
  if (f.ticket_sale_date && f.ticket_sale_date >= todayTW()) add(`${md(f.ticket_sale_date)} 準時搶票`, `售票日 ${f.ticket_sale_date}`);

  // 天氣（活動前 14 天內才有）
  const days = data.weather?.days || [];
  if (days.length) {
    const rainy = days.filter((d) => d.rain >= 50);
    if (rainy.length) {
      const why = `${rainy.map((d) => md(d.date)).join('、')} 降雨機率 ${Math.max(...rainy.map((d) => d.rain))}%`;
      add('輕便雨衣', why); add('雨傘', why); add('防水袋（裝手機、票）', why);
    }
    const lo = Math.min(...days.map((d) => d.lo));
    const hi = Math.max(...days.map((d) => d.hi));
    if (lo <= 15) add('保暖外套', `最低 ${lo}°`);
    if (hi >= 28) { add('防曬乳', `最高 ${hi}°`); add('帽子', `最高 ${hi}°`); add('水壺（多補水）', `最高 ${hi}°`); }
  }

  // 天數、住房
  if (f.end_date && f.start_date && f.end_date > f.start_date) add('多帶一套衣服', '活動有好幾天');
  if (lodgings.length) {
    add('換洗衣物', '有住宿'); add('盥洗用品', '有住宿');
    if (lodgings.some((r) => r.status === 'idea')) add('確定住房並完成訂房', '住房還在候選');
    if (lodgings.some((r) => ['booked', 'paid'].includes(r.status))) add('確認入住時間與訂房資料', '已訂房');
    if (lodgings.some((r) => r.cancel_deadline && r.cancel_deadline >= todayTW())) {
      const d = lodgings.map((r) => r.cancel_deadline).filter((x) => x && x >= todayTW()).sort()[0];
      add(`${md(d)} 前決定要不要取消住房`, `免費取消到 ${d}`);
    }
  }

  // 交通
  for (const r of transports) {
    if (r.mode === 'car') {
      add('駕照、行照', '開車'); add('出發前加油', '開車');
      const parks = parkingList(r.parking_place);
      add(parks.length ? `確認停車場：${parks[0]}${parks.length > 1 ? `（備案 ${parks.length - 1} 個）` : ''}` : '找好停車場', '開車');
    } else if (PUBLIC.includes(r.mode)) {
      if (r.status === 'idea') add('訂好車票／機票', '交通還在規劃中');
      else add('確認車票與班次時間', '已訂交通');
      if (r.mode === 'flight') add('確認登機時間與行李限制', '搭飛機');
    } else if (r.mode === 'shuttle') add('確認接駁車時刻與上車地點', '搭接駁車');
    if (r.booking_open_date && r.booking_open_date >= todayTW()) add(`${md(r.booking_open_date)} 開放訂票`, `開放訂票日 ${r.booking_open_date}`);
  }

  // 小活動
  for (const r of subs) {
    if (r.kind === 'meet') {
      // 見面／交流：追星場合帶應援物，其他（例如看醫生、拜訪朋友）先整理要問的事
      if (['music_fest', 'concert'].includes(f.category)) add('應援物、簽名用的筆', '有見面會');
      else add(`整理想問／想聊的事（${r.name}）`, '有見面／交流');
    }
    for (const [text, why] of SUB_KIND[r.kind] || []) add(text, why);
  }

  // 活動類型的常用項目、每次都要帶的
  for (const t of BY_CATEGORY[f.category] || []) add(t, CAT_WHY[f.category]);
  for (const t of BASE) add(t, '每次都要帶');

  const have = new Set(existing.map((r) => String(r.text || '').trim()));
  return [...out.values()].filter((s) => !have.has(s.text)).map((s) => ({ text: s.text, why: s.why.join('、') }));
}

export const byOrder = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
export const progress = (items) => ({ done: items.filter((r) => r.done).length, total: items.length });
