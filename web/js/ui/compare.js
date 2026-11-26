// Dual-Entity Comparator modal & shared entity ranking / derived profile helpers.
import { compact, esc, fin, int, money, pct, signedPct } from "../format.js";
import { uiIcon } from "./icon.js";

function rankMap(items, keyFn) {
  const sorted = [...items].sort((a, b) => (keyFn(b) ?? -1e18) - (keyFn(a) ?? -1e18));
  const map = new Map();
  sorted.forEach((item, i) => map.set(item.adcode, i + 1));
  return map;
}

export function computeEntityRanks(data) {
  if (data._entityRanks) return data._entityRanks;
  const provByGdp = rankMap(data.provinces, (p) => p.gdp_100m);
  const provByPc = rankMap(data.provinces, (p) => p.gdp_per_capita);
  const cityByGdp = rankMap(data.cities, (c) => c.gdp_100m);
  const cityByPc = rankMap(data.cities, (c) => c.gdp_per_capita);
  data._entityRanks = {
    provByGdp,
    provByPc,
    provTotal: data.provinces.length,
    cityByGdp,
    cityByPc,
    cityTotal: data.cities.length,
    countyTotal: data.counties.length,
  };
  return data._entityRanks;
}

export function rankBadgeHtml(rank, total, label = "全国") {
  if (!fin(rank) || !fin(total)) return "";
  return `<span class="rank-badge">${esc(label)} #${rank}/${total}</span>`;
}

function wAvgCounties(rows, key) {
  let num = 0;
  let den = 0;
  for (const r of rows) {
    const v = r[key];
    if (fin(v)) {
      const w = Math.max(1, r.pop || 1);
      num += v * w;
      den += w;
    }
  }
  return den > 0 ? num / den : null;
}

