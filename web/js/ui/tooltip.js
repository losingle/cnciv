// Floating hex/county/wonder/lens hover tooltip.
import { compact, esc, money } from "../format.js";

export function initTooltip(el, app) {
  function fmtLens(lens, v) {
    if (v == null || !Number.isFinite(v)) return "无观测值";
    const s = lens.format === "signed1" ? `${v > 0 ? "+" : ""}${v.toFixed(1)}`
      : lens.format?.startsWith("dec") || lens.format?.startsWith("pct") ? v.toFixed(1)
      : Math.round(v).toLocaleString("zh-CN");
    return `${s} ${lens.unit}`;
  }

  return {
    show(clientX, clientY, cell) {
      if (cell < 0) {
        el.classList.add("hidden");
        return;
      }
      const { data, state } = app;
      const world = data.world;
      const ow = world.owner[cell];
      if (ow === -2) {
        el.classList.add("hidden");
        return;
      }

      let html = "";
      if (ow === -1) {
        const wk = world.water[cell];
        const wName = wk === 3 ? "内陆大湖" : wk === 2 ? "近岸浅海大陆架" : "深水海域";
        html = `<div class="tt-title">${wName}</div><div class="tt-row"><span class="tt-k">平均水深</span><span class="tt-v">${world.elev[cell]} m</span></div>`;
      } else {
        const prov = data.provinces[ow];
        const ci = world.county[cell];
        const co = ci >= 0 ? data.counties[ci] : null;
        const citiesHere = data.atCell.cities.get(cell);
        const wondersHere = data.atCell.wonders.get(cell);
        const projHere = data.atCell.projects.get(cell);
        const resHere = data.atCell.resources.get(cell);

        const covName = world.tables.cover.find((t) => t.id === world.cover[cell])?.name || "";
        const relName = world.tables.relief.find((t) => t.id === world.relief[cell])?.name || "";

        html += `<div class="tt-title">${co ? `${esc(co.name)} · ${esc(co.city_name)}` : esc(prov.short)}</div>`;
        html += `<div class="tt-row"><span class="tt-k">所属省区</span><span class="tt-v">${esc(prov.name)}</span></div>`;
        if (co) {
          html += `<div class="tt-row"><span class="tt-k">估算 GDP / 人口</span><span class="tt-v">${money(co.gdp_100m * 1e8, !!co.gdp_estimated)} · ≈${compact(co.pop)}</span></div>`;
          html += `<div class="tt-row"><span class="tt-k">文明指数 / 全国位次</span><span class="tt-v">${co.civ_score != null ? `${co.civ_score.toFixed(1)} 分` : "–"} · GDP #${co.gdp_rank_nat ?? "–"}</span></div>`;
        }
        html += `<div class="tt-row"><span class="tt-k">地貌与高程</span><span class="tt-v">${esc(relName)} · ${esc(covName)} (${world.elev[cell]}m)</span></div>`;

        const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
        if (lens) {
          html += `<div class="tt-row"><span class="tt-k" style="color:var(--gold-bright)">${esc(lens.name)}</span><span class="tt-v" style="color:var(--gold-bright)">${esc(fmtLens(lens, lens.values[cell]))}</span></div>`;
        }
        if (citiesHere?.length) {
          html += `<div class="tt-row"><span class="tt-k">城邑</span><span class="tt-v" style="color:#f5db94">${esc(citiesHere[0].name)}</span></div>`;
        }
        if (wondersHere?.length) {
          html += `<div class="tt-row"><span class="tt-k">奇观遗产</span><span class="tt-v" style="color:#f29e8e">${esc(wondersHere[0].name)}</span></div>`;
        }
        if (projHere?.length) {
          html += `<div class="tt-row"><span class="tt-k">大国工程</span><span class="tt-v" style="color:#7dd3d0">${esc(projHere[0].name)}</span></div>`;
        }
        if (resHere?.length) {
          html += `<div class="tt-row"><span class="tt-k">资源/电厂</span><span class="tt-v">${esc(resHere[0].name)}</span></div>`;
        }
      }

      el.innerHTML = html;
      el.classList.remove("hidden");
      const pad = 14;
      const rw = el.offsetWidth || 220;
      const rh = el.offsetHeight || 90;
      const left = clientX + pad + rw > window.innerWidth ? clientX - rw - pad : clientX + pad;
      const top = clientY + pad + rh > window.innerHeight ? clientY - rh - pad : clientY + pad;
      el.style.left = `${Math.max(8, left)}px`;
      el.style.top = `${Math.max(58, top)}px`;
    },
    hide() {
      el.classList.add("hidden");
    },
  };
}
