// Async data loader, county columnar unpacker & spatial/search indices.

export async function fetchAllData(onProgress = () => {}) {
  const dataBase = new URL("../data/", import.meta.url).href;
  const files = [
    ["world", `${dataBase}world.json`],
    ["nation", `${dataBase}nation.json`],
    ["provinces", `${dataBase}provinces.json`],
    ["cities", `${dataBase}cities.json`],
    ["counties", `${dataBase}counties.json`],
    ["lenses", `${dataBase}lenses.json`],
    ["resources", `${dataBase}resources.json`],
    ["infrastructure", `${dataBase}infrastructure.json`],
    ["wonders", `${dataBase}wonders.json`],
    ["projects", `${dataBase}projects.json`],
    ["trade", `${dataBase}trade.json`],
    ["districts", `${dataBase}districts.json`],
    ["citizens", `${dataBase}citizens.json`],
    ["sources", `${dataBase}sources.json`],
  ];

  const raw = {};
  let loaded = 0;
  await Promise.all(
    files.map(async ([key, url]) => {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${url}`);
      raw[key] = await resp.json();
      loaded++;
      onProgress(loaded / files.length, `已加载 ${loaded}/${files.length}：${key}`);
    })
  );

  // Unpack columnar counties into fast flat row objects once at boot (~2,844 rows)
  const co = raw.counties;
  const cols = co.columns;
  const fields = co.fields;
  const countyRows = new Array(co.count);
  for (let i = 0; i < co.count; i++) {
    const r = {};
    for (let k = 0; k < fields.length; k++) {
      const f = fields[k];
      r[f] = cols[f][i];
    }
    countyRows[i] = r;
  }

  // Indices for O(1) lookup
  const provByAd = new Map(raw.provinces.provinces.map((p) => [p.adcode, p]));
  const cityByAd = new Map(raw.cities.cities.map((c) => [c.adcode, c]));
  const countyByAd = new Map(countyRows.map((c) => [c.adcode, c]));
  const lensById = new Map(raw.lenses.lenses.map((l) => [l.id, l]));

  // Map resources/wonders/projects/airports/ports by hex cell for hover & inspection
  const wondersAtCell = new Map();
  const pushCell = (map, cell, item) => {
    if (cell < 0) return;
    let arr = map.get(cell);
    if (!arr) { arr = []; map.set(cell, arr); }
    arr.push(item);
  };
  for (const lm of raw.wonders.landmarks) pushCell(wondersAtCell, lm.cell, lm);
  for (const u of raw.wonders.unesco) pushCell(wondersAtCell, u.cell, u);
  const projectsAtCell = new Map();
  for (const p of raw.projects.projects) pushCell(projectsAtCell, p.cell, p);
  const resourcesAtCell = new Map();
  for (const r of raw.resources.items) pushCell(resourcesAtCell, r.cell, r);
  const citiesAtCell = new Map();
  for (const c of raw.cities.cities) pushCell(citiesAtCell, c.cell, c);
  const airportsAtCell = new Map();
  for (const a of raw.infrastructure.airports) pushCell(airportsAtCell, a.cell, a);
  const portsAtCell = new Map();
  for (const p of raw.infrastructure.ports) pushCell(portsAtCell, p.cell, p);
  const districtsAtCell = new Map();
  for (const d of raw.districts.districts) pushCell(districtsAtCell, d.cell, d);

  // Cities grouped by province, counties grouped by city & province
  const citiesByProv = new Map();
  for (const c of raw.cities.cities) {
    let arr = citiesByProv.get(c.prov_adcode);
    if (!arr) { arr = []; citiesByProv.set(c.prov_adcode, arr); }
    arr.push(c);
  }
  const countiesByCity = new Map();
  const countiesByProv = new Map();
  for (const r of countyRows) {
    let ac = countiesByCity.get(r.city_adcode);
    if (!ac) { ac = []; countiesByCity.set(r.city_adcode, ac); }
    ac.push(r);
    let ap = countiesByProv.get(r.prov_adcode);
    if (!ap) { ap = []; countiesByProv.set(r.prov_adcode, ap); }
    ap.push(r);
  }

  return {
    world: raw.world,
    nation: raw.nation,
    provinces: raw.provinces.provinces,
    cities: raw.cities.cities,
    counties: countyRows,
    countiesMeta: co,
    lenses: raw.lenses.lenses,
    lensGroups: raw.lenses.groups,
    resources: raw.resources,
    infrastructure: raw.infrastructure,
    wonders: raw.wonders,
    projects: raw.projects,
    trade: raw.trade,
    districts: raw.districts,
    citizens: raw.citizens,
    sources: raw.sources,
    provByAd,
    cityByAd,
    countyByAd,
    lensById,
    citiesByProv,
    countiesByCity,
    countiesByProv,
    atCell: {
      wonders: wondersAtCell,
      projects: projectsAtCell,
      resources: resourcesAtCell,
      cities: citiesAtCell,
      airports: airportsAtCell,
      ports: portsAtCell,
      districts: districtsAtCell,
    },
  };
}