export function getEntityProfile(kind, id, data) {
  const ranks = computeEntityRanks(data);

  if (kind === "province") {
    const p = data.provByAd.get(id);
    if (!p) return null;
    const cos = data.countiesByProv.get(p.adcode) || [];
    const gdp = p.gdp_100m || 0;
    return {
      kind,
      id: p.adcode,
      adcode: p.adcode,
      shortName: p.short,
      fullName: p.name,
      subTitle: `${p.abbr} · 省会 ${p.capital}`,
      lon: p.center_lon,
      lat: p.center_lat,
      cell: p.center_cell,
      est: false,
      gdp_100m: gdp,
      pop: (p.pop_10k || 0) * 1e4,
      gdp_per_capita: p.gdp_per_capita,
      p1_100m: p.p1_100m,
      p2_100m: p.p2_100m,
      p3_100m: p.p3_100m,
      primary_share: gdp > 0 ? (p.p1_100m / gdp) * 100 : 0,
      secondary_share: gdp > 0 ? (p.p2_100m / gdp) * 100 : 0,
      tertiary_share: gdp > 0 ? (p.p3_100m / gdp) * 100 : 0,
      pop_growth_5y: p.pop_growth_5y,
      college_pct: wAvgCounties(cos, "college_pct") ?? (p.census?.college_per_100k ? p.census.college_per_100k / 1e5 : null),
      schooling_yrs: wAvgCounties(cos, "schooling_yrs") ?? p.census?.avg_schooling_years ?? null,
      transport_idx: wAvgCounties(cos, "transport_idx"),
      clean_pct: p.clean_pct,
      nightlight: p.nightlight_mean,
      civ_score: wAvgCounties(cos, "civ_score"),
      age_0_14_pct: wAvgCounties(cos, "age_0_14_pct"),
      age_65_pct: wAvgCounties(cos, "age_65_pct"),
      sex_ratio: wAvgCounties(cos, "sex_ratio"),
      universities: p.universities || 0,
      scenic_5a: p.scenic_5a || 0,
      unesco: p.unesco || 0,
      airports: p.airports || 0,
      ports: p.ports || 0,
      gdpRank: ranks.provByGdp.get(p.adcode),
      gdpPcRank: ranks.provByPc.get(p.adcode),
      totalCount: ranks.provTotal,
      yields: p.yields || {},
    };
  }

  if (kind === "city") {
    const c = data.cityByAd.get(id);
    if (!c) return null;
    const cos = data.countiesByCity.get(c.adcode) || [];
    const gdp = c.gdp_100m || 0;
    const cleanPct = c.power_mw > 0 ? Math.min(100, ((c.clean_mw || 0) / c.power_mw) * 100) : wAvgCounties(cos, "clean_pct");
    return {
      kind,
      id: c.adcode,
      adcode: c.adcode,
      shortName: c.short,
      fullName: c.name,
      subTitle: `${c.province} · ${c.badge || "地级城邑"}`,
      lon: c.lon,
      lat: c.lat,
      cell: c.cell,
      est: !!c.gdp_estimated,
      gdp_100m: gdp,
      pop: c.pop || 0,
      gdp_per_capita: c.gdp_per_capita,
      p1_100m: c.p1_100m,
      p2_100m: c.p2_100m,
      p3_100m: c.p3_100m,
      primary_share: gdp > 0 ? (c.p1_100m / gdp) * 100 : 0,
      secondary_share: gdp > 0 ? (c.p2_100m / gdp) * 100 : 0,
      tertiary_share: gdp > 0 ? (c.p3_100m / gdp) * 100 : 0,
      pop_growth_5y: c.pop_growth_5y,
      college_pct: c.college_pct ?? wAvgCounties(cos, "college_pct"),
      schooling_yrs: wAvgCounties(cos, "schooling_yrs"),
      transport_idx: wAvgCounties(cos, "transport_idx"),
      clean_pct: cleanPct,
      nightlight: c.nightlight,
      civ_score: wAvgCounties(cos, "civ_score"),
      age_0_14_pct: wAvgCounties(cos, "age_0_14_pct"),
      age_65_pct: wAvgCounties(cos, "age_65_pct"),
      sex_ratio: wAvgCounties(cos, "sex_ratio"),
      universities: c.universities || 0,
      scenic_5a: c.scenic_5a || 0,
      unesco: c.unesco || 0,
      airports: c.airports_n || 0,
      ports: c.ports_mt || 0,
      gdpRank: ranks.cityByGdp.get(c.adcode),
      gdpPcRank: ranks.cityByPc.get(c.adcode),
      totalCount: ranks.cityTotal,
      yields: c.yields || {},
    };
  }

  if (kind === "county") {
    const co = data.countyByAd.get(id);
    if (!co) return null;
    return {
      kind,
      id: co.adcode,
      adcode: co.adcode,
      shortName: co.name,
      fullName: co.name,
      subTitle: `${co.prov_name} · ${co.city_name || co.kind}`,
      lon: co.lon,
      lat: co.lat,
      cell: co.cell,
      est: !!co.gdp_estimated,
      gdp_100m: co.gdp_100m || 0,
      pop: co.pop || 0,
      gdp_per_capita: co.gdp_per_capita,
      p1_100m: co.p1_100m,
      p2_100m: co.p2_100m,
      p3_100m: co.p3_100m,
      primary_share: co.primary_share,
      secondary_share: co.secondary_share,
      tertiary_share: co.tertiary_share,
      pop_growth_5y: co.pop_growth_5y,
      college_pct: co.college_pct,
      schooling_yrs: co.schooling_yrs,
      transport_idx: co.transport_idx,
      clean_pct: co.clean_pct,
      nightlight: co.nightlight,
      civ_score: co.civ_score,
      age_0_14_pct: co.age_0_14_pct,
      age_65_pct: co.age_65_pct,
      sex_ratio: co.sex_ratio,
      universities: co.universities_n || 0,
      scenic_5a: co.scenic_5a_n || 0,
      unesco: co.unesco_n || 0,
      airports: co.airports_n || 0,
      ports: co.ports_n || 0,
      gdpRank: co.gdp_rank_nat,
      gdpPcRank: co.gdp_pc_rank_nat,
      totalCount: ranks.countyTotal,
      yields: {
        food: co.yield_food || 0,
        production: co.yield_prod || 0,
        gold: co.yield_gold || 0,
        science: co.yield_science || 0,
        culture: co.yield_culture || 0,
      },
    };
  }
  return null;
}

