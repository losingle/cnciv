# 青绿九州 (cnciv) — 中国真实数据 4X 青绿山水文明舆图

[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-48a29f.svg)](#项目特点)
[![County Coverage](https://img.shields.io/badge/counties-2875%20%C3%97%2055%20cols-d6b162.svg)](#项目特点)
[![Built with Gemini 4](https://img.shields.io/badge/Built%20with-Gemini%204-c63d2d.svg)](#致敬与缘起)

一部**完全从零编写、全栈零外部依赖**的宋画青绿山水风格中国文明交互舆图与微观统计引擎。通过 **Gemini 4** 协同开发，灵感致敬 Andrej Karpathy 的开源美国文明地图 [`usaciv`](https://karpathy.ai/usaciv/)（[原推文](https://x.com/karpathy/status/2125779541952246039)）。

---

## 视觉预览

### 全幅宫廷御制九州总览（宋画鎏金漆器 HUD · 东海八向罗盘 · 丝绢城标）
![青绿九州全景总览](docs/images/overview.jpg)

### 微缩箱庭近景特写（北京紫禁城中轴群 · 长城关隘 · 八纵八横高铁与 25 km 实时比例尺）
![北京近景微缩箱庭](docs/images/beijing.jpg)

### 四栏零重叠协同界面（十八专题滤镜直方图刷选 · 天府四川流光选中 · 方志详查司）
![四栏零重叠交互面板](docs/images/panels.jpg)

---

## 项目特点

- **全栈零第三方依赖**：
  - 数据管线（`pipeline/`）：纯 Python 3.11+ 标准库实现（`dependencies = []`），内置原生 PNG / GeoTIFF / 流式 XLSX 解码器、中国 Albers 等积圆锥投影、25 km 六边形空间索引与并发缓存下载器。
  - 前端引擎（`web/`）：纯原生 ES Modules + HTML5 Canvas 2D 离屏烘培与 60fps 仿射双层渲染 + 定制单线 SVG 图标系统 + CSS，无构建工具、无 npm 包、无外链字体与贴图、无系统彩色 Emoji。
- **全境三级守恒覆盖（含南海诸岛十段线附图）**：
  - 覆盖全国 **34 个省级行政区（含港澳台）· 370 个地级城市 · 2,875 个区县单元 × 55 列微观统计字段**，严格核定守恒（最大省际 GDP 偏差 `0.00 亿`、分产业偏差 `0.13 亿`）。
- **青绿山水 × 御制宋画鎏金漆器 UI**：
  - Chaikin 三轮平滑海岸线与六大湖泊、世界坐标锚定跨格农田/梯田/青绿披麻皴山脉、34 省外围柔暗流光虚线聚焦、`5` 级伪等距 3D 城邑天际线（北京中轴紫禁城与东方明珠）、61 处世界遗产与 20 项大国重器独立精灵、八纵八横高铁与 40 条商贸走廊。
- **深度数据分析与片花宣传引擎**：
  - **18 种专题滤镜**（人口/GDP/夜间灯光/研发强度/清能占比/海拔/气候等，支持直方图双向拖拽刷选）、**内阁九部政要榜**、**城邑志**、**2,875 区县探索器**（可框选散点图与表格/地图联动）。
  - 内置 **1080p 60fps D 宫五声配乐宣传片工坊**（`/dev/trailer.html` 浏览器交互导出，或运行 `node tools/render_promo.mjs` 无头 Chrome + FFmpeg 自动化渲染 60fps 成片）。

---

## 致敬与缘起

本项目参考并受启发于 Andrej Karpathy 发布的 [usaciv（美国真实数据文明地图）](https://x.com/karpathy/status/2125779541952246039)，在结合中国公开统计公报、地理高程（ETOPO1）、土地覆被（MODIS）、夜间灯光（VIIRS）、人口格网（WorldPop）与标准行政区划的基础上，通过 **Gemini 4** 从零完成数据管线、程序化青绿山水 Canvas 渲染引擎、鎏金漆器交互界面与全自动 60fps 宣传短片制作。

---

## 快速开始

需安装 [uv](https://docs.astral.sh/uv/)（用于管理 Python 3.11+ 环境）：

```bash
# 1. 启动本地静态预览服务器（默认 http://127.0.0.1:8765）
uv run python -m pipeline serve --port 8765

# 2. 数据质量门禁与守恒核验
uv run python -m pipeline check

# 3. 运行单元测试
uv run python -m unittest discover -s tests -v

# 4. 从公共数据源重新拉取、构建并校验（可选）
uv run python -m pipeline all

# 5. 打包可部署静态压缩包（输出至 dist/cnciv-web.zip）
uv run python -m pipeline package

# 6. 无头 Chrome + FFmpeg 渲染 1080p 60fps 宣传短片（需本机 Chrome/Edge 与 ffmpeg）
node tools/render_promo.mjs
```

---

## 许可协议

详见 [LICENSE](LICENSE)。公开统计与遥感数据源口径及 SHA-256 校验记录详见前端「舆图志」与 [docs/SOURCES.md](docs/SOURCES.md) / `web/data/sources.json`。
