# 持续学习 · 功能全景（A–J）

版本 0.5.4 · 2026-12-17

本文件把插件现有功能按领域列全，并给出两档评级：

- **重要度**：基本（不用就转不起来）/ 普通（常用增强）/ 重要（体验骨架）/ 特色（区别于同类）
- **复杂度**：初级（配置/文案级）/ 中级（多模块协作）/ 高级（数据格式、并发、迁移级）

统计口径：42 个 `cl_*` 工具、9 个工作台屏 + 全局设置、2 个入口、4 类自动化（协议注入 / 提示策略 / 提醒 / 每日预算）。设计哲学与亮点见 README 与 POSITIONING §1.1；本文件是功能清单与契约索引。

## 两种学习模式（同一闭环，两套模板）

学习内容主要分两大块；闭环、判分、[FSRS](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler)、收尾、沉淀完全复用，差别只在**诊断与计划这两步的模板**。目前没有 `kind` 开关，靠 agent 按内容判断；冻结期后若立项，优先加 `cl_goal.kind`。

| | 知识学习（Knowledge） | 项目梳理掌握（Project） |
|---|---|---|
| 学什么 | 概念、结论、方法 | 结构、数据流、设计取舍 |
| 从哪来 | 对话、文章、书、课程 | 代码仓、设计文档、模块/调用链 |
| 怎么建卡 | 一卡一概念，强调「用自己的话解释」+ 反例/边界 | 一卡一「模块职责 / 关键路径 / 为什么这样分层」 |
| 怎么算学会 | 能复述、举反例、联系旧知 | 能画数据流、说清影响面、定位某功能在哪层 |
| 产物 | 知识页（概念网络）+ 想法 | 理解页（一模块一页）+ 架构图 + 代码地图 |
| 节奏 | 先广后深，跨天间隔 | 按模块推进，绑定当前任务 |
| 现有工具 | `cl_goal`/`cl_capture`/`cl_page_*`/`cl_graph` | `cl_code_map` + `source` 绑定 + 页面层 |
| 缺口 | 无 | 缺「模块级诊断/计划模板」（现在靠 agent 临场组织） |

项目模式的建议流程（未实现，先记着）：`cl_code_map` 产出模块清单 → 用户挑 1–2 个作为第一单元 → 诊断「接手维护 / 读懂链路 / 准备改哪块」→ 按模块推进。

## 全景图

```mermaid
flowchart TD
  subgraph Host[Agent 宿主]
    Chat["对话 / 输入框"]
    Tabs["会话顶部 tab"]
    Panels["左栏 / 右栏"]
  end
  subgraph Plugin[continue-learning 插件]
    Tools["42 个 cl_* 工具"]
    Routes["HTTP 路由（state / theme / log / idea-status / page-detail …）"]
    Prompt["systemPrompt 学习协议"]
    Client["工作台客户端"]
  end
  subgraph Core[src/core 核心层]
    Cards["cards / scheduler(FSRS)"]
    Sessions["sessions / reviews"]
    Pages["pages / graph / health"]
    Ideas["ideas / capture"]
    Plan["goal / diagnose / plan / today / stage / sop"]
    Store["store（JSONL 追加）"]
  end
  subgraph Disk[磁盘]
    WS["<工作区>/.continue-learning/"]
    Global["~/.continue-learning/"]
  end
  Chat --> Tools
  Tabs --> Client
  Panels --> Client
  Tools --> Core
  Routes --> Client
  Prompt --> Chat
  Client --> Routes
  Core --> Store
  Store --> WS
  Routes --> Global
```

## 学习闭环

```mermaid
flowchart LR
  G["设定目标"] --> D["起点诊断"] --> P["排计划/单元"] --> T["今日建议"]
  T --> S["开始一轮"] --> R["复习判分"] --> F["收尾"]
  F --> C["沉淀成页/想法"] --> St["阶段回顾"]
  St --> L["九步自检"] --> G
```

