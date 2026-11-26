// Extensions orchestrator wiring Layer Bar, City View, and Cabinet Advisors + Explorer.
import { initLayerBarExtension } from "./layers/index.js";
import { renderCityViewModal } from "./cityView/index.js";
import { renderAdvisorsModal } from "./advisors/index.js";

export function initExtensions(app) {
  initLayerBarExtension(app);

  app.openCityView = (cityAdcode) => {
    let cid = cityAdcode;
    if (!cid) {
      const sel = app.state.selected;
      if (sel?.kind === "city") cid = sel.id;
      else if (sel?.kind === "county") cid = app.data.countyByAd.get(sel.id)?.city_adcode;
      else if (sel?.kind === "province") cid = app.data.citiesByProv.get(sel.id)?.[0]?.adcode;
    }
    const { html, mount } = renderCityViewModal(app.data, cid || "310000");
    app.showModal(html, mount);
  };

  app.openAdvisors = (tabId = "hubu") => {
    const { html, mount } = renderAdvisorsModal(app.data, tabId, app);
    app.showModal(html, mount);
  };
}
