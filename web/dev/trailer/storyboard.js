// Continuous C1 Parabolic Geographic Flight & Breathing-Rhythm Storyboard (32s · 64 beats @ 120 BPM).

export const DURATION_SEC = 32;
export const BPM = 120;

export const MAJOR_DROPS = [5.0, 16.4, 26.2, 29.4];
export const LANDING_BEATS = [7.5, 10.0, 12.4, 14.8, 20.4];

// Unbroken continuous camera flight chain from 2.0s to 16.4s (every start === previous end).
export const FLIGHT_SEGMENTS = [
  {
    id: "descent",
    t0: 2.0, t1: 5.0, mode: "dive",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, wonders: true, trade: false },
    camStart: { lon: 105.0, lat: 35.5, scale: 0.16 },
    camEnd: { lon: 105.0, lat: 35.5, scale: 0.225 },
  },
  {
    id: "pano_hold",
    t0: 5.0, t1: 6.2, mode: "hold",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: true, wonders: true, trade: false },
    camStart: { lon: 105.0, lat: 35.5, scale: 0.225 },
    camEnd: { lon: 106.4, lat: 35.2, scale: 0.27 },
    badge: "ACT I · 九州总览",
    title: "青绿九州 · 中国文明交互舆图",
    sub: "34 省区 · 370 地市 · 2,875 区县 · ¥134.91万亿 GDP",
    hero: true,
  },
  {
    id: "swoop_bj",
    t0: 6.2, t1: 7.5, mode: "swoop", arcScale: 0.27,
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 106.4, lat: 35.2, scale: 0.27 },
    camEnd: { lon: 116.42, lat: 40.19, scale: 2.55 },
  },
  {
    id: "hold_bj",
    t0: 7.5, t1: 8.5, mode: "hold",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 116.42, lat: 40.19, scale: 2.55 },
    camEnd: { lon: 116.52, lat: 40.06, scale: 2.75 },
    badge: "京津冀 · N 39°54' E 116°24'",
    title: "皇城中枢 · 紫禁与八纵八横",
    sub: "北京中轴古建 · 长城关隘 · 放射高速铁路大动脉",
  },
  {
    id: "swoop_sh",
    t0: 8.5, t1: 10.0, mode: "swoop", arcScale: 0.68,
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 116.52, lat: 40.06, scale: 2.75 },
    camEnd: { lon: 121.38, lat: 31.12, scale: 2.55 },
  },
  {
    id: "hold_sh",
    t0: 10.0, t1: 11.0, mode: "hold",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 121.38, lat: 31.12, scale: 2.55 },
    camEnd: { lon: 121.48, lat: 31.04, scale: 2.78 },
    badge: "长三角 · N 31°04' E 121°26'",
    title: "长三角都会 · 东方明珠与万里良港",
    sub: "浦东虹桥双枢纽 · 洋山深水港 · 江南水网田畴",
  },
  {
    id: "swoop_gba",
    t0: 11.0, t1: 12.4, mode: "swoop", arcScale: 0.56,
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 121.48, lat: 31.04, scale: 2.78 },
    camEnd: { lon: 113.95, lat: 22.68, scale: 2.25 },
  },
  {
    id: "hold_gba",
    t0: 12.4, t1: 13.4, mode: "hold",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true, hubs: true },
    camStart: { lon: 113.95, lat: 22.68, scale: 2.25 },
    camEnd: { lon: 114.15, lat: 22.58, scale: 2.45 },
    badge: "大湾区 · N 22°38' E 114°08'",
    title: "粤港澳大湾区 · 双区驱动与万亿走廊",
    sub: "广深港科技集群 · 港珠澳跨海大桥 · 密织城际枢纽网",
  },
  {
    id: "swoop_tibet",
    t0: 13.4, t1: 14.8, mode: "swoop", arcScale: 0.44,
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: false, wonders: true, trade: false },
    camStart: { lon: 114.15, lat: 22.58, scale: 2.45 },
    camEnd: { lon: 95.8, lat: 30.1, scale: 1.38 },
  },
  {
    id: "hold_tibet",
    t0: 14.8, t1: 15.6, mode: "hold",
    lens: "terrain",
    layers: { provinces: true, counties: false, hsr: false, wonders: true, trade: false },
    camStart: { lon: 95.8, lat: 30.1, scale: 1.38 },
    camEnd: { lon: 91.8, lat: 29.95, scale: 1.60 },
    badge: "青藏高原 · N 29°57' E 91°06'",
    title: "三大阶梯 · 青绿峰峦与世界屋脊",
    sub: "4,650m 雪峰群像 · 三江并流 · 拉萨布达拉宫",
  },
  {
    id: "pull_heartland",
    t0: 15.6, t1: 16.4, mode: "swoop", arcScale: 0.34,
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: false, trade: false },
    camStart: { lon: 91.8, lat: 29.95, scale: 1.60 },
    camEnd: { lon: 110.6, lat: 32.2, scale: 0.35 },
  },
];

// Continuous glide 16.4 -> 20.4s across Central-Eastern China while blades wipe seamlessly across 4 lenses.
export const LENS_GLIDE = {
  t0: 16.4, t1: 20.4,
  layers: { provinces: true, counties: true, hsr: true, wonders: false, trade: false },
  camStart: { lon: 110.6, lat: 32.2, scale: 0.35 },
  camEnd: { lon: 113.6, lat: 30.8, scale: 0.41 },
};

