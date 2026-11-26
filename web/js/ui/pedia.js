// 《舆图志》Encyclopedia modal: all 16 open-data sources, live SHA-256 checksums, & statistical methodology.
import { compact, esc } from "../format.js";

export function renderPediaModal(data) {
  const src = data.sources;
  return `
    <div class="modal-card">
      <div class="modal-head">
        <h2>《舆图志》· 数据典籍、SHA-256 校验与建模方略</h2>
        <button class="icon-btn" data-close-modal>✕</button>
      </div>
      <div class="modal-body">
        <div class="adv-kpis" style="margin-bottom:12px">
          <div class="kpi-card"><div class="kl">接入权威公开数据源</div><div class="kv num">${src.sources_count} 类</div></div>
          <div class="kpi-card"><div class="kl">覆盖三级行政单元</div><div class="kv num">34 省 · ${data.cities.length} 市 · ${data.counties.length.toLocaleString("zh-CN")} 区县</div></div>
          <div class="kpi-card"><div class="kl">生成前端 JSON 工件</div><div class="kv num">${src.outputs.length + 1} 份 (纯零依赖离线可跑)</div></div>
          <div class="kpi-card"><div class="kl">管线最近构建时间</div><div class="kv" style="font-size:12px">${esc(src.generated.slice(0, 19).replace("T", " "))} UTC</div></div>
        </div>

        <div class="section-title">核心制图与守恒建模方法</div>
        <div class="list-mini" style="margin-bottom:14px">
          ${src.methodology.map((m) => `
            <div class="est-note" style="margin-top:0">
              <strong style="color:var(--gold-bright)">${esc(m.topic)}</strong><br/>${esc(m.detail)}
            </div>
          `).join("")}
        </div>

        <div class="section-title">十六部数据源实录与原始文件 SHA-256 摘要</div>
        <div class="adv-table-wrap" style="max-height:360px">
          <table class="adv-table">
            <thead><tr><th>编号</th><th>数据源与出版方</th><th>版本 / 时相</th><th>用途与许可</th><th>SHA-256 / 缓存体积</th></tr></thead>
            <tbody>
              ${src.sources.map((s) => {
                const f0 = s.sample_files?.[0];
                const sha = f0?.sha256 ? `${f0.sha256.slice(0, 12)}…` : "本地核准统计表";
                return `
                  <tr>
                    <td><code>${esc(s.id)}</code></td>
                    <td><strong>${esc(s.title)}</strong><br/><small style="color:var(--ink-dim)">${esc(s.publisher)}</small></td>
                    <td>${esc(s.vintage || "Latest")}</td>
                    <td>${esc((s.used_for || []).join(" · "))}<br/><small style="color:var(--ink-dim)">${esc(s.license)}</small></td>
                    <td class="num"><code>${esc(sha)}</code><br/><small style="color:var(--ink-dim)">${s.cached_files_count} 文件 / ${compact(s.cached_bytes)} B</small></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
