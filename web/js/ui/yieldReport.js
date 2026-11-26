// National Yield Report modal summarizing China 2024 outputs & leading provinces/cities/counties.
import { compact, esc, money, pct } from "../format.js";
import { uiIcon } from "./icon.js";

export function renderYieldReportModal(data) {
  const nat = data.nation.stats;
  const provsTop = [...data.provinces].sort((a, b) => b.gdp_100m - a.gdp_100m).slice(0, 10);
  const countiesTop = [...data.counties].sort((a, b) => b.gdp_100m - a.gdp_100m).slice(0, 12);
  const s1 = nat.primary_100m / nat.gdp_100m;
  const s2 = nat.secondary_100m / nat.gdp_100m;
  const s3 = nat.tertiary_100m / nat.gdp_100m;

  return `
    <div class="modal-card">
      <div class="modal-head">
        <h2>中华人民共和国 2024 国情总览 · 五维产出详表</h2>
        <button class="icon-btn" data-close-modal>✕</button>
      </div>
      <div class="modal-body">
        <div class="adv-kpis" style="margin-bottom:12px">
          <div class="kpi-card"><div class="kl">${uiIcon("gold", "kl-ico", "#e8c25a")}<span>国内生产总值 (GDP)</span></div><div class="kv num" style="color:#e5be53">${money(nat.gdp_100m * 1e8)}</div></div>
          <div class="kpi-card"><div class="kl">${uiIcon("demo", "kl-ico", "#b9ccbe")}<span>全国常住人口</span></div><div class="kv num">${compact(nat.pop_10k * 1e4)} 人</div></div>
          <div class="kpi-card"><div class="kl">${uiIcon("food", "kl-ico", "#86c46a")}<span>粮食总产量</span></div><div class="kv num" style="color:#7bb661">${compact(nat.grain_10kt * 1e4)} 吨</div></div>
          <div class="kpi-card"><div class="kl">${uiIcon("science", "kl-ico", "#5cc8c2")}<span>全社会 R&D 经费</span></div><div class="kv num" style="color:#4ea5a3">${money(nat.rd_100m * 1e8)} (${pct(nat.rd_intensity, 2)})</div></div>
          <div class="kpi-card"><div class="kl">${uiIcon("urban", "kl-ico", "#df964c")}<span>城镇化率 / 人均可支配收入</span></div><div class="kv num">${pct(nat.urbanization)} · ¥${nat.disposable_income.toLocaleString("zh-CN")}</div></div>
        </div>

        <div class="section-title">三次产业结构（2024 官方核算口径）</div>
        <div class="sector-bar">
          <div style="width:${(s1 * 100).toFixed(1)}%;background:#7bb661"></div>
          <div style="width:${(s2 * 100).toFixed(1)}%;background:#d88d42"></div>
          <div style="width:${(s3 * 100).toFixed(1)}%;background:#4ea5a3"></div>
        </div>
        <div class="sector-legend" style="margin-bottom:14px">
          <span><i class="dot" style="background:#7bb661"></i>第一产业 ${money(nat.primary_100m * 1e8)} (${pct(s1)})</span>
          <span><i class="dot" style="background:#d88d42"></i>第二产业 ${money(nat.secondary_100m * 1e8)} (${pct(s2)})</span>
          <span><i class="dot" style="background:#4ea5a3"></i>第三产业 ${money(nat.tertiary_100m * 1e8)} (${pct(s3)})</span>
        </div>

        <div class="exp-split">
          <div>
            <div class="section-title">省级 GDP 十强（官方公布）</div>
            <div class="adv-table-wrap">
              <table class="adv-table">
                <thead><tr><th>#</th><th>省区市</th><th>GDP</th><th>人口</th><th>R&D强度</th></tr></thead>
                <tbody>
                  ${provsTop.map((p, i) => `
                    <tr data-jump-prov="${esc(p.adcode)}">
                      <td>${i + 1}</td>
                      <td><strong>${esc(p.short)}</strong></td>
                      <td>${money(p.gdp_100m * 1e8)}</td>
                      <td>${compact(p.pop_10k * 1e4)}</td>
                      <td>${pct(p.rd_intensity, 2)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div class="section-title">县区经济活力前列（含模型估算 ≈）</div>
            <div class="adv-table-wrap">
              <table class="adv-table">
                <thead><tr><th>#</th><th>区县</th><th>所属地市</th><th>估算 GDP</th><th>人均 GDP</th></tr></thead>
                <tbody>
                  ${countiesTop.map((c, i) => `
                    <tr data-jump-county="${esc(c.adcode)}">
                      <td>${i + 1}</td>
                      <td><strong>${esc(c.name)}</strong></td>
                      <td>${esc(c.city_name)} · ${esc(c.prov_name)}</td>
                      <td>${money(c.gdp_100m * 1e8, !!c.gdp_estimated)}</td>
                      <td>¥${c.gdp_per_capita.toLocaleString("zh-CN")}</td>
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
}