function haversineKm(a, b) {
  if (!fin(a?.lon) || !fin(a?.lat) || !fin(b?.lon) || !fin(b?.lat)) return null;
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLon = (b.lon - a.lon) * toRad;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function defaultPairForKind(kind, data) {
  if (kind === "province") return ["440000", "320000"];
  if (kind === "county") return ["310115", "440305"];
  const hasBj = data.cityByAd.has("110000");
  const hasSh = data.cityByAd.has("310000");
  return [hasBj ? "110000" : data.cities[0]?.adcode, hasSh ? "310000" : data.cities[1]?.adcode];
}

function pickerOptionsForKind(kind, data, selectedId) {
  if (kind === "province") {
    return [...data.provinces]
      .sort((a, b) => b.gdp_100m - a.gdp_100m)
      .map((p) => `<option value="${esc(p.adcode)}" ${p.adcode === selectedId ? "selected" : ""}>${esc(p.short)} (${money(p.gdp_100m * 1e8)})</option>`)
      .join("");
  }
  if (kind === "city") {
    return [...data.cities]
      .sort((a, b) => b.gdp_100m - a.gdp_100m)
      .slice(0, 200)
      .map((c) => {
        const ctx = c.province && c.province !== c.short ? ` · ${c.province}` : " (直辖/特区)";
        return `<option value="${esc(c.adcode)}" ${c.adcode === selectedId ? "selected" : ""}>${esc(c.short)}${esc(ctx)} (${money(c.gdp_100m * 1e8, !!c.gdp_estimated)})</option>`;
      })
      .join("");
  }
  return [...data.counties]
    .sort((a, b) => b.gdp_100m - a.gdp_100m)
    .slice(0, 220)
    .map((co) => `<option value="${esc(co.adcode)}" ${co.adcode === selectedId ? "selected" : ""}>${esc(co.name)} · ${esc(co.prov_name)} (${money(co.gdp_100m * 1e8, !!co.gdp_estimated)})</option>`)
    .join("");
}

function radarScores(prof, kind) {
  const clamp = (v) => Math.max(0.08, Math.min(1.0, v));
  const gdpMax = kind === "province" ? 145000 : kind === "city" ? 55000 : 18000;
  const pcMax = kind === "province" ? 230000 : kind === "city" ? 260000 : 380000;
  const gScale = clamp(Math.log10(1 + Math.max(0, prof.gdp_100m || 0)) / Math.log10(1 + gdpMax));
  const pcScale = clamp((prof.gdp_per_capita || 0) / pcMax);
  const popScale = clamp(((prof.pop_growth_5y ?? 0) + 10) / 35);
  const eduBase = fin(prof.college_pct) ? prof.college_pct / 0.48 : fin(prof.schooling_yrs) ? (prof.schooling_yrs - 6) / 7 : 0.45;
  const eduScale = clamp(eduBase);
  const tr = fin(prof.transport_idx) ? prof.transport_idx / 100 : 0.4;
  const cl = fin(prof.clean_pct) ? prof.clean_pct / 100 : 0.35;
  const infraScale = clamp(0.62 * tr + 0.38 * cl);
  const civScale = clamp((prof.civ_score ?? 45) / 96);
  return [gScale, pcScale, popScale, eduScale, infraScale, civScale];
}

function drawCompareRadar(canvas, profA, profB) {
  if (!canvas) return;
  const w = 320;
  const h = 264;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;
  const R = 86;
  const labels = ["经济规模", "人均产值", "人口活力", "科教人文", "交通绿能", "综合文明"];
  const n = labels.length;

  // Hexagonal web rings
  for (let ring = 1; ring <= 4; ring++) {
    const r = (R * ring) / 4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / n;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = ring === 4 ? "rgba(214, 177, 98, 0.32)" : "rgba(214, 177, 98, 0.14)";
    ctx.lineWidth = ring === 4 ? 1.2 : 0.8;
    ctx.stroke();
  }

  // Axis spokes + labels
  ctx.font = '600 11.5px "Noto Serif SC", "PingFang SC", serif';
  ctx.textBaseline = "middle";
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / n;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ux * R, cy + uy * R);
    ctx.strokeStyle = "rgba(214, 177, 98, 0.18)";
    ctx.lineWidth = 0.9;
    ctx.stroke();

    const lx = cx + ux * (R + 22);
    const ly = cy + uy * (R + 16);
    ctx.textAlign = Math.abs(ux) < 0.15 ? "center" : ux > 0 ? "left" : "right";
    ctx.fillStyle = "#dfd6c0";
    ctx.fillText(labels[i], lx, ly);
  }

  const drawPoly = (scores, fillCol, strokeCol) => {
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / n;
      const r = R * scores[i];
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      pts.push([x, y]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = strokeCol;
      ctx.fill();
    }
  };

  drawPoly(radarScores(profA, profA.kind), "rgba(232, 194, 90, 0.24)", "#e8c25a");
  drawPoly(radarScores(profB, profB.kind), "rgba(92, 200, 194, 0.22)", "#5cc8c2");
}

