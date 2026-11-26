// County inspection card for all 2,875 county-level units (区/县/县级市/旗/自治县).
import { compact, esc, fin, money, pct, signedPct } from "../format.js";
import { rankBadgeHtml } from "./compare.js";
import { uiIcon } from "./icon.js";

export function renderCountyDetail(co, data) {
  const city = data.cityByAd.get(co.city_adcode);
  const prov = data.provByAd.get(co.prov_adcode);
  const s1 = co.p1_100m / Math.max(0.01, co.gdp_100m);
  const s2 = co.p2_100m / Math.max(0.01, co.gdp_100m);
  const s3 = co.p3_100m / Math.max(0.01, co.gdp_100m);
  const est = !!co.gdp_estimated;
  const coverName = data.world.tables.cover.find((t) => t.id === co.cover)?.name || "混合地形";
  const reliefName = data.world.tables.relief.find((t) => t.id === co.relief)?.name || "平原";

  return `
    <div class="crumb-links">
      ${prov ? `<span class="crumb-pill" data-jump-prov="${esc(prov.adcode)}">${esc(prov.short)}</span>` : ""}
      ${city ? `<span class="crumb-pill" data-jump-city="${esc(city.adcode)}">${esc(city.short)}</span>` : ""}
      ${city ? `<span class="crumb-pill" data-open-cityview="${esc(city.adcode)}" style="background:rgba(198,61,45,0.28);border-color:#e58b7c">${uiIcon("culture", "pill-ico", "#f5ce86")}<span>所属城邑志</span></span>` : ""}
      <span class="crumb-pill" data-compare-add="${esc(co.adcode)}" data-compare-kind="county">${uiIcon("compare", "pill-ico", "#f5ce86")}<span>+ 双域对比</span></span>
      ${rankBadgeHtml(co.gdp_rank_nat, data.counties.length, "GDP")}
      ${rankBadgeHtml(co.gdp_pc_rank_nat, data.counties.length, "人均")}
    </div>

    <div class="entity-header">
      <div>
        <h3 class="entity-title">${esc(co.name)}</h3>
        <div class="entity-sub">区划码 ${esc(co.adcode)} · ${esc(co.kind)} · 坐标 ${co.lon.toFixed(2)}°E, ${co.lat.toFixed(2)}°N</div>
      </div>
      <span class="cv-badge">${esc(reliefName)} · ${esc(coverName)}</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kl">县域 GDP ${est ? "(≈灯光人口守恒)" : "(官方单列)"}</div><div class="kv num ${est ? "est" : ""}" style="color:#e5be53">${money(co.gdp_100m * 1e8, est)}</div></div>
      <div class="kpi-card"><div class="kl">人均 GDP</div><div class="kv num ${est ? "est" : ""}">≈¥${co.gdp_per_capita.toLocaleString("zh-CN")}</div></div>
      <div class="kpi-card"><div class="kl">常住人口 (≈守恒 / 密度)</div><div class="kv num">≈${compact(co.pop)} · ${Math.round(co.pop_density)}/km²</div></div>
      <div class="kpi-card"><div class="kl">WorldPop 2020 / 5年增速</div><div class="kv num">${compact(co.wp_2020)} · ${co.pop_growth_5y != null ? signedPct(co.pop_growth_5y / 100) : "–"}</div></div>
      <div class="kpi-card"><div class="kl">综合文明 / 立体交通</div><div class="kv num" style="color:#f4d984">${fin(co.civ_score) ? co.civ_score.toFixed(1) : "–"} 分 · ${fin(co.transport_idx) ? co.transport_idx.toFixed(1) : "–"}</div></div>
      <div class="kpi-card"><div class="kl">大专学历 / 平均受教育</div><div class="kv num">${pct(co.college_pct)} · ${fin(co.schooling_yrs) ? `${co.schooling_yrs.toFixed(2)} 年` : "–"}</div></div>
      <div class="kpi-card"><div class="kl">人口结构 (0-14 / 65+ 岁)</div><div class="kv num">${fin(co.age_0_14_pct) ? `${co.age_0_14_pct.toFixed(1)}%` : "–"} · ${fin(co.age_65_pct) ? `${co.age_65_pct.toFixed(1)}%` : "–"}</div></div>
      <div class="kpi-card"><div class="kl">域内面积 / 均值海拔</div><div class="kv num">${Math.round(co.area_km2).toLocaleString("zh-CN")} km² · ${co.elev_m} m</div></div>
      <div class="kpi-card"><div class="kl">1月 / 7月气温 · 夜间灯光</div><div class="kv num">${co.jan_c ?? "–"}° / ${co.jul_c ?? "–"}° · ${co.nightlight} DN</div></div>
      <div class="kpi-card"><div class="kl">域内高校 / 5A / 世遗 · 电力</div><div class="kv num">${co.universities_n}校 · ${co.scenic_5a_n}/${co.unesco_n} · ${co.clean_pct}%绿电</div></div>
    </div>

    <div class="section-title">区县三产分解结构 (≈ 守恒平衡)</div>
    <div class="sector-bar">
      <div style="width:${(s1 * 100).toFixed(1)}%;background:#7bb661"></div>
      <div style="width:${(s2 * 100).toFixed(1)}%;background:#d88d42"></div>
      <div style="width:${(s3 * 100).toFixed(1)}%;background:#4ea5a3"></div>
    </div>
    <div class="sector-legend">
      <span><i class="dot" style="background:#7bb661"></i>一产 ≈${money(co.p1_100m * 1e8)}</span>
      <span><i class="dot" style="background:#d88d42"></i>二产 ≈${money(co.p2_100m * 1e8)}</span>
      <span><i class="dot" style="background:#4ea5a3"></i>三产 ≈${money(co.p3_100m * 1e8)}</span>
    </div>

    <div class="est-note">
      ≈ 数据诚信说明：县级面积（${co.area_km2.toLocaleString("zh-CN")} km²）、WorldPop 1km 人口（${co.wp_2020.toLocaleString("zh-CN")}）、VIIRS 夜间灯光（${co.nightlight} DN）、海拔、高校、5A 景区与电厂均为区县多边形内实测汇总；县域 GDP 与三产则在上级城市/省级官方公报约束下，按 VIIRS 灯光与 WorldPop 人口模型守恒分解。
    </div>
  `;
}
