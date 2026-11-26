// Terrain tables & elevation fallback colors (青绿山水设色体系).
import { parseHex } from "./color.js";

export const COVER = {
  NONE: 0, DECIDUOUS: 1, EVERGREEN: 2, MIXED: 3, SCRUB: 4, GRASS: 5,
  PASTURE: 6, CROP: 7, WETLAND: 8, URBAN: 9, BARREN: 10, ICE: 11,
};

export const DEFAULT_TABLES = {
  water: [
    { id: 0, name: "陆地" },
    { id: 1, name: "深海", color: "#15384a", rule: "水深超过 200 米的远海海域" },
    { id: 2, name: "浅海", color: "#276273", rule: "邻接陆地或水深浅于 200 米的近岸大陆架" },
    { id: 3, name: "湖泊", color: "#36818d", rule: "内陆大型湖泊（青海湖、鄱阳湖、洞庭湖、太湖等）" },
  ],
  relief: [
    { id: 0, name: "平原", rule: "格内地形起伏平坦（标准差 < 85 m）" },
    { id: 1, name: "丘陵", rule: "格内高程标准差 ≥ 85 m" },
    { id: 2, name: "山地", rule: "格内高程标准差 ≥ 260 m 或均高 ≥ 2,300 m" },
    { id: 3, name: "雪峰", rule: "高海拔雪山冰峰（最高采样 ≥ 4,500 m 或均高 ≥ 3,800 m）" },
  ],
  cover: [
    { id: 0, key: "none", name: "未知" },
    { id: 1, key: "forest_deciduous", name: "落叶阔叶林", color: "#4e8355" },
    { id: 2, key: "forest_evergreen", name: "常绿林", color: "#295d4c" },
    { id: 3, key: "forest_mixed", name: "针阔混交林", color: "#3a7352" },
    { id: 4, key: "scrub", name: "灌丛荒漠", color: "#b6a16e" },
    { id: 5, key: "grassland", name: "草原", color: "#8ba65a" },
    { id: 6, key: "pasture", name: "疏林草地", color: "#6f9256" },
    { id: 7, key: "cropland", name: "耕地沃野", color: "#bcb056" },
    { id: 8, key: "wetland", name: "湿地水乡", color: "#438474" },
    { id: 9, key: "urban", name: "城镇聚落", color: "#7f7b72" },
    { id: 10, key: "barren", name: "戈壁裸岩", color: "#bfa980" },
    { id: 11, key: "ice", name: "冰川积雪", color: "#e6edf0" },
  ],
};

export function resolveTables(tables) {
  const out = {};
  for (const key of ["water", "relief", "cover"]) {
    const byId = new Map(DEFAULT_TABLES[key].map((t) => [t.id, { ...t }]));
    for (const t of tables?.[key] || []) byId.set(t.id, { ...(byId.get(t.id) || {}), ...t });
    out[key] = [...byId.values()].sort((a, b) => a.id - b.id);
  }
  return out;
}

const ELEV_STOPS = [
  [-100, "#4e8454"], [250, "#68965c"], [800, "#8fa260"], [1600, "#a8986b"],
  [2800, "#948470"], [4000, "#7d7a76"], [4800, "#d9e0e3"],
].map(([e, c]) => [e, parseHex(c)]);

export function elevColor(elev) {
  if (elev <= ELEV_STOPS[0][0]) return ELEV_STOPS[0][1];
  for (let k = 1; k < ELEV_STOPS.length; k++) {
    const [e1, c1] = ELEV_STOPS[k];
    if (elev <= e1) {
      const [e0, c0] = ELEV_STOPS[k - 1];
      const t = (elev - e0) / (e1 - e0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return ELEV_STOPS[ELEV_STOPS.length - 1][1];
}

export const OCEAN_DEEP = parseHex("#0c2432");
export const OCEAN_DEEP_CSS = "#0c2432";
