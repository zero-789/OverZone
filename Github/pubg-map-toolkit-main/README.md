# 🗺️ pubg-map-toolkit

**PUBG 战术地图辅助工具** — 9 张高清主图（瓦片化）、点位标注、左键测距、卡拉金地下隧道连通性标注。本地运行，无需联网。

---
访问：

- **https://pubg-map-toolkit.pages.dev**
- **https://atlas-pubg-map-toolkit-d9eapqed172705a.webapps.tcloudbase.com**
---

## ✨ 特性

- 🗺 **九张高清地图**：艾伦格 / 米拉玛 / 维寒迪 / 泰戈 / 帝斯顿 / 荣都 / 帕拉莫 / 萨诺 / 卡拉金，8192² 清晰度，瓦片金字塔 z0–z5 本地加载。
- 📍 **点位标注**：默认显示「密室」等；维寒迪额外显示熊洞；卡拉金默认显示地下隧道入口（地下室）。
- 🕳 **卡拉金地下隧道连通性**：半透明青色多边形标注 22 个隧道入口及其「内部空间 / 相通网络」，数据源自 pubgresource。
- 📏 **左键测距**：左键标记测距点、点同处取消、右键清除，并按各图真实尺寸（km）换算距离。
- 🔒 **开发者功能**：密码保护（仅存 SHA-256 加盐哈希），可添加点位、管理点位类型、撤销 / 清空，点位保存到项目文件 `points.js`。

---

## 📸 预览

![运行预览](preview.jpg)

---

## 🚀 快速开始（一键运行）

**普通用户**：从 **GitHub Releases** 下载最新「一键运行包」`pubg-map-toolkit-<版本>.zip`，
解压后**双击 `start_tool.bat`**，服务器启动后自动打开浏览器（http://127.0.0.1:8123）。
需本机装有 Python 3.8+（安装时勾选 *Add python.exe to PATH*）。

**开发者 / 从源码跑**：

```bash
python server.py                       # 打开 http://127.0.0.1:8123
python server.py 9000                  # 自定义端口
python server.py 8123 --open           # 启动后自动打开浏览器
```

> **提示**：通过 `server.py` 访问才能**保存**点位（服务端把数据写入项目文件 `points.js`）。
> 直接双击 `index.html` 只能**查看**点位，无法保存修改。
> 点位随项目文件夹一起分享：把整个目录拷给别人，对方打开即可看到全部点位。

---

## 🗂 地图列表

| 地图 | 面积 (km²) |
| --- | :---: |
| 艾伦格 Erangel | 8 * 8 |
| 米拉玛 Miramar | 8 * 8 |
| 泰戈 Taego | 8 * 8 |
| 帝斯顿 Deston | 8 * 8 |
| 荣都 Rondo | 8 * 8 |
| 维寒迪 Vikendi | 8 * 8 |
| 萨诺 Sanhok | 4 * 4 |
| 帕拉莫 Paramo | 3 * 3 |
| 卡拉金 Karakin | 2 * 2 |

---

### 说明：地图素材不在本仓库

地图**瓦片（`tiles/`）与高清源图（`map/`）体积大**（约 650MB+，且有超过 GitHub
100MB 单文件上限的 PNG），因此**未提交到本仓库**（见 `.gitignore`）。获取瓦片方式：

1. **GitHub Releases 一键运行包**（已内置全部瓦片，推荐）；
2. 自己用 `python tile_gen.py` 从 `map/` 高清图重新生成 `tiles/`。

> 克隆本仓库后若缺少 `tiles/`，页面可打开但地图为空白，属正常——请按上面任一种方式补齐瓦片。

---

## ☁️ 部署为在线只读站点（纯静态，推荐腾讯云 CloudBase）

在线版定位为**只读展示**：点位编辑在**本地**用 `python server.py` 完成（写入 `src/points.js`），
部署站点只展示 `points.js` 里已存在的点位（`/api/points` 不存在时前端自动回退此数据）。
因此部署物**不含任何服务端代码**，可直接丢到任意纯静态托管。

**瓦片**：512px / WebP 小瓦片（每张约 6–8KB，比原 256px JPG 少约 4 倍请求、字节大减），
用 `tile_gen.py` 生成，先在本地合成部署目录再上传：

```bash
python tools/tile_gen.py            # 生成 tiles/（512px WebP；需 Pillow）
python tools/prepare_pages.py       # 合成 pages-release/（src/ + tiles/，纯静态）
```

