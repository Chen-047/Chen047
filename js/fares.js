// 票價試算
// 高鐵：標準車廂對號座全票（新台幣／人），依台灣高鐵一般票價表（2026 年適用版本），雙向同價
// 來源：https://www.thsrc.com.tw/ArticleContent/743c51ac-124d-4b1a-a57b-1fd820848032
// 票價調整時只要改這張表
export const HSR_STATIONS = ['南港', '台北', '板橋', '桃園', '新竹', '苗栗', '台中', '彰化', '雲林', '嘉義', '台南', '左營'];
const HSR_TABLE = {
  南港: [40, 70, 200, 330, 480, 750, 870, 970, 1120, 1390, 1530],
  台北: [40, 160, 290, 430, 700, 820, 930, 1080, 1350, 1490],
  板橋: [130, 260, 400, 670, 790, 900, 1050, 1320, 1460],
  桃園: [130, 280, 540, 670, 780, 920, 1190, 1330],
  新竹: [140, 410, 540, 640, 790, 1060, 1200],
  苗栗: [270, 390, 500, 640, 920, 1060],
  台中: [130, 230, 380, 650, 790],
  彰化: [110, 250, 530, 670],
  雲林: [150, 420, 560],
  嘉義: [280, 410],
  台南: [140],
};

const norm = (s) => s.replaceAll('臺', '台');

// 兩站間的高鐵票價；站名不在表內回傳 null
export function hsrFare(a, b) {
  if (!a || !b) return null;
  let i = HSR_STATIONS.indexOf(norm(a));
  let j = HSR_STATIONS.indexOf(norm(b));
  if (i < 0 || j < 0 || i === j) return null;
  if (i > j) [i, j] = [j, i];
  return HSR_TABLE[HSR_STATIONS[i]][j - i - 1];
}

// 從交通紀錄的地點文字解析高鐵站名：「台北（高鐵）」「高鐵台北站」「台北站」「台北」
export function hsrStationOf(text) {
  const t = norm(String(text || '').trim()).replace(/[（(]高鐵[）)]$/, '').replace(/^高鐵/, '').replace(/高鐵站$|站$/, '');
  return HSR_STATIONS.includes(t) ? t : null;
}

// 交通紀錄的每人票價試算（目前只有高鐵）；沒有填費用時才使用
export function estimateFare(r) {
  if (r.mode !== 'hsr') return null;
  return hsrFare(hsrStationOf(r.from_place), hsrStationOf(r.to_place));
}
