// Full-bleed Sovereign Lacquerware Topbar: 2x2 Seal, Hairline-Divided 5 Yields, Full Search, & Minimalist Actions.
import { ICONS } from "../icons.js";
import { uiIcon } from "./icon.js";
import { buildSearchIndex } from "../app/search.js";
import { compact, esc, money } from "../format.js";

export function initTopbar(el, app) {
  const { data } = app;
  const nat = data.nation.stats;
  const search = buildSearchIndex(data);

  const yields = [
    { key: "food", color: "#86c46a", label: "粮产", val: `${compact(nat.grain_10kt * 1e4)}吨` },
    { key: "production", color: "#df964c", label: "二产", val: money(nat.secondary_100m * 1e8) },
    { key: "gold", color: "#e8c25a", label: "全国GDP", val: money(nat.gdp_100m * 1e8) },
    { key: "science", color: "#5cc8c2", label: "研发经费", val: money(nat.rd_100m * 1e8) },
    { key: "culture", color: "#d97866", label: "世遗/5A", val: `${data.wonders.summary.unesco}/${data.wonders.summary.scenic_5a}` },
  ];

  el.innerHTML = `
    <div class="brand-block" id="brandHomeBtn" title="归位九州全图 (R)">
      <div class="brand-seal" aria-hidden="true"><span>青</span><span>绿</span><span>九</span><span>州</span></div>
      <div class="brand-text">
        <h1>中国文明舆图</h1>
        <span>${data.nation.counts.counties.toLocaleString("zh-CN")} 区县 · 2024 核定</span>
      </div>
    </div>

    <div class="yield-strip" id="yieldStrip" title="点击展开 2024 国情五维产出详表">
      ${yields.map((y) => `
        <button class="yield-chip" data-open-yields>
          <span class="yield-badge" style="--yc:${y.color}">${uiIcon(y.key, "yield-ico")}</span>
          <div><div class="yv">${y.val}</div><div class="yl">${y.label}</div></div>
        </button>
      `).join("")}
    </div>

    <div class="search-wrap">
      <span class="search-icon">${ICONS.search}</span>
      <input id="globalSearchInput" class="search-input" type="text" autocomplete="off" placeholder="搜省市区、奇观…" />
      <kbd class="search-kbd" title="快捷键 /">/</kbd>
      <button id="searchClearBtn" class="search-clear hidden" title="清空">✕</button>
      <div id="searchDropdown" class="search-dropdown hidden"></div>
    </div>

    <div class="top-actions">
      <button class="hud-btn" id="toggleLensBtn" title="开关滤镜书卷 (L)">${ICONS.layers}<span>滤镜</span></button>
      <button class="hud-btn" id="openAdvisorsBtn" title="内阁九部榜单 (Shift+A / Q)">${ICONS.advisors}<span>内阁九部</span></button>
      <button class="hud-btn" id="openExplorerBtn" title="2,875 区县探索器 (E)">${ICONS.explorer}<span>区县探索</span></button>
      <button class="hud-btn" id="openCityViewBtn" title="打开当前城邑志 (C)">${ICONS.city}<span>城邑志</span></button>
      <button class="hud-btn" id="openPediaBtn" title="数据来源、SHA-256 校验与模型说明">${ICONS.book}<span>舆图志</span></button>
      <span class="act-sep" aria-hidden="true"></span>
      <button class="hud-btn hud-icon-only" id="snapBtn" title="导出高清 PNG 舆图">${ICONS.camera}</button>
      <button class="hud-btn hud-icon-only" id="helpBtn" title="图例与快捷操作">${ICONS.help}</button>
    </div>
  `;

  el.querySelector("#brandHomeBtn").addEventListener("click", () => app.resetCamera());
  el.querySelectorAll("[data-open-yields]").forEach((btn) =>
    btn.addEventListener("click", () => app.openYieldReport())
  );
  el.querySelector("#toggleLensBtn").addEventListener("click", () => app.toggleLensDrawer());
  el.querySelector("#openAdvisorsBtn").addEventListener("click", () => app.openAdvisors("hubu"));
  el.querySelector("#openExplorerBtn").addEventListener("click", () => app.openAdvisors("explorer"));
  el.querySelector("#openCityViewBtn").addEventListener("click", () => app.openCityView());
  el.querySelector("#openPediaBtn").addEventListener("click", () => app.openPedia());
  el.querySelector("#snapBtn").addEventListener("click", () => app.exportPng());
  el.querySelector("#helpBtn").addEventListener("click", () => app.openHelp());

  const input = el.querySelector("#globalSearchInput");
  const clearBtn = el.querySelector("#searchClearBtn");
  const kbdHint = el.querySelector(".search-kbd");
  const drop = el.querySelector("#searchDropdown");
  let results = [];
  let activeIdx = -1;

  function syncClearUi() {
    const has = !!input.value.trim();
    clearBtn.classList.toggle("hidden", !has);
    kbdHint.classList.toggle("hidden", has);
  }

  function renderDrop() {
    if (!results.length) {
      drop.classList.add("hidden");
      drop.innerHTML = "";
      return;
    }
    drop.classList.remove("hidden");
    drop.innerHTML = results.map((r, idx) => `
      <div class="search-item ${idx === activeIdx ? "active" : ""}" data-idx="${idx}">
        <div>
          <span class="sname">${esc(r.full || r.name)}</span>
          <div class="smeta">${esc(r.sub)}</div>
        </div>
        <span class="skind">${esc(r.kindLabel)}</span>
      </div>
    `).join("");
    drop.querySelectorAll(".search-item").forEach((node) => {
      node.addEventListener("mousedown", (e) => {
        e.preventDefault();
        pick(Number(node.dataset.idx));
      });
    });
  }

  function pick(idx) {
    const r = results[idx];
    if (!r) return;
    drop.classList.add("hidden");
    input.value = r.full || r.name;
    syncClearUi();
    if (r.kind === "province") app.focusProvince(r.id);
    else if (r.kind === "city") app.focusCity(r.id);
    else if (r.kind === "county") app.focusCounty(r.id);
    else if (r.kind === "wonder") app.focusSpecial("wonder", r.item);
    else if (r.kind === "project") app.focusSpecial("project", r.item);
  }

  input.addEventListener("input", () => {
    const q = input.value.trim();
    syncClearUi();
    results = search(q, 18);
    activeIdx = results.length ? 0 : -1;
    renderDrop();
  });

  input.addEventListener("focus", () => {
    kbdHint.classList.add("hidden");
    if (input.value.trim()) {
      results = search(input.value, 18);
      activeIdx = results.length ? 0 : -1;
      renderDrop();
    }
  });

  input.addEventListener("blur", () => {
    setTimeout(() => drop.classList.add("hidden"), 150);
    syncClearUi();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % results.length;
      renderDrop();
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + results.length) % results.length;
      renderDrop();
    } else if (e.key === "Enter" && results.length) {
      e.preventDefault();
      pick(Math.max(0, activeIdx));
    } else if (e.key === "Escape") {
      drop.classList.add("hidden");
      input.blur();
    }
  });

  clearBtn.addEventListener("click", () => {
    input.value = "";
    syncClearUi();
    results = [];
    renderDrop();
  });
}
