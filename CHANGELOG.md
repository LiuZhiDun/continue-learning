# Changelog

本项目的所有重要变更记录在此文件。

格式基于 [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/)，
版本号遵循 [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html)。

## [Unreleased]

### Added
- 学习路径图独立页（BUG-121）：工作台新增「路径」屏（导航十项），按父单元/依赖把 `cl_plan` 的节点渲染成可展开的树形结构（状态点、类型、摘要、标签、显式依赖、完成度），未完成节点可就地「先学」预填；支持拖动节点（HTML5 拖放）或 `↑/↓` 按钮在同一分支内调整顺序，POST `/api/continue-learning/plan-order` 持久化到 `plan.json`（schemaVersion 2，旧版文件自动备份 `plan.json.v1.bak` 并迁移）；启动屏学习路径卡新增「查看路径图」入口，中英文同步。
- 学习闭环先学后测 + `new` 只出新卡模式（BUG-117/118）：启动屏展示九步学习闭环（定目标/测起点/排路径/先学/示范/理解确认/出题反馈/间隔复习/反思沉淀）与当前步/下一步预填按钮，今天屏拆成「旧卡复习 · N」「新内容 · N」两条路并给出「今天怎么学」引导；协议补充 9 步闭环、`cl_start_session({mode:"new"})` 只出新卡、先示范与理解确认再出题、agentic-ai 方法论（任务分解/显式规划/基于工具结果的反思/按需子代理并行/不堆多智能体）；修复用户要新卡时被到期旧卡顶替的问题。
- 学习内容完整可见：今天屏「今天已经过了」、待复习屏（按排期/按阶段）、错题屏「最近卡住的几张」与收尾屏「今天串起来的」所有学习行都可点击或键盘展开，展示题面、参考答案、判据（标出已命中）、判分理由、来源信息/引文/链接与标签；状态接口与 `cl_errors.recent` 补齐 back/criteria/source/evidence/criteriaHit/criteriaTotal，今日已过与错题最近条目上限提升到 50，不再截断学习内容（BUG-114）。
- 笔记默认进入知识库体系：`cl_note` 在保留原始笔记（`learning_notes.md` 与 `notesToday` 统计）的同时，追加到当前项目的知识库页草稿《学习笔记》（`src/core/pages.mjs` `appendNoteToKnowledge`）：同一项目复用同一页、按 `## YYYY-MM-DD HH:MM` 分段，只读模式拒绝；草稿仍需 `cl_page_review` 发布，不会改动已发布正文。
- 学习协议再补三条（2026-12-15）：学完一节 / 口头验收后立刻沉淀（判分结束主动给出「收成 N 张卡」的题面 + 判据并问要不要建）、列卡前先回看刚验收未入库的要点并提示收卡、过完模块顺手 `cl_note` 落账；话术口径统一为「该复习」，不出现「过期 / 到期」。
- 插件版本只在「全局设置 → 关于」显示（工作区相关页面不再显示版本与更新时间）；未初始化 / 未绑定项目状态也返回插件版本。
- 会话断点恢复：活动轮次快照落盘 `sessions.jsonl`（追加式 `session_state` 事件，重启回放重建当前出题卡与进度）；DSH 重启后可继续同一轮（`cl_today` 返回 `unfinishedSessions`，面板显示未完成轮次），`cl_record_review` 续记不报错；只读模式不落盘，快照写失败不阻断学习。
- `cl_errors` 新增 `suggestions`：同一张卡在窗口内反复低分（≥2 次）时给出改进建议（拆小问题 / 补判据 / 换问法），只读展示，不自动改卡，需用户确认后调用 `cl_add_cards`。
- 学习协议新增三条：断点恢复（用原 `sessionId` 续轮）、错题建议先问用户卡点、发布/合并前先给变更摘要；并新增「交接卡」模板（项目与工作区 / 目标与单元 / sessionId 与当前卡 / 用户要点 / 判分口径 / 下一步），不新增工具。
- 学习协议再补三条：落库前自检（记卡片/页面/目标后回读关键字段）、两段式复习（先让用户答要点再对照判据）、子代理并行（可把「提取要点出处」交给 subagent）、代码执行交宿主（评分/动作由宿主工具执行）。
- 流程级效率指标（记 / 判 / 调 / 沉淀）纳入内部性能记录，按真实会话 `tool-trace.jsonl` 统计。
- 判据分级：`cl_add_cards` / 页面判据支持「必答：」「加分：」前缀（中英文），`parseCriteria` 拆成必答/加分两组，`ruleJudge` 先去前缀再匹配；既有不带前缀的判据按必答处理。
- 错题视图增强：`cl_errors` 在原有错因/标签计数外，补充 `byTypeShare` / `byTagShare` 占比、近 7 天 vs 前 7 天 `trend`、以及 `nextStep` 下一步建议（优先指向反复卡住的卡）。
- 高风险改动先给提案：`cl_reschedule` 一次改期 >5 张时返回提案、不写盘，需带 `confirm: true` 执行；`cl_plan` 一次写入 >3 个节点或归档动作时同样先给提案并要求 `confirm: true`。
- 工具描述升级为四段式：42 个 `cl_*` 工具都带「何时用 / 何时不用 / 返回 / 示例」指引；学习协议补充落库前自检、两段式复习、高风险确认、子代理并行、代码执行交宿主。
- 离线评测与报表：新增检索黄金集离线评测脚本与 `test/offline-eval.test.mjs`（recall/MRR/nDCG + judge κ 门槛 + 全流程不联网场景）；新增 `scripts/trace-report.mjs` 输出工具 trace 报表；工具 trace 汇总增加按工具错误率/p95 与最差组件。

### Changed
- 学习路径屏升级为工作流视图（BUG-122）：按阶段自动分列（`n1` / `n2` / `n3` … 各成一列），阶段间有箭头连接、阶段内子节点用纵向连接线和编号徽标串成流程，阶段卡显示子树完成进度条与状态图例；保留原有树形层级、`先学` 预填、同分支拖动/↑↓ 排序与恢复默认顺序，窄版自动转为纵向流程。
- 学习闭环与今天屏两条路可点击预填：启动屏九步学习闭环的每一步、底部下一步动作按钮、今天屏「旧卡复习 / 新内容」两张引导卡都可以直接点击把对应提示词放进输入框（不再只有小按钮能点、「下一步」只是提示文字）；今天屏「旧卡复习」行统一用暖色「待复习」chip，不再因今天学过就误标「已过」而与「N 张卡在等你」数量矛盾；学习闭环的「先学/示范/理解确认」改按今天是否真正有学习记录判定（`reviewKind` 为 learn/relearn），不再把仅新建卡算成已学完。
- 学习协议补「禁止只聊不建卡」硬约束：用户同意一批未入库的新题/新内容要「过一遍」时，先 `cl_add_cards` 收题面 + 参考答案 + 判据，再 `cl_start_session` 出题（用户已明确确认整份清单即视为建卡确认）；口头出的题没走 `cl_next_card` 不算入库，过完一轮立刻收成卡；`cl_note` 只记进度、不代替建卡（BUG-116）。
- 面板状态接口性能优化（BUG-115）：`/api/continue-learning/state` 增加 5 秒短 TTL + 状态文件指纹（mtimeNs/size）响应缓存，状态文件一变立即失效，命中缓存不再重算；未命中时 `scope.jsonl` 按文件签名缓存、`plan.json` / `page-revisions.jsonl` 只读一次，卡片/复习单趟归类（新卡额度、今日投影、未来 7 天、阶段分组、周趋势、页面健康/图谱共享索引），数据增长后面板首开与切换不再卡顿，学习/面板数据口径不变。
- 趋势屏按「学习 / 复习」两个维度区分：`weeklySummary` 每天新增 `learned`（`reviewKind === "learn"` 的去重卡数）与 `reviewedOnly`（复习/重学），总计新增 `learnedReviews` / `learnedCards` / `allCards` 且 `reviews/cards` 只统计复习与重学；趋势屏每组显示学习柱（主色）与复习柱（暖色）并带图例与双数值，28 天热力与 `cl_weekly` 同步拆分口径。
- 已复习 / 待复习用颜色区分：今天屏「今天先过这些」的待复习行用暖色侧条 + 暖色「待复习」chip，「今天已经过了」用主色侧条；待复习屏在阶段与按排期列表里给已复习（已排期/到期未到）行加主色侧条与绿色「已复习」chip，待复习行用暖色侧条与暖色「待复习」chip；「未来 7 天」柱状图与「构成」堆叠条同步这套语义色（待复习暖色、已排期/已复习主色绿、空值弱化灰）（BUG-112）。
- 「笔记落账」统一取代「验收落账」：今日进展第三格、`cl_today`、学习协议与工具描述中英文一致；`cl_note` 仍按解析项目打标并计入今日笔记落账。
- 新卡数量按「可学新卡 = min(当日额度, 库内新卡)」展示：`buildQueue` 输出 `new.available` / `new.learnable`，`cl_today` / `cl_context_brief` / `cl_review_queue` / `cl_reminder` 与面板启动屏、今天屏统一读可学数；空库或库存不足时不再虚报额度，空库提醒不打扰。
- 待复习屏数据组织：阶段分组优先按排期是否已到（学习中的逾期卡归入「今天该过」，与队列该复习同口径），导航徽标统一取 `todayPlan.due.total` / `queue.due.total` / 已发布页数；未来 7 天负载柱图容器改用 `min-height`，柱体不再溢出盖住「未来 7 天」。
- 知识页数据按页面 id 归并：草稿匹配、待审标记、修订历史与导出取页都改用页面 id；已发布页不会被同 slug 的其它草稿误标待审；导出默认取已发布修订，`view: "draft"` 才导出草稿快照，面板导出按钮按当前查看视图提交。
- 今日进展同时计入「新学卡 / 笔记落账」：`cl_today` 与状态增加 `createdToday`（今日新收卡数）与 `notesToday`（今日笔记落账条数，来自 `learning_notes.md` 按项目打标的 `cl_note`）；`cl_today` 文案把「今天已完成」改为「今天已复习」（只算复习），并单列「今日进展：新收 N 张卡 · 笔记落账 M 条」；面板今天屏与启动屏将其做成与复习同权重的独立三格区块（新学卡 / 今天已复习 / 笔记落账，大数字高亮，每项带 `?` 说明对应阶段与口径）；`cl_note` 自动按解析项目打 `[project:...]` 标签。
- `cl_plan` 改为原子写（临时文件 + fsync + rename），写后不再二次读盘；长尾耗时下降，文件不会因中断写坏。
- 学习路径卡改为折叠/限高滚动列表：默认显示 4 个单元，可展开全部（展开后仍限高滚动）并收起，避免单元较多时挤掉下方「开始一轮」等固定内容。
- `cl_goal` 不带参数时的启动提问不再返回写死的固定题目与 Agent 选项，改为返回字段约束与引导，由 agent 结合当前项目/工作区与用户诉求自行拟题（中英界面文案同步不变）。