export const LENS_WIPES = [
  {
    t0: 16.4, t1: 17.4, sweepDur: 0.62, angleDeg: -14,
    fromLens: "terrain", toLens: "nightlights",
    badge: "08 / 26", name: "夜间灯光活力",
    sub: "VIIRS 卫星夜光映照城市群炽热脉动",
  },
  {
    t0: 17.4, t1: 18.4, sweepDur: 0.62, angleDeg: -14,
    fromLens: "nightlights", toLens: "pop_density",
    badge: "01 / 26", name: "人口分布密度",
    sub: "七普与 WorldPop 协同格网 · 直观映现胡焕庸线",
  },
  {
    t0: 18.4, t1: 19.4, sweepDur: 0.62, angleDeg: -14,
    fromLens: "pop_density", toLens: "civ_index",
    badge: "26 / 26", name: "九州综合发展指数",
    sub: "财赋·科教·交通·夜光·世遗多维文明评分",
  },
  {
    t0: 19.4, t1: 20.4, sweepDur: 0.62, angleDeg: -14,
    fromLens: "civ_index", toLens: "gdp_per_capita",
    badge: "07 / 26", name: "区县人均 GDP",
    sub: "2,875 个区县守恒产值 · 省际零偏差核算",
  },
];

// Continues directly from LENS_GLIDE camEnd (113.6, 30.8, 0.41) & gdp_per_capita with zero jump!
export const SICHUAN_SWOOP = {
  t0: 20.4, t1: 21.8, mode: "swoop", arcScale: 0.38,
  lens: "gdp_per_capita",
  selected: { kind: "province", id: "510000" },
  layers: { provinces: true, counties: true, hsr: true, wonders: false, trade: false },
  camStart: { lon: 113.6, lat: 30.8, scale: 0.41 },
  camEnd: { lon: 103.85, lat: 30.65, scale: 0.76 },
  badge: "SC · 510000 流光选中态",
  title: "天府四川 · 183 区县流光详查",
  sub: "外围沉暮聚光与鎏金立体浮雕界 · ¥6.47万亿国民经济版图",
};

export const TRIPTYCH_COLS = [
  {
    enterAt: 21.8, title: "京津冀都市圈", metric: "北京 ¥4.98万亿 · 科创枢轴",
    lens: "terrain",
    layers: { provinces: true, counties: true, hsr: true, wonders: true, districts: true },
    camStart: { lon: 116.40, lat: 40.15, scale: 2.20 },
    camEnd: { lon: 116.45, lat: 40.05, scale: 2.58 },
  },
  {
    enterAt: 22.1, title: "长三角夜光引擎", metric: "上海 ¥5.39万亿 · 万亿群雄",
    lens: "nightlights",
    layers: { provinces: true, counties: true, hsr: true, wonders: false },
    camStart: { lon: 120.75, lat: 31.28, scale: 1.32 },
    camEnd: { lon: 121.40, lat: 31.08, scale: 1.56 },
  },
  {
    enterAt: 22.4, title: "粤港澳大湾区", metric: "深圳 ¥3.68万亿 · 产值高地",
    lens: "gdp_density",
    layers: { provinces: true, counties: true, hsr: true, wonders: false },
    camStart: { lon: 113.60, lat: 22.85, scale: 1.60 },
    camEnd: { lon: 114.10, lat: 22.58, scale: 1.88 },
  },
];

export const UI_SHOWCASE = [
  {
    t0: 24.0, t1: 25.1,
    shotKey: "panels",
    badge: "UI · 宋画鎏金漆器",
    title: "四栏零重叠 · 二十六般滤镜实时刷选",
    sub: "省域鎏金浮雕聚光、底栏浮窗直方图、方志详查司与南海十段线同屏优雅共存",
  },
  {
    t0: 25.1, t1: 26.2,
    shotKeys: ["advisors", "cityview"],
    badge: "ANALYTICS · 对比雷达 · 内阁政要 · 城廓志",
    title: "双域文明对比镜 · 内阁九部 · 城邑天际线",
    sub: "双城六维雷达对决 · 370 城功能区与工种分解 · 2,875 区县散点双向框选",
  },
];

export const METRIC_RIBBON = [
  { enterAt: 26.20, num: "2,875", label: "区县全境守恒格网", note: "34 省区 · 370 地市 · 64 字段" },
  { enterAt: 26.45, num: "¥134.91万亿", label: "2024 核定全国总产", note: "省际守恒偏差 0.00 亿元" },
  { enterAt: 26.70, num: "26 套", label: "专题滤镜双向刷选", note: "综合文明 / 科教 / 交通 / 夜光" },
  { enterAt: 26.95, num: "0 依赖", label: "从零原创 · 开源可复现", note: "原生 Canvas 2D + 标准库管线" },
];

export const CLIMAX_PANORAMA = {
  t0: 26.2, t1: 29.0,
  lens: "terrain",
  layers: { provinces: true, counties: false, hsr: true, trade: true, wonders: true },
  camStart: { lon: 106.8, lat: 34.4, scale: 0.27 },
  camEnd: { lon: 104.8, lat: 35.5, scale: 0.22 },
  badge: "CLIMAX · 九州经纬交响",
};

export const CHAPTERS = [
  { id: "cold", t0: 0.0, t1: 5.0, title: "青绿九州" },
  ...FLIGHT_SEGMENTS,
  { id: "lens_glide", t0: 16.4, t1: 20.4, title: "山川舆图 · 二十六般滤镜" },
  SICHUAN_SWOOP,
  { id: "triptych", t0: 21.8, t1: 24.0, title: "三大极核 · 三城并峙" },
  { id: "uishow", t0: 24.0, t1: 26.2, title: "宫廷御制交互界面" },
  { id: "climax", ...CLIMAX_PANORAMA, title: "青绿九州 · 九州经纬交响" },
  { id: "finale", t0: 29.0, t1: 32.0, title: "青绿九州 · 御印落款" },
];
