# continue-learning（持续学习）

**给 AI agent 加一个「记得住」的学习层。** 对话里学会的东西，不随对话结束消失。

- 状态在本地：卡片、复习、笔记都落在你的工作区目录；
- 判分交给 agent：四键（没想起来 / 有点卡 / 想起来了 / 太熟了），不做考试；
- 调度交给 FSRS：下次什么时候该复习，由间隔重复算法决定；
- 不联网、不上传、不读对话正文。

> 状态：`0.5.1`（冻结期；检索 / 评测 / 可观测与 v5 面板改版已发版）。42 个工具、9 个屏、2 个入口；379 条本地测试通过。

## 安装与升级

- **插件市场（推荐）**：DSH → 插件市场 → 搜索「持续学习 / continue-learning」→ 安装 → 重载插件。
- **本地包**：`npm pack` 后在 DSH 插件页选择本地包安装；也可把本仓库按 DSH 插件开发文档接入本地插件目录。
- **升级**：市场内更新后重载插件即可；学习数据、目标与页面都在工作区 `.continue-learning/`，升级不迁移、不丢；跨 `schemaVersion` 时自动迁移并备份。
- **卸载**：移除插件不会删除任何工作区的学习数据。

## 30 秒上手

1. 安装插件（DSH 插件市场搜索「持续学习」，或从 [Releases](../../releases) 取包安装）；
2. 打开一个工作区，输入框左侧点亮「学习」开关——首次真正使用时会在这里惰性创建 `.continue-learning/`；
3. 在对话里直接说：**「我想学 X」**（或「开始学习」「今天过 5 张」）；
4. agent 会先问你三个问题（学什么、怎么算学完、每周几分钟），然后建卡、带你过第一轮；
5. 界面上看两处：会话顶部「持续学习」页签、右侧栏「持续学习」面板——同一个工作台，9 个屏、中英双语可切换。

第一轮跑完你会看到：今日建议（几张、几分钟、为什么）、四键复习、收尾（今天串起了什么 + 下次从哪开始）。

## 它怎么工作

```mermaid
flowchart LR
  U[你说想学什么] --> G[目标三问]
  G --> D[起点诊断]
  D --> P[计划：单元/关卡]
  P --> T[今日建议 + 出卡]
  T --> R[四键复习]
  R --> F[收尾：串起什么 / seed]
  F --> S[阶段回顾]
  F --> C[沉淀：知识页 / 想法]
  C -.沉淀反哺.-> R
```

- **一张卡必须能溯源**：来自对话、代码、页面或文章，无来源写 `self`；
- **一页一概念**：知识页有草稿/发布、修订历史与行级 diff；
- **九步自检**：`cl_loop_check` 回读工作区，告诉你闭环走到哪一步、缺哪步；
- **轻游戏化**：连续天数（带宽限）、单元进度、每日一句理由；没有排行榜、金币、扣分或断签惩罚。
- **外观与主题**：9 套主题 + 自定义配色 + 背景图；深浅跟随 DSH；中英双语即时切换；设置全部是全局的。
- **插件运行日志**：默认关闭，开启后写 `~/.continue-learning/log.jsonl`（512KB 轮转、保留 7 天），可在全局设置导出，不含对话正文。
- **知识页**：Markdown 渲染（表格 / 任务列表 / 代码 / 工作区图片，含 SVG/PNG 与必要时 GIF 动图）、可点击 `[[slug]]`/反链、知识关系数据视图（图谱可视化请导出知识包后在 Obsidian 查看）、修订历史行级 diff、OKF 知识包增量导出（manifest 记录与冲突保护，`force`/`prune` 可控）与知识健康检查（含磁盘投影）；图文并茂规范要求每个小点尽可能配图示与统一 Python 伪代码；面板只读，起草/发布/合并都在对话里经 `cl_page_*` 完成。

## 界面

演示工作区 `demo-project` 的真机截图（13 屏深色 + 浅色一组，完整截图见 `docs/screenshots/`；不含设置页与真实学习数据）：

**深色主题**

![启动](docs/screenshots/01-start-dark.jpg)

![路径](docs/screenshots/02-path-dark.jpg)

![今天](docs/screenshots/03-today-dark.jpg)

![待复习](docs/screenshots/04-review-dark.jpg)

![错题](docs/screenshots/05-errors-dark.jpg)

![趋势](docs/screenshots/06-trends-dark.jpg)

![知识库](docs/screenshots/07-knowledge-pages-dark.jpg)

![知识页详情](docs/screenshots/08-knowledge-page-detail-dark.jpg)