## A. 学习闭环（主线）

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| A1 | 设定目标 | `cl_goal` | 三问：学什么、怎么算学完、每周几分钟 | 重要 | 初级 |
| A2 | 起点诊断 | `cl_diagnose` | 从零/有点基础/直接验证 → 阶段 + 建议路径 | 重要 | 中级 |
| A3 | 排计划 | `cl_plan` | 节点=概念/练习/项目，activeNode 串每日学习 | 重要 | 中级 |
| A4 | 今日建议 | `cl_today` | 到期数、新卡额度、建议张数、分钟、一句理由 | 特色 | 初级 |
| A5 | 开课向导卡 | 今日屏 | 三档按钮，复制指令回对话（诊断留在对话里） | 普通 | 初级 |
| A6 | 学习路径卡 | 启动屏/路径屏 | 单元进度、树形路径、拖动或上下移排序、「先学」与「查看路径图」 | 重要 | 中级 |
| A7 | 一轮学习 | `cl_start_session` | 标准/专项/低精力 + 每日上限/新卡额度 | 重要 | 中级 |
| A8 | 出卡 | `cl_next_card` | 到期卡 → 新卡额度的降级，带来源与进度 | 基本 | 中级 |
| A9 | 四键判分 | `cl_record_review` | 0–5 → FSRS 1–4 | 重要 | 初级 |
| A10 | 收尾 | `cl_finish_session` | 数据、串起什么、seed、下次时间 | 重要 | 初级 |
| A11 | 阶段回顾 | `cl_stage_review` | 近 14 天节奏、两个最弱点、下一步 | 特色 | 中级 |
| A12 | 九步自检 | `cl_loop_check` | 回读九步，指出缺哪步 | 特色 | 中级 |
| A13 | 闭环回归脚本 | `npm run loop` | 临时目录九步全跑一遍 | 特色 | 中级 |

## B. 卡片与调度

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| B1 | 建卡（四种） | `cl_add_cards` | problem/choice/concept/problem_solution | 基本 | 初级 |
| B2 | 溯源必填 | contracts | `source.kind` 必填，无来源写 `self` | 基本 | 初级 |
| B3 | 列表/搜索 | `cl_list_cards` `cl_search_cards` | 按项目/标签/状态过滤 | 基本 | 初级 |
| B4 | FSRS 调度 | scheduler.mjs | 到期队列、新卡额度、每日上限 | 基本 | 高级 |
| B5 | 改期 | `cl_reschedule` | 手动改到期、到期预览 | 重要 | 初级 |
| B6 | 参数拟合 | `cl_optimize` | 复习记录 → FSRS 参数 | 重要 | 高级 |
| B7 | 来源检测 | `cl_check_sources` | 路径存在性、标题过期检查 | 普通 | 中级 |
| B8 | 做题/选项模式 | 判分前置 | problem 隐藏答案；choice 选项内讲解 | 普通 | 中级 |

## C. 复习与复盘

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| C1 | 到期队列 | `cl_review_queue` / 待复习屏 | 显示来源、cardId、伪判定答案 | 基本 | 初级 |
| C2 | 会话出卡循环 | `cl_next_card` | 进度、上限、模式回显 | 重要 | 中级 |
| C3 | 判分后反馈 | sessions | 立即预览下次间隔 | 重要 | 初级 |
| C4 | 错题视图 | `cl_errors` / 错题屏 | 近 30 天类型/标签分布 | 普通 | 初级 |
| C5 | 周报/趋势 | `cl_weekly` / 趋势屏 | 近 7 天节奏与薄弱标签 | 普通 | 中级 |
| C6 | 每日提醒 | `cl_reminder` | 到点一句提醒（非后台定时器） | 普通 | 初级 |
| C7 | 教练状态 | `cl_coach_status` | 本会话进度 / 总览 | 普通 | 初级 |

