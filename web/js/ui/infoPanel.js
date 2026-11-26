// Right inspector panel coordinating County / City / Province / Wonder / Mega-Project inspection.
import { esc } from "../format.js";
import { renderProvinceDetail } from "./provincePanel.js";
import { renderCityDetail } from "./cityPanel.js";
import { renderCountyDetail } from "./countyPanel.js";

export function initInfoPanel(el, app) {
  function bindInner() {
    el.querySelectorAll("[data-jump-prov]").forEach((n) =>
      n.addEventListener("click", () => app.focusProvince(n.dataset.jumpProv))
    );
    el.querySelectorAll("[data-jump-city]").forEach((n) =>
      n.addEventListener("click", () => app.focusCity(n.dataset.jumpCity))
    );
    el.querySelectorAll("[data-jump-county]").forEach((n) =>
      n.addEventListener("click", () => app.focusCounty(n.dataset.jumpCounty))
    );
    el.querySelectorAll("[data-open-cityview]").forEach((n) =>
      n.addEventListener("click", () => app.openCityView(n.dataset.openCityview))
    );
    el.querySelectorAll("[data-compare-add]").forEach((n) =>
      n.addEventListener("click", () => app.pinCompare(n.dataset.compareKind, n.dataset.compareAdd))
    );
    el.querySelectorAll("[data-compare-open]").forEach((n) =>
      n.addEventListener("click", () => app.openCompare(n.dataset.compareKind, n.dataset.compareOpen))
    );
    el.querySelectorAll("[data-switch-kind]").forEach((n) =>
      n.addEventListener("click", () => {
        const k = n.dataset.switchKind;
        const id = n.dataset.switchId;
        if (k === "county") app.selectEntity("county", id, false);
        else if (k === "city") app.selectEntity("city", id, false);
        else if (k === "province") app.selectEntity("province", id, false);
      })
    );
    const closeBtn = el.querySelector("#closeInfoPanelBtn");
    if (closeBtn) closeBtn.addEventListener("click", () => app.clearSelection());
  }

  return {
    update() {
      const sel = app.state.selected;
      if (!sel) {
        el.classList.add("hidden");
        document.body.classList.remove("inspector-open");
        return;
      }
      el.classList.remove("hidden");
      document.body.classList.add("inspector-open");

      const { data } = app;
      let bodyHtml = "";
      let tabsHtml = "";

      if (sel.kind === "county" || sel.kind === "city" || sel.kind === "province") {
        // Resolve unified triad context when clicking anywhere in China
        let county = sel.kind === "county" ? data.countyByAd.get(sel.id) : null;
        let city = sel.kind === "city" ? data.cityByAd.get(sel.id) : (county ? data.cityByAd.get(county.city_adcode) : null);
        let prov = sel.kind === "province" ? data.provByAd.get(sel.id) : (city ? data.provByAd.get(city.prov_adcode) : null);

        if (!city && sel.kind === "province" && prov) {
          const pc = data.citiesByProv.get(prov.adcode);
          if (pc?.length) city = pc[0];
        }
        if (!county && city) {
          const cc = data.countiesByCity.get(city.adcode);
          if (cc?.length) county = cc[0];
        }

        tabsHtml = `
          <div class="exp-seg" style="margin-bottom:8px">
            ${county ? `<button class="${sel.kind === "county" ? "active" : ""}" data-switch-kind="county" data-switch-id="${esc(county.adcode)}">区县 · ${esc(county.name)}</button>` : ""}
            ${city ? `<button class="${sel.kind === "city" ? "active" : ""}" data-switch-kind="city" data-switch-id="${esc(city.adcode)}">地市 · ${esc(city.short)}</button>` : ""}
            ${prov ? `<button class="${sel.kind === "province" ? "active" : ""}" data-switch-kind="province" data-switch-id="${esc(prov.adcode)}">省域 · ${esc(prov.short)}</button>` : ""}
          </div>
        `;
        if (sel.kind === "county" && county) bodyHtml = renderCountyDetail(county, data);
        else if (sel.kind === "city" && city) bodyHtml = renderCityDetail(city, data);
        else if (prov) bodyHtml = renderProvinceDetail(prov, data);
      } else if (sel.kind === "wonder" && sel.item) {
        const w = sel.item;
        bodyHtml = `
          <div class="entity-header">
            <div><h3 class="entity-title">${esc(w.name)}</h3><div class="entity-sub">中华奇观 · ${esc(w.province || "")} · (${w.lon}°, ${w.lat}°)</div></div>
            <span class="cv-badge">${w.kind === "national_park" ? "国家公园" : w.kind === "modern" ? "现代奇迹" : "世界/人文奇观"}</span>
          </div>
          <p style="font-size:13px;line-height:1.65">${esc(w.note || w.desc || "")}</p>
        `;
      } else if (sel.kind === "project" && sel.item) {
        const mp = sel.item;
        bodyHtml = `
          <div class="entity-header">
            <div><h3 class="entity-title">${esc(mp.name)}</h3><div class="entity-sub">大国重器 · ${esc(mp.province || "")} · (${mp.lon}°, ${mp.lat}°)</div></div>
            <span class="cv-badge">${esc(mp.category_label)}</span>
          </div>
          <p style="font-size:13px;line-height:1.65">${esc(mp.detail || "")}</p>
        `;
      }

      el.innerHTML = `
        <div class="drawer-head">
          <h2>方志详查司</h2>
          <button class="icon-btn" id="closeInfoPanelBtn" title="关闭">✕</button>
        </div>
        <div class="info-scroll">
          ${tabsHtml}
          ${bodyHtml}
        </div>
      `;
      bindInner();
    },
  };
}
