// Yaris Cross 1.5L 汽油版：零件資料（純資料，不依賴 Three.js）
// 座標單位公尺：x＝車長（+x 朝車頭），y＝高（地面 0），z＝車寬（+z 為車身右側）
// 車長 4.18、寬 1.765、高 1.59、軸距 2.56 → 前軸 x=1.28、後軸 x=-1.28
// shape：box size=[長x,高y,寬z]；cyl size=[半徑,長度]（預設沿 y 軸）；torus size=[半徑,管徑]；sphere size=[半徑]
// rotOrder：旋轉順序（預設 'XYZ'）
// mirror：true 時在 -z 另放一個對稱零件（左右成對的柱子、燈等）

const HALF_PI = Math.PI / 2;

export const SYSTEMS = [
  { id: 'power', name: '動力系統', color: '#e4572e' },
  { id: 'chassis', name: '底盤與轉向', color: '#3b82c4' },
  { id: 'body', name: '車身結構', color: '#8a8f98' },
  { id: 'electric', name: '電系', color: '#e0a526' },
  { id: 'fuel', name: '油路與排氣', color: '#7a5cc2' },
  { id: 'cooling', name: '冷卻系統', color: '#2aa198' },
];

export const PARTS = [
  // ── 動力系統 ──
  {
    id: 'engine', name: '1.5L 汽油引擎', system: 'power', shape: 'box',
    pos: [1.55, 0.72, 0.08], size: [0.45, 0.5, 0.6], explode: [0.5, 0.7, 0.2],
    desc: '直列四缸 1.5 公升自然進氣汽油引擎，搭配雙 VVT-i 可變汽門正時。採「橫置」：曲軸方向和車寬方向一致，這樣引擎室可以做短，把空間留給車室。台灣規格約 106 匹馬力（以車主手冊為準）。',
    links: ['cvt', 'air-intake', 'radiator', 'fuel-line', 'catalyst', 'alternator', 'starter', 'ecu'],
    care: '機油約每 5,000～10,000 公里或半年更換一次（依保養手冊）；火星塞約 10 萬公里。',
  },
  {
    id: 'cvt', name: 'CVT 無段變速箱', system: 'power', shape: 'box',
    pos: [1.5, 0.6, -0.4], size: [0.4, 0.4, 0.35], explode: [0.4, 0.3, -0.7],
    desc: '鋼帶加兩組可變直徑帶輪，齒比可以連續變化，所以加速時不會有換檔頓挫，引擎也能一直維持在省油的轉速。裝在引擎左側，內含差速器，直接把動力分給左右前輪。',
    links: ['engine', 'driveshaft-l', 'driveshaft-r'],
    care: 'CVT 油建議約 4～6 萬公里檢查或更換；避免原地大腳油門起步。',
  },
  {
    id: 'driveshaft-l', name: '左前傳動軸', system: 'power', shape: 'cyl',
    pos: [1.28, 0.34, -0.58], size: [0.03, 0.36], rot: [HALF_PI, 0, 0], explode: [0, -0.2, -0.5],
    desc: '把 CVT 差速器的動力傳到左前輪。兩端有等速萬向節（CV 接頭），讓前輪上下跳動和轉彎時都能持續傳遞動力。',
    links: ['cvt', 'wheel-fl'],
    care: '檢查防塵套是否破裂漏油；轉彎時若聽到「喀喀」聲，可能是萬向節磨損。',
  },
  {
    id: 'driveshaft-r', name: '右前傳動軸', system: 'power', shape: 'cyl',
    pos: [1.28, 0.34, 0.24], size: [0.03, 1.0], rot: [HALF_PI, 0, 0], explode: [0, -0.2, 0.5],
    desc: '因為變速箱偏左，右側傳動軸比左側長。左右長度不同，是橫置引擎前驅車的典型特徵。',
    links: ['cvt', 'wheel-fr'],
    care: '同左側：注意防塵套狀況。',
  },
  {
    id: 'air-intake', name: '進氣系統／空氣濾清器', system: 'power', shape: 'box',
    pos: [1.72, 0.98, -0.35], size: [0.3, 0.14, 0.25], explode: [0.3, 0.8, -0.3],
    desc: '過濾外面的空氣再送進引擎燃燒。空氣濾芯一堵塞，進氣不足就會變得沒力又耗油。',
    links: ['engine'],
    care: '空氣濾芯約 2 萬公里或一年更換，常跑灰塵多的路段要縮短。',
  },

  // ── 底盤與轉向 ──
  ...['fl', 'fr', 'rl', 'rr'].map((k) => {
    const front = k[0] === 'f', right = k[1] === 'r';
    const label = (front ? '前' : '後') + (right ? '右' : '左');
    return {
      id: `wheel-${k}`, name: `${label}輪`, system: 'chassis', shape: 'cyl',
      pos: [front ? 1.28 : -1.28, 0.34, right ? 0.76 : -0.76], size: [0.34, 0.215], rot: [HALF_PI, 0, 0],
      explode: [0, 0, right ? 0.7 : -0.7],
      desc: front
        ? `${label}輪是驅動輪也是轉向輪。Yaris Cross 是前輪驅動，引擎的動力只送到兩個前輪。`
        : `${label}輪是從動輪，只負責支撐和煞車，不出力。`,
      links: front ? [`driveshaft-${right ? 'r' : 'l'}`, `strut-${k}`, `brake-${k}`] : ['torsion-beam', `brake-${k}`],
      care: '每月檢查胎壓（看駕駛座門邊的標籤）；約 1 萬公里做一次輪胎對調；胎紋剩 1.6 mm 就必須換胎。',
    };
  }),
  {
    id: 'strut-fl', name: '左前麥花臣懸吊', system: 'chassis', shape: 'cyl',
    pos: [1.28, 0.68, -0.64], size: [0.05, 0.5], explode: [0, 0.6, -0.4],
    desc: '麥花臣（MacPherson）懸吊把彈簧和避震器做成一根支柱，結構簡單又省空間，是小型車前輪最常見的設計。下方連接三角架，上方固定在引擎室的避震器座。',
    links: ['wheel-fl', 'front-subframe'],
    care: '過坑洞時聽到異音，或車身晃動不止，要檢查避震器是否漏油。',
  },
  {
    id: 'strut-fr', name: '右前麥花臣懸吊', system: 'chassis', shape: 'cyl',
    pos: [1.28, 0.68, 0.64], size: [0.05, 0.5], explode: [0, 0.6, 0.4],
    desc: '與左側相同的麥花臣支柱，左右各一。',
    links: ['wheel-fr', 'front-subframe'],
  },
  {
    id: 'torsion-beam', name: '後扭力樑', system: 'chassis', shape: 'box',
    pos: [-1.28, 0.3, 0], size: [0.12, 0.1, 1.3], explode: [-0.3, -0.4, 0],
    desc: '後扭力樑是一根橫樑連接左右後輪，靠這根樑本身的扭轉吸收左右輪的高低差。占用空間小，後座和行李廂地板可以做得比較平，成本也較低。',
    links: ['wheel-rl', 'wheel-rr', 'rear-shock'],
    care: '平常不太需要保養，注意襯套老化造成的異音即可。',
  },
  {
    id: 'rear-shock', name: '後避震器與彈簧', system: 'chassis', shape: 'cyl',
    pos: [-1.38, 0.55, 0.6], size: [0.045, 0.4], mirror: true, explode: [-0.2, 0.5, 0.3],
    desc: '左右各一組，安裝在扭力樑和車身之間。彈簧負責撐住車重，避震器負責讓彈簧盡快停止晃動。',
    links: ['torsion-beam'],
  },
  ...['fl', 'fr', 'rl', 'rr'].map((k) => {
    const front = k[0] === 'f', right = k[1] === 'r';
    const label = (front ? '前' : '後') + (right ? '右' : '左');
    return {
      id: `brake-${k}`, name: `${label}煞車`, system: 'chassis', shape: 'cyl',
      pos: [front ? 1.28 : -1.28, 0.34, right ? 0.62 : -0.62], size: [front ? 0.14 : 0.13, 0.03], rot: [HALF_PI, 0, 0],
      explode: [0, 0.25, right ? 0.45 : -0.45],
      desc: front
        ? '前輪碟煞：煞車卡鉗夾住碟盤產生摩擦力。煞車時車重往前移，所以前煞車的負擔較大，碟盤也比較大。'
        : '後輪煞車（依車型配備為碟煞或鼓煞，以車主手冊為準）。手煞車／電子駐車也作用在後輪。',
      links: [`wheel-${k}`],
      care: '煞車來令片約 3～5 萬公里檢查；煞車油每 2 年或 4 萬公里更換（會吸收水氣）。',
    };
  }),
  {
    id: 'steering-rack', name: '轉向機（齒輪齒條）', system: 'chassis', shape: 'box',
    pos: [1.12, 0.45, 0], size: [0.08, 0.08, 0.95], explode: [-0.2, -0.3, 0],
    desc: '方向盤轉動時，轉向柱帶動小齒輪，小齒輪再推動這根橫向的齒條左右移動，經過拉桿讓前輪轉向。',
    links: ['steering-column', 'wheel-fl', 'wheel-fr', 'front-subframe'],
    care: '方向盤空轉量變大，或轉向時有異音，要檢查拉桿和球頭。',
  },
  {
    id: 'steering-column', name: '轉向柱與電子輔助（EPS）', system: 'chassis', shape: 'cyl',
    pos: [0.82, 0.74, -0.38], size: [0.025, 0.8], rot: [0, 0, 0.8], explode: [-0.1, 0.3, -0.2],
    desc: '連接方向盤和轉向機。柱上裝有電動輔助馬達（EPS），會依車速調整輔助力：停車時轉起來輕，高速時變重比較穩。台灣是左駕，所以轉向柱在車身左側。',
    links: ['steering-wheel', 'steering-rack'],
  },
  {
    id: 'steering-wheel', name: '方向盤', system: 'chassis', shape: 'torus',
    pos: [0.52, 1.02, -0.38], size: [0.18, 0.022], rot: [0, HALF_PI, -0.76], rotOrder: 'ZYX', explode: [-0.5, 0.3, -0.2],
    desc: '駕駛輸入方向的地方，內含安全氣囊，也整合了定速、音響等控制按鍵。',
    links: ['steering-column'],
  },
  {
    id: 'front-subframe', name: '前副車架', system: 'chassis', shape: 'box',
    pos: [1.3, 0.28, 0], size: [0.5, 0.06, 1.0], explode: [0, -0.5, 0],
    desc: '鎖在車身底下的獨立框架，用來固定懸吊下臂、轉向機和引擎腳。它能隔掉一部分路面震動，也讓組裝和維修比較方便。',
    links: ['strut-fl', 'strut-fr', 'steering-rack', 'engine'],
  },

  // ── 車身結構 ──
  {
    id: 'floor', name: '底盤平台／車底板', system: 'body', shape: 'box',
    pos: [-0.1, 0.32, 0], size: [3.1, 0.04, 1.45], explode: [0, -0.7, 0],
    desc: '整台車的地基。亞洲版 Yaris Cross 採用大發主導開發的 DNGA 小型車平台（歐規版是 TNGA-B，以原廠資料為準）。單體式車身：車身就是骨架，沒有另外的大樑。',
    links: ['side-sill', 'firewall', 'fuel-tank', 'front-subframe'],
  },
  {
    id: 'side-sill', name: '側門檻', system: 'body', shape: 'box',
    pos: [0, 0.42, 0.82], size: [2.3, 0.12, 0.1], mirror: true, explode: [0, -0.3, 0.6],
    desc: '車門下方的縱向強化樑，連接 A、B、C 柱，車子被側撞時是主要的受力結構之一。',
    links: ['a-pillar', 'b-pillar', 'c-pillar', 'floor'],
    care: '用千斤頂頂車時要頂在門檻下方標示的頂車點。',
  },
  {
    id: 'a-pillar', name: 'A 柱', system: 'body', shape: 'box',
    pos: [0.55, 1.26, 0.74], size: [0.07, 0.85, 0.08], rot: [0, 0, 0.9], mirror: true, explode: [0.2, 0.5, 0.5],
    desc: '擋風玻璃兩側的柱子，翻車時要撐住車頂。為了強度它不能太細，所以轉彎時常會擋到視線，形成視線死角。',
    links: ['roof-rail', 'side-sill', 'firewall'],
  },
  {
    id: 'b-pillar', name: 'B 柱', system: 'body', shape: 'box',
    pos: [-0.15, 1.0, 0.8], size: [0.1, 1.0, 0.08], mirror: true, explode: [0, 0.4, 0.6],
    desc: '前後門之間的柱子，通常用高強度熱壓成形鋼，是側撞時保護乘員的關鍵，安全帶的上方固定點也在這裡。',
    links: ['roof-rail', 'side-sill'],
  },
  {
    id: 'c-pillar', name: 'C 柱', system: 'body', shape: 'box',
    pos: [-1.6, 1.22, 0.74], size: [0.09, 0.75, 0.08], rot: [0, 0, -0.65], mirror: true, explode: [-0.3, 0.4, 0.5],
    desc: '後座車窗後方的柱子，連接車頂和後車身，影響後方視野和車身扭轉剛性。',
    links: ['roof-rail', 'side-sill'],
  },
  {
    id: 'roof-rail', name: '車頂縱樑', system: 'body', shape: 'box',
    pos: [-0.6, 1.53, 0.7], size: [1.7, 0.06, 0.08], mirror: true, explode: [0, 0.6, 0.3],
    desc: '沿著車頂兩側的縱向樑，把 A、B、C 柱連成一個框，形成乘員艙的「安全籠」。',
    links: ['a-pillar', 'b-pillar', 'c-pillar'],
  },
  {
    id: 'firewall', name: '防火牆', system: 'body', shape: 'box',
    pos: [0.97, 0.75, 0], size: [0.04, 0.6, 1.4], explode: [-0.1, 0.4, 0],
    desc: '隔開引擎室和車室的鋼板，可以阻擋熱、噪音，萬一起火也能延緩火勢進入車內。煞車總泵、雨刷馬達都固定在它的引擎室側。',
    links: ['floor', 'a-pillar', 'engine'],
  },
  {
    id: 'bumper-beam-f', name: '前防撞樑', system: 'body', shape: 'box',
    pos: [2.05, 0.5, 0], size: [0.08, 0.1, 1.4], explode: [0.6, 0, 0],
    desc: '藏在前保險桿塑膠外殼後面的金屬樑。低速碰撞時先由它吸收能量，再把力量傳到左右縱樑，保護水箱和引擎。',
    links: ['radiator', 'floor'],
  },
  {
    id: 'bumper-beam-r', name: '後防撞樑', system: 'body', shape: 'box',
    pos: [-2.03, 0.5, 0], size: [0.08, 0.1, 1.4], explode: [-0.6, 0, 0],
    desc: '後保險桿內的金屬樑，被追撞時吸收能量。',
    links: ['floor'],
  },

  // ── 電系 ──
  {
    id: 'battery-12v', name: '12V 電瓶', system: 'electric', shape: 'box',
    pos: [1.52, 0.95, -0.52], size: [0.24, 0.2, 0.17], explode: [0.2, 0.9, -0.5],
    desc: '提供啟動馬達發動引擎的電，熄火時也供電給車上的電子設備。引擎發動後，改由發電機供電並幫電瓶充電。',
    links: ['starter', 'alternator', 'fuse-box'],
    care: '一般 2～3 年更換；啟動變慢、儀表燈變暗就是警訊。長時間停放要記得定期發動。',
  },
  {
    id: 'alternator', name: '發電機', system: 'electric', shape: 'cyl',
    pos: [1.6, 0.55, 0.45], size: [0.07, 0.12], rot: [HALF_PI, 0, 0], explode: [0.4, 0, 0.6],
    desc: '由引擎皮帶帶動發電，引擎運轉時全車的電都是它供應的，同時也幫電瓶充電。',
    links: ['engine', 'battery-12v'],
    care: '儀表的電瓶燈亮起，代表發電機沒在充電，應盡快檢修。',
  },
  {
    id: 'starter', name: '啟動馬達', system: 'electric', shape: 'cyl',
    pos: [1.35, 0.5, -0.18], size: [0.05, 0.16], rot: [HALF_PI, 0, 0], explode: [0.1, -0.3, -0.4],
    desc: '按下啟動鈕時，啟動馬達用電瓶的電帶動引擎飛輪，讓引擎開始運轉。發動後就自動脫開。',
    links: ['engine', 'battery-12v'],
  },
  {
    id: 'fuse-box', name: '保險絲盒', system: 'electric', shape: 'box',
    pos: [1.45, 0.98, 0.58], size: [0.2, 0.1, 0.15], explode: [0.2, 0.8, 0.4],
    desc: '各電路的保險絲和繼電器集中在這裡。電流過大時保險絲會燒斷，保護電線不起火。車內儀表板下方另有一個保險絲盒。',
    links: ['battery-12v', 'ecu', 'headlight', 'taillight'],
    care: '某個電器突然失靈，先查對應的保險絲（盒蓋背面有對照表）。',
  },
  {
    id: 'ecu', name: '引擎控制電腦（ECM）', system: 'electric', shape: 'box',
    pos: [1.22, 0.98, 0.25], size: [0.18, 0.04, 0.14], explode: [0, 0.9, 0.2],
    desc: '引擎的大腦，依各種感知器的訊號控制噴油量、點火時機和汽門正時。實際安裝位置依車型而定（以維修手冊為準）。',
    links: ['engine', 'fuse-box'],
    care: '引擎故障燈亮時，表示 ECM 記錄了故障碼，可到保養廠用診斷器讀取。',
  },
  {
    id: 'headlight', name: '頭燈', system: 'electric', shape: 'box',
    pos: [1.93, 0.8, 0.62], size: [0.15, 0.1, 0.28], mirror: true, explode: [0.5, 0.2, 0.3],
    desc: 'LED 頭燈組，含近光、遠光與日間行車燈（依車型配備）。',
    links: ['fuse-box'],
  },
  {
    id: 'taillight', name: '尾燈', system: 'electric', shape: 'box',
    pos: [-2.02, 0.95, 0.62], size: [0.08, 0.1, 0.26], mirror: true, explode: [-0.5, 0.2, 0.3],
    desc: '尾燈組含煞車燈、方向燈和倒車燈。',
    links: ['fuse-box'],
  },

  // ── 油路與排氣 ──
  {
    id: 'fuel-tank', name: '油箱', system: 'fuel', shape: 'box',
    pos: [-0.6, 0.38, 0], size: [0.55, 0.22, 0.9], explode: [0, -0.6, 0],
    desc: '位置在後座下方、兩軸之間，萬一發生碰撞時最不容易被撞到，也能讓重心低一點、比較集中。容量約 42 公升（以車主手冊為準），裡面有電動汽油泵。',
    links: ['fuel-line', 'fuel-filler', 'floor'],
    care: '加 95 無鉛汽油（以油箱蓋標示為準）；不要長期低油量行駛，以免汽油泵過熱。',
  },
  {
    id: 'fuel-filler', name: '加油口', system: 'fuel', shape: 'cyl',
    pos: [-1.3, 0.95, -0.84], size: [0.06, 0.04], rot: [HALF_PI, 0, 0], explode: [0, 0.3, -0.4],
    desc: '經由加油管連到油箱。儀表板上油表旁邊的小三角形，指的就是加油口在哪一側。',
    links: ['fuel-tank'],
  },
  {
    id: 'fuel-line', name: '供油管', system: 'fuel', shape: 'cyl',
    pos: [0.45, 0.29, 0.3], size: [0.012, 2.0], rot: [0, 0, HALF_PI], explode: [0, -0.45, 0.2],
    desc: '把油箱的汽油沿著車底送到引擎的噴油嘴。',
    links: ['fuel-tank', 'engine'],
  },
  {
    id: 'catalyst', name: '觸媒轉換器', system: 'fuel', shape: 'cyl',
    pos: [1.15, 0.45, 0.12], size: [0.07, 0.3], rot: [0, 0, HALF_PI], explode: [0, -0.5, 0],
    desc: '緊接在排氣歧管後面，用貴金屬觸媒把一氧化碳、碳氫化合物和氮氧化物轉換成比較無害的氣體，是通過排氣檢驗的關鍵。',
    links: ['engine', 'exhaust-pipe'],
  },
  {
    id: 'exhaust-pipe', name: '排氣管', system: 'fuel', shape: 'cyl',
    pos: [-0.25, 0.26, 0.55], size: [0.03, 2.5], rot: [0, 0, HALF_PI], explode: [0, -0.5, 0.3],
    desc: '沿著車底把廢氣往後送，中途繞開油箱。',
    links: ['catalyst', 'muffler'],
  },
  {
    id: 'muffler', name: '消音器', system: 'fuel', shape: 'cyl',
    pos: [-1.65, 0.35, 0.5], size: [0.12, 0.45], rot: [0, 0, HALF_PI], explode: [-0.4, -0.4, 0.2],
    desc: '利用內部的隔間和吸音材料降低排氣聲，最後從車尾排出廢氣。',
    links: ['exhaust-pipe'],
    care: '排氣聲突然變大，可能是排氣管或消音器鏽穿。',
  },

  // ── 冷卻系統 ──
  {
    id: 'radiator', name: '水箱（散熱器）', system: 'cooling', shape: 'box',
    pos: [1.91, 0.6, 0], size: [0.04, 0.4, 0.65], explode: [0.7, 0.1, 0],
    desc: '引擎的冷卻水流經這裡，靠迎面的風和風扇把熱散掉，再流回引擎。',
    links: ['engine', 'cooling-fan', 'coolant-hose', 'coolant-reservoir'],
    care: '水溫錶偏高或地上有粉紅色液體要立刻檢查。原廠使用長效冷卻液（Super Long Life Coolant），首次更換約 16 萬公里，之後約每 8 萬公里（以保養手冊為準）。',
  },
  {
    id: 'ac-condenser', name: '冷氣冷凝器', system: 'cooling', shape: 'box',
    pos: [1.97, 0.6, 0], size: [0.025, 0.36, 0.62], explode: [0.95, 0.1, 0],
    desc: '在水箱前面，負責散掉冷氣系統冷媒的熱。嚴格來說它屬於空調系統，但跟水箱共用風扇和迎面的風。',
    links: ['radiator', 'cooling-fan'],
  },
  {
    id: 'cooling-fan', name: '電子風扇', system: 'cooling', shape: 'cyl',
    pos: [1.85, 0.6, 0], size: [0.17, 0.06], rot: [0, 0, HALF_PI], explode: [0.45, 0.1, 0],
    desc: '車速低或塞車時迎面的風不夠，水溫一高，ECM 就會啟動風扇強制抽風散熱。',
    links: ['radiator', 'ecu'],
  },
  {
    id: 'coolant-hose', name: '冷卻水管', system: 'cooling', shape: 'cyl',
    pos: [1.8, 0.82, 0.22], size: [0.025, 0.3], rot: [0, 0, HALF_PI], explode: [0.4, 0.4, 0.2],
    desc: '連接引擎水套和水箱，讓冷卻水循環。引擎內的水泵負責推動水流，節溫器則依水溫決定要不要讓水流往水箱。',
    links: ['engine', 'radiator'],
    care: '水管老化會變硬或龜裂，保養時順便捏捏看。',
  },
  {
    id: 'coolant-reservoir', name: '副水箱', system: 'cooling', shape: 'box',
    pos: [1.78, 0.92, 0.52], size: [0.12, 0.14, 0.1], explode: [0.4, 0.7, 0.3],
    desc: '半透明的儲水桶，冷卻水受熱膨脹時流到這裡，冷卻後再流回去。從外面就能看到水位。',
    links: ['radiator'],
    care: '冷車時水位應在 FULL 和 LOW 之間；引擎熱的時候千萬不要打開水箱蓋。',
  },
];

// 動力流動路線：引擎 → CVT → 左右傳動軸 → 前輪
export const POWER_ROUTES = [
  ['engine', 'cvt', 'driveshaft-l', 'wheel-fl'],
  ['engine', 'cvt', 'driveshaft-r', 'wheel-fr'],
];
export const POWER_PATH = [...new Set(POWER_ROUTES.flat())];
