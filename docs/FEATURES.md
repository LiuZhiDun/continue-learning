# 持续学习 · 功能全景（A–J）

版本 0.5.20 · 2026-12-25

本文件把插件现有功能按领域列全，并给出两档评级：

- **重要度**：基本（不用就转不起来）/ 普通（常用增强）/ 重要（体验骨架）/ 特色（区别于同类）
- **复杂度**：初级（配置/文案级）/ 中级（多模块协作）/ 高级（数据格式、并发、迁移级）

统计口径：42 个 `cl_*` 工具、10 个工作台屏 + 全局设置、2 个入口、4 类自动化（协议注入 / 提示策略 / 提醒 / 每日预算）。人本主义约定与亮点见 [README](../README.md) 与 [POSITIONING §1.1](POSITIONING.md#11-人本主义定位与用户价值对外统一口径)；本文件是功能清单与契约索引。

## 两种学习模式（同一闭环，两套模板）

学习内容主要分两大块；闭环、对照要点、[FSRS](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler)、收尾、沉淀完全复用，差别只在**诊断与计划这两步的模板**。目前没有 `kind` 开关，靠 agent 按内容判断；后续若扩展，优先加 `cl_goal.kind`。

| | 知识学习（Knowledge） | 项目梳理理解（Project） |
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
    Panels["右栏面板"]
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
  T --> S["开始一轮"] --> R["复习对照"] --> F["收尾"]
  F --> C["沉淀成页/想法"] --> St["阶段回顾"]
  St --> L["学习记录自检"] --> G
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
| A9 | 四键回忆程度 | `cl_record_review` | 0–5 → FSRS 1–4 | 重要 | 初级 |
| A10 | 收尾 | `cl_finish_session` | 数据、串起什么、seed、下次时间 | 重要 | 初级 |
| A11 | 阶段回顾 | `cl_stage_review` | 近 14 天节奏、两个常回看的主题、下一步 | 特色 | 中级 |
| A12 | 学习记录自检 | `cl_loop_check` | 回读七项有真实记录的学习步骤与两个随时可进行的只读检查，指出下一个可留下记录的步骤 | 特色 | 中级 |
| A13 | 闭环回归脚本 | `node scripts/selftest-loop.mjs` | 临时目录走完学习、阶段回顾与健康检查，核对七项记录与两个只读检查（不补写完成标记） | 特色 | 中级 |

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
| B8 | 做题/选项模式 | 先给反馈 | problem 隐藏答案；choice 选项内讲解 | 普通 | 中级 |

## C. 复习与复盘

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| C1 | 到期队列 | `cl_review_queue` / 待复习屏 | 显示来源、cardId、伪判定答案 | 基本 | 初级 |
| C2 | 会话出卡循环 | `cl_next_card` | 进度、上限、模式回显 | 重要 | 中级 |
| C3 | 对照后反馈 | sessions | 立即预览下次间隔 | 重要 | 初级 |
| C4 | 常回看视图 | `cl_errors` / 常回看屏 | 近 30 天类型/标签分布 | 普通 | 初级 |
| C5 | 周报/趋势 | `cl_weekly` / 趋势屏 | 近 7 天节奏与常回看的主题标签 | 普通 | 中级 |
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
| BUG-12 | ~~查看/编辑/扩写~~ 查看/扩写 | 知识页详情 | ~~Markdown 阅读、纯文本编辑（编辑/分屏/预览三档）保存为草稿、「扩写」把指令放进输入框~~ **已收敛（只读）**：面板仅提供 Markdown 阅读、修订历史、导出与「扩写」提示（把指令放进输入框）；不再内置编辑/分屏/预览/保存草稿，编辑与预览请使用专业 Markdown 工具（如 [Obsidian](https://obsidian.md/)、[VS Code](https://code.visualstudio.com/)），起草与发布仍经对话里的 `cl_page_*` 完成 | 重要 | 中级 |
| BUG-10 | [Obsidian](https://obsidian.md/) 导入 | `cl_import_obsidian` | 显式指定目录下的闪卡候选解析（仅 `.md`、不扫子目录；识别 `问题::答案` 与 `#flashcard`，确认后用 `cl_add_cards` 写入；不导入知识页） | 普通 | 中级 |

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
| H1 | 会话顶部 tab | conversation.view | 全屏工作台 | 重要 | 中级 |
| H2 | 右栏面板 | 右侧栏 tab | 限宽变体，与上下文/文件等并列 | 普通 | 中级 |
| H3 | 工作台十屏 | 工作台 | 启动/路径/今天/待复习/常回看/趋势/知识库/想法/收尾/设置 | 重要 | 中级 |
| H4 | 提醒卡 | 今日屏 | 开始 / 5 张 / 今天先不学 | 特色 | 初级 |
| H5 | 空态与错误态 | 工作台 | 未启用/未开始/读取失败/日志排障 | 普通 | 初级 |

```mermaid
flowchart LR
  subgraph Entries[两个入口]
    E1["会话顶部 tab"]
    E2["右栏面板"]
  end
  E1 --> WB["工作台（十屏）"]
  E2 --> WB
  WB --> S1["启动"] & S2["路径"] & S3["今天"] & S4["待复习"]
  WB --> S5["常回看"] & S6["趋势"] & S7["知识库"] & S8["想法"]
  WB --> S9["收尾"] & S10["设置"]
  WB --> GS["全局设置（右上角）"]
```

## I. 协议与自动化

| # | 功能 | 工具 / 位置 | 说明 | 重要度 | 复杂度 |
|---|---|---|---|---|---|
| I1 | 协议注入 | systemPrompt | [九步 SOP](SOP.md)、幂等、叫停、不读宿主内容 | 重要 | 高级 |
| I2 | 提示策略 | `guidance` | 安静/标准/主动；每次会话最多一条 | 特色 | 中级 |
| I3 | 每日预算 | `budget` | 省电/标准/推进 + 时间预算 | 普通 | 初级 |
| I4 | 导评触发表 | [SOP §2](SOP.md#九个阶段) | 什么时候复习/建卡/沉淀/收尾 | 特色 | 中级 |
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
| J5 | 测试与验收 | 458 单元 + 68 验收 / eslint / loop | CI 口径 | 重要 | 中级 |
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
    "学习记录自检": [0.62, 0.82]
    "阶段回顾": [0.60, 0.78]
    "FSRS 调度": [0.92, 0.95]
    "页面合并": [0.85, 0.80]
    "提示策略": [0.55, 0.72]
    "修订 diff": [0.60, 0.55]
    "想法看板": [0.55, 0.45]
    "四键回忆程度": [0.25, 0.78]
    "工作区启停": [0.50, 0.70]
    "主题系统": [0.55, 0.50]
    "运行日志": [0.40, 0.42]
```

## 附录 K. 已知限制与后续方向

> 本表记录当前版本尚未提供的能力与已知短板；与核心边界冲突的“明确不做”见 [POSITIONING.md](POSITIONING.md) §6。表内不构成排期承诺。

| 项目 | 状态 | 说明 |
|---|---|---|
| 真实个人学习会话验证 | 已验证 | 已在真实学习工作区连续跨会话使用（目标与路径、建卡/复习/常回看复盘、知识页沉淀与导出），并据此发现、修复多批真实使用问题；演示工作区另用 15 天模拟数据补齐完整演示 |
| skill / preset 来源联调 | 未做 | 卡片来源分级已支持本地与外部来源标记；宿主 skill / preset 的完整联调尚未进行 |
| 后台定时提醒 | 依赖 agent 调用 | 每日提醒由 agent 调用 `cl_reminder` 触发；独立后台推送未做 |
| 排行榜 / 金币 / 庆祝 | 刻意不做 | 保持非惩罚、不制造比较 |
| 想法拖拽的撤销 | 未做 | 可加「刚才移错了」一键撤回 |
| 项目模式的模块级诊断 / 计划模板 | 未做 | 当前按通用诊断与计划流程组织；模块级模板尚未提供 |
| 分节扩写 | 未做 | 整页扩写已要求配图、Python 伪代码、对比表/分步示意与记忆钩子；按小节单独扩写尚无独立入口 |
| 图片附件 / PDF / Word 导入导出 | 未做 | 当前仅支持 Markdown 导入导出 |
| 页面图片管理 | 面板无上传/清理入口（可经对话完成） | 页面正文可引用工作区图片（只读 `asset` 路由）；新增、替换、清理可在对话里让 agent 将图片放入 `.continue-learning/assets/`、用 `cl_page_upsert` 修改正文并经 `cl_page_review` 发布，或删除不再引用的图片文件；面板本身只读，暂无独立上传/删除界面或自动孤儿源图清理（`cl_page_health` 可检查导出投影一致性） |
| 交叉验证（≥2 独立来源才算 verified） | 未做 | 当前来源分级基于单条证据；多来源交叉与冲突标记尚未提供 |
| 外部来源失效巡检 | 未做 | `cl_check_sources` 当前只检查本地文件存在性与 sha256；Web 链接过期/改版需 agent 重抓并更新 `evidence` |
| 富文本编辑（WYSIWYG） | 不做 | 面板已改为只读，不内置 Markdown 编辑/分屏/预览，编辑与排版请使用专业 Markdown 工具（如 [Obsidian](https://obsidian.md/)、[VS Code](https://code.visualstudio.com/)）；起草与发布经对话 `cl_page_*` 完成 |
| 「继续上次」入口 | 未做 | 启动屏暂无独立恢复按钮，可由 `cl_today` / `cl_loop_check` 组合完成 |
| 子 Agent 交接工具 `cl_handoff` | 未做 | 协议级交接卡模板已支持（项目/当前章节/sessionId/当前题/要点/对照口径/下一步）；独立生成工具尚未提供 |
| 代码来源影响面（符号/行号漂移） | 未做 | `cl_check_sources` 目前只检查本地文件；按符号绑定与漂移检查尚未做 |
| 提示预算（每会话 N 条） | 未做 | `guidance` 安静/标准/主动三档之上暂无会话内计数 |
| 只出题不批改模式（子 Agent 分工） | 未做 | 当前轮次由主 Agent 对照要点；拆分出题/批改模式尚未做 |

### K.5 知识体系标准化（2026-12-13 已采纳）

- 采纳 [OKF](https://okf.md/spec/) v0.3：`type`/`sources`/`index.md`/`log.md`/`# Citations`（[KNOWLEDGE-SYSTEM.md](KNOWLEDGE-SYSTEM.md)）。
- 采纳 [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) 结构：`00-raw/` 原始层 + 编译页 + 索引/日志 + `AGENTS.md` 目录宪法。
- 新增 `cl_page_upsert.template`（concept/project/problem/review/source 骨架）与 `cl_graph.dir`（OKF mindmap）。
- 卡片导出 `cards/<id前8位>-<标题短名>.md` 带 `sources` / `verified`（`external-verified` 才写）。

### K.6 明确不做（2026-12-13）

- 不做 vault 操作工具集（读/改 [Obsidian](https://obsidian.md/) 笔记）：那是 [dsh-obsidian](https://github.com/mingzeng21/dsh-obsidian) 的职责。
- 不做个人工作台/任务管理（[Apex Dashboard](https://github.com/pandorareads/apex-dashboard)、[FLO.W](https://21obsidian.com/) 的路线）。
- 不做本体/知识推理（[open-ontologies](https://github.com/fabio-rovai/open-ontologies) 的路线）。
- 不做云同步/多端（与「本地磁盘、单写者」冲突）。

## 附录 L. 发布与分发

- 许可：MIT（见 [LICENSE](../LICENSE)）。
- 版本与变更：[CHANGELOG.md](../CHANGELOG.md)；版本遵循 SemVer，发布标签为 `vX.Y.Z`。
- 安装与使用：见 [README.md](../README.md)（含安装方式、兼容范围、安全声明与卸载说明）。
- 兼容范围：以 `package.json` 的 `engines`（Node.js 版本与宿主兼容区间）及 [README](../README.md) 为准。
- 真机截图：[docs/screenshots/](screenshots/)（`demo-project` 演示数据，深/浅主题各一组）。
- 参与贡献与安全报告：[CONTRIBUTING.md](../CONTRIBUTING.md)、[CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md)、[SECURITY.md](../SECURITY.md)。