## D. 知识页 / Wiki

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| BUG-1 | 列表/搜索 | `cl_page_list` / 知识页屏 | 草稿标记、`[[wikilink]]` | 重要 | 初级 |
| BUG-2 | 阅读 | `cl_page_get`（列表用 `cl_page_list` 搜） | 正文 + 关联卡 + 来源 + 反链 | 重要 | 中级 |
| BUG-3 | 起草/发布/拒绝 | `cl_page_upsert` `cl_page_review` | 发布必须用户确认 | 重要 | 中级 |
| BUG-4 | 合并候选 | `cl_page_merge` `cl_merge_candidates` | 相似页检测，逐条确认 | 重要 | 高级 |
| BUG-5 | 修订历史 | 知识页屏 | 第 N 版·日期·标题 → 行级 diff | 特色 | 中级 |
| BUG-6 | 知识健康 | `cl_page_health` / 健康条 | 孤儿页/断链/久未更新/孤儿卡/草稿 | 普通 | 中级 |
| BUG-7 | 图谱 | `cl_graph` | [Mermaid](https://mermaid.js.org/) 导出 + 未链接提及 | 普通 | 中级 |
| BUG-8 | 增量阅读 | `cl_reading_add` | 阅读进度记录 | 普通 | 初级 |
| BUG-9 | 页面导出 | `cl_page_export` / 知识页导出按钮 | 只导出 Markdown（[Obsidian](https://obsidian.md/) frontmatter），同时落 `learning/pages/` | 普通 | 初级 |
| BUG-11 | 文档导入 | 知识页「导入文档」 | 只接受 `.md`/`.markdown`，导入为草稿 | 普通 | 初级 |
| BUG-12 | 查看/编辑/扩写 | 知识页详情 | Markdown 阅读、纯文本编辑（编辑/分屏/预览三档）保存为草稿、「扩写」把指令放进输入框 | 重要 | 中级 |
| BUG-10 | [Obsidian](https://obsidian.md/) 导入 | `cl_import_obsidian` | 指定 vault 导入 | 普通 | 中级 |

## E. 沉淀与想法

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| E1 | 沉淀成页 | `cl_capture`（kind=page） | 写草稿并留修订 | 重要 | 初级 |
| E2 | 记想法 | `cl_capture`（kind=idea） | 假设/灵感，带来源 | 特色 | 初级 |
| E3 | 想法管理 | `cl_ideas` | 列表、改状态、改正文、删除（追加墓碑，需用户确认） | 特色 | 初级 |
| E4 | 想法看板 | 想法屏 | 四列分组 + 拖拽改状态 | 特色 | 中级 |

## F. 来源、导入导出、项目

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| F1 | 项目解析 | 全部工具 | 显式 → 会话绑定 → 工作区目录名 → default | 重要 | 中级 |
| F2 | 项目绑定 | `cl_settings_set`? | 会话绑定的项目记入 scope.jsonl | 重要 | 初级 |
| F3 | 导出/导入 | `cl_export` `cl_import` | 卡片+复习+页面，迁移与幂等 | 重要 | 中级 |
| F4 | 知识库目录 | `cl_learning_home` | 绑定独立知识库目录/源码仓 | 普通 | 中级 |
| F5 | 知识库产物 | 目录结构 | 00-index/10-knowledge/20-projects/30-problems/90-reviews | 普通 | 中级 |

## G. 配置与归属

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| G1 | 全局设置 | 全局设置屏 | 外观/语言/背景/运行日志，`global.json` | 重要 | 中级 |
| G2 | 工作区设置 | 工作区设置屏 | 契约/限额/卡片/项目/提醒/提示模式 | 重要 | 初级 |
| G3 | 主题系统 | 全局设置屏 | 9 套主题 + 自定义 + 背景图 + 深浅 | 特色 | 中级 |
| G4 | 双语 | 全局设置屏 | 中/英即时切换 | 普通 | 初级 |
| G5 | 工作区启停 | 「学习」开关 | 只写全局登记，不删数据 | 特色 | 中级 |
| G6 | 设置约定 | 每个设置 | 影响什么 / 何时生效 / 从哪来 | 普通 | 初级 |

## H. 界面与入口

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| H1 | 左栏入口 | panellist | 与「上下文洞察」同级 | 特色 | 初级 |
| H2 | 会话顶部 tab | conversation.view | 全屏工作台 | 重要 | 中级 |
| H3 | 右栏面板 | side panel | 限宽变体 | 普通 | 中级 |
| H4 | 工作台十屏 | 工作台 | 启动/路径/今天/待复习/知识库/想法/错题/趋势/收尾/设置 | 重要 | 中级 |
| H5 | 提醒卡 | 今日屏 | 开始 / 5 张 / 今天先不学 | 特色 | 初级 |
| H6 | 空态与错误态 | 工作台 | 未启用/未开始/读取失败/日志排障 | 普通 | 初级 |

```mermaid
flowchart LR
  subgraph Entries[两个入口]
    E1["左栏 panellist"]
    E2["会话顶部 tab"]
    E3["右栏面板"]
  end
  E1 --> WB["工作台（十屏）"]
  E2 --> WB
  E3 --> WB
  WB --> S1["今日"] & S2["待复习"] & S3["知识页"] & S4["想法"]
  WB --> S5["错题"] & S6["趋势"] & S7["收尾"] & S8["工作区设置"]
  WB --> GS["全局设置（右上角）"]
```

## I. 协议与自动化

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| I1 | 协议注入 | systemPrompt | 九步 SOP、幂等、叫停、不读宿主内容 | 重要 | 高级 |
| I2 | 提示策略 | `guidance` | 安静/标准/主动；每次会话最多一条 | 特色 | 中级 |
| I3 | 每日预算 | `budget` | 省电/标准/推进 + 时间预算 | 普通 | 初级 |
| I4 | 导评触发表 | SOP §2 | 什么时候复习/建卡/沉淀/收尾 | 特色 | 中级 |
| I5 | 幂等 | `cl_add_cards` `cl_note` `cl_capture` | sessionId+内容去重 | 重要 | 中级 |
| I6 | 不打扰 | 协议 | 不追问断签、不打断、要 URL 不逼写路径 | 特色 | 初级 |
| I7 | MCP 协同 | codegraph 等 | 代码结构梳理互补 | 普通 | 中级 |

```mermaid
sequenceDiagram
  participant U as 用户
  participant A as Agent
  participant T as cl_* 工具
  participant S as 工作区状态
  U->>A: 我想学 X（目标/时长）
  A->>T: cl_goal / cl_diagnose / cl_plan
  T->>S: 写 goal / plan.json
  A->>T: cl_today
  T->>S: 读队列与统计
  A->>U: 今日建议 + 开课向导
  U->>A: 开始一轮
  A->>T: cl_start_session / cl_next_card
  A->>T: cl_record_review
  T->>S: 追加 review
  A->>T: cl_finish_session
  T->>S: lastFinishAt / seed
  A->>T: cl_capture / cl_stage_review / cl_loop_check
  T->>S: 页面草稿 / 想法 / loop 进度
  A->>U: 收尾 + 阶段回顾 + 下次时间
```

## J. 工程与运维

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| J1 | JSONL 状态 | store.mjs | 追加写 + fsync + 幂等 id | 重要 | 高级 |
| J2 | 错误码 | contracts.mjs | `E_*`，文案写是什么/为什么/怎么办 | 重要 | 初级 |
| J3 | 迁移与备份 | migrate + backups/ | schemaVersion 升级，失败 fail-closed | 重要 | 高级 |
| J4 | 运行日志 | `log.jsonl` | 512KB 轮转、7 天、可导出 | 普通 | 中级 |
| J5 | 测试与验收 | 112 测试 / eslint / acceptance / loop | CI 口径 | 重要 | 中级 |
| J6 | 只读约束 | `readOnly` | 全工具禁写；页面只经工具写 | 重要 | 中级 |
| J7 | 部署同步 | rsync + bundle 重载 | 仓库 → 部署副本 | 普通 | 初级 |

## 能力象限（重要度 × 复杂度）

```mermaid
quadrantChart
    title 功能重要度 × 实现复杂度（选取代表项）
    x-axis 低复杂度 --> 高复杂度
    y-axis 低重要度 --> 高重要度
    quadrant-1 重点投入
    quadrant-2 特色加分
    quadrant-3 保持简单
    quadrant-4 谨慎投入
    "九步自检": [0.62, 0.82]
    "阶段回顾": [0.60, 0.78]
    "FSRS 调度": [0.92, 0.95]
    "页面合并": [0.85, 0.80]
    "提示策略": [0.55, 0.72]
    "修订 diff": [0.60, 0.55]
    "想法看板": [0.55, 0.45]
    "四键判分": [0.25, 0.78]
    "工作区启停": [0.50, 0.70]
    "主题系统": [0.55, 0.50]
    "运行日志": [0.40, 0.42]
```

## 附录 K. 明确没做 / 已知短板

> 入库判定以 [POSITIONING.md](POSITIONING.md) §7 的三问为准；与硬边界冲突的项直接进 §6「明确不做」，不在本表排队。冻结期（2026-12-14 起）本表只记录候选、**不排期**；任何条目要落地都必须先走 §8 例外流程。

| 项目 | 状态 | 建议 |
|---|---|---|
| 真实学习会话由用户跑一轮 | 未验证 | 最便宜的验收，先做 |
| skill/preset 来源联调 | 未做 | 单独立题 |
| 独立计划页 / 关卡地图 | 未做 | 影响[多邻国](https://www.duolingo.com/)式体验，优先级最高 |
| 后台定时提醒 | 靠 agent 调用 | 宿主计划任务承接 |
| 排行榜/金币/庆祝 | 刻意不做 | 保持非惩罚 |
| 想法拖拽的撤销 | 未做 | 可加「刚才移错了」一键撤回 |
| 项目模式的模块级诊断/计划模板 | 未做 | 冻结期后立项；`cl_goal.kind` 待加 |
| 分节扩写 / 图示建议 | 未做 | 首版只做整页扩写指令；分节与图示等有真实需要再排 |
| 图片附件 / PDF / Word 导入导出 | 未做 | 当前只支持 Markdown 导入导出 |
| 页面图片管理 | 未做 | 页面正文可引用工作区图片（`/api/continue-learning/asset`），暂无上传与清理入口 |
| 交叉验证（≥2 独立来源才算 verified） | 未做 | 规则可先写进协议由 agent 执行；代码侧等有真实需要再加 `evidence.sources[]` 与冲突标记 |
| 外部来源失效巡检（URL 过期/改版） | 未做 | 现在 `cl_check_sources` 只查本地文件 sha256；web 链接需要 agent 定期重抓并更新 `evidence` |
| 富文本编辑（WYSIWYG） | 推迟 | 2026-12-11 试用后暂停：先保持 Markdown 原文编辑；要做时需解决嵌入位置（不能挡会话视图）与预览滚动 |
| 判分依据审计 | 已做（2026-12-13，`criteriaHit`/`criteriaTotal` + 面板「判据 2/3」） | P0 落地 |
| 来源徽标 | 已做（2026-12-13，面板列表显示已核验/未验证/本地/自评） | P0 落地 |
| 会话上下文快照 `cl_context_brief` | 已做（2026-12-14，≤300 字，协议同步） | P0 落地 |
| 本地检索 `cl_recall` | 已做（2026-12-14，BM25 + 可插拔向量 + RRF） | 检索缺口补齐，零依赖 |
| 判分 eval harness | 已做（2026-12-14，κ + fixture + `scripts/judge-eval.mjs`） | 可测量性 |
| 工具调用 trace | 已做（2026-12-14，`runtime/tool-trace.jsonl` + 面板只读卡） | 可观测性 |
| 「继续上次」入口 | 未做 | P0 候选：启动屏按钮 = `cl_today` + `cl_loop_check` 组合指令 |
| 子 Agent 交接说明 `cl_handoff` | 未做 | P0 候选：生成「交给子 Agent 的学习任务卡」（会话 id/项目/本轮卡/判分口径） |
| 代码来源影响面（符号/行号漂移） | 未做 | P1 候选：`source.kind=node` 绑符号，`cl_check_sources` 扩展为符号检查 |
| 提示预算（每会话 N 条） | 未做 | P1 候选：`guidance` 三档之上加「本会话已用」计数，防重复推销 |
| 只出题不批改模式（子 Agent 分工） | 未做 | P1 候选：`cl_start_session` 加模式，主 Agent 汇总批改 |
| 轮次断点恢复（会话落盘） | 已批准立项（2026-12-15，§8 例外） | 三问：服务学/复习；不触碰 B1–B8（本地 append-only 落盘，只读不写盘）；去掉则重启/重开工作区后 `cl_record_review` 报 `E_NOT_FOUND`、轮次必须重开（真实使用 008 复现）。落地：`sessions.jsonl` 落盘 + 启动重放 + `cl_today` 返回未完成轮次 + 协议说明；旧版本忽略新文件，无需重写迁移 |
| 交接卡模板（多模型/子代理接力，协议级） | 已批准立项（2026-12-15，§8 例外） | 三问：服务学/复习的协作交接；不触碰 B1–B8（仅协议文本模板，不新增工具/数据/网络、不生成内容）；去掉则换模型/子代理交接靠临场拼提示，判分口径易漂移。落地：协议写入交接卡字段（项目/当前单元/sessionId/当前题/用户要点/判分口径/下一步）与取数要求 |
| 反思路径（反复卡住建议） | 已批准立项（2026-12-15，§8 例外） | 三问：服务判/调；不触碰 B1–B8（`cl_errors` 只读附加 `suggestions`，不自动改卡）；去掉则同一张卡反复卡住没有改进闭环。落地：`suggestions` + 协议「用户确认后才 `cl_add_cards`」 |
| 发布/合并前变更摘要（协议级） | 已批准立项（2026-12-15，§8 例外） | 三问：服务沉淀；不触碰 B1–B8（只展示差异与影响，发布/合并仍用户确认，不自动判断对错）；去掉则发布/合并前用户难以审阅。落地：协议要求发布/合并前先给要点/影响摘要 |
| 流程级指标与 `cl_plan` 长尾优化 | 已批准立项（2026-12-15，§8 例外；属白名单性能项，一并记录） | 三问：服务记/判/调/沉淀的可测量性；不触碰；去掉则效率与长尾不可度量。落地：`plan.json` 改临时文件 + fsync + rename 原子写并去掉二次读取；`PERF.md` 补记/判/调/沉淀指标 |
| 判据分级（必答/加分）与错题诊断增强 | 已批准立项（2026-12-15，§8 例外） | 三问：服务记/判与调；不触碰 B1–B8（只读统计/按前缀拆分）；去掉则判据无主次、错题视图只能看计数。落地：`criterionLevel`/`parseCriteria`、`ruleJudge` 去前缀、`cl_errors` 增 `byTypeShare`/`byTagShare`/`trend`/`nextStep` |
| 高风险改动先给提案（改期/改计划 confirm） | 已批准立项（2026-12-15，§8 例外） | 三问：服务调（防止误操作）；不触碰 B1–B8（提案不写盘，需显式 `confirm:true`）；去掉则批量改期/重排计划无护栏。落地：`RESCHEDULE_CONFIRM_THRESHOLD=5`、`PLAN_NODE_CONFIRM_THRESHOLD=3`、`proposeReschedule`/`proposePlanChange` |
| 42 个工具四段式描述 + 协议补丁 | 已批准立项（2026-12-15，§8 例外） | 三问：服务学/复习的可调用性；不触碰 B1–B8（纯描述文本）；去掉则工具何时用/返回什么需反复试错。落地：`TOOL_GUIDES` + `buildToolDescription`；协议补落库自检/两段式复习/高风险确认/子代理并行/代码执行交宿主 |
| 离线评测基线 + trace 报表 | 已批准立项（2026-12-15，§8 例外） | 三问：服务可测量性；不触碰 B1–B8（离线脚本、不联网）；去掉则检索/判分质量与工具延迟无基线。落地：`src/core/eval-offline.mjs`、`scripts/eval-offline.mjs`、`scripts/trace-report.mjs`、trace 错误率/p95/最差组件 |

### K.5 知识体系标准化（2026-12-13 已采纳）

- 采纳 [OKF](https://okf.md/spec/) v0.3：`type`/`sources`/`index.md`/`log.md`/`# Citations`（`docs/KNOWLEDGE-SYSTEM.md`）。
- 采纳 LLM Wiki 结构：`00-raw/` 原始层 + 编译页 + 索引/日志 + `AGENTS.md` 目录宪法。
- 新增 `cl_page_upsert.template`（concept/project/problem/review/source 骨架）与 `cl_graph.dir`（OKF mindmap）。
- 卡片导出 `cards/<id前8位>-<标题短名>.md` 带 `sources` / `verified`（`external-verified` 才写）。

### K.6 明确不做（2026-12-13）

- 不做 vault 操作工具集（读/改 [Obsidian](https://obsidian.md/) 笔记）：那是 dsh-obsidian 的职责。
- 不做个人工作台/任务管理（Apex Dashboard、FLO.W 的路线）。
- 不做本体/知识推理（open-ontologies 的路线）。
- 不做云同步/多端（与「本地磁盘、单写者」冲突）。

## 附录 L. 发布与分发：开源 + 上架插件市场（2026-12-14 记下）

> 这是**发布动作**，不是新功能；冻结期允许（属白名单第 5 类文档/工程准备 + 第 4 类可用性微调），但不得借机上架新能力。

- 目标：开源仓库 + 上架 Agent 插件市场，形成「AI 应用工程化」的可验证作品。
- 已具备：MIT `LICENSE`、`README.md`（含 30 秒上手、安全声明、安装说明）、CHANGELOG、282 条本地测试与 lint / 冒烟验收。
- 待办：
  - README 更新：测试数从 145 改为实际值；补一段「已知限制」（判分靠模型、单机、无社群）；
  - 演示素材：30 秒 GIF + 2 分钟视频（建卡 → 过一轮 → 收尾 → 周报）；
  - 市场元数据：图标、一句话描述（≤60 字）、3 张截图、版本与兼容范围；
  - 发布前清理：确认 `git status` 无草稿/日志/截图，版本号、CHANGELOG、文档头一致；
  - 上架后观察期 30 天：下载量、issue 类型、真实使用记录——用数据决定继续迭代还是收口。
- 叙事（对招聘方）：一句话说清「给 AI 编程助手做的本地学习插件，装上后助手记得你学过什么」；技术点讲 LLM 判分、证据分级、append-only 状态与 FSRS 调度。
- 不做：为发布新增功能；把市场当功能 backlog。
