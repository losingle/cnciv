# 青绿九州 (cnciv) 数据契约 (v1)

本文件为 Python 离线数据管线（`pipeline/`）与浏览器端前端（`web/js/`）之间的唯一格式契约。

## 空间基准与六边形约定

- **投影坐标**：中国标准 Albers 等积圆锥投影（`lat1 = 25.0°`, `lat2 = 47.0°`, `lat0 = 35.0°`, `lon0 = 105.0°`），平移为左上角 `(0, 0)`、Y 轴向下、单位为 **map km**。
- **六边形网格**：尖顶（pointy-top）`odd-r` 偏移网格，半径 `R = 25.0 km`（宽 `W = sqrt(3) * R`，行高 `H = 1.5 * R`，单格面积 `≈ 1,623.8 km²`）。一维索引 `index = row * cols + col`。`pipeline/core/hexgrid.py` 与 `web/js/hex.js` 保持逐行数学一致。
- **缺失值约定**：缺失数据一律为 `null`，严禁用 `0` 替代未知值。凡由模型守恒降尺度推算的区县经济字段，在字段定义与 UI 中显式标明 `≈`（估算值）。

---

## 核心 JSON 文件（`web/data/`）

### 1. `world.json`
- `version`: `1`
- `grid`: `{ "radius": 25.0, "cols": int, "rows": int }`
- `width`, `height`, `margin`: float (map km)
- `projection`: `{ "min_x", "max_y", "margin", "lat1", "lat2", "lat0", "lon0" }`
- `owner`: `[int]`（`-1` 水域，`-2` 域外邻国，`>= 0` 对应 `provinces` 下标）
- `county`: `[int]`（对应 `counties` 下标，`-1` 无）
- `elev`: `[int]`（米；海域为负数水深）
- `elev_max`: `[int]`（格内最高高程采样，用于雪峰渲染）
- `water`: `[int]`（`0` 陆地，`1` 深海，`2` 浅海/近岸，`3` 湖泊）
- `relief`: `[int]`（`0` 平原/平地，`1` 丘陵，`2` 山地，`3` 雪峰/高山）
- `cover`: `[int]`（`0` 未知/水域，`1` 落叶阔叶林，`2` 常绿针叶/阔叶林，`3` 混交林，`4` 灌丛荒漠，`5` 草原，`6` 稀疏林草/牧场，`7` 耕地，`8` 湿地，`9` 城镇，`10` 裸岩戈壁，`11` 冰雪冰川）
- `pct`: `{ "forest", "crop", "pasture", "grass", "shrub", "wetland", "developed", "barren" }`（每项为 `[int]` `0..100`）
- `tables`: `{ "water": [...], "relief": [...], "cover": [...] }`
- `provinces`: `[{ "adcode", "abbr", "name", "en" }]`（34 省级行政区）
- `counties`: `[{ "adcode", "name", "prov_adcode", "city_adcode" }]`（2,844+ 县级单元）
- `rivers`: `[{ "name", "en", "rank", "pts": [x0, y0, ...] }]`
- `inset`: `{ "title", "lon_min", "lon_max", "lat_min", "lat_max", "ten_dash": [[lon, lat], ...], "land_polys": [[[lon, lat], ...]], "islands": [{"name", "lon", "lat", "kind"}] }`

### 2. `provinces.json`
与 `world.json` `provinces` 同序（34 项）：
- `adcode`, `abbr`, `name`, `en`, `capital`
- `population`（人）, `pop_2015`, `growth`, `growth_years`
- `gdp`（元人民币）, `gdp_year`, `gdp_by_sector`: `{ "primary", "secondary", "tertiary" }`
- `yields`: `{ "food", "production", "gold", "science", "culture" }`
- `disposable_income`（元）, `urbanization`（0..1）, `rd_gdp_ratio`（0..1）, `grain_tons`, `hospital_beds_per_1k`
- `census`: `{ "age_0_14", "age_15_59", "age_60_plus", "age_65_plus", "college_per_100k", "avg_schooling_years", "sex_ratio" }`
- `land`: `{ "forest", "crop", "grass", "shrub", "wetland", "developed", "barren" }`（0..1）
- `energy`: `{ "unit": "MW", "total", "by_type": {...}, "sites": {...} }`
- `counts`: `{ "cities", "counties", "universities", "scenic_5a", "unesco" }`
- `ranks`: `{ "population", "gdp", "gdp_per_capita", "income", "food", "production", "gold", "science", "culture" }`
- `label`: `{ "x", "y", "angle", "size" } | null`