### Fixed
- 工具渲染的今日摘要与可学新卡口径统一（BUG-120）：`cl_today`、`cl_goal`（`today` 嵌套）与 `cl_review_queue`（`new` 嵌套）现在都通过统一的 `queueSummary` 读取数据；空库时不再把当日额度 5 当成可学 5 张，`cl_goal` 也不再漏读 `today` 里的该复习数、今天已复习数、今日进展与目标。新增 `test/tool-view.test.mjs` 回归。

## [0.5.1] - 2026-12-14

### 界面
- v5 面板改版（2026-12-14）：九屏统一标题区（kicker → 标题 → 引导句 → 主操作 → 四格统计），「今天/启动/待复习」用环形与指标块，「知识库」健康用横条，「错题」错因用构成条，「趋势」用柱状 + 28 天热力；导航「今日→今天」「知识页→知识库」「工作区设置→设置」，面板只跟随宿主主题变量（`--dsh-*`），明暗与第三方主题自适应。
- 九个屏幕接入数据化组件：今天用环形进度 + 指标块，待复习用构成条，知识库健康用横条，错题加错因构成条；比例用环形、构成用堆叠条、健康用横条，不靠新增文案堆信息。
- 补齐九屏里「有数据没露出」的部分：待复习行加判据条数与来源原文悬停、错题加次数与上次时间、知识健康可看孤页/断链/久未更新明细、工具轨迹加按工具分布、启动页显示本会话进行中、今日数字块下补「今日建议 N 张 · 约 M 分钟」、收尾页列今天串起来的卡。
- 排期与逾期改用相对日期（今天 / 昨天 / N 天前），不再满屏 ISO 日期。
- 「提醒」「页面写入知识库目录」从按钮换成开关控件，设置页误触更少。
- 设置页「只读」控件由文字按钮改为与提醒/页面写入一致的拨动开关（保留开启二次确认，BUG-105）。

### Fixed
- 今日进展区块右上角摘要仍显示旧称「验收」：统一为「新学 · 复习 · 笔记」（BUG-111）。
- 空库或库存不足时仍显示「新卡额度 8」：改为「可学新卡 = min(额度, 库存)」，空库显示 0（BUG-107）。
- 待复习屏未来 7 天负载柱向上溢出盖住「未来 7 天」标题；学习中的逾期卡归在「学习中」而非「今天该过」，与队列该复习和构成计数不一致（BUG-108；12-19 柱值 1 属 FSRS 正常排期）。
- 导航徽标数据源错误：该复习传入对象、待复习取了不存在的字段、知识库把草稿算进去；改用 `todayPlan.due.total` / `queue.due.total` / 已发布页数（BUG-109）。
- 知识页数据按 slug 匹配导致同 slug 串页、已发布页被误标待审、修订历史查不到、导出已发布页夹带草稿正文（BUG-110）。

- 学习路径卡原先只显示前 4 个单元，现在展示全部单元（BUG-106）。

- 导出与知识库投影里的本地图片会连同文件一起落地：相对路径按工作区根解析，图片复制到 md 同目录、链接改写为同目录文件名，Typora/Obsidian 打开即可见（BUG-86）。
- `cl_page_export` 省略 `dir` 时改落设置里的知识库目录（优先 `project.artifactsDir`），不再落到工作区根目录（BUG-87）。
- 知识页里的工作区图片不显示：`assetUrl` 之前返回根相对地址（`/api/continue-learning/asset?...`），官方 `MarkdownText` 只接受 http(s)/data/blob/dsh-app 绝对来源，整张图被丢弃只剩 alt（BUG-85）。现在按页面 origin 生成绝对 URL。
- 面板状态接口不再调用不存在的 `store.listReviews`，修复「出了点问题（E_INTERNAL）」白屏提示（BUG-84）。

- 知识库目录保存时校验并创建：路径必须是绝对路径，不存在则自动创建，同名文件会被拒绝并给出可操作提示。
- 错题视图的标签分组不再把 `project/` 项目标签当成错因（与周报弱项口径一致）。
- 本地来源（note/loose/node 等）不再被误判成「外部来源缺证据」：可靠性分档补 `local`，只有 web/skill/preset 才按外部证据核验（BUG-78）。
- `project.artifactsDir` 只接受绝对路径：相对路径会落到进程 cwd，现在与面板同一口径直接拒绝（BUG-79）。

### Changed
- 导出统一为 OKF 知识包：`cl_page_export` 去掉 `format` 参数与 md/okf 两套逻辑；面板按钮改为「导出」与「导出知识包」；导出一律写设置里的知识库目录并按桶落文件（含根 `index.md`/`log.md`），不再进 `pages/` 子目录。
- **重新冻结（2026-12-14，ACTIVE）**：`POSITIONING.md` §8 定义冻结白名单（bug/perf/安全/可用性微调/文档测试）、禁止项与例外流程（三问→书面批准→两处记录→只做一件）；`feat:` 前必须走例外。
- 产品定位与边界成文：新增 `docs/POSITIONING.md`（核心循环、硬边界 B1–B8、明确不做、准入三问）；`AGENTS.md` 新增硬规则 10，`CONVENTIONS.md` 新增 §13，附录 K 入库判定改为先过三问。
- 投影目录统一到「知识库目录」（`project.artifactsDir`）：废弃 `pages.exportDir`，旧配置读取时自动迁移并提示。
- 术语统一：设置项与文档里的「学习目录 / 学习产物」改为「知识库目录 / 知识库产物」（只改文案，配置键 `project.artifactsDir` 与目录布局不变）。
- 用户可见文案统一：界面与对话里的「到期」改为「该复习」（数字卡改为「该复习的卡 · 排期在今天或更早」，待复习屏加口径说明），并加守卫测试防止旧词回流。

### 新增
- 本地检索 `cl_recall`：BM25（中文单字 + bigram）+ 可插拔向量（`identity` 稀疏 / `hashed` 双哈希 256 维、L2 归一）+ RRF 融合；`bm25` / `vector` / `hybrid` 三模式，返回卡片与页面来源及双路分数；不联网、零新依赖。
- 上下文快照 `cl_context_brief`：≤300 字的今日安排 / 目标倒计时 / 上次一条 / 常卡 / 连续天数，会话开场注入一次；学习协议同步加一句用法。
- 工具调用 trace：每次执行落 `runtime/tool-trace.jsonl`（工具 / 耗时 / 成功 / 错误码），状态接口新增 `toolTrace`（总数 / 错误率 / p50 / p95 / 按工具 / 按错误码 / 最近错误），面板新增只读「错误与延迟」卡。
- 判分一致性评测：core 提供 Cohen κ / 一致率 / 混淆矩阵与规则基线 judge；`scripts/judge-eval.mjs` 对 `test/fixtures/judge-set.jsonl`（30 条）生成 Markdown 报表（规则基线 κ=0.737，可参考）。
- 工具可靠性约定：`DESIGN.md` §19（超时 / 重试 / 幂等 / 失败注入）；新增 `test/reliability.test.mjs`（trace 写失败、坏行、空库、异常文本、重复评分、κ 非法输入）。
- 判分审计（P0）：`cl_record_review` 新增 `criteriaHit`（本次命中的判据下标，越界会报错），复习日志记下 `criteriaHit` / `criteriaTotal`；面板「今天已经过了」每项显示「判据 2/3」。
- 来源徽标（P0）：待复习列表与今日已过列表每张卡显示来源强度徽标（已核验 / 未验证 / 本地 / 自评），数据来自既有 `evidenceTier`。
- 面板可感知增强：今日已过显示评分与下次复习日；待复习支持「按阶段 / 按排期」切换；知识页显示「谁引用了我」；收尾屏可复制收尾摘要；头部显示版本号与最近更新时间。
- 图谱多粒度：`cl_graph by=project|tag` 生成分组子图；面板知识页新增「知识图谱」卡片（页/链接/孤页/未解析 + 一键出图），启动屏新增「知识库」卡片，左导航加数量徽标（该复习/队列/页/想法），设置页知识库目录可一键复制。
- 启动屏（新首屏）：目标卡、学习主旨、学习路径、开课向导、开始一轮从今日屏拆出；今日屏只留数字（到期 / 新卡额度 / 今日已过）、今天先过这些、今天已经过了、提醒卡与「今日建议」一行。
- 能力一览（启动屏底部）：42 个工具分两组折叠（你会用到 8 项 / 你可能会用到 11 项），每项点一下把说法放进输入框。
- 待复习屏按学习阶段分四组（新一轮 / 刚学 / 在学 / 在巩固）+「易忘」「稳了」两档，每项显示下次到期；列表不再写死上限。
- 今日屏「今天已经过了」显示本次判定（四键文案，不出现分数）。
- 卡片可靠性分级（BUG-66）：新增 `evidence {url, quote, fetchedAt}`（引文 + 链接 + 抓取时间）；`cl_add_cards` 暴露该字段，卡片视图回传 `sourceTier`。
- 三档强度：`self`（自评）、`external-unverified`（有来源无引文）、`external-verified`（链接与引文都有）；`cl_coach_status.sourceQuality` 增加 `externalVerified` / `externalUnverified` 计数。
- 硬门槛：`web` / `skill` / `preset` 这类外部事实来源建卡时缺 `criteria` 直接拒绝（E_VALIDATE）；缺证据仍可建卡但会给「外部来源缺证据」警告。
- 学习协议新增「可靠性口径」：判分先对照 `evidence.quote` 再对照 criteria，自评来源不得当成外部事实。

### 修复
- 新卡额度被其他项目占用（BUG-75）：`introducedToday` 未按项目过滤，A 项目引入 5 张后 B 项目 `quotaLeft=0`；现在按项目计。
- `cl_review_queue` 的「今天已完成」恒为 0（BUG-76）：`reviewStatus` 返回 `todayDone`，渲染读 `reviewedToday`；现在两个字段都兼容。
- 目标卡「本周已过 N 张」口径误导：实际是**滚动近 7 天 + 去重卡数**，与今日「次」不一致。现在写清「近 7 天过了 X 张（N 次）」（BUG-70）。
- 短复习标记此前永远不显示：`cl_next_card` 把 `shortReview` 挂在 `card` 上，渲染层却读顶层字段（BUG-69）；段测 C 组当场修复。
- `cl_record_review` 的 `cardId` 改为可省略（默认本轮当前出题卡）：此前 `cl_next_card` 不下发卡 id，正常对话流程评不了分（BUG-67，用户实测 2026-12-12）。
- 项目来源提示在宽/窄布局不一致（BUG-65）：宽屏只认 `cwd` 来源，`workspace` 来源干脆不显示；窄屏却显示「跟随会话所属工作区」。现在统一走 `FollowingHint`，三种来源（会话绑定 / 跟随会话所属工作区 / 跟随当前目录）只有一处文案。
- 项目仍会显示成别的工作区（BUG-64）：会话在**仓库工作区**里跑过 `project=demo-project` 的测试，`scope.jsonl` 就留下「本会话 → demo-project」的绑定；重启后 cwd 为空，面板按绑定显示成了别的工作区。现在**会话绑定只在本工作区有效**：必须等于工作区名或以「工作区/主题」开头，否则忽略并记 `scope-ignored` 日志。
- 项目绑定偶尔串到别的工作区（BUG-63）：`state` 在「有这个会话 id 却认不出它」时仍拿 15 分钟内最近活动 / 全局最近项目兜底，于是把别的工作区的项目名显示过来。现在只要带 `sessionId` 就不再猜项目（显示「未绑定项目」，可用「跟随会话」重新绑定），并新增 `state-project` 日志记录 project/source/cwd/sessionId/dir 便于定位。
- 很多「填充提示词」的按钮点了没反应（BUG-62）：`Workbench` 调 `setToast` 但该作用域没有声明（提示状态在 hook 里），点击时抛 `ReferenceError` 被 React 事件吞掉，所以既没填也没提示。
- 开关落地后立刻按新状态取数据（BUG-60）：会话里点开「在本工作区启用」后，状态接口先落地开关却仍按旧 context 返回「这个工作区还没有开始」，面板要等下一次轮询才出数据；现在落地后立即重新解析并带回今日数据。
- 开关与面板状态不同步（BUG-59）：宿主重启后会话 cwd 为空，`state` 路由按会话绑定反查时依赖 `readyWithCwd`，工作区被关闭或未初始化就读不到绑定，于是「按钮是开的、面板却没有数据」。现在先直接读各工作区 `.continue-learning/scope.jsonl` 定位绑定，再退回原路径；补一条守卫测试。
- 输入框左侧「持续学习」座位在 overlay 槽位里点不动（BUG-58）：槽位层默认 `pointer-events: none`，座位元素没有显式接管鼠标，点击会穿透到下面的输入框。已给 `.cl-composer-toggle` 加 `pointer-events: auto`，并补一条源码守卫测试。
- 座位「持续学习」开关不再依赖会话 cwd：刚重启、会话还没绑到工作区时，先按会话记住开关（全局 `sessionToggles`），解析出目录后自动落地，按钮不再「点了没反应」（BUG-56）。
- 关闭着的工作区也能被反查识别（`findBoundCwd` 遍历全部登记），避免「关了之后按钮就永远失效」。
- 补齐漏接的预填按钮（BUG-53）：`ScreenToday` 未接收 `onFill`（「今天先不学」点了会报错）、起点三选一与计划单元「开始」仍在走复制；现在全部走 `onFill` 预填，并加组件级守卫测试（用到 `onFill` 的组件必须声明并传入）。
- 预填成功后统一给「已放进输入框，检查后发送即可」的提示；找不到输入框时兜底复制并提示（BUG-53）。
- 预填提示词的按钮统一走一个入口（BUG-53）：`回到对话开始/打开对话开始`、`今天先不学`、`帮我串起来讲`、`记一条想法`、`沉淀成知识页`、`让 agent 带我收尾`、`阶段回顾`、`看看这一周` 都走 `prefillComposer`（官方 `inputActions.insertText` → `setDraft` → Lexical contenteditable 兜底），不再各写一套、也不再悄悄退化成复制。
- 槽位 `conversation.input.overlay` 注册引用了未定义的 `rememberComposerActions`，输入框未挂载时捕获不到 `inputActions`；已补齐，并在会话视图槽位里同时捕获。
- 知识库目录默认指向当前工作区绝对路径（不再是状态目录下的 learning），面板里直接显示这个默认路径。
- 「打开对话开始」真正把起步话写进输入框：优先用宿主公开的 `conversation.input.overlay` → `inputActions.insertText/captureInsertion`（与设计台、Better Sidebar 同一套接口），拿不到才退回 DOM 兜底（BUG-53）。
- 「在本工作区启用」不再因为宿主重启后 `cwd` 为空而静默失败：把 `sessionId` 交给宿主解析工作区（`resolveContext` 支持按绑定反查），并记录 `enable-enter` / `enable-fail`（BUG-53）。
- 「页面写入知识库目录」等带点配置键保存不生效（BUG-50）：`setConfigValue` 之前把 `pages.syncFiles` 写成扁平键，读配置的地方看不到。
- 项目绑定跨工作区串味（BUG-48）：`scope.jsonl` 的会话绑定现在带工作区目录，读取按当前工作区过滤；旧的无目录绑定视为失效，面板不再在 A 工作区显示 B 工作区的项目名。
- 知识库屏图谱统计的「孤页」与知识健康「孤儿页」口径不一致（BUG-101）；统一为「无反向链接且未挂卡」。
- 页面正文代码片段里的 `[[slug]]` 被当成真实链接，产生假断链（BUG-99）；`parseLinks` 改为先剥离围栏代码块与行内代码。
- 知识健康「断链」明细显示 `[[undefined]]`（BUG-100）；改为读取健康检查行里的 `from.slug` 与 `slug`。
- 右侧栏打开、会话视图落在 mid 宽度（760–1040px）时，收起侧栏只隐藏导航、宽度仍占 198px（BUG-88）；补 `.cl-rail.cl-rail-mini` 同权重后置规则，收起后真正变 38px。
- 启动屏「能力一览」副标题写死「40 个工具」，实际注册 42 个（BUG-89）；改为 `TOOL_COUNT` 常量并加回归守护，避免再漂移。
- 目标剩余天数两处口径不一致（BUG-91）：`cl_today` 按目标日 23:59:59 算、`cl_goal`/面板按 00:00 算，同一天会差 1 天；抽 `src/core/goal-days.mjs` 单一实现，today/stage/status 三处同源（目标日 00:00 起算、向上取整、不 <0）。
- 面板「学习路径」卡在新建路径（0/N、没有进行中单元）时一个「开始」按钮都没有，无法从面板启动单元（BUG-92）；改为每个未完成单元都显示「开始」。
- 面板 kicker（小标题行）左右两段文字粘连成一句，例如「周一0.5.1」「近 7 天复习 0 次」「5先自己答」（BUG-93）；`.cl-kicker` 补 flex/两端对齐/最小间距。
- 设置页修改数字或开关后配置已保存，但界面没有任何成功提示（BUG-94）；保存成功先弹「已保存」再刷新。
- 知识库屏只显示草稿数量、看不到也点不开待审草稿（BUG-98）；页列表改为已发布与草稿混排，草稿置灰标「待审」，点击直接打开草稿预览。
- 切换 English 后多数界面仍显示中文（BUG-104）：补齐 300+ 条中英词条、把 3 处模板拼接文案与日期格式改为按语言切换、服务端初始化提示也可译，并加回归守卫。
- 同一张卡连续重出达上限时提示「本轮结束：按跳过处理」，但会话其实未结束、还能继续出题（BUG-95）；改为按跳过处理并直接继续下一张。
- 待复习屏「今天该过」把新卡额度也算进去（显示 3，今天屏 / cl_today 的「该复习」是 1）（BUG-96）；改为只算该复习的卡（queue.due.total）。
- 设置页报错文字是普通白色、把值改回原样后旧报错也不消失（BUG-102）；报错统一危险红色（新增 `--cl-danger`，亮/暗两套主题），输入变化即清错、改回原值也清错。
- 导出到非空目录被拒时，错误提示带上了复习流程的「先评分再取下一张」（BUG-103）；改为自带「为什么 / 怎么办」，不写盘、不套用 E_STATE 通用提示。
- `cl_page_upsert` 的 `sources` 参数先前无法传任何字段（宿主校验报 `is not a declared property`）（BUG-97）；补齐 `kind/ref/title/hash` schema 声明。
- 工具参数里的 POSIX 绝对路径在 Windows 宿主被当成 `C:\home\...` 并落盘错位（BUG-90）；Windows 宿主下明确拒绝并提示改用 `\\wsl.localhost\...`、盘符路径或工作区相对路径。
- 开课向导默认把「从零开始」高亮成已选，未选择也像已选（BUG-2）；三个阶段按钮一律普通样式，点哪个才选哪个。
- `cl_weekly` 的「复习 M 张」与面板趋势「复习 N 次」单位混读；统一渲染为「复习 N 次（M 张卡）」。
- 亮色默认主色在白底/淡底对比不足（3.72–4.31:1）；默认 `--cl-accent` 加深为 `#1f7a53`（5.29:1 / 4.64:1）。

### 变更

- 面板按「Apple 式克制层」重组：每屏一个 hero 块（大标题 + 两个动作 + 四格数字）、段落用发丝线分隔、去渐变/阴影/货架式卡片；今日屏重写为 hero + 「今天先过这些 / 今天已经过了 / 目标」三段（2026-12-14）。
- 默认首屏改为「启动」（A09）：打开面板先看目标、路径和今天从哪开始；导航九屏——启动 / 今日 / 待复习 / 知识页 / 想法 / 错题 / 趋势 / 收尾 / 工作区设置。
- 「跟随会话」改为「跟随会话所属工作区」（BUG-63 收敛）：没显式绑项目时，项目名直接取**这个会话所在工作区的目录名**（如 `continue-learning`），不再按 cwd 推导、也不再用最近活动/最近项目兜底；面板上的来源提示同步改为「跟随会话所属工作区」。
- 学习主旨（新增可见层）：今日屏加「学习主旨」卡（目标效果 / 起点 / 关注点 / 每周投入），工作区设置里可直接把起点改成「从零开始 / 有点基础 / 先验证」并即时落库（写入 `plan.json` 的 `diagnosis`，与 `cl_diagnose` 同一入口）；卡上的「调整」会把当前主旨拼成一句话预填到输入框，改完由 agent 用 `cl_goal` / `cl_diagnose` 落地。
- 判分口径（有效性）：systemPrompt 新增「判分口径」硬约束——先复述再给差距、判据不清就追问、卡带 `criteria` 时逐条对照、`source.kind=self` 时提示「这是你自己的解释，可再验证」、不编造「你应该记得」。
- 建卡可靠性：`cl_add_cards` 在缺 `criteria` 或 `source.kind=self` 时返回 `warnings`（照实转述），不再静默建不可判分的卡。
- 教练视图补来源质量：`cl_coach_status` 新增 `sourceQuality {self, external, unknown, cardsWithCriteria, total}`。
- 开关即插件生效/失效（BUG-57）：任一工作区开启时注册 40 个 `cl_*` 工具与学习协议段；全部关闭时整包撤掉——宿主随之提示「工具已更新」「continue-learning:protocol no longer apply」，行为与「电脑控制」一致。
- 「打开对话开始 / 回到对话开始」不再只切换视图：会切回对话并把一句起步话**预填进输入框**（不自动发送，由用户按发送）；DSH 无公开预填 API，用原生 setter + input 事件实现，失败时记 `prefill-fail` 日志。
- 工作区设置去掉「默认项目」（仍作工具兜底），新增「知识库目录」输入框：可显式写绝对路径或相对路径 `my-learning`，留空回到默认。
- 设置每项都有「?」说明；数字框回车/失焦即保存。
- 「工作区设置」不再只读：面板内可直接改「一天开始于 / 每日上限 / 每天新卡 / 提示模式 / 提醒 / 页面写入知识库目录」，打开只读需二次确认；写入走新路由 `/api/continue-learning/settings-set`，与 `cl_settings_set` 共用 `setConfigValue` 校验。
- 知识库目录：允许填绝对路径（含 Windows 盘符与分隔符），空值表示回到默认；设置页显示完整「当前写入」路径。
- 知识包导出卡片文件名统一为 `<id前8位>-<标题短名>.md`（保留中文、去除 Markdown 反引号、清洗非法字符、无可用标题兜底 `card`；唯一键仍是 frontmatter `x-cl-card`），页面仍为 `<桶>/<slug>.md`。

### 移除
- 移除左侧栏「持续学习」一级入口：入口只保留会话顶部视图与右栏 tab，命令面板的直达命令改为打开会话视图；对应 UI 测试从 9 条缩到 8 条并重新编号（A01–A08）。
- 知识库目录改为手填完整路径：输入框里写绝对路径即可（如 `E:\projects\demo-project\my-learning` 或 `/home/me/learning`），留空表示用默认目录；不再提供目录选择窗与目录管理（新建/重命名/删除）。

## [0.4.5] - 2026-12-11

### 修复
- 关闭工作区后面板仍占满会话视图（BUG-34）：关掉的正是本会话绑定的工作区时以关闭为准，面板回到「在本工作区启用」并恢复默认布局（不再隐藏输入框座位）。
- 学习开关与面板不一致（BUG-33）：会话已绑定工作区时，状态接口以会话绑定为准，不再被宿主给出的其它 cwd 的关闭状态挡掉。
- 客户端把状态目录（…/.continue-learning）当 cwd 上传时还原成工作区根，避免把状态目录登记成独立工作区并生成嵌套状态目录。
- 学习开关点了没反应且反复回归（BUG-35）：开关/面板/页面详情改走同一个判定（`src/core/workspace-resolve.mjs`），状态接口回传 `workspace`，开关按回传目录执行；toggle 路由补上路由日志与失败原因。
- 页面 slug 退化成单字母或时间戳兜底（BUG-36）：中文标题现在得到稳定的 `p-<hash8>` slug，同标题重复起草照旧报 `E_CONFLICT`，不再需要手动传 slug。
- 来源失效检测把非文件来源也当文件查（BUG-37）：`web`/`skill`/`preset`/`page`/`node` 等来源标记为 `skipped`，不再误报 `missing`。
- Obsidian 导入同一行产出两张卡（BUG-38）：`#flashcard` 后的 `问题::答案` 只产出拆分后的一张，重复行按 front+back 去重。

### 修复（续）
- 修订页面时省略 `project` 不再把已发布页的项目冲成 `null`（BUG-46）：知识健康、知识图谱、页面列表的项目过滤恢复正确。
- `cl_graph` 的 Markdown 围栏不再拼进说明括号（BUG-44）。
- 未设目标截止时间时，每日提醒不再显示「还剩 ? 天」（BUG-43）。
- 面板曾显示陈旧占位（BUG-39）：清空后仍出现「今天没有到期的卡 · 已过 N 次」，根因是客户端缓存的状态未随清空刷新。
- 输入框座位按钮发白、看着像空图标（BUG-40）：样式依赖插件内 CSS 变量且注入晚于挂载，改为固定色板并把样式注入 `document.head`。
- 会话顶部「持续学习」页签到全屏工作台白屏（BUG-41）：`fullView` 在 `const data` 声明前引用（TDZ），调整声明顺序并加守卫测试。

### 变更
- 插件 logo 统一：`icon.svg`（书 + 向上箭头）为唯一美术源，`scripts/gen-icon.mjs` / `scripts/sync-icon.mjs` 生成与同步；输入框座位按钮、面板标题、插件市场图标共用 `Mark` 组件。
- 座位按钮对齐 DSH「设计台」胶囊：24px 高、6px 圆角、开启态淡底 + 品牌绿图标、关闭态灰点灰字，不再随所在视图改变外观。

## [0.4.4] - 2026-12-11

### 新增
- 知识页在每次起草、发布、合并后自动投影到知识库目录：`<知识库目录>/10-knowledge/<slug>.md`（`kind=index|moc` → `00-index/`、`problem` 标签 → `30-problems/`、project 页 → `20-projects/`），Obsidian 兼容，frontmatter 带 id/slug/kind/status/revision/tags/时间与来源。只写不回读，外部改了插件不会覆盖回去；`pages.syncFiles=false` 可关，`pages.exportDir` 可改落点，`readOnly` 时永不写盘（BUG-32）。

### 变更
- 知识页面板改为只读：保留修订历史行级 diff、导出 MD、一键扩写；面板内的编辑 / 保存草稿 / 发布 / 分屏编辑 / 文档导入入口全部移除，起草、发布、合并只在对话里经 `cl_page_*` 完成（BUG-21/BUG-24 随之关闭；BUG-23 富文本编辑需求取消）。
- 会话视图左侧栏可收起，状态记在本机（BUG-22）。

### 修复
- 正文渲染改用 DSH 官方 `MarkdownText`（GFM 表格、任务列表、代码块与生态一致），删除自研渲染器、`assets/vendor/`、vendor 路由与 mermaid 运行时；正文里的图改用工作区内的 SVG/PNG 图片表达（BUG-28）。
- 知识页「保存草稿 / 发布」点了没反应：根因 `postJson` 未定义、异常被吞；随面板只读一并移除（BUG-19）。
- 工作区「学习」开关在宿主重启后可能整体消失：客户端拿不到会话 cwd 时按 sessionId 反查工作区（BUG-25）。
- 宿主重启后知识页面板按 sessionId 找回已启用工作区，取不到时给明确提示与「重试」（BUG-10/BUG-17）。
- 面板里的时间统一精确到秒（BUG-27）。
- 会话视图占满时收起输入框与底部留白（BUG-20）。

### 文档
- `docs/DESIGN.md` §10、§6.1、§12 回写「面板只读 + 页面自动投影」；`docs/ui-design.md` 同步；`docs/VERIFICATION.md` 新增 BUG-32 并关闭 BUG-21/BUG-23/BUG-24。

## [0.4.3] - 2026-12-11

首个稳定版：汇总 0.4.3-rc.1 ~ rc.85 的全部内容（下方保留 rc 小节作历史）。此后修复按 PATCH 递增。

### 变更
- 面板里的时间统一精确到秒：页面更新时间与修订时间显示为「YYYY-MM-DD HH:MM:SS」（沿用数据里的原时区，不回退成日期）。

## [0.4.3-rc.84] - 2026-12-11

### 修复
- 知识页面板改为真正的 Markdown 解析渲染（随包 vendor `markdown-it`）：表格、代码块、引用、任务列表、删除线、自动链接都按 GFM 渲染，不再依赖自写正则。
- 正文里的 Mermaid 图在面板内直接渲染为 SVG；语法不支持时显示「图渲染失败」而不是静默丢图。
- 正文首个一级标题与页面标题重复时自动去重（面板顶部已显示标题）。
- 修订历史编号按写入顺序显示「第 N 版」；旧数据里多条 `revision` 都是 1 时不再显示成「第 1 版 × N」，切换也不再用 revision 作选中键。
- 页面头部有草稿时不再同时显示「草稿」徽标与「已发布 / 草稿（新）」分段，只保留分段控件。

### 变更
- 新增 `assets/vendor/`（`markdown-it` 14.1.0、`mermaid` 10.9.1，各附 LICENSE），宿主新增只读路由 `/api/continue-learning/vendor`；插件运行时不联网，渲染全部走本地文件。

## [0.4.3-rc.83] - 2026-12-11

### 修复
- `cl_today` 与 `cl_review_queue` 的连续天数改为同一口径（都走 `computeStreak`，今天没学也不清零）。
- 页面 slug 唯一：同项目的草稿也占用 slug，重复建同名页报 `E_CONFLICT`；按 slug 查询优先返回已发布正文，点链接不会落到未审草稿。
- `cl_capture` 幂等：同项目同标题同正文不再重复建页/想法，命中已有内容直接返回原条目并标 `deduped`。
- 时间戳统一本地时区 `+08:00`（计划、诊断、导入不再混用 UTC `Z`）。
- 工具错误信息补「为什么/怎么办」（8 类 `E_*` 统一提示表）。
- `cl_next_card` 短复习时在卡片正文标注「这是刚才那张的短复习」。

## [0.4.3-rc.80] - 2026-12-11

### Fixed

- 会话里「阶段回顾」与「自学闭环」不再显示成「今天」的队列卡片：两者此前误用今日队列的渲染器，只会输出「到期 0 张」，真实内容被吞掉。现在各自有专用渲染——阶段回顾给节奏、单元进度、最常卡住的两个点和下一步；自学闭环给九步勾选和下一步。另加一条静态守卫测试，防止渲染器再配错。

### Docs

- 验证清单开始记录结果：`docs/VERIFICATION.md` 的工程项（M01–M12）与工具契约项（T01–T42）按 2026-12-11 实测补齐，并登记本次发现、修复的渲染器缺陷。

## [0.4.3-rc.79] - 2026-12-11

> 本轮把 12-10 至 12-11 的 rc.49–rc.78 增量合并为一条发布说明：闭环新增目标 / 今日 / 计划 / 诊断 / 沉淀 / 想法 / 阶段回顾等工具，界面补齐知识页查看编辑与分栏 Markdown 编辑器，并按首轮真机反馈修掉一批缺陷。rc.49–rc.78 未单独发版，记录一并合入。

### Added
- 学习路径卡的每个单元前显示序号，方便对照计划。
- 学习闭环工具：`cl_goal`（目标三问，含 `when` 实施意图）、`cl_today`、`cl_plan`（节点式计划，`cl_start_session` 可用 `nodeId` 限定单元）、`cl_diagnose`（开课诊断）、`cl_stage_review`（阶段回顾）、`cl_loop_check`（SOP 九步自检）。
- 沉淀与想法：`cl_capture`（知识页草稿 / 想法）、`cl_ideas`（想法板，四列 + 拖拽改状态）；页面更新写 `page-revisions.jsonl` 修订记录，知识页可看行级 diff。
- 提示策略 `guidance`（quiet / standard / proactive，默认 standard）：安静、每次会话最多一条、或最多两条可叫停；工作区设置新增「提示模式」。
- 知识页界面：Markdown 查看、纯文本编辑（保存为草稿）、导入 `.md` / `.markdown`、导出 Markdown（Obsidian frontmatter）、「扩写」把指令放进输入框、正文可引用工作区图片（`/api/continue-learning/asset`）。
- 工作台：今日屏新增「连续天数 · 今日建议 · 一句理由」、开课向导卡、学习路径卡；新增「想法」屏；知识页屏补分栏 Markdown 编辑器。
- 短复习标记：同一张卡 30 分钟内再次出现时返回 `shortReview: true`，避免按新卡重讲。
- `scripts/selftest-loop.mjs`（`npm run loop`）：在临时目录把 SOP 九步完整跑一遍，作为端到端回归。
- 文档：`docs/SOP.md`（九阶段闭环）、`docs/METHODOLOGY.md`（方法论总表）、`docs/LEARNING-LOOP.md`（同类调研与路线图）。

### Changed
- 学习协议：开场先 `cl_today`；「想学 X」先用 `cl_goal` 三问并原样转述选项；空库先建卡再开轮；判分先复述再给差距，答案有明确缺口最高记 3；收尾补费曼式总结与「最值得记住的一件事 + 明天第一件事」；休息不劝。
- 收尾、阶段回顾、知识健康检查顺带把进度写入 `config.loop`。
- 工作台跟随宿主容器自适应（宽 / 中 / 窄三档）：会话视图内按流布局撑满而不覆盖宿主界面，侧栏结构变化触发重算。
- 客户端诊断日志升级为「插件运行日志」：JSONL + 级别（debug/info/warn/error）、512KB 轮转、保留 7 天，只写全局 `~/.continue-learning/log.jsonl`，可在全局设置导出。
- 心理学从「功能清单」改写为「设计理念」（DESIGN §2.1 四问 + METHODOLOGY §0）。
- `scripts/acceptance.sh` 补跑 today / plan / diagnose / ideas 测试；README 索引加 SOP / METHODOLOGY。

### Fixed
- 客户端拿不到 cwd 时回退到最近活跃工作区，避免工作台落到错误项目。
- 目标三问改为规范问题 + 选项，额度口径与 `cl_today` 对齐。
- 知识页 Markdown 表格渲染。
- 会话视图空白（宽度状态在声明前使用）与 fill 层越过会话视图作用域；恢复 fill 几何并在宿主容器尺寸变化时重算。
- 文档导入只保留 Markdown：移除未使用的 doc/docx 导入导出模块，避免「说支持、实际不支持」。

### Docs
- 全量同步到 `0.4.3-rc.79`：40 个 `cl_*` 工具、8 个工作台屏 + 全局设置、3 个入口、105 条本地测试。
- 合并本文件 11 段重复的 `rc.79` 段落，补 12-11 下午的界面与缺陷修复记录。

## [0.4.3-rc.48] - 2026-12-10

### Fixed

- 输入框左侧「学习」开关与侧栏「在本工作区启用」按钮的状态双向同步：任一处切换后，另一处立即更新，不再出现两处显示不一致。
## [0.4.3-rc.47] - 2026-12-10

### Fixed

- 外观/语言彻底与工作区隔离：`ui.*` 配置只写 `~/.continue-learning/global.json`，`loadConfig` 不再把全局外观合并进工作区 `config.json`，状态接口只读全局外观。
- 未启用/未初始化的工作区也返回全局主题与背景图，背景图不再依赖先点「学习」。
- 语言选择写入全局配置，并在状态加载时同步；切换后跨会话一致。
## [0.4.3-rc.46] - 2026-12-10

### Changed

- 导航改为「全局设置 / 工作区设置」两入口：全局设置含外观、语言、调试与记忆；工作区设置只放当前工作区的学习参数。

## [0.4.3-rc.39] - 2026-12-10

### Added

- 外观页新增「调试与记忆」：可开关客户端诊断日志（`~/.continue-learning/ui-log.jsonl`）、查看并清除「最近项目」展示记忆（只影响侧栏兜底，不动学习数据）。

## [0.4.3-rc.38] - 2026-12-10

### Fixed

- 工作区未初始化时，外观屏不再被「这个工作区还没有开始」拦住：状态接口在未初始化分支也返回全局外观，界面可直接换主题/背景。

## [0.4.3-rc.37] - 2026-12-10
### Changed
- 新增 `src/core/global.mjs`：插件系统级配置统一归口（外观/语言/背景/调试/最近项目），落在 `~/.continue-learning/global.json` 与 `background.*`；旧 `shared.json`、`ui-state.json` 首次读取自动迁移。
- `src/core/config.mjs` 改为委托 global 模块；`src/core/ui-memory.mjs` 并入 global 并删除。
- 状态接口的外观字段改为以全局配置为准；宿主主题/背景路由复用 global 模块。
- 外观页文案标注「全局设置（不随工作区变化）」；DESIGN §5.1 增加「全局 vs 工作区」归属表；AGENTS 增加「全局配置只有一类」规则。
### Changed
- 新增 `test/global.test.mjs`（5 例，含迁移与背景往返）；全量 81 例通过。

## [0.4.3-rc.36] - 2026-12-10
### Fixed
- 状态接口的外观字段改为**以全局 `shared.json` 为准**合并（此前工作区 store 打开后缓存了旧值，点主题后一刷新就回到旧主题）；背景图也改为读全局 `~/.continue-learning/background.*`。

## [0.4.3-rc.35] - 2026-12-10

### Added
- 全局界面记忆 `~/.continue-learning/ui-state.json`：只记最近使用的项目名，供 UI 在拿不到会话/工作区时展示兜底；学习数据仍完全跟随工作区。
- 项目解析链：显式 → 会话绑定 → 工作区目录名 → 15 分钟活动 → 全局界面记忆 → 未配置项目。

### Changed
- UI 下拉与标签把空项目显示为「未配置项目」。
- 懒初始化：不再在插件加载/安装时创建状态目录；首次真正调用学习工具时才在工作区根建 `.continue-learning/`（只建一次、不覆盖），停用再启用直接续用。
- `cl_reminder` 不触发初始化：工作区未本地化时静默返回 `enabled:false, reason:no-workspace`。
- UI 路由：有 `cwd` 时才解析/初始化，无 `cwd` 退回最近一次用过的目录。
- 无工作区的会话（如默认工作区）不初始化，工具返回 `E_VALIDATE` 并说明原因。

## [0.4.3-rc.27] - 2026-12-10

### Fixed
- 侧栏/视图在客户端拿不到工作区时，回退到本进程最近一次工具调用解析出的工作区（内存态，宿主重启即失效），不再直接显示「未初始化」。

## [0.4.3-rc.26] - 2026-12-10

### Fixed

- 侧栏/工作台在拿不到工作区时不再回退到「最近一次用过的状态目录」：此前会把别的工作区（如 demo-project）的项目带到当前会话；现在显示「未绑定项目」，由用户下拉选择或说「开始学习」绑定。

## [0.4.3-rc.25] - 2026-12-10
### Added
- 会话/工作区无法从界面识别时，侧栏可跟随 15 分钟内最近一次工具活动来确定项目（非全局「最近项目」）；无活动仍显示初始化引导，不跨工作区冒充。
- 每次学习工具调用都会在工作区 `.continue-learning/activity.json` 记一条短时提示（只读模式跳过；不写台账、不参与调度）。

## [0.4.3-rc.24] - 2026-12-10
### Fixed
- 项目下拉不再显示含义不明的「默认项目」：未绑定项目时显示「未绑定项目」，空的兜底项目不再混进可选项。

## [0.4.3-rc.23] - 2026-12-10
### Fixed
- 侧栏不再跨工作区串项目：去掉「最近项目」兜底，状态接口只认「显式选择 → 本会话绑定 → 工作区目录 → 配置默认」；都认不出来时返回引导，而不是拿别的工作区的项目冒充。
- `cl_page_export` 的项目解析改为 `resolveProjectFor`（会话/工作区优先），不再用全局最近项目。

## [0.4.3-rc.22] - 2026-12-10
### Fixed
- 未初始化工作区不再显示「状态读取失败：参数不合法」：状态接口返回 `initialized:false` 与初始化说明，侧栏/工作台显示「这个工作区还没有开始 + 打开对话开始」引导。
- 错误展示优先用服务端的中文 message，错误码仅作兜底，各处提示（主题/背景/设置）都能带上可操作说明。

## [0.4.3-rc.21] - 2026-12-10
### Added
- 知识库产物位置可选：`project.artifacts` = `state`（默认，`.continue-learning/learning/`）/ `workspace`（`<工作区>/learning/`）/ `root`（工作区根）；`project.artifactsDir` 可指定绝对路径。
### Changed
- `cl_learning_home`、`cl_page_export`、`cl_code_map` 与学习协议里的默认目录改为读取上述配置。

## [0.4.3-rc.20] - 2026-12-10

### Changed
- 学习协议同步：产物固定落 `<工作区>/.continue-learning/learning/`，不再建议 `<repo>/.learning/` 或全局目录；只有用户明确要求独立知识库目录时才用 `cl_learning_home` 绑定。

## [0.4.3-rc.18] - 2026-12-10

### Changed（破坏性）
- 取消 `~/.continue-learning` 全局回退：状态目录只来自 `CONTINUE_LEARNING_STATE_DIR` / 插件配置 `stateDir` / 工作区 `.continue-learning/`；都没有时 `cl_*` 工具返回 `E_VALIDATE` 并提示放标记或配环境变量。
- 状态目录按会话工作区解析（`exec.agent.session.header.cwd`），同一进程内多个工作区各用一个状态目录、内存缓存；UI 路由用请求体 `cwd`，无 `cwd` 时退回最近一次用过的目录。
- 设计文档同步：DESIGN §5.1/§17.2、DETAIL、README。

## [0.4.3-rc.17] - 2026-12-10

### Added
- 工作区本地化：在工作区根放一个空的 `.continue-learning/` 目录，该目录即状态目录——卡、日志、页面、设置与知识库产物（`learning/` 子目录）全部跟着工作区走；没有标记时仍用 `~/.continue-learning/`。
- `cl_learning_home` 的 `dir` 可省略（本地化工作区自动落到 `.continue-learning/learning/`）；`cl_page_export` 同理。
- 新增 `test/state-dir.test.mjs`（标记目录、回退、显式覆盖、产物路径）。

### Changed
- 状态目录解析：标记是**目录** `.continue-learning/` 本身，而不是工作区根（旧行为把状态文件直接撒在工作区根）。
- 设计文档同步：DESIGN §5.1/§7.3/§17.2、README 状态说明。

## [0.4.3-rc.16] - 2026-12-10

### Changed
- 会话顶部的「持续学习」视图改为占满整块会话区：去掉 760px 内容宽度限制、加大内边距，与 对话 / 编队 等原生视图一致；侧栏小面板仍保持紧凑布局。

## [0.4.3-rc.14] - 2026-12-10

### Fixed
- 箭头改为与波纹同一笔：V 形箭头画在波端切线上向外延展，不再叠加实心三角形、不再与波浪重叠；尺寸 16–160px 下都读作"一支上升的箭头"。

## [0.4.3-rc.13] - 2026-12-10

### Changed
- Logo 改为"箭头主体"：透明底、单线波浪上升、笔迹「日落→静夜→蓝调→日出」四段渐变；`icon.svg` 与 `client.js` 的 `Mark` 由 `npm run icon:gen` 单源生成。

## [0.4.3-rc.12] - 2026-12-10

### Fixed
- 插件图标改为全出血方块（去掉内嵌圆角），避免宿主列表卡片出现"套一层"的双层边框；仍由 `icon.svg` 单一来源生成。

## [0.4.3-rc.11] - 2026-12-10

### Fixed
- 插件列表图标未生效：补 `package.json` 顶层 `icon` 字段（宿主优先读它，其次才读 `exports["./icon"]`）。
- 图标箭头错位：按波纹末端切线重新计算箭头顶点与两翼，箭头与波浪在 16–160px 各尺寸下对齐；`client.js` 的 `Mark` 同步为新图形。

## [0.4.3-rc.8] - 2026-12-10

### Changed
- Logo 精修：波浪改为明确上升的趋势（左下低谷→右上箭头），图标底色改为「蓝调→日出色」竖向渐变。

## [0.4.3-rc.7] - 2026-12-10

### Changed
- Logo 放大：波浪线铺满图标、笔画加粗到 2.5，箭头加大；`icon.svg` 与界面内联 Mark 同步。

## [0.4.3-rc.6] - 2026-12-10

### Changed
- Logo 改为「一浪接一浪」：单线波浪边起伏边上升，末端箭头朝上；`icon.svg` 与界面内联 Mark 同步。

## [0.4.3-rc.5] - 2026-12-10

### Fixed
- 英文模式下主题名/描述与周报建议仍是中文：补齐主题词条，周报建议按固定句式本地化。

## [0.4.3-rc.4] - 2026-12-10

### Fixed
- 中英双语补全：外观屏全部文案、错误提示（按错误码本地化）、复制提示都进翻译表；英文模式不再混入中文。
- 语言切换即时生效：工作台内所有屏与侧栏紧凑视图随切换重渲染。

## [0.4.3-rc.3] - 2026-12-10

### Fixed
- 背景图改走 POST 数据通道：桌面壳里 `GET /api/continue-learning/background` 被拒（HTTP 400），改为 POST 返回 data URL。
- 有背景图时不再叠加主题底色/渐变，整图作为背景。

### Added
- 外观页：遮罩浓度 0–90%、背景铺满/完整两种适配方式。

## [0.4.3-rc.2] - 2026-12-10

### Added
- 工作台新增「外观」页：8 套内置主题（自动 / DSH 适配 / 玻璃质感 / 夜色金线 / 极简纸白 / 蓝调时刻 / 雪原清晨 / 秋日落叶），每套含浅色与深色。
- 自定义调色板：底色、卡片色、文字色、强调色四色可调，强调色自动推导文字对比色。
- 背景图：支持 PNG/JPEG/WebP（≤4MB）上传与清除；自动叠加压暗层保证可读。
- 主题只作用于 `.cl-root` 作用域，可与其他主题插件共存；`auto` 跟随 DSH 深浅。

### Changed
- 主题持久化到 `config.json` 的 `ui.theme` / `ui.mode` / `ui.custom`；背景图存状态目录 `background.bin`，不入库。

## [0.4.3-rc.1] - 2026-12-10

### Changed
- 功能冻结：自本版起暂停大功能迭代，转入「使用与优化」阶段；冻结规则见 `docs/CONVENTIONS.md` §1.6（允许 bug 修复、协议话术、小 UI 调整、性能与文档；新增工具/存储/来源/调度需先由用户解除冻结）。

## [0.4.2-rc.1] - 2026-12-10

- `cl_code_map` 升级：按语言过滤（`lang`），符号按语言规则提取并带行号（JS/TS/Python/Go/Rust/Java/Kotlin/Ruby/PHP/C#/C·C++/Swift/Vue）；实现移到 `src/core/code-map.mjs`，宿主只做渲染与注册。
- 文档：README 新增「代码图 MCP（可选）」，推荐 CodeGraph MCP 做跨文件调用链；DESIGN 工具表同步 `lang`。

## [0.4.1-rc.1] - 2026-12-10

### Added
- 工作台「知识页」显示知识健康计数（孤儿页/断链/久未更新/孤儿卡/草稿）与「复制健康检查指令」按钮

## [0.4.0-rc.1] - 2026-12-10

### Added
- `cl_page_health`：只读知识健康检查（孤儿页、断链、久未更新、孤儿卡、待审草稿）
- `cl_reading_add`：增量阅读，把带来源的摘录追加到页面草稿
- `cl_weekly` 附「待整理」计数，口径同 `cl_page_health`

## [0.3.1-rc.1] - 2026-12-10

### Changed
- 识别到"学习/理解某个代码仓"意图时，先给出两种知识库目录放置方式（仓内 `.learning/` vs 独立目录）并给建议，等用户选择后再绑定，不自行建目录

## [0.3.0-rc.1] - 2026-12-10

### Added
- `cl_learning_home`：把项目绑定到独立知识库目录，可另指源码仓（知识库目录与源码分离），并搭分层脚手架（00-index / 10-knowledge / 20-projects / 30-problems / 90-reviews，只建缺失文件）
- `cl_code_map`：只读代码地图（目录树、语言分布、入口文件、顶层符号），用于项目理解页与模块卡
- `cl_page_export` 省略 dir 时导出到知识库目录并按桶分文件；已存在文件跳过
- 知识库产物默认落点改为知识库目录；未绑定时回退工作区 `.learning/`