![想法](docs/screenshots/12-ideas-dark.jpg)

![收尾](docs/screenshots/13-finish-dark.jpg)

**浅色主题**

![浅色启动](docs/screenshots/01-start-light.jpg)

![浅色路径](docs/screenshots/02-path-light.jpg)

![浅色今天](docs/screenshots/03-today-light.jpg)

![浅色知识库](docs/screenshots/07-knowledge-pages-light.jpg)

![浅色收尾](docs/screenshots/13-finish-light.jpg)

## 数据与隐私

| 数据 | 位置 | 说明 |
|---|---|---|
| 学习数据（卡片/复习/页面/想法/计划） | `<工作区>/.continue-learning/` | 一库一世界，跨工作区不串 |
| 页面源配图 | `<工作区>/.continue-learning/assets/` | 知识页正文引用相对工作区路径；导出时复制到知识库目录 `assets/` |
| 知识库产物（Markdown 页面） | `<工作区>/learning/`（默认；可设置到独立知识库目录） | 不写入隐藏状态目录；优先级：用户设置 → `<工作区>/learning/` → 工作区根知识库结构 |
| 全局配置（外观/语言/调试） | `~/.continue-learning/` | 不随工作区变化 |

- **不联网**：插件运行时不发网络请求；
- **不读对话内容**：只记来源路径与标题，不抓正文；
- **不自动建目录**：只有第一次真正调用学习工具才创建；停用/卸载不删数据。

## 兼容与卸载

- 需要 DSH（桌面版）支持插件与 `conversation.view` 槽位；以你本机 DSH 版本为准；
- 只读模式开启后，所有写入工具禁用、界面显示横幅；
- 停用插件：数据留在工作区，重新启用即续用；
- 彻底清理：删掉 `<工作区>/.continue-learning/` 与 `~/.continue-learning/` 即可（不可恢复）。

## 已知限制（冻结期）

- 学习发生在对话里：提醒由 agent 调 `cl_reminder` 触发（每日至多一条），没有独立的后台推送；
- 没有独立计划页/关卡地图，路径与进度在「启动」屏的路径卡里；
- `cl_recall` 的向量是本地 hashed 近似（无模型、无网络），语义召回弱于数据库型向量检索；
- 排行榜、金币、庆祝动画刻意不做（保持非惩罚、非应试）；
- 需要 agent 主动调用工具；不主动弹窗、不追问断签。

## 文档

- [功能全景](docs/FEATURES.md) —— A–J 分层清单 + 5 张 Mermaid 图（想看全貌先读这篇）
- [方案设计](docs/DESIGN.md) —— 唯一设计事实来源
- [UI 设计](docs/ui-design.md) —— 界面与交互
- [学习闭环](docs/LEARNING-LOOP.md) —— 竞品调研、闭环缺口
- [操作 SOP](docs/SOP.md) —— 九阶段操作手册
- [方法论](docs/METHODOLOGY.md) —— 吸纳了什么、明确不做什么
- [定位与边界](docs/POSITIONING.md) —— 核心循环、硬边界 B1–B8、冻结与准入三问
- [知识系统](docs/KNOWLEDGE-SYSTEM.md) —— 知识页目录结构、OKF 契约与维护规则
- [变更日志](CHANGELOG.md)

## 参与贡献

- 开 issue 前先看 `docs/POSITIONING.md`（边界 B1–B8）与 `docs/FEATURES.md` 附录 K（已决：不做）；
- 改代码：`npm test`、`npm run lint`、`npm run acceptance` 全绿；修 bug 带回归用例（提交钩子：`bash scripts/install-hooks.sh`，改了运行时代码却没改测试会被拦）；
- 只提交产品必需内容：状态目录、日志、个人与内部流程文档、测试截图不入库；
- 第三方依赖须确认许可并在 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) 登记；
- 提交信息用 Conventional Commits（`feat(scope): ...`）。

## 安全与隐私

- 运行时不发网络请求、不上传任何数据；检索与向量都在本地完成。
- 数据目录：`<工作区>/.continue-learning/`；全局偏好：`~/.continue-learning/global.json`（不含学习数据）。
- 发现安全问题请先私下联系维护者（仓库 Issues 中标注「security」），不要公开披露细节。

## 开发

```bash
npm test          # node --test（379 条）
npm run lint      # eslint
bash scripts/acceptance.sh   # 冒烟验收
npm run loop      # 九步闭环自检
```

MIT License · [LICENSE](LICENSE) · 第三方许可见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)
