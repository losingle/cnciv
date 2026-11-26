// 城邑志 (City View) modal controller.
import { compact, esc, money } from "../../format.js";
import { uiIcon } from "../../ui/icon.js";
import { drawCityPanorama } from "./panorama.js";

export function renderCityViewModal(data, cityAdcode) {
  const city = data.cityByAd.get(cityAdcode) || data.cities[0];
  const prov = data.provByAd.get(city.prov_adcode);
  const dists = data.districts.by_city[city.adcode] || [];
  const cit = data.citizens.by_city[city.adcode] || {};
  const counties = [...(data.countiesByCity.get(city.adcode) || [])].sort((a, b) => b.gdp_100m - a.gdp_100m);
  const est = !!city.gdp_estimated;

  const html = `
    <div class="modal-card">
      <div class="modal-head">
        <h2>城邑志 · ${esc(city.name)} (${esc(city.en)})</h2>
        <div style="display:flex;gap:8px;align-items:center">
          <select id="cityViewPicker" class="exp-select">
            ${data.cities.slice(0, 120).map((c) => `
              <option value="${esc(c.adcode)}" ${c.adcode === city.adcode ? "selected" : ""}>${esc(c.short)} (${esc(c.province)} · ${money(c.gdp_100m * 1e8, !!c.gdp_estimated)})</option>
            `).join("")}
          </select>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
      </div>
      <div class="modal-body">
        <div class="cityview-layout">
          <div>
            <div class="cv-pano-card">
              <canvas id="cityPanoCanvas" width="560" height="248"></canvas>
              <div class="cv-pano-caption">
                <div>
                  <h3>${esc(city.short)} · ${esc(prov?.short || "")}</h3>
                  <div style="font-size:11.5px;color:var(--ink-dim)">${esc(city.badge)} · ${city.county_count} 个区县 · 常住人口 ≈${compact(city.pop)}</div>
                </div>
                <span class="cv-badge">${city.tier === 1 ? "一线核心城邑" : city.tier === 2 ? "区域枢纽" : "地级城邑"}</span>
              </div>
            </div>

            <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-top:10px">
              <div class="kpi-card"><div class="kl">${uiIcon("gold", "kl-ico", "#e8c25a")}<span>GDP ${est ? "(≈)" : "(官方)"}</span></div><div class="kv num" style="color:#e5be53">${money(city.gdp_100m * 1e8, est)}</div></div>
              <div class="kpi-card"><div class="kl">${uiIcon("production", "kl-ico", "#df964c")}<span>第二产业</span></div><div class="kv num">${money(city.p2_100m * 1e8, est)}</div></div>
              <div class="kpi-card"><div class="kl">${uiIcon("science", "kl-ico", "#5cc8c2")}<span>高校 / 研发</span></div><div class="kv num">${city.universities} 校 · ${money((city.rd_100m_est || 0) * 1e8, true)}</div></div>
            </div>

            <div class="section-title">城邑功能区 (${dists.length})</div>
            <div class="cv-districts-grid">
              ${dists.map((d) => {
                const meta = data.districts.types[d.kind] || {};
                const yieldLabel = {
                  gold: "财赋产出", production: "工造产能", science: "格物科研",
                  culture: "文脉传承", food: "农桑粮产",
                }[d.yield] || d.yield;
                return `
                  <div class="cv-dist-card" ${d.cell != null ? `data-fly-cell="${d.cell}"` : ""}>
                    <div class="cv-dist-kind" style="color:${meta.color || "#d6b162"}">${esc(d.kind_label)}</div>
                    <div class="cv-dist-name">${esc(d.label)}</div>
                    <div style="font-size:11px;color:var(--ink-dim)">主要贡献：${esc(yieldLabel)} · 规模权重 ${d.score}</div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <div>
            <div class="section-title" style="margin-top:0">市民与工种分工 (基于七普学历与三产结构)</div>
            <div class="cv-slots-wrap">
              ${(cit.slots || []).map((s) => `
                <div class="cv-slot-pill">
                  <i class="dot" style="background:${s.color}"></i>
                  <span><strong>${esc(s.label)}</strong> ×${s.slots}</span>
                  <span style="color:var(--ink-dim)">${s.share_pct}% (≈${compact(s.headcount_est)})</span>
                </div>
              `).join("")}
            </div>

            <div class="section-title">下辖区县实查 (${counties.length}) <span style="font-size:10.5px;color:var(--ink-dim)">点击飞往区县</span></div>
            <div style="max-height:310px;overflow-y:auto;border:1px solid var(--border);border-radius:6px">
              <table class="cv-county-table">
                <thead><tr><th>区县</th><th>估算人口</th><th>GDP ${est ? "≈" : ""}</th><th>人均</th><th>面积</th></tr></thead>
                <tbody>
                  ${counties.map((co) => `
                    <tr class="clickable" data-jump-county="${esc(co.adcode)}">
                      <td><strong>${esc(co.name)}</strong> <small style="color:var(--ink-dim)">${esc(co.kind)}</small></td>
                      <td class="num">≈${compact(co.pop)}</td>
                      <td class="num">${money(co.gdp_100m * 1e8, !!co.gdp_estimated)}</td>
                      <td class="num">¥${Math.round(co.gdp_per_capita / 1000) / 10}万</td>
                      <td class="num">${Math.round(co.area_km2)}km²</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  return {
    html,
    mount(modalRoot, app) {
      drawCityPanorama(modalRoot.querySelector("#cityPanoCanvas"), city, prov, data);
      modalRoot.querySelector("#cityViewPicker")?.addEventListener("change", (e) => {
        app.openCityView(e.target.value);
      });
      modalRoot.querySelectorAll("[data-jump-county]").forEach((tr) =>
        tr.addEventListener("click", () => {
          app.closeModal();
          app.focusCounty(tr.dataset.jumpCounty);
        })
      );
      modalRoot.querySelectorAll("[data-fly-cell]").forEach((el) =>
        el.addEventListener("click", () => {
          app.closeModal();
          app.flyToCell(Number(el.dataset.flyCell), 1.8);
        })
      );
    },
  };
}
