// Cabinet Advisors Modal Shell: 9 Chinese Cabinet Ministries + 10th seat Explorer (2,844+ Counties).
import { esc } from "../../format.js";
import { renderHubu } from "./views/hubu.js";
import { renderDuzhi } from "./views/duzhi.js";
import { renderGongbu } from "./views/gongbu.js";
import { renderLibu } from "./views/libu.js";
import { renderGuozijian } from "./views/guozijian.js";
import { renderBingbu } from "./views/bingbu.js";
import { renderSinong } from "./views/sinong.js";
import { renderYichuan } from "./views/yichuan.js";
import { renderTongshang } from "./views/tongshang.js";
import { renderExplorer } from "./views/explorer.js";

const TABS = [
  { id: "hubu", title: "户部 · 民口户籍", sub: "七普结构与增速", fn: renderHubu },
  { id: "duzhi", title: "度支 · 国库财赋", sub: "GDP与财政收入", fn: renderDuzhi },
  { id: "gongbu", title: "工部 · 百工能源", sub: "二产与电力矿藏", fn: renderGongbu },
  { id: "libu", title: "礼部 · 遗产名胜", sub: "世遗/国家公园/5A", fn: renderLibu },
  { id: "guozijian", title: "国子监 · 格物", sub: "研发投入与高校", fn: renderGuozijian },
  { id: "bingbu", title: "兵部 · 大国重器", sub: "航天与超级工程", fn: renderBingbu },
  { id: "sinong", title: "司农 · 沃野粮仓", sub: "粮食林草覆被", fn: renderSinong },
  { id: "yichuan", title: "驿传 · 八纵八横", sub: "高铁港口空港网", fn: renderYichuan },
  { id: "tongshang", title: "通商 · 九州走廊", sub: "40条商路与特高压", fn: renderTongshang },
  { id: "explorer", title: "舆图探索器", sub: "2,844+ 区县散点联动", fn: renderExplorer },
];

export function renderAdvisorsModal(data, initialTab = "hubu", app) {
  let activeId = TABS.some((t) => t.id === initialTab) ? initialTab : "hubu";

  const html = `
    <div class="modal-card">
      <div class="modal-head">
        <h2>内阁九部政要 · 九州统计与 2,844+ 区县探索器</h2>
        <button class="icon-btn" data-close-modal>✕</button>
      </div>
      <div class="modal-body">
        <div class="adv-shell">
          <nav class="adv-nav" id="advNav">
            ${TABS.map((t) => `
              <button class="adv-tab ${t.id === activeId ? "active" : ""}" data-adv-tab="${esc(t.id)}">
                <div><span>${esc(t.title)}</span><small>${esc(t.sub)}</small></div>
              </button>
            `).join("")}
          </nav>
          <section class="adv-main" id="advMain"></section>
        </div>
      </div>
    </div>
  `;

  return {
    html,
    mount(modalRoot) {
      const main = modalRoot.querySelector("#advMain");
      const nav = modalRoot.querySelector("#advNav");

      function showTab(tid) {
        activeId = tid;
        nav.querySelectorAll(".adv-tab").forEach((b) =>
          b.classList.toggle("active", b.dataset.advTab === activeId)
        );
        const tab = TABS.find((t) => t.id === activeId);
        const view = tab.fn(data, app);
        main.innerHTML = view.html;
        if (view.mount) view.mount(main);
      }

      nav.querySelectorAll(".adv-tab").forEach((btn) =>
        btn.addEventListener("click", () => showTab(btn.dataset.advTab))
      );
      showTab(activeId);
    },
  };
}