function tugShare(va, vb, offset = 0) {
  if (!fin(va) && !fin(vb)) return [50, 50];
  const a = Math.max(0.001, (va ?? 0) + offset);
  const b = Math.max(0.001, (vb ?? 0) + offset);
  const pctA = Math.max(8, Math.min(92, (a / (a + b)) * 100));
  return [pctA, 100 - pctA];
}

export function renderCompareModal(kind = "city", idA, idB, data) {
  const safeKind = kind === "province" || kind === "county" ? kind : "city";
  const [defA, defB] = defaultPairForKind(safeKind, data);
  const profA = getEntityProfile(safeKind, idA || defA, data) || getEntityProfile(safeKind, defA, data);
  const profB = getEntityProfile(safeKind, idB || defB, data) || getEntityProfile(safeKind, defB, data);
  const distKm = haversineKm(profA, profB);

  const rows = [
    { label: "经济总量 (GDP)", a: profA.gdp_100m, b: profB.gdp_100m, fmt: (v, p) => money(v * 1e8, p.est) },
    { label: "人均 GDP", a: profA.gdp_per_capita, b: profB.gdp_per_capita, fmt: (v, p) => (fin(v) ? `${p.est ? "≈" : ""}¥${int(v)}` : "–") },
    { label: "常住人口", a: profA.pop, b: profB.pop, fmt: (v) => (fin(v) ? `${compact(v)} 人` : "–") },
    { label: "五年人口增速", a: profA.pop_growth_5y, b: profB.pop_growth_5y, fmt: (v) => (fin(v) ? signedPct(v / 100, 1) : "–"), offset: 20 },
    { label: "综合文明评分", a: profA.civ_score, b: profB.civ_score, fmt: (v) => (fin(v) ? `${v.toFixed(1)} 分` : "–") },
    { label: "大专及以上学历", a: profA.college_pct, b: profB.college_pct, fmt: (v) => pct(v, 1) },
    { label: "平均受教育年限", a: profA.schooling_yrs, b: profB.schooling_yrs, fmt: (v) => (fin(v) ? `${v.toFixed(2)} 年` : "–") },
    { label: "第三产业比重", a: profA.tertiary_share, b: profB.tertiary_share, fmt: (v) => (fin(v) ? `${v.toFixed(1)}%` : "–") },
    { label: "立体交通可达性", a: profA.transport_idx, b: profB.transport_idx, fmt: (v) => (fin(v) ? `${v.toFixed(1)}` : "–") },
    { label: "清洁电力占比", a: profA.clean_pct, b: profB.clean_pct, fmt: (v) => (fin(v) ? `${v.toFixed(1)}%` : "–") },
  ];

  const fmtYield = (k, v) => {
    if (!fin(v) || v <= 0) return "–";
    if (k === "gold" || k === "production") return money(v);
    if (v >= 1e5) return compact(v);
    return int(v);
  };
  const yieldDefs = [
    { key: "food", label: "农桑", color: "#86c46a" },
    { key: "production", label: "工造", color: "#df964c" },
    { key: "gold", label: "财赋", color: "#e8c25a" },
    { key: "science", label: "科研", color: "#5cc8c2" },
    { key: "culture", label: "文脉", color: "#be8ce6" },
  ];

  const html = `
    <div class="modal-card" style="width:min(980px,95vw)">
      <div class="modal-head">
        <h2>${uiIcon("compare", "kl-ico", "#e8c25a")} 双域文明对比镜 · 轴线透视</h2>
        <div style="display:flex;gap:8px;align-items:center;flex-shrink:0">
          <div style="display:inline-flex;border:1px solid var(--border);border-radius:5px;overflow:hidden;flex-shrink:0">
            ${[["province", "省区市"], ["city", "地级城邑"], ["county", "区县单元"]].map(([k, lbl]) => `
              <button class="fl-btn" data-cmp-kind="${k}" style="flex:0 0 auto;white-space:nowrap;padding:5px 11px;border:none;border-radius:0;background:${safeKind === k ? "rgba(72,162,159,0.3)" : "transparent"};color:${safeKind === k ? "#f4d984" : "var(--ink-dim)"}">${lbl}</button>
            `).join("")}
          </div>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
      </div>

      <div class="modal-body">
        <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;margin-bottom:14px">
          <div class="kpi-card" style="border-color:rgba(232,194,90,0.45)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px">
              <select id="cmpPickA" class="exp-select" style="flex:1;color:#f4d984;font-weight:700">${pickerOptionsForKind(safeKind, data, profA.adcode)}</select>
              ${rankBadgeHtml(profA.gdpRank, profA.totalCount, "GDP")}
            </div>
            <div style="font-size:11px;color:var(--ink-dim)">${esc(profA.subTitle)}</div>
          </div>

          <div style="text-align:center">
            <button id="cmpSwapBtn" class="fl-btn" title="对调双方" style="padding:5px 10px">VS 互换</button>
            ${fin(distKm) ? `<div style="font-size:10.5px;color:var(--ink-dim);margin-top:4px;font-variant-numeric:tabular-nums">直线 ${int(distKm)} km</div>` : ""}
          </div>

          <div class="kpi-card" style="border-color:rgba(92,200,194,0.45)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px">
              <select id="cmpPickB" class="exp-select" style="flex:1;color:#82e0da;font-weight:700">${pickerOptionsForKind(safeKind, data, profB.adcode)}</select>
              ${rankBadgeHtml(profB.gdpRank, profB.totalCount, "GDP")}
            </div>
            <div style="font-size:11px;color:var(--ink-dim)">${esc(profB.subTitle)}</div>
          </div>
        </div>

        <div class="cmp-modal-grid">
          <div style="display:flex;flex-direction:column;gap:10px;align-items:center">
            <div style="background:rgba(8,16,20,0.65);border:1px solid var(--border);border-radius:8px;padding:8px">
              <canvas id="cmpRadarCanvas" width="320" height="264"></canvas>
              <div style="display:flex;justify-content:center;gap:16px;font-size:11px;margin-top:2px">
                <span style="color:#e8c25a">● ${esc(profA.shortName)}</span>
                <span style="color:#5cc8c2">● ${esc(profB.shortName)}</span>
              </div>
            </div>

            <div class="kpi-card" style="width:100%">
              <div class="section-title" style="margin:0 0 6px">五维基础产出指数对比</div>
              ${yieldDefs.map((yd) => `
                <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;font-variant-numeric:tabular-nums">
                  <span style="color:#e8c25a;font-weight:600">${esc(fmtYield(yd.key, profA.yields?.[yd.key]))}</span>
                  <span style="color:${yd.color}">${yd.label}</span>
                  <span style="color:#5cc8c2;font-weight:600">${esc(fmtYield(yd.key, profB.yields?.[yd.key]))}</span>
                </div>
              `).join("")}
            </div>

            <div style="display:flex;gap:8px;width:100%">
              <button id="cmpFocusMapBtn" class="fl-btn" style="padding:7px 10px;font-weight:600">地图双域连线聚焦</button>
              <button id="cmpClearFocusBtn" class="fl-btn danger" style="flex:0 0 auto;padding:7px 10px">清除连线</button>
            </div>
          </div>

          <div>
            <div class="section-title" style="margin-top:0">十项国力与社会文明细目对决</div>
            ${rows.map((r) => {
              const [wA, wB] = tugShare(r.a, r.b, r.offset || 0);
              const winA = fin(r.a) && fin(r.b) && r.a > r.b;
              const winB = fin(r.a) && fin(r.b) && r.b > r.a;
              return `
                <div class="cmp-tug-row">
                  <div class="cmp-tug-head">
                    <span class="num" style="color:${winA ? "#f4d984" : "#c8bfaa"};font-weight:${winA ? 700 : 500}">
                      ${winA ? uiIcon("up", "kl-ico", "#e8c25a") : ""}${esc(r.fmt(r.a, profA))}
                    </span>
                    <span style="color:var(--ink-dim)">${esc(r.label)}</span>
                    <span class="num" style="color:${winB ? "#82e0da" : "#c8bfaa"};font-weight:${winB ? 700 : 500}">
                      ${esc(r.fmt(r.b, profB))}${winB ? uiIcon("up", "kl-ico", "#5cc8c2") : ""}
                    </span>
                  </div>
                  <div class="cmp-tug-bar">
                    <div style="width:${wA.toFixed(1)}%;background:linear-gradient(90deg,rgba(232,194,90,0.62),#e8c25a)"></div>
                    <div style="width:${wB.toFixed(1)}%;background:linear-gradient(90deg,#5cc8c2,rgba(92,200,194,0.56))"></div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  return {
    html,
    mount(modalRoot, app) {
      drawCompareRadar(modalRoot.querySelector("#cmpRadarCanvas"), profA, profB);

      modalRoot.querySelectorAll("[data-cmp-kind]").forEach((btn) =>
        btn.addEventListener("click", () => app.openCompare(btn.dataset.cmpKind))
      );
      const reload = (a = profA.adcode, b = profB.adcode) => app.openCompare(safeKind, a, b);
      modalRoot.querySelector("#cmpPickA")?.addEventListener("change", (e) => reload(e.target.value, profB.adcode));
      modalRoot.querySelector("#cmpPickB")?.addEventListener("change", (e) => reload(profA.adcode, e.target.value));
      modalRoot.querySelector("#cmpSwapBtn")?.addEventListener("click", () => reload(profB.adcode, profA.adcode));
      modalRoot.querySelector("#cmpFocusMapBtn")?.addEventListener("click", () => {
        app.focusComparePair(safeKind, profA.adcode, profB.adcode);
        app.closeModal();
      });
      modalRoot.querySelector("#cmpClearFocusBtn")?.addEventListener("click", () => {
        app.clearCompare();
        app.closeModal();
      });
    },
  };
}
