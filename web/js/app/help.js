// Help modal explaining controls, shortcuts, conservation notation (≈) & Qinglv cartography.

export function renderHelpModal() {
  return `
    <div class="modal-card" style="max-width:740px">
      <div class="modal-head">
        <h2>青绿九州 · 舆图凡例与操作释义</h2>
        <button class="icon-btn" data-close-modal>✕</button>
      </div>
      <div class="modal-body" style="line-height:1.7">
        <p style="margin-top:0;color:var(--gold-bright)">《青绿九州》将北宋《千里江山图》石青石绿矿彩与传统雕版方志美学，与国家统计局、七普、NASA VIIRS/MODIS/MERRA-2、WorldPop 1km、ETOPO1 等 16 类真实公开地理与经济社会数据融为一卷。</p>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kl">鼠标与触控</div><div class="kv" style="font-size:12.5px">左键拖拽平移 · 滚轮顺滑围绕指针放大（最高 200px 微缩箱庭）· 双击拉近 · 点击拾取省/市/县</div></div>
          <div class="kpi-card"><div class="kl">快捷按键</div><div class="kv" style="font-size:12.5px">WASD / 方向键漫游 · +/- 缩放 · L 滤镜 · C 城邑志 · Shift+A/Q 内阁九部 · E 探索器 · R 归位</div></div>
          <div class="kpi-card"><div class="kl">直方图交互刷选</div><div class="kv" style="font-size:12.5px">在左下角滤镜图例直方图拖拽刷选区间，地图将高亮对应六边形单元</div></div>
          <div class="kpi-card"><div class="kl">≈ 模型分解标注</div><div class="kv" style="font-size:12.5px">省级与 67 个主要城市采用公报核定值；其余市县按夜间灯光与人口守恒降尺度并标 ≈</div></div>
        </div>
        <div class="est-note">注：本舆图严格遵循中国领土完整版图口径，右下角附设“南海诸岛（十段线）”框图；所有涉密以外公开数据均可在“舆图志”查验原始来源与 SHA-256 校验摘要。</div>
      </div>
    </div>
  `;
}
