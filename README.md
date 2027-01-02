# continue-learning（持续学习）

简体中文 | [English](https://github.com/LiuZhiDun/continue-learning/blob/main/README.en.md)

**慢慢来，我陪你学。**

[![CI](https://github.com/LiuZhiDun/continue-learning/actions/workflows/ci.yml/badge.svg)](https://github.com/LiuZhiDun/continue-learning/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/LiuZhiDun/continue-learning)](https://github.com/LiuZhiDun/continue-learning/releases/latest)
[![npm](https://img.shields.io/npm/v/continue-learning?label=npm)](https://www.npmjs.com/package/continue-learning)
[![License](https://img.shields.io/github/license/LiuZhiDun/continue-learning)](https://github.com/LiuZhiDun/continue-learning/blob/main/LICENSE)

你的 AI 学习伙伴，在 DSH里陪你学。Agent 会讲清、示范，带你主动回忆、对照来源查漏补缺；FSRS 间隔重复安排复习，学懂的内容沉淀为可带走的 Markdown知识库。本地运行。不比较、不催促、不焦虑，以人为本，陪你慢慢学。

> 状态：`0.6.6`（正式发布版）。41 个工具 · 10 个屏 + 全局设置 · 2 个入口 · 646 条单元回归 + 66 条验收用例 · MIT · 数据只存本地 · 不联网。

![启动](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/01-start-dark.jpg)

<p align="center"><sub>启动屏：今天，先学再回忆——该复习多少、本周期目标到哪了、下一步从哪开始。</sub></p>

## 你是不是也遇到过

- **「当时明明听懂了」**：AI 把机制讲得清清楚楚，过了一周遇到同样的问题，脑子里只剩一句「我好像学过」。
- **「收藏了，但再没打开」**：资料、课程、笔记越存越多，真正能被取回来的却越来越少。
- **「刷完卡，不知道然后呢」**：记住了几个孤立的点，却讲不成一页完整理解，也带不到下一个项目里。

`continue-learning` 只解决这一件事：**让对话里的理解留得下来，下一次你能自己想起来，也带得走。**

---

## 它是什么

- **一个陪你慢慢学、也等你先想的学习教练，而不是内容平台或 Agent 记忆插件**：真正学会、记住的人是你；Agent 负责讲清、示范与反馈，不把事实抽进向量库。不卖课、不内置题库、不要求你上传资料；学习内容来自你正在做的事和对话。
- **Agent 像教练一样带你走闭环**：设定目标 → 起点诊断 → 阶段路径 → 先导读、示范并确认理解 → 再闭卷回忆、收成卡 → 收尾串讲 → 阶段回顾。先学再回忆，听懂再出题；每天待回忆多少、新学什么，今日安排会给出建议，决定权在你。
- **一起对照来源与要点，把到期交给 [FSRS](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler)**：每张卡强制带来源，外部来源必须带对照要点（criteria）；其余来源缺对照要点时会给出提示，以参考要点与来源摘要为基准。Agent 先复述你的意思，再逐条说明你的回答里出现了哪些要点、哪些还可以一起补充。四键只记录你当下的自报感受；FSRS 只负责决定下次什么时候出现，不负责生成卡片，也不替你的能力下结论。
- **状态只在你的本地磁盘**：卡片、复习、页面、计划都是工作区里的 JSONL；知识页是可直接阅读、可导出 OKF 的 Markdown。没有云同步，插件运行时不发网络请求。

## 我们和你的五条约定

以人为本不是一句口号，而是下面五件我们在产品里坚持、也请你随时核对的事。

### 1. 在对话里学，不必先离开手头的事

你本来就在 Agent 里读代码、查资料、拆方案、解决一个具体问题。遇到值得记住的东西，直接说一句「把这个做成卡」，学习就发生在当下。我们不做「先去另一个 App 建牌组、再回来工作」的割裂流程。

### 2. 你先自己想，再一起看看哪些还可以补充

一张卡出现时，先让你自己回忆；回答后，Agent 会先复述你的意思，再逐条对照**对照要点**（criteria；没有时用参考要点）和**来源**，说清楚「这些点你提到了、这些还可以一起补充」。没想起来或想再听一遍，就先补讲、确认懂了再继续。四键只记录你那一刻的真实感受：没想起来、想起了一部分、想起来了、很顺畅；只作为当时自报的事实，不给你贴能力标签，也尊重你自己的节奏。

### 3. 你的学习数据，始终留在你手里

- 学习状态用**追加式 JSONL** 存在 `<工作区>/.continue-learning/`，**一个工作区就是一个学习项目**，切换工作区不串数据；
- 每张卡强制带**来源**（对话、代码、页面、文章或自评），外部来源鼓励带引文与链接，每次反馈有据可查；
- 插件不联网、不读会话转录、不读编辑器或项目文件内容；只有你调用学习工具时才会写盘；
- 一键导出/导入、只读模式、知识包 [OKF](https://okf.md/spec/) 导出——你的知识不会被锁在某个云服务里。

### 4. 节奏由你定，不用焦虑留人

每天该学多少，是一份「几张、约几分钟、为什么」的建议，不是任务。你可以调整、可以改期、可以今天就这样。连续天数带宽限，断档不训话，回来第一句是「回来就好」。不拿排行榜、体力值或焦虑换你的打开率；我们更愿意让一次真正想明白了的回忆，成为你愿意回来的理由。

### 5. 不止记住，更要让理解成为你能带走的资产

卡片记住的是「点」，知识页记住的是「面」。学完一个模块或一轮验收，agent 会先查重，再主动起草一页带图示、例子、误区与记忆钩子的知识页（草稿先给你看，发布/合并始终由你确认）。页面支持 `[[slug]]` 双链与反链、修订历史行级 diff、健康检查，并能按 OKF 结构导出到 [Obsidian](https://obsidian.md/) 长期沉淀。

### 工程上的约定：薄插件，强协议；可解释，可回退

插件只提供 41 个单一职责的工具和一份可读协议，真正的教学判断由 agent 在对话中完成；数据格式简单、可 diff、可备份；每个新功能先过「服务核心循环哪一环、是否触碰边界、去掉会损失什么」三问。我们宁愿少做，也不让复杂度反客为主。

---

## 亮点速览

| 亮点 | 对你意味着什么 |
|---|---|
| **目标 → 诊断 → 路径** | 不是一上来丢给你一堆卡，而是先问清「学什么、怎么算学完、每周多久」，再按起点拆成阶段/章/节，进度和下一章一目了然。 |
| **先学再回忆的今日安排** | 每天打开就看到「今天待回忆几张旧卡、今日可学几张新内容、库里还有多少待学、约几分钟、为什么」；旧卡先回忆，新内容先学再回忆。若新卡实际可学为 0，面板与回执会分别列出新卡额度、库内库存和每日总上限，说清今天卡在哪一项。 |
| **有来源的回忆对照** | 每张卡强制带来源，外部来源还必须带对照要点；没有「我觉得你答对了」，只陈述你的回答里出现了哪些要点、哪些还可以一起补充。回看页按回忆线索归类，方便你决定要不要换个问法。 |
| **FSRS 间隔调度** | 0–5 是内部调度使用的自报感受档位；FSRS 按你的自报与排期规则决定下次什么时候出现，不把感受说成能力结论。未来 7 天负载图让你提前知道哪天会更忙。 |
| **知识页与知识库** | 一页一概念，图文并茂；支持草稿/发布双视图、修订 diff、双链/反链、健康检查与 OKF 增量导出。知识库只用同一套无衬线界面字体，并支持在已发布页与待审草稿中按关键词本地搜索。 |
| **轻量、不打扰的陪伴** | 连续天数、每周预算、收尾的一句话总结；不追问断签、不弹广告式提示、不需要额外账号。 |
| **为 Agent 而生** | 输入框「持续学习」开关和会话顶栏/右侧栏工作台；同一工作台随工作区切换；会话轮次可断点续学。 |
| **中英双语 + 夜间/日间主题** | 界面即时切换中文/英文；9 套主题与深浅跟随，常用屏幕在两种主题下都清晰可读。 |

---

## 和常见学习工具有什么不同

| 形态 | 内容从哪来 | 回忆与反馈 | 排期 | 沉淀形态 | 与对话的关系 |
|---|---|---|---|---|---|
| 传统卡片/牌组工具 | 自己录入或导入牌组 | 主要靠自己对照答案 | 成熟间隔算法 | 牌组 | 学习在工作之外的独立应用里 |
| AI 出卡/陪练工具 | 上传材料后批量生成 | 生成题目或对话陪练 | 视产品而定 | 题目集/对话记录 | 多为独立对话或独立页面，容易与当前任务脱节 |
| 在线课程/课堂平台 | 平台课程体系 | 作业、阶段测评 | 课程表 | 章节/证书 | 需要专门时间进入课程 |
| 笔记/知识库软件 | 自己记笔记与整理 | 通常不负责主动取回 | 通常不负责调度 | 页面与双向链接 | 擅长存储，复习需要自己发起 |
| **continue-learning** | **当前对话、代码、文档、书与你自己的理解** | **agent 先复述、按来源与对照要点一起看哪些想到了；四键自报感受** | **FSRS，自动进入每日队列** | **卡片 + 图文知识页 + OKF 知识库** | **就在 Agent 会话里发生，按工作区隔离** |

> 我们不试图替代专注内容生产的课程平台、笔记软件或牌组社区，而是补上其中缺失的一段：**把会话里刚刚发生的理解，接上「回忆—调度—沉淀」的闭环。**

## 适合谁

- **在项目和对话里持续学习的人**：读文档、拆代码、研究一个新领域，希望过几天还能拿出来用。
- **想把理解沉淀成个人知识体系的人**：不满足于收藏链接，希望能形成一页页讲得清、带图、能导出的知识页。
- **重视隐私与数据所有权的人**：希望学习记录留在自己的磁盘上，不被上传、不被用于训练、不依赖某个云服务。
- **使用 Agent 工作区、子代理或自动化的人**：希望目标、计划、复习进度能跨会话延续，而不是每次从零开始。

**可能不适合你**：想要现成题库和课程内容的人；需要云同步、多人协作或社交排行的人；希望上传一份 PDF 就全自动生成全部课程、完全不想参与对话的人。

---

## 30 秒上手

1. **安装**：在 Agent 插件市场搜索「持续学习 / continue-learning」安装并重载插件；也可以在仓库 Releases 发布页下载本地包安装（见下方「安装与升级」）。
2. **打开工作区**：进入你想学习的项目工作区，点亮输入框左侧的「持续学习」开关；首次真正使用时才创建 `.continue-learning/`，不会凭空生成目录。
3. **直接说一句话**：在对话里告诉 agent 你想学什么、想解决什么。
4. **跟着一轮走完**：第一次会先问清目标与起点，然后给出路径与今日建议；每张卡先自己回忆，说出自己的感受，再看参考要点、对照要点与补讲。
5. **在界面里看进度**：会话顶部的「持续学习」页签或右侧栏面板都可以打开同一个工作台——启动、路径、今天、待复习、回看、趋势、知识库、想法、收尾。

### 可以照着说的一句话

- 「我想学 Agent 架构，目标是能独立设计一个带工具调用的 agent，每周大概 5 小时。先帮我诊断起点、排个路径。」
- 「开始今天的学习。」
- 「先让我回忆昨天学的。当时没想起来的先别急着讲，给我对照要点让我自己想想。」
- 「把这轮涉及的 3 张卡串起来讲一遍，然后让我逐张复述。」
- 「把这 3 个要点整理成一页带图的知识页草稿，先给我确认再发布。」
- 「最近 30 天我常回看哪些内容？有哪些回忆线索可以帮我换个问法？」
- 「把这阵子的学习总结一下，并导出知识库。」

你可以随时说「今天就这样」「跳过这张」「改期」，不会被追问或施压。

---

## 它怎么工作

```mermaid
flowchart LR
  U[你说想学什么] --> G[目标三问]
  G --> D[起点诊断]
  D --> P[路径：阶段 / 章 / 节]
  P --> T[今日建议 + 一次一张]
  T --> R[先回忆 + 四键自报感受 + 一起对照来源]
  R --> F[收尾：串起什么 / seed]
  F --> S[阶段回顾]
  F --> C[沉淀：知识页 / 想法]
  C -.沉淀反哺.-> R
```

- **闭环四步**：记（建卡：题面 + 来源 + 证据；外部来源须带对照要点）→ 对照（先自己回忆，Agent 复述你的意思，再一起对照来源、对照要点与参考要点，看你提到了哪些、还可以补充什么）→ 调（FSRS 决定下次何时出现）→ 沉淀（知识页/想法/知识库）。
- **一张卡必须能溯源**：来自对话、代码、页面或文章；无来源写 `self`（自评）；
- **一页一概念**：知识页有草稿/发布、修订历史与行级 diff；图文并茂，按需加小图、例子、误区、记忆钩子，必要时（如软件类知识）加 [Python](https://www.python.org/) 伪代码；
- **七项记录 + 两个只读检查**：`cl_loop_check` 按真实学习记录回读七项：设定目标、诊断起点、排一条路径、开始学习、记录回忆感受、收尾总结、沉淀迭代；阶段回顾与维护知识库可随时进行，不计完成、不阻塞下一步；
- **轻游戏化**：连续天数（带宽限）、章/节进度、每日一句理由；没有排行榜、金币、扣分、断签惩罚；
- **外观与主题**：9 套主题 + 自定义配色 + 背景图，深浅跟随 Agent；中英双语即时切换；全局设置与工作区设置分开；
- **知识页**：待审草稿置顶，列表内先显示最新草稿的短摘要预览；点任意草稿卡片进入完整只读详情，新草稿能读全文，已发布页的新草稿可先看新版再切换旧版。草稿发布后，刷新或下一次状态轮询会按实际已发布状态收起草稿标记，不残留旧提示。已发布页按摘要、引用与出链快速浏览；点开是适合长文阅读的独立详情，正文中的 `[[slug]]` 可跳转，下方把出处、正文里真正写下的引用与提及、只是线索的关联想法分开呈现，修订历史可展开看旧版与差异。知识库还支持只读本地关键词搜索：标题、标签、slug 与正文纯文本都能命中，多词需同时出现，英文不区分大小写，标题命中优先，结果区分已发布与待审草稿并给安全高亮摘要；点一条直接打开它的只读详情。关系页默认画出一跳局部关系图：互助引用与单向提及用不同箭头，可点任一节点换焦点，也可按文字清单阅读完整关系。Markdown 支持表格、任务列表、代码、工作区图片（SVG/PNG 与必要的 GIF）；面板只读，所有链接只来自已发布正文的显式 `[[链接]]`，不猜语义关系、不把建议倒灌进图谱；起草/发布/合并仍在对话里经 `cl_page_*` 确认，OKF 导出、健康检查与 [Obsidian](https://obsidian.md/) 导出仍保留；
- **运行日志**：默认关闭，开启后写 `~/.continue-learning/log.jsonl`（512KB 轮转、保留 7 天），可在全局设置导出，不含对话正文。

---

## 十个屏，一眼看懂

| 屏 | 它解决什么问题 | 你会看到什么 |
|---|---|---|
| 启动 | 今天从哪开始？ | 目标与进度、今日概览、学习闭环与能力一览 |
| 路径 | 我要学哪些章？现在到哪了？ | 阶段 → 章 → 节树形路径、完成度、章内节点详情；可调整同层顺序 |
| 今天 | 今天该学什么、为什么？ | 今日建议（张数/分钟/理由）、今日进展、先学再回忆入口、旧卡清单与近 7 天节奏 |
| 待复习 | 哪些旧卡该回来了？ | 今天待回忆/逾期/未来 6 天、今天起 7 天排期柱（首柱含逾期）、构成条、按阶段或时间排序 |
| 回看 | 最近常想起或想再确认什么？ | 近 N 天（默认 30）想再确认的回忆次数、回忆线索构成与标签命中率、最近常回看的卡片原文、参考要点与对照要点、可选的下一步 |
| 趋势 | 这阵子节奏怎么样？ | 近 7 天学习/回看次数、新增/涉及卡片张数、近 7 天学习回看柱状、近 28 天按天回忆记录热力格、最近常回看的内容与可选建议 |
| 知识库 | 我沉淀了什么？ | 待审草稿优先与已发布页导航、长文阅读详情（来源/链接上下文/建议线索/修订）、可换焦点的一跳关系图与文字关系清单、健康检查与导出 |
| 想法 | 有什么待验证的假设？ | 待验证/已验证/已证伪/已归档四列看板，拖拽改状态，悬停或聚焦看完整内容 |
| 收尾 | 怎么把今天收个尾？ | 今天已回忆的轮数/回忆次数与去重卡数/连续天数/该回看的卡、阶段回顾、今天串起的问题、对话内收尾与沉淀入口 |
| 设置 | 怎么按我的节奏学？ | 工作区设置（每日上限、新卡数、提示模式、知识库目录等）与全局设置入口 |

另有**全局设置**（主题/语言/背景图/运行日志调试/关于）与**当前工作区设置**（学习项目只读显示工作区名，另有学习主线、节奏、提示模式、知识库目录、只读、提醒等）；学习数据与提醒始终归工作区，全局设置不保存学习记录。

### 41 个工具，按闭环分组（节选）

| 场景 | 代表工具 |
|---|---|
| 目标、诊断与路径 | `cl_goal` `cl_diagnose` `cl_plan` `cl_stage_review` `cl_loop_check` |
| 今日与学习会话 | `cl_today` `cl_review_queue` `cl_start_session` `cl_next_card` `cl_record_review` `cl_finish_session` |
| 卡片与检索 | `cl_add_cards` `cl_list_cards` `cl_search_cards` `cl_recall` `cl_context_brief` |
| 复习管理 | `cl_reschedule` `cl_errors` `cl_weekly` `cl_coach_status` `cl_optimize` `cl_reminder` |
| 沉淀与知识库 | `cl_capture` `cl_page_get` `cl_page_list` `cl_page_upsert` `cl_page_review` `cl_page_health` `cl_page_export` `cl_graph` |
| 想法与备份 | `cl_ideas` `cl_export` `cl_import` `cl_import_obsidian` |
| 设置与环境 | `cl_settings_set` `cl_learning_home` `cl_code_map` `cl_check_sources` |

完整清单与输入输出契约见 [docs/FEATURES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/FEATURES.md)。

---

## 界面

演示工作区 `demo-project` 的真机截图（深/浅主题各一组；不含设置页与真实学习数据，完整截图见 [docs/screenshots/](https://github.com/LiuZhiDun/continue-learning/tree/main/docs/screenshots/)）：

### 右侧面板（与对话并排）

![右侧面板](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/00-side-panel-dark.jpg)

<p align="center"><sub>挂在右侧的持续学习面板：对话里学完，抬头就能看今天、路径与目标进度。</sub></p>

### 核心三屏（深色）

| 路径 | 知识库 |
|---|---|
| ![路径](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/02-path-dark.jpg) | ![知识库](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/07-knowledge-pages-dark.jpg) |
| **今天** | **待复习 / 回看** |
| ![今天](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/03-today-dark.jpg) | ![回看](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/05-errors-dark.jpg) |

### 深色主题全览

![启动](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/01-start-dark.jpg)

![路径](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/02-path-dark.jpg)

![今天](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/03-today-dark.jpg)

![待复习](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/04-review-dark.jpg)

![回看](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/05-errors-dark.jpg)

![趋势](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/06-trends-dark.jpg)

![知识库](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/07-knowledge-pages-dark.jpg)

![知识页详情](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/08-knowledge-page-detail-dark.jpg)

![想法](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/12-ideas-dark.jpg)

![收尾](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/13-finish-dark.jpg)

### 浅色主题

![浅色启动](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/01-start-light.jpg)

![浅色路径](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/02-path-light.jpg)

![浅色今天](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/03-today-light.jpg)

![浅色知识库](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/07-knowledge-pages-light.jpg)

![浅色收尾](https://raw.githubusercontent.com/LiuZhiDun/continue-learning/main/docs/screenshots/13-finish-light.jpg)

---

## 安装与升级

- **插件市场（推荐）**：Agent → 插件市场 → 搜索「持续学习 / continue-learning」→ 安装 → 重载插件。
- **本地包**：`npm pack` 后在 Agent 插件页选择本地包安装；也可把本仓库按 Agent 插件开发文档接入本地插件目录。
- **npm 包页面**：[continue-learning](https://www.npmjs.com/package/continue-learning)。
- **npm 源安装（已安装 DSH CLI）**：根据你使用的客户端选择对应 profile，在终端执行命令，装完重启或重载插件：
  - **DSH Desktop（桌面客户端）**：使用 `desktop` profile：
    ```bash
    dsh plugin --profile desktop add continue-learning@latest
    ```
  - **DSH Web（浏览器界面 / 独立 CLI）**：使用 `web` profile：
    ```bash
    dsh plugin --profile web add continue-learning@latest
    ```
  两条命令分别安装到对应 profile；如果你实际使用的 profile 不叫 `desktop` 或 `web`，换成实际名称即可。装完重启后仍看不到插件时，先确认刚才安装的 profile 与当前客户端使用的是同一个。

  以上从 npm 安装当前 `latest` 正式版。查看 npm 当前最新版本：
  ```bash
  npm view continue-learning version
  ```
  刚发版不久若仍解析到旧版，可把命令里的 `@latest` 换成具体版本号（如 `@0.5.20`）。
- **升级**：市场内更新或通过 npm 安装新版本后，重载插件即可；学习数据、目标与页面都在工作区 `.continue-learning/`，升级不迁移、不丢；跨 `schemaVersion` 时自动迁移并备份。
- **卸载**：移除插件不会删除任何工作区的学习数据。

## 数据与隐私

| 数据 | 位置 | 说明 |
|---|---|---|
| 学习数据（卡片/复习/页面/想法/计划） | `<工作区>/.continue-learning/` | 一库一世界，跨工作区不串 |
| 页面源配图 | `<工作区>/.continue-learning/assets/` | 知识页正文引用相对工作区路径；导出时复制到知识库目录 `assets/` |
| 知识库产物（Markdown 页面） | `<工作区>/learning/`（默认；可设置到独立知识库目录） | 不写入隐藏状态目录；优先级：用户设置 → `<工作区>/learning/` → 工作区根知识库结构 |
| 全局配置（外观/语言/调试） | `~/.continue-learning/` | 不随工作区变化 |

- **不联网**：插件运行时不发网络请求；
- **不读宿主内容**：不读会话转录、编辑器内容或项目文件内容；只记来源路径与标题，不抓正文；
- **不自动建目录**：只有第一次真正调用学习工具才创建；停用/卸载不删数据；
- **可只读**：打开只读模式后所有写入工具禁用，界面显示横幅，适合安全试用或演示。

## 常见问题

**Q：需要额外账号、API Key 或联网吗？**
不需要。插件本身不联网、无遥测、无外部服务；你在 Agent 中正常使用模型即可。

**Q：我的对话内容会被上传或用于训练吗？**
插件不读取完整对话转录，只保存你或 agent 明确写入学习工具的内容（卡片、复习记录、知识页、目标、学习路径、想法等），全部在工作区本地。

**Q：和 [Anki](https://apps.ankiweb.net/) 之类的卡片工具应该怎么选？**
如果你已经有一个牌组库、需要共享牌组或复杂牌组管理，继续用它们很合适；如果你希望把「刚刚在对话里弄懂的东西」当场变成可回忆、可追溯的卡片并沉淀成知识页，`continue-learning` 更直接。知识页也可以按 OKF 结构导出到 [Obsidian](https://obsidian.md/)。

**Q：一定要每天学吗？断签会怎样？**
不需要。连续天数有宽限，断档不会清零或训话；你说「今天先不学」或「今天就这样」，它不会继续打扰。

**Q：怎么备份或迁移？**
整个 `<工作区>/.continue-learning/` 目录就是完整状态，可自行复制备份；也提供 `cl_export` / `cl_import` 与 `cl_page_export` 知识包导出。

**Q：支持哪些语言和主题？**
界面支持中文/英文即时切换；主题内置 9 套并支持自定义配色、背景图与深浅跟随。

## 兼容与卸载

- 需要支持插件与 `conversation.view` 槽位的 Agent 宿主（桌面版）；以你本机宿主版本为准；
- 只读模式开启后，所有写入工具禁用、界面显示横幅；
- 停用插件：数据留在工作区，重新启用即续用；
- 彻底清理：删掉 `<工作区>/.continue-learning/` 与 `~/.continue-learning/` 即可（不可恢复）。

## 已知限制

- 学习发生在对话里：提醒由 agent 调 `cl_reminder` 触发（每个工作区每个逻辑日至多一条，按你设置的一天开始时间切日），没有独立的后台推送；
- 路径与进度在「路径」屏与「启动」屏概览中；刻意不做复杂甘特图、多人协作或独立内容编辑器；
- `cl_recall` 的向量是本地 hashed 近似（无模型、无网络），语义召回弱于数据库型向量检索；
- 排行榜、金币、庆祝动画刻意不做（保持非惩罚、不制造比较）；
- 需要 agent 主动调用工具；不主动弹窗、不追问断签。

## 文档

- [功能全景](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/FEATURES.md) —— A–J 分层清单 + 架构与流程图
- [方案设计](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/DESIGN.md) —— 唯一设计事实来源
- [UI 设计](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/ui-design.md) —— 界面与交互
- [定位与边界](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/POSITIONING.md) —— 人本主义定位、核心循环、硬边界 B1–B8、准入三问
- [方法论](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/METHODOLOGY.md) —— 吸纳了什么、明确不做什么、方法论如何落到产品
- [学习闭环](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/LEARNING-LOOP.md) —— 学习闭环与轻游戏化设计
- [知识系统](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/KNOWLEDGE-SYSTEM.md) —— 知识页目录结构、OKF 契约与维护规则
- [操作 SOP](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/SOP.md) —— 九阶段操作手册
- [变更日志](https://github.com/LiuZhiDun/continue-learning/blob/main/CHANGELOG.md)

## 参与贡献

- 参与贡献前请阅读 [CONTRIBUTING.md](https://github.com/LiuZhiDun/continue-learning/blob/main/CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](https://github.com/LiuZhiDun/continue-learning/blob/main/CODE_OF_CONDUCT.md)；
- 开 issue 前先看 [docs/POSITIONING.md](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/POSITIONING.md)（边界 B1–B8）与 [docs/FEATURES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/docs/FEATURES.md) 附录 K（已决：不做）；
- 改代码：`node --test test/*.test.mjs`、`node node_modules/eslint/bin/eslint.js .`、`bash scripts/acceptance.sh` 全绿；修 bug 带回归用例（提交钩子：`bash scripts/install-hooks.sh`，改了运行时代码却没改测试会被拦）；
- 只提交产品必需内容：状态目录、日志、临时文件、内部流程记录、测试截图不入库；
- 第三方依赖须确认许可并在 [THIRD-PARTY-NOTICES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/THIRD-PARTY-NOTICES.md) 登记；
- 提交信息用 Conventional Commits（`feat(scope): ...`）。

## 安全与隐私

- 运行时不发网络请求、不上传任何数据；检索与向量都在本地完成。
- 数据目录：`<工作区>/.continue-learning/`；全局偏好：`~/.continue-learning/global.json`（不含学习数据）。
- 发现安全问题请通过 [SECURITY.md](https://github.com/LiuZhiDun/continue-learning/blob/main/SECURITY.md) 的私下渠道报告，不要公开披露细节。

## 开发

```bash
node --test test/*.test.mjs   # 单元回归（646 条）
node node_modules/eslint/bin/eslint.js .   # eslint
bash scripts/acceptance.sh   # 冒烟验收（66 条）
node scripts/selftest-loop.mjs   # 七项记录 + 两个只读检查的闭环自测
```

项目管理：开发过程中使用 [my-ai-pm](https://github.com/LiuZhiDun/my-ai-pm) 技能套件进行项目管理。

MIT License · [LICENSE](https://github.com/LiuZhiDun/continue-learning/blob/main/LICENSE) · 第三方许可见 [THIRD-PARTY-NOTICES.md](https://github.com/LiuZhiDun/continue-learning/blob/main/THIRD-PARTY-NOTICES.md)