### 3. `cities.json` & `nation.json`
`cities.json` 按常住人口降序排列（360+ 地级市/直辖市/港澳台核心都市）：
- `id`（6 位 adcode）, `name`, `en`, `full`, `province`（简称）, `prov_adcode`, `metro` (bool), `capital` (bool)
- `x`, `y` (map km), `cell` (陆地格索引)
- `population`, `pop_2015`, `growth`, `growth_years`
- `gdp`（元人民币）, `gdp_estimated` (bool), `gdp_year`, `gdp_by_sector`
- `yields`: `{ "food", "production", "gold", "science", "culture" }`
- `disposable_income`, `urbanization`, `nightlight`, `universities`, `scenic_5a`, `unesco`
- `counties`: `[adcode]`（下辖区县代码列表）
- `footprint`: `[cell]`（都会区覆盖六边形列表）
- `ranks`, `peers`: `[id]`（5 个人口最接近的对标城市）

`nation.json` 含全国总值、`year`、`vintage`、`gdp_vintage`、`yields` 定义数组（5 维：`food` 粮仓、`production` 工造、`gold` 国库 GDP、`science` 格物、`culture` 文脉）与 `sectors` 标签映射。

### 4. `counties.json`（列式存储，2,844+ 区县 × 30+ 列）
- `version`: `1`, `vintage`, `sources`: `[...]`
- `fields`: `[{ "key", "label", "format", "unit", "higher_is", "source", "description", "estimated"?: bool }]`
- `columns`: `[str]`
- `rows`: `[[...]]`（顺序与 `world.json` `counties` 严格一致）

### 5. `lenses.json`
- `vintage`, `groups`: `[{ "id", "name" }]`
- `lenses`: `[{ "id", "group", "name", "icon", "emoji", "unit", "format", "scale": "linear|log", "domain": [min, max], "ramp": [...], "higher_is": "good|bad|neutral", "source", "description", "note", "values": [number|null] }]`（长度等于 `grid.cols * grid.rows`）

### 6. 专题图层与扩展数据（均含 `version: 1`, `vintage`, `sources`）
- `resources.json`：`{ "types": [...], "items": [{ "type", "name", "x", "y", "cell", "value", "detail", "province", "county", "city" }], "summary": { "national", "provinces" } }`
- `infrastructure.json`：`{ "hsr": [[a, b, line_name]], "roads": [[a, b, cls]], "rail": [[a, b, tier]], "ports": [...], "airports": [...] }`
- `wonders.json`：`{ "rules": [...], "wonders": [{ "id", "name", "short", "kind", "rule", "rank", "x", "y", "cell", "province", "county", "city", "metrics", "curated" }] }`
- `projects.json`：`{ "categories": [...], "rules": [...], "projects": [...], "protected": [{ "id", "name", "kind", "cells" }], "provinces": {...} }`
- `trade.json`：`{ "rule", "modes": [...], "zones": {...}, "routes": [{ "id", "from", "to", "from_name", "to_name", "value_100m", "mode", "corridor", "path": [cell, ...] }] }`
- `districts.json`：`{ "rule", "catalog": [...], "cities": { city_id: { "badge", "districts": [...] } } }`
- `citizens.json`：`{ "figures": {...}, "rows": {...}, "groups": {...}, "cities": { city_id: { "workforce": [...], "age": [...], "education": [...] } } }`
- `sources.json`：`[{ "id", "title", "publisher", "homepage", "license", "description", "used_for", "vintage", "files": [{ "file", "url", "sha256", "bytes", "retrieved" }] }]`
