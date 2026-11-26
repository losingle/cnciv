// Window-level extension & inspection API (window.CNCIV).

export function createPublicApi(app) {
  const api = {
    get state() {
      return app.state;
    },
    get data() {
      return app.data;
    },
    get cam() {
      return app.cam;
    },
    get layers() {
      return app.layerRegistry;
    },
    registerExtension(ext) {
      app.extensions.push(ext);
      if (ext.init) ext.init(app);
    },
    setLens(lensId) {
      app.selectLens(lensId);
    },
    setBrushRange(range) {
      app.setBrushRange(range, true);
    },
    getLensCount() {
      return app.data.lenses.length;
    },
    openCompare(kind = "city", idA, idB) {
      app.openCompare(kind, idA, idB);
    },
    focusComparePair(kind, idA, idB) {
      app.focusComparePair(kind, idA, idB);
    },
    clearSelection() {
      app.clearSelection();
    },
    selectCounty(adcodeOrIdx) {
      app.focusCounty(adcodeOrIdx);
    },
    selectCity(adcodeOrIdx) {
      app.focusCity(adcodeOrIdx);
    },
    selectProvince(adcodeOrIdx) {
      app.focusProvince(adcodeOrIdx);
    },
    flyToCell(cell, scale = 1.65) {
      app.flyToCell(cell, scale);
    },
    flyTo(x, y, scale, ms = 680) {
      app.cam.flyTo(x, y, scale, ms);
      app.renderer.requestDraw();
    },
    resetCamera(ms = 520) {
      app.resetCamera(ms);
    },
    getStats() {
      return app.renderer.getStats();
    },
    openAdvisors(tabId = "hubu") {
      app.openAdvisors(tabId);
    },
    openCityView(cityAdcode) {
      app.openCityView(cityAdcode);
    },
    setBrushHighlight(items, kind = "county") {
      app.setHighlight(items, kind);
    },
    on(evt, fn) {
      app.events.on(evt, fn);
    },
  };
  window.CNCIV = api;
  return api;
}
