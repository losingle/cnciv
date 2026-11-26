// Province inspection card (34 provincial-level units).
import { compact, esc, fin, money, pct, signedPct } from "../format.js";
import { getEntityProfile, rankBadgeHtml } from "./compare.js";
import { uiIcon } from "./icon.js";

export function renderProvinceDetail(p, data) {
  const cities = (data.citiesByProv.get(p.adcode) || []).slice(0, 12);
  const s1 = p.p1_100m / Math.max(0.01, p.gdp_100m);
  const s2 = p.p2_100m / Math.max(0.01, p.gdp_100m);
  const s3 = p.p3_100m / Math.max(0.01, p.gdp_100m);
  const cen = p.census || {};
  const prof = getEntityProfile("province", p.adcode, data);

  return `
    <div class="crumb-links">
      <span class="crumb-pill" data-compare-add="${esc(p.adcode)}" data-compare-kind="province">${uiIcon("compare", "pill-ico", "#f5ce86")}<span>+ 双域对比</span></span>
      ${rankBadgeHtml(prof?.gdpRank, prof?.totalCount, "GDP")}
      ${rankBadgeHtml(prof?.gdpPcRank, prof?.totalCount, "人均")}
    </div>

    <div class="entity-header">
      <div>
        <h3 class="entity-title">${esc(p.name)}</h3>
        <div class="entity-sub">区划码 ${esc(p.adcode)} · ${esc(p.en)} · 省会 ${esc(p.capital)}</div>
      </div>
      <span class="cv-badge">${esc(p.abbr)} · ${p.county_count} 区县</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kl">地区生产总值 (2024官方)</div><div class="kv num" style="color:#e5be53">${money(p.gdp_100m * 1e8)}</div></div>
      <div class="kpi-card"><div class="kl">人均 GDP</div><div class="kv num">¥${(p.gdp_per_capita || 0).toLocaleString("zh-CN")}</div></div>
      <div class="kpi-card"><div class="kl">常住人口 (2024)</div><div class="kv num">${compact(p.pop_10k * 1e4)}</div></div>
      <div class="kpi-card"><div class="kl">可支配收入 / 城镇化</div><div class="kv num">¥${p.income.toLocaleString("zh-CN")} · ${pct(p.urbanization)}</div></div>
      <div class="kpi-card"><div class="kl">R&D 经费与强度</div><div class="kv num" style="color:#4ea5a3">${money(p.rd_100m * 1e8)} (${pct(p.rd_intensity, 2)})</div></div>
      <div class="kpi-card"><div class="kl">七普老龄化 / 大专人口</div><div class="kv num">${cen.age_65_plus != null ? pct(cen.age_65_plus) : "–"} · ${cen.college_per_100k ? `${(cen.college_per_100k / 1000).toFixed(1)}%` : "–"}</div></div>
      <div class="kpi-card"><div class="kl">粮食产量 / 高校数</div><div class="kv num">${p.grain_10kt != null ? `${p.grain_10kt.toLocaleString("zh-CN")} 万吨` : "–"} · ${p.universities} 校</div></div>
      <div class="kpi-card"><div class="kl">装机总容量 / 清洁占比</div><div class="kv num">${Math.round(p.power_mw).toLocaleString("zh-CN")} MW · ${p.clean_pct}%</div></div>
      <div class="kpi-card"><div class="kl">综合文明 / 立体交通</div><div class="kv num" style="color:#f4d984">${fin(prof?.civ_score) ? prof.civ_score.toFixed(1) : "–"} 分 · ${fin(prof?.transport_idx) ? prof.transport_idx.toFixed(1) : "–"}</div></div>
      <div class="kpi-card"><div class="kl">均受教育年限 / 性别比</div><div class="kv num">${fin(prof?.schooling_yrs) ? `${prof.schooling_yrs.toFixed(2)} 年` : "–"} · ${fin(prof?.sex_ratio) ? prof.sex_ratio.toFixed(1) : "–"}</div></div>
    </div>

    <div class="section-title">三次产业结构与山川气候</div>
    <div class="sector-bar">
      <div style="width:${(s1 * 100).toFixed(1)}%;background:#7bb661"></div>
      <div style="width:${(s2 * 100).toFixed(1)}%;background:#d88d42"></div>
      <div style="width:${(s3 * 100).toFixed(1)}%;background:#4ea5a3"></div>
    </div>
    <div class="sector-legend">
      <span><i class="dot" style="background:#7bb661"></i>一产 ${pct(s1)}</span>
      <span><i class="dot" style="background:#d88d42"></i>二产 ${pct(s2)}</span>
      <span><i class="dot" style="background:#4ea5a3"></i>三产 ${pct(s3)}</span>
    </div>
    <div style="font-size:11.5px;color:var(--ink-dim);margin-top:6px">
      面积 ${Math.round(p.area_km2).toLocaleString("zh-CN")} km² · 均海拔 ${p.terrain.mean_elev_m} m（最高 ${p.terrain.max_elev_m} m） ·
      均温 1月 ${p.climate.jan_c ?? "–"}°C / 7月 ${p.climate.jul_c ?? "–"}°C · 5年人口增速 ${p.pop_growth_5y != null ? signedPct(p.pop_growth_5y / 100) : "–"}
    </div>

    <div class="section-title"><span>下辖重点城市 (${cities.length}/${(data.citiesByProv.get(p.adcode) || []).length})</span></div>
    <div class="list-mini">
      ${cities.map((c) => `
        <button class="list-row-btn" data-jump-city="${esc(c.adcode)}">
          <span><strong>${esc(c.short)}</strong> <small style="color:var(--ink-dim)">${esc(c.badge)}</small></span>
          <span class="num">${money(c.gdp_100m * 1e8, !!c.gdp_estimated)}</span>
        </button>
      `).join("")}
    </div>
  `;
}
