// Search index covering 34 provinces, 360+ cities, 2,844+ counties, wonders & mega-projects.

export function buildSearchIndex(data) {
  const entries = [];
  for (const p of data.provinces) {
    entries.push({
      kind: "province",
      kindLabel: "省/直辖市",
      id: p.adcode,
      name: p.short,
      full: p.name,
      sub: `${p.en} · ${p.county_count} 区县`,
      cell: p.center_cell,
      searchText: `${p.short} ${p.name} ${p.en} ${p.abbr}`.toLowerCase(),
    });
  }
  for (const c of data.cities) {
    entries.push({
      kind: "city",
      kindLabel: c.tier === 1 ? "一线/中心市" : "城市",
      id: c.adcode,
      name: c.short,
      full: c.name,
      sub: `${c.province} · ${c.badge}`,
      cell: c.cell,
      searchText: `${c.short} ${c.name} ${c.en} ${c.province}`.toLowerCase(),
    });
  }
  for (const co of data.counties) {
    entries.push({
      kind: "county",
      kindLabel: co.kind || "区县",
      id: co.adcode,
      name: co.name,
      full: co.name,
      sub: `${co.prov_name} · ${co.city_name}`,
      cell: co.cell,
      searchText: `${co.name} ${co.city_name} ${co.prov_name}`.toLowerCase(),
    });
  }
  for (const w of data.wonders.landmarks) {
    entries.push({
      kind: "wonder",
      kindLabel: w.kind === "national_park" ? "国家公园" : "奇观地标",
      id: w.id,
      name: w.short || w.name,
      full: w.name,
      sub: `${w.province} · ${w.note}`,
      cell: w.cell,
      item: w,
      searchText: `${w.name} ${w.short} ${w.province}`.toLowerCase(),
    });
  }
  for (const mp of data.projects.projects) {
    entries.push({
      kind: "project",
      kindLabel: mp.category_label,
      id: mp.id,
      name: mp.name,
      full: mp.name,
      sub: `${mp.province} · ${mp.detail}`,
      cell: mp.cell,
      item: mp,
      searchText: `${mp.name} ${mp.province} ${mp.category_label}`.toLowerCase(),
    });
  }

  return function query(q, limit = 18) {
    const s = (q || "").trim().toLowerCase();
    if (!s) return [];
    const exact = [];
    const prefix = [];
    const partial = [];
    const tierOrder = { province: 0, wonder: 1, project: 2, city: 3, county: 4 };
    for (const e of entries) {
      if (!e.searchText.includes(s)) continue;
      if (e.name.toLowerCase() === s || e.full.toLowerCase() === s) exact.push(e);
      else if (e.name.toLowerCase().startsWith(s)) prefix.push(e);
      else partial.push(e);
    }
    const cmp = (a, b) => (tierOrder[a.kind] - tierOrder[b.kind]) || a.name.length - b.name.length;
    exact.sort(cmp);
    prefix.sort(cmp);
    partial.sort(cmp);
    return [...exact, ...prefix, ...partial].slice(0, limit);
  };
}
