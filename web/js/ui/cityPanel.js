// City inspection card (~370 cities) linking to City View (城邑志), Dual Compare, Trade Partners, and child counties.
import { compact, esc, fin, money, pct, signedPct } from "../format.js";
import { getEntityProfile, rankBadgeHtml } from "./compare.js";
import { uiIcon } from "./icon.js";

export function renderCityDetail(c, data) {
  const s1 = c.p1_100m / Math.max(0.01, c.gdp_100m);
  const s2 = c.p2_100m / Math.max(0.01, c.gdp_100m);
  const s3 = c.p3_100m / Math.max(0.01, c.gdp_100m);
  const children = [...(data.countiesByCity.get(c.adcode) || [])].sort((a, b) => b.gdp_100m - a.gdp_100m);
  const est = !!c.gdp_estimated;
  const prof = getEntityProfile("city", c.adcode, data);
  const tradePartners = (data.trade?.routes || [])
    .filter((r) => r.from === c.short || r.to === c.short)
    .sort((a, b) => (b.value_100m || 0) - (a.value_100m || 0))
    .slice(0, 6)
    .map((r) => {
      const pShort = r.from === c.short ? r.to : r.from;
      const partner = data.cities.find((ct) => ct.short === pShort);
      return partner ? { partner, route: r } : null;
    })
    .filter(Boolean);

  return `
    <div class="crumb-links">
      <span class="crumb-pill" data-jump-prov="${esc(c.prov_adcode)}">所属省区：${esc(c.province)}</span>
      <span class="crumb-pill" data-open-cityview="${esc(c.adcode)}" style="background:rgba(198,61,45,0.28);border-color:#e58b7c">${uiIcon("culture", "pill-ico", "#f5ce86")}<span>开启城邑志全景</span></span>
      <span class="crumb-pill" data-compare-add="${esc(c.adcode)}" data-compare-kind="city">${uiIcon("compare", "pill-ico", "#f5ce86")}<span>+ 双域对比</span></span>
      ${rankBadgeHtml(prof?.gdpRank, prof?.totalCount, "GDP")}
      ${rankBadgeHtml(prof?.gdpPcRank, prof?.totalCount, "人均")}
    </div>

    <div class="entity-header">
      <div>
        <h3 class="entity-title">${esc(c.name)}</h3>
        <div class="entity-sub">${esc(c.en)} · ${esc(c.badge)} · ${c.county_count} 区县</div>
      </div>
      <span class="cv-badge">${c.tier === 1 ? "核心都会" : c.tier === 2 ? "区域重镇" : "地级城邑"}</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kl">地区生产总值 ${est ? "(≈守恒分解)" : "(2024官方)"}</div><div class="kv num ${est ? "est" : ""}" style="color:#e5be53">${money(c.gdp_100m * 1e8, est)}</div></div>
      <div class="kpi-card"><div class="kl">人均 GDP</div><div class="kv num">¥${(c.gdp_per_capita || 0).toLocaleString("zh-CN")}</div></div>
      <div class="kpi-card"><div class="kl">常住人口 (≈守恒)</div><div class="kv num">≈${compact(c.pop)}</div></div>
      <div class="kpi-card"><div class="kl">5年人口增速 / 灯光</div><div class="kv num">${c.pop_growth_5y != null ? signedPct(c.pop_growth_5y / 100) : "–"} · ${c.nightlight}</div></div>
      <div class="kpi-card"><div class="kl">综合文明 / 立体交通</div><div class="kv num" style="color:#f4d984">${fin(prof?.civ_score) ? prof.civ_score.toFixed(1) : "–"} 分 · ${fin(prof?.transport_idx) ? prof.transport_idx.toFixed(1) : "–"}</div></div>
      <div class="kpi-card"><div class="kl">大专学历 / 均受教育</div><div class="kv num">${pct(prof?.college_pct)} · ${fin(prof?.schooling_yrs) ? `${prof.schooling_yrs.toFixed(2)} 年` : "–"}</div></div>
      <div class="kpi-card"><div class="kl">高校校区 / 5A / 世遗</div><div class="kv num">${c.universities} 校 · ${c.scenic_5a} / ${c.unesco}</div></div>
      <div class="kpi-card"><div class="kl">港口 / 机场客流</div><div class="kv num">${c.ports_mt ? `${c.ports_mt} 百万吨` : "–"} · ${c.airport_pax_10k ? `${c.airport_pax_10k}万人次` : `${c.airports_n}机场`}</div></div>
    </div>

    ${tradePartners.length ? `
      <div class="section-title"><span>商路通达伙伴 (${tradePartners.length})</span><span style="font-size:10.5px;color:var(--ink-dim)">地图流光航线同步点亮</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">
        ${tradePartners.map(({ partner, route }) => `
          <button class="trade-partner-btn" data-jump-city="${esc(partner.adcode)}">
            <strong>${esc(partner.short)}</strong>
            <span class="num">${esc(route.corridor)} · ${money(route.value_100m * 1e8)}</span>
          </button>
        `).join("")}
      </div>
    ` : ""}

    <div class="section-title">城邑三产产值结构</div>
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

    <div class="section-title"><span>下辖区县 (${children.length})</span><span style="font-size:10.5px;color:var(--ink-dim)">按经济产值排序</span></div>
    <div class="list-mini">
      ${children.slice(0, 18).map((co) => `
        <button class="list-row-btn" data-jump-county="${esc(co.adcode)}">
          <span><strong>${esc(co.name)}</strong> <small style="color:var(--ink-dim)">${compact(co.pop)}人</small></span>
          <span class="num">${money(co.gdp_100m * 1e8, !!co.gdp_estimated)}</span>
        </button>
      `).join("")}
    </div>
    ${est ? `<div class="est-note">≈ 注：该市未列入 67 座单列公报锚定城市名单，其 GDP 由所在省核定总额按夜间灯光与 WorldPop 1km 人口模型守恒分解得到。</div>` : ""}
  `;
}