**腾讯云 CloudBase（大陆访问快，推荐）**：
1. 把 `pages-release/` 的内容放进仓库的 `site/` 子目录（构建产物目录用相对路径 `site`，避开 CLI 把根目录 `/` 当系统根去扫 `/proc` 的 bug）；
2. 云开发控制台 → 静态网站托管 → 新建部署 → Git 仓库，选仓库与分支；
3. 构建命令留空（纯静态），构建产物目录填 `site`，部署路径填 `/`（代码已默认相对路径，子路径亦可）；
4. 部署后得到形如 `https://<服务>-<环境id>…tcloudbase.com` 的**测试域名**——仅供测试，正式公开需绑定自定义域名（需 ICP 备案）。

**Cloudflare Pages（免费、海外快，大陆较慢）**：
```bash
python tools/prepare_pages.py
wrangler pages deploy pages-release --project-name=pubg-map-toolkit
```

> 说明：
> - 瓦片在 `tiles/`（不入仓库），必须先 `prepare_pages.py` 合成部署目录再上传。
> - 深层路径 `/tiles/...` 需站点部署在**域名根**；部署在子路径时需把代码里的绝对路径改为相对路径（代码已默认相对）。
> - **Gitee Pages 已于 2024 年停服**，不再支持。
> - 本地 `server.py` 编辑点位随后重新部署即可更新线上内容。

---

## 🔐 开发者功能（密码保护）

侧栏「开发者选项」需要输入开发者密码才能进入编辑模式（密码由项目维护者保管），
代码中只保存密码的 **SHA-256 加盐哈希**，不存明文。

**流程**：解锁 → 开启「点位采集模式」→ 选择点位类型 → 左键点击地图添加 → 每次操作自动写入 `points.js`。
点击已有点位可删除，支持撤销 / 清空本地图。

---

## 🔁 重新生成数据

```bash
python tools/gen_data.py          # 生成 data.js（地图元数据 + 点位类型定义）
python tools/tile_gen.py          # 将 map/ 下大图切为 tiles/ 瓦片
python tools/release-pack.py      # 打「一键运行包」dist/pubg-map-toolkit-<版本>.zip（作 GitHub Release 附件）
```

---

## 📁 目录结构

`src/` 存放全部前端源码（Web 应用根，`server.py` 直接伺服）；开发 / 维护脚本在 `tools/`；
大体积地图素材（`map/`、`tiles/`、`data/` 参考截图）不入仓库，随一键运行包一起分发：

```
pubg-map-toolkit/
├─ src/                  前端源码（Web 应用根）
│  ├─ index.html / app.js / styles.css
│  ├─ data.js / points.js / karakin_tunnels.js
│  └─ Icon / vendor / avatars      运行资源
├─ functions/api/points.js  Cloudflare Pages Function（部署时读写 KV 存点位）
├─ wrangler.toml         Cloudflare Pages 配置（绑定点位 KV namespace）
├─ server.py             本地服务器（服务 src/，保存点位到 src/points.js）
├─ start_tool.bat        一键启动（Windows）
├─ map / tiles           高清源图与瓦片（大，不入仓库，见 .gitignore）
├─ tools/                开发/维护脚本
│  ├─ gen_data.py        生成 src/data.js
│  ├─ tile_gen.py        由 map/ 生成 tiles/
│  ├─ release-pack.py    打一键运行包到 dist/
│  ├─ prepare_pages.py   合成 Cloudflare Pages 部署目录 pages-release/
│  └─ export_kv_bulk.py  导出初始点位为 KV 导入 JSON（kv bulk put）
├─ pages-release/        Pages 部署目录（脚本生成，不入仓库）
└─ dist/                 一键运行包 / KV 导入 JSON 输出（不入仓库）
```

---

## 🔗 数据来源

- 🗺 **地图资源**：来自官方素材仓库 [pubg/api-assets](https://github.com/pubg/api-assets)（按需瓦片化处理为 z0–z5 金字塔）。
- 📍 **点位参考**：
  - [pubgmap.top/map_biubiu](https://pubgmap.top/map_biubiu)
  - [kampfkarten.de](https://kampfkarten.de/)
  - [pubgresource.com/maps/karakin](https://pubgresource.com/maps/karakin)

---

## 📄 License

见 [`LICENSE`](LICENSE)。

> 本工具与 PUBG: Battlegrounds、PUBG Studios、Krafton Inc. 无任何隶属关系，商标与版权均归各自所有。