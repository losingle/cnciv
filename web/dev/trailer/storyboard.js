// 32-second (64 beats @ 120 BPM) 6-act cinema storyboard choreography for 《青绿九州 (cnciv)》.

export const DURATION_SEC = 32;
export const BPM = 120;

export const BEAT_DROPS = [
  4.0, 6.75, 8.0, 10.0, 12.0,
  16.0, 16.5, 17.0, 17.5, 18.0,
  20.0, 22.0, 22.5, 23.0, 23.5, 24.0, 28.5,
];

export const WHIP_CUTS = [8.0, 10.0, 16.0];

export const LENS_WIPES = [
  {
    t0: 12.0, t1: 13.0, sweepDur: 0.60, angleDeg: -14,
    fromLens: "terrain", toLens: "nightlights",
    badge: "06 / 18", name: "夜间灯光活力", unit: "DN",
    sub: "VIIRS 卫星夜光映照城市群炽热脉动",
  },
  {
    t0: 13.0, t1: 14.0, sweepDur: 0.60, angleDeg: -14,
    fromLens: "nightlights", toLens: "gdp_per_capita",
    badge: "05 / 18", name: "区县人均 GDP", unit: "万元/人",
    sub: "2,875 个区县守恒产值 · 零偏差核算",
  },
  {
    t0: 14.0, t1: 15.0, sweepDur: 0.60, angleDeg: -14,
    fromLens: "gdp_per_capita", toLens: "elevation",
    badge: "11 / 18", name: "海拔高程地形", unit: "m",
    sub: "ETOPO1 三大阶梯 · 从青藏雪岭到东海平原",
  },
  {
    t0: 15.0, t1: 16.0, sweepDur: 0.60, angleDeg: -14,
    fromLens: "elevation", toLens: "pop_density",
    badge: "01 / 18", name: "人口分布密度", unit: "人/km²",
    sub: "七普与 WorldPop 协同格网 · 直观映现胡焕庸线",
  },
];

export const RAPID_CUTS = [
  {
    t0: 16.0, t1: 16.5, watermark: "湾",
    title: "粤港澳大湾区", tag: "广深港万亿走廊 · 世界级湾区集群",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, hubs: true, districts: true, trade: false },
    camStart: { lon: 113.85, lat: 22.85, scale: 2.15 },
    camEnd: { lon: 114.18, lat: 22.62, scale: 2.38 },
  },
  {
    t0: 16.5, t1: 17.0, watermark: "蜀",
    title: "天府四川 · 流光详查", tag: "省域选中态 · 183 区县人均产值梯度",
    lens: "gdp_per_capita",
    selected: { kind: "province", id: "510000" },
    layers: { provinces: true, counties: true, hsr: true, wonders: false, hubs: false, trade: false },
    camStart: { lon: 103.50, lat: 30.80, scale: 0.68 },
    camEnd: { lon: 104.10, lat: 30.55, scale: 0.78 },
  },
  {
    t0: 17.0, t1: 17.5, watermark: "秦",
    title: "千年古都 · 长安", tag: "丝路东方起点 · 关中平原枢轴",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, trade: true, wonders: true, districts: true },
    camStart: { lon: 108.65, lat: 34.30, scale: 2.05 },
    camEnd: { lon: 108.95, lat: 34.12, scale: 2.30 },
  },
  {
    t0: 17.5, t1: 18.0, watermark: "楚",
    title: "九省通衢 · 武汉", tag: "长江与高铁十字枢纽 · 中部崛起支点",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, trade: true, wonders: true, hubs: true },
    camStart: { lon: 114.15, lat: 30.75, scale: 2.10 },
    camEnd: { lon: 114.42, lat: 30.58, scale: 2.35 },
  },
];

export const TRIPTYCH_COLS = [
  {
    enterAt: 18.0, title: "京津冀都市圈", metric: "北京 ¥4.98万亿 · 科创枢轴",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true },
    camStart: { lon: 116.40, lat: 40.15, scale: 2.20 },
    camEnd: { lon: 116.45, lat: 40.05, scale: 2.55 },
  },
  {
    enterAt: 18.25, title: "长三角夜光引擎", metric: "上海 ¥5.39万亿 · 万亿群雄",
    lens: "nightlights",
    layers: { provinces: true, counties: true, hsr: true, wonders: false },
    camStart: { lon: 120.75, lat: 31.28, scale: 1.32 },
    camEnd: { lon: 121.40, lat: 31.08, scale: 1.56 },
  },
  {
    enterAt: 18.5, title: "粤港澳大湾区", metric: "深圳 ¥3.68万亿 · 产值高地",
    lens: "gdp_density",
    layers: { provinces: true, counties: true, hsr: true, wonders: false },
    camStart: { lon: 113.60, lat: 22.85, scale: 1.60 },
    camEnd: { lon: 114.10, lat: 22.58, scale: 1.88 },
  },
];

export const UI_SHOWCASE = [
  {
    t0: 20.0, t1: 21.0,
    shotKey: "panels",
    title: "御制漆器美学 · 四栏零重叠协同",
    sub: "全景舆图、十八专题刷选、方志详查司与南海十段线同屏优雅共存",
  },
  {
    t0: 21.0, t1: 22.0,
    shotKeys: ["advisors", "cityview"],
    title: "内阁九部政要 · 城邑志 · 区县探索器",
    sub: "散点刷选联动 · 三维城廓功能区 · 55 列微观统计一触即达",
  },
];

export const STAT_SLAMS = [
  { t0: 22.0, t1: 22.5, num: "2,875", label: "个区县级全境守恒格网", note: "34 省级行政区 · 370 地级市 · 55 列统计字段" },
  { t0: 22.5, t1: 23.0, num: "¥134.91万亿", label: "2024 官方核定国民经济总产", note: "省际守恒误差 0.00 亿元 · 分产业误差 0.13 亿元" },
  { t0: 23.0, t1: 23.5, num: "18", label: "类专题滤镜与双向直方图刷选", note: "夜光 · 人均GDP · 研发强度 · 清能装机 · 气候物候" },
  { t0: 23.5, t1: 24.0, num: "0 依赖", label: "100% 从零自研 · 全公开数据可复现", note: "纯原生 Canvas 2D + Web Audio + 开源离线构建管线" },
];

export const CHAPTERS = [
  {
    id: "intro_cold",
    t0: 0, t1: 4,
    title: "青绿九州",
    sub: "十六部公开典籍 · 两千八百七十五郡县",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: false, wonders: true, trade: false },
    camStart: { lon: 104.5, lat: 36.2, scale: 0.18 },
    camEnd: { lon: 105.0, lat: 35.5, scale: 0.23 },
  },
  {
    id: "pano",
    t0: 4, t1: 6,
    title: "青绿九州 · 中国文明交互舆图",
    sub: "34 省区 · 370 地市 · 2,875 区县 · ¥134.91万亿 GDP",
    badge: "ACT I · 九州总览",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, wonders: true, trade: false },
    camStart: { lon: 105.0, lat: 35.5, scale: 0.22 },
    camEnd: { lon: 106.2, lat: 34.8, scale: 0.26 },
  },
  {
    id: "beijing",
    t0: 6, t1: 8,
    speedRamp: true,
    title: "皇城中枢 · 紫禁与八纵八横",
    sub: "北京中轴古建 · 长城关隘 · 放射高速铁路大动脉",
    badge: "京津冀 · N 39°54' E 116°24'",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 112.0, lat: 37.5, scale: 0.34 },
    camEnd: { lon: 116.42, lat: 40.19, scale: 2.65 },
  },
  {
    id: "shanghai",
    t0: 8, t1: 10,
    title: "长三角都会 · 东方明珠与万里良港",
    sub: "浦东虹桥双枢纽 · 洋山深水港 · 江南水网田畴",
    badge: "长三角 · N 31°04' E 121°26'",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, hubs: true, districts: true },
    camStart: { lon: 120.35, lat: 31.35, scale: 2.35 },
    camEnd: { lon: 121.46, lat: 31.08, scale: 2.85 },
  },
  {
    id: "tibet",
    t0: 10, t1: 12,
    title: "三大阶梯 · 青绿峰峦与世界屋脊",
    sub: "4,650m 雪峰群像 · 三江并流 · 拉萨布达拉宫",
    badge: "青藏高原 · N 29°57' E 91°06'",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: false, wonders: true, trade: false },
    camStart: { lon: 99.6, lat: 30.1, scale: 0.85 },
    camEnd: { lon: 91.10, lat: 29.95, scale: 1.95 },
  },
  {
    id: "lens_glide",
    t0: 12, t1: 16,
    title: "山川舆图 · 十八般滤镜",
    sub: "实时切换卫星夜光、区县人均 GDP、高程阶梯与人口密度",
    lens: "nightlights",
    layers: { provinces: true, counties: true, hsr: true, wonders: false, trade: false },
    camStart: { lon: 110.2, lat: 32.4, scale: 0.34 },
    camEnd: { lon: 114.6, lat: 30.4, scale: 0.44 },
  },
  {
    id: "rapid",
    t0: 16, t1: 18,
    title: "华夏重镇",
    sub: "大湾区 · 成渝天府 · 长安 · 武汉",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true },
    camStart: { lon: 114.1, lat: 22.6, scale: 2.2 },
    camEnd: { lon: 114.4, lat: 30.6, scale: 2.35 },
  },
  {
    id: "triptych",
    t0: 18, t1: 20,
    title: "三大极核 · 三城并峙",
    sub: "京津冀 · 长三角 · 粤港澳大湾区",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true },
    camStart: { lon: 116.4, lat: 40.1, scale: 2.3 },
    camEnd: { lon: 114.1, lat: 22.6, scale: 1.9 },
  },
  {
    id: "uishow",
    t0: 20, t1: 22,
    title: "宫廷御制交互界面",
    sub: "四栏零重叠 · 内阁九部 · 城邑志",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, wonders: true, trade: true },
    camStart: { lon: 108.0, lat: 32.0, scale: 0.30 },
    camEnd: { lon: 106.5, lat: 33.2, scale: 0.36 },
  },
  {
    id: "stats",
    t0: 22, t1: 24,
    title: "守恒推演",
    sub: "2,875 区县 × 55 维度全公开可复现",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, trade: true, wonders: true },
    camStart: { lon: 112.0, lat: 32.0, scale: 0.36 },
    camEnd: { lon: 107.5, lat: 34.0, scale: 0.28 },
  },
  {
    id: "climax",
    t0: 24, t1: 28,
    title: "青绿九州 · 大国经纬交响",
    sub: "八纵八横高铁 · 四十条商贸枢纽走廊 · 六十一处世界遗产",
    badge: "PANORAMA · 九州宏图",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, trade: true, wonders: true },
    camStart: { lon: 107.5, lat: 34.0, scale: 0.28 },
    camEnd: { lon: 104.8, lat: 35.5, scale: 0.22 },
  },
  {
    id: "finale",
    t0: 28, t1: 32,
    title: "青绿九州",
    sub: "34 省区 · 370 地市 · 2,875 区县 · 零依赖全公开可复现",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, trade: true, wonders: true },
    camStart: { lon: 104.8, lat: 35.5, scale: 0.22 },
    camEnd: { lon: 104.2, lat: 35.8, scale: 0.20 },
  },
];