## [0.2.1-rc.1] - 2026-12-10

### Fixed
- 工作台按项目切换后内容不再"看起来没变"：今日复习次数与目标卡按当前项目过滤（目标 scope 不匹配时不展示）
- 触发词扩展：任何"想学"的说法都能开始，不再依赖「开始学习」四个字

## [0.2.0-rc.1] - 2026-12-10

### Added
- 多工作区学习：工具省略 `project` 时按「本会话绑定 → 工作区目录名 → `config.project.default`」解析，`cl_start_session` / `cl_add_cards` / `cl_review_queue` 自动绑定会话与工作区
- `workspaces.jsonl`（项目 → 工作区目录）与 `project.subdir` 配置（默认 `.learning/`）；`cl_page_export` 省略 `dir` 时默认导出到 `<工作区>/.learning/pages`
- 侧栏项目解析回退「最近绑定」，不同会话/工作区互不串味

### Changed
- 学习协议更新：项目按工作区自动解析；代码仓知识库产物写入工作区子目录

## [0.1.0-rc.1] - 2026-12-10

### Added

- 界面中英双语：跟随系统语言初始化，`EN / 中` 按钮（工作台右上角、设置屏）即时切换并记忆在本地；所有界面文案、模式名与空态/提示均已双语化。
- 品牌统一：中文名「持续学习」，左栏入口 / 会话顶部视图 / 右栏 tab 三处同名；logo 改为「螺旋上升 + 向上箭头」（否定之否定、反者道之动），`icon.svg` 与界面内联图形同源。
- 会话/工作区跟随（M3 UI）：新增 `scope.jsonl` 记录「会话 → 项目」绑定（`cl_start_session`/`cl_add_cards` 成功时自动写）；`POST /api/continue-learning/state` 接受 `sessionId`/`cwd`，按「显式选择 → 会话绑定 → cwd 目录名 → 默认」解析展示项目；工作台三个入口默认跟随当前会话，不同会话/工作区互不串味；`schemaVersion` 升 2（additive，旧版本忽略新文件）。

- M4 提醒落地：`cl_reminder`（每天至多一次、可静音、空库不打扰；投递日志 `reminders.jsonl`）+ 协议提醒行；`source.kind` 增 `skill`/`preset`（M5 复习路径），协议补「引用→批判→应用」提问方式；新增 `test/reminder.test.mjs`。
- UI 定稿：一个 `Workbench` 组件挂在三个入口——左侧栏「学习」（`sidebar.panellist` + root `main`）、会话顶部「学习」视图（`conversation.view`）、右侧栏「学习」tab（`sidebarRightTabs` + `sidebar.right.pane.tab`）；七屏（今日/待复习/知识页/错题/趋势/设置/收尾），右栏窄宽变体用顶部横向导航；主题跟随 DSH token，深色经 `body[data-ds-dark-theme]`；`/continue-learning` 命令直达；插件路由 `POST /api/continue-learning/state`（只读快照、60s 轮询、项目切换）；增加 `window.error`/`unhandledrejection` 探针写 `ui-log.jsonl`。
- M0 实现落地：核心层（`contracts`/`time`/`config`/`store`/`fsrs`/`queue`/`cards`/`sessions`/`status`）与 DSH 宿主层（`apply(ctx, config)` + 8 个 `cl_*` 工具），全部 ESM + JSDoc，运行时依赖仅 `ts-fsrs@^4.7.1`。
- `locale/{en,zh}.json`、`docs/DETAIL.md`、`icon.svg`；`scripts/acceptance.sh` 与 `eslint.config.mjs`；7 个测试文件 22 例。
- 本机联调：bundle 装入 Windows 桌面 profile，建卡 → 复习 → 收尾 → 教练状态全链路通过；状态 JSONL 可重放。
- 规格回写：`docs/M0-SPEC.md` §8 记录实现偏差（ts-fsrs 步进语义、schema `additionalProperties`、状态目录回退、显式测试文件列表）。
- M1 实现落地：systemPrompt 注入学习协议（`continue-learning:protocol`，`getSectionOrder("TOOLS_SDK")+1`，失败降级不阻断）；`cl_settings_set`（`readOnly`/`dayStartHour`/`dailyCap`/`newPerDay`/`requestRetention`/`project.default`/`reminder.enabled`/`goals`，JSON 字符串值，敏感项 confirm）；`cl_review_queue` 增 `recentProjects` 与 `goal` 进度；`store.listProjects` 与 `goalStatus` 派生；新增 `docs/M1-SPEC.md`；`test/settings.test.mjs` 5 例。

- M2 实现落地：`cl_optimize`（stability 缩放拟合，≥20 条样本，网格 log-loss）、`cl_check_sources`（显式来源的 hash/存在性检测）、`cl_export`/`cl_import`（manifest + 预览/确认/备份 + updatedAt 合并）、`cl_list_cards`/`cl_search_cards`/`cl_reschedule`；`scripts/eval.mjs` 评估脚本；`ReviewLog.stabilityBefore`/`elapsedDaysBefore`；`scheduler.scale` 调度缩放；新增 `docs/M2-SPEC.md`；`test/transfer.test.mjs`、`test/optimize.test.mjs`（共 32 例）。
- M4 实现落地：`cl_weekly`（近 7 天周摘要）、`cl_errors`（错题视图，按错因/标签分组）、`cl_merge_candidates`（标题相似合并候选）、`cl_page_export`（页面导出到空目录，frontmatter + 关联卡）；提示词补周报/错题/合并/导出协议；新增 `docs/M4-SPEC.md`。
- M5 实现落地：`cl_graph`（页面链接派生 Mermaid）、`cl_import_obsidian`（`::`/`#flashcard` 候选卡，只读）；提示词补图谱/导入协议；新增 `docs/M5-SPEC.md`；`test/m45.test.mjs` 5 例（共 43 例）。
- M3 实现落地：页面层 `src/core/pages.mjs`（起草/发布/驳回/合并/墓碑，`pages.jsonl` 重放）；5 个页面工具；`[[slug]]` 解析、反向链接、关联卡变化提示；`cl_review_queue`/`cl_next_card`/`cl_finish_session` 的会话内卡片渲染（轻 UI）；新增 `docs/M3-SPEC.md`；`test/pages.test.mjs` 6 例（共 38 例）。

### Changed

- 明确去掉多用户/团队/协作方向：删除 §1.2「非目标」中的多用户行与 §15 M5 的共享条目、§17.4 对照行；项目定位为单人、本地优先。

## [0.0.1-rc.1] - 2026-12-09

### Added

- 首版完整设计（18 节）：`docs/DESIGN.md`、`docs/CONVENTIONS.md`、`docs/ui-design.md`、`AGENTS.md`、`.gitignore`。
- 页面层（LLM-wiki）：`Page` 模型与追加式 `pages.jsonl`（草稿/发布/驳回/合并/下架）；5 个页面工具（`cl_page_get`/`cl_page_list`/`cl_page_upsert`/`cl_page_review`/`cl_page_merge`）；页面维护循环（起草 → 审阅 → 发布 → 反哺卡片）；页面原子性与 `kind`（concept/moc/index）；`[[slug]]` 反链与未链接提及派生索引；`Card.source.anchor`。
- 学习策略层（§6.7）、心理学补充（§8.4）、思维方法论（§8.7）；`ReviewLog.method` 用于方法效果对比。
- §18 功能边界决议：四键与 0–5、项目上下文、改/删卡、跳过/重出/稍后、三种模式矩阵、逾期口径、导出/导入/只读/删除、首次使用。
- 工具契约：`cl_add_cards.mode`（create/update/delete）、`cl_next_card.skip`/`retry`、`cl_page_review.retire`、P1 `cl_import`；`Card.updatedAt`；导出包结构（`manifest.json` + 各 JSONL）与导入冲突规则（同 id 取较新、同 slug 自动 `slug-2`）。
- UI：知识页三屏（列表/阅读/草稿审阅）、收件箱、逾期弱提示、只读横幅、最近项目下拉（M1）、删除学习记录入口。
- 教学法菜单扩展（复述/对比/例题/苏格拉底/概念图整理）与串讲协议；掌握度/错题本/置信度校准（`ReviewLog.confidence`/`errorType`，派生视图不建表）。
- 学习目标与计划（`config.goals` + `cl_settings_set`）；统计与预测（热力图/遗忘曲线/到期预测，只读派生）；概念图由页面链接派生（M5 只读导出）。
- §17.4「讨论结论与章节对照」：逐条列出讨论主题落在哪一节、未落的原因。

### Changed


