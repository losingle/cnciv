// Overlay layer registry (boundaries, HSR, trade, resources, hubs, wonders, districts).

export const DEFAULT_LAYERS = [
  { id: "provinces", label: "省界", on: true, tip: "显示 34 个省级行政区疆界" },
  { id: "counties", label: "县界", on: true, tip: "放大至地方尺度时显示 2,875 个区县网格分界" },
  { id: "hsr", label: "高铁网", on: true, tip: "国家中长期铁路网八纵八横高铁大通道" },
  { id: "trade", label: "商路网", on: false, tip: "40 条主要城市间铁路、海运、航空及特高压走廊" },
  { id: "resources", label: "能源矿", on: false, tip: "WRI 电力装机与 18 处战略矿产/油气基地" },
  { id: "hubs", label: "港空港", on: false, tip: "交通运输部 Top 49 港口与民航重点机场" },
  { id: "wonders", label: "奇观重器", on: true, tip: "61 处世界遗产、5 座国家公园、15 处名胜地标及 20 项大国重器" },
  { id: "districts", label: "功能区", on: false, tip: "重点城市周边的政务、工造、港航与科创六边形功能区" },
];

export class LayerRegistry {
  constructor(initial = DEFAULT_LAYERS) {
    this.layers = initial.map((l) => ({ ...l }));
    this.customDrawers = [];
  }

  isOn(id) {
    const f = this.layers.find((l) => l.id === id);
    return f ? f.on : false;
  }

  set(id, val) {
    const f = this.layers.find((l) => l.id === id);
    if (f) f.on = !!val;
  }

  toggle(id) {
    const f = this.layers.find((l) => l.id === id);
    if (f) f.on = !f.on;
    return f?.on ?? false;
  }

  register(layerDef) {
    if (!this.layers.some((l) => l.id === layerDef.id)) {
      this.layers.push({ on: false, ...layerDef });
    }
    if (typeof layerDef.draw === "function") {
      this.customDrawers.push(layerDef);
    }
  }
}
