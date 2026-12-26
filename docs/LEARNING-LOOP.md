# 学习闭环与游戏化设计（调研 + 方案）

> 版本 0.5.23 · 2026-12-26
> 目的：把「开始学习 = 直接指定卡片」的突兀感，改成「从目标到收获」的完整闭环；同时决定游戏化做到哪一级。
> 调研来源：Agent 插件市场同类插件（GitHub README 为主要依据）、[多邻国](https://www.duolingo.com/)公开机制文章。竞品事实以实际抓取内容为准，抓取失败的条目标注为「未验证」。
> 说明：本文是项目早期的调研与设计记录，用于保留当时的判断依据；其中阶段目标已在后续版本落地，当前功能与工具清单以 [FEATURES.md](FEATURES.md) 为准。

## 0. 调研方法

- Agent 插件市场聚合站 [dshbazaar.io](https://dshbazaar.io/) 在本机被代理阻断（TLS 断连），改用 GitHub 仓库 README + 镜像页核对；能拿到 README 的都按 README 事实描述。
- [多邻国](https://www.duolingo.com/)机制主要依据 [Lenny's：Duolingo Streaks](https://www.lennysnewsletter.com/p/behind-the-product-duolingo-streaks)、[官方博客：streak 与习惯](https://blog.duolingo.com/how-duolingo-streak-builds-habit/)、[官方博客：主页改版](https://blog.duolingo.com/new-duolingo-home-screen-design/)、[Deconstructor of Fun：多邻国的游戏化](https://www.deconstructoroffun.com/blog/2025/4/14/duolingo-how-the-15b-app-uses-gaming-principles-to-supercharge-dau-growth)。
- 局限性：同类插件的实际体验未逐一安装验证；[多邻国](https://www.duolingo.com/)数据为二手转述。

## 1. 竞品对照

| 插件 | 定位 | 目标/诊断 | 计划/单元 | 复习调度 | 游戏化 | 交互形态 | 优点 | 短板 |
|---|---|---|---|---|---|---|---|---|
| [StudyHub](https://github.com/EricWang1358/dsh-web-studyhub) | 课件→可直接溯源回原页的题，[FSRS-6](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler) 复习 | 无长期目标、无入门诊断；今日安排按到期/常回看的主题给理由与分钟 | 无阶段计划 | FSRS-6，0–5 自评，调度零 token | 无 | 独立页 + 会话标签 + 右栏 | 题↔原文双向溯源；AI 出题先审后发；万卡性能优化 | 功能重、无目标、无游戏化 |
| [Aha Tutor 开窍](https://github.com/BaronCyrus/dsh-aha-tutor) | 说主题→诊断→生成整门课→白板讲课 | 有目标输入 + 选择题轻诊断 + 课程蓝图 | 周计划、单元测验、常回看次日重练 | 自研间隔，未明示 FSRS | 星级 + 记牢程度 | 独立页 + 会话预设 | 教学临场感最强；信心度能区分猜对/犹豫 | token 重；复习粒度弱 |
| [Study-Mate](https://github.com/Miaotofu01/Study-Mate) | 数学/计算机的定计划+讲知识+做项目 | 开课盘问五项，写 `MISSION.md`；DAG 路线图 | 最强：DAG + 节点 kind/objective + 实验验收 | **常回看**：无到期队列、无调度器 | 无 | 独立阅读端 + 预设 | 课程结构工程化、门禁校验、证据核验 | 无复习闭环；角色/文件重 |
| [OpenMAIC](https://github.com/THU-MAIC/dsh-openmaic) | 云端课堂接进 Agent | 无 | 无 | 无 | 无 | 会话内卡片 + 外链课堂 | 交互 widget 强 | 零学习闭环、强依赖外部服务 |
| [dsh-life-planner](https://github.com/Ralirael/dsh-life-planner) | 任务计划 + 学习模式 | 每日目标拆新学/复习两段 | 任务树/日历/看板 | 自研熟练度 0–10 | 无 | 独立页 + 预设 | 任务与学习一体 | 熟练度太粗、绑 Desktop |
| [dsh-study-desk](https://github.com/slow-stack/dsh-study-desk) | 零依赖的专注+复习桌面 | 今日建议带理由、按科目轮换 | 无阶段计划 | 简化 SM-2 三档 + 记忆曲线 | 无 | 常驻迷你条 + 面板 | 单 JSON 可审计、热力图按专注分钟 | 无目标/诊断/计划结构 |
| [dsh-plugin-lookatstudy](https://github.com/Kaiji-Z/dsh-plugin-lookatstudy) | 课程+笔记+复习+测验 | lesson 有目标与毕业线（≥50% 解锁、≥90% 毕业） | 课程/lesson 结构 | SM-2 | **最重**：XP、streak、Lv、星级结算、粒子庆祝 | 三栏面板 + 34 工具 + 3 秒轮询 | 游戏化完整、BKT 常回看的主题定关卡 | 考试化语言（星级结算）、面板重 |
| [dsh-deeptutor](https://github.com/TecFancy/dsh-deeptutor) | 把 DeepTutor 服务接成 MCP 工具 | `mastery_path` 有路径规划 | 服务端生成 | 无 | 无 | 会话内工具 | 教学能力外包、工具丰富 | 必须有服务端、无进度模型 |

**共同缺口**：没有一款同时做到「目标 → 诊断 → 计划单元 → 每日安排 → FSRS 复习 → 收尾复盘 → 阶段回顾」。多数要么只有内容（[OpenMAIC](https://github.com/THU-MAIC/dsh-openmaic)/[Study-Mate](https://github.com/Miaotofu01/Study-Mate)/[deeptutor](https://github.com/TecFancy/dsh-deeptutor)），要么只有调度（[StudyHub](https://github.com/EricWang1358/dsh-web-studyhub)/[study-desk](https://github.com/slow-stack/dsh-study-desk)/[lookatstudy](https://github.com/Kaiji-Z/dsh-plugin-lookatstudy)/[life-planner](https://github.com/Ralirael/dsh-life-planner)）。

## 2. 我们现状 vs 目标闭环

撰写本调研时已有 34 个 `cl_*` 工具；后续版本曾补齐至 42 个，学习随记子系统退休后当前为 41 个（本文件保留当初的调研与缺口记录，当前实现以 [FEATURES.md](FEATURES.md) 为准），当时的覆盖如下：

| 阶段 | 现状 | 缺口 |
|---|---|---|
| ① 设定目标 | `config.goals`（倒计时 + 进度）+ `cl_settings_set` | 无提问脚本、无动机/产出定义、无每周可用时长、无宽限 |
| ② 诊断 | 无 | 无起点测试、无前置缺口 |
| ③ 计划 | `cl_page_*` 可手写计划页、`cl_graph` 可画图 | 无结构化「单元/节点」，无节点↔卡↔批次绑定 |
| ④ 每日学习 | `cl_review_queue` + `cl_start_session(light/standard/deep)` + `cl_next_card` | 无「今日安排」：预算、理由、分钟、顺延；无 7 天负载预报 |
| ⑤ 复习 | FSRS、四键 0–5、`cl_reschedule`、`cl_optimize` | 缺可读的「哪张卡最脆」反馈（不展示等级或能力百分比标签） |
| ⑥ 收尾 | `cl_finish_session`（串讲 + seed + 下次）+ 可选 `cl_capture` 沉淀 | 复盘不按天索引；无「明天第一件事」 |
| ⑦ 阶段回顾 | `cl_weekly`（滚动 7 天）、`cl_errors`、`cl_coach_status` | 无「阶段/里程碑」回顾，无「下一阶段」提议 |

## 3. 差异化机会（取长补短）

1. **开课仪式**：诊断即 onboarding（5 题定起点 + 3 题定目标），把最稀缺的「目标 → 诊断」两块补上；Aha 有诊断却没复习、[StudyHub](https://github.com/EricWang1358/dsh-web-studyhub) 有复习却没目标。
2. **三层绑定**：计划节点 ↔ 卡片 ↔ 到期队列。我们已有 FSRS + 强制溯源 + 页面层，天然能把竞品分裂的两半缝合。
3. **非惩罚游戏化**：竞品要么零游戏化，要么像 [lookatstudy](https://github.com/Kaiji-Z/dsh-plugin-lookatstudy) 绑「应试星级」。我们做「宽限 streak + 单元通关 + 记牢程度」，明确不做 hearts、排行榜、时长压力。
4. **极薄 UI**：竞品越做越重（[StudyHub](https://github.com/EricWang1358/dsh-web-studyhub) 7 组件、[lookatstudy](https://github.com/Kaiji-Z/dsh-plugin-lookatstudy) 三栏）。我们坚持「对话内闭环，侧栏只做节奏灯」。
5. **可审计数据**：JSONL 追加 + 导出/导入 + 强制来源。竞品里只有 [study-desk](https://github.com/slow-stack/dsh-study-desk)（单 JSON）与 [StudyHub](https://github.com/EricWang1358/dsh-web-studyhub)（分片库）做到可迁移。
6. **首启引导**：只有 [StudyHub](https://github.com/EricWang1358/dsh-web-studyhub) 有 7 步 tour。我们把「诊断即引导」做成默认开场。

## 4. 学习闭环设计

### 4.1 会话内仪式（agent 侧，新增协议段）

```
用户说「想学 X」/「开始学习」
1. 开课（只一次）：目标 3 问 → 诊断 5 题 → 给出路径草案（用户可改）
2. 每次会话开场：今日安排（到期 + 新卡 + 一句为什么 + 预计分钟）
3. 学习中：一次一张；回答后一句对照说明，紧接着下一张
4. 收尾：今天串起了什么 / 明天第一件事 / 下次到期
5. 阶段完成：阶段回顾 + 下一阶段草案（用户确认）
```

### 4.2 数据模型（工作区级，全部可导出）

```jsonc
// plan.json —— 结构化计划（可手改，插件只追加修订）
{
  "schemaVersion": 1,
  "goal": { "title": "…", "outcome": "能讲清 X 并做出 Y", "deadline": "2026-12-24", "weeklyMinutes": 120, "graceDays": 2 },
  "diagnosis": { "level": "beginner", "gaps": ["闭包", "this 绑定"], "at": "2026-12-10T…" },
  "nodes": [
    { "id": "u1", "title": "基础概念", "kind": "concept", "summary": "…", "cards": 6, "dependsOn": [], "status": "active" }
  ],
  "updatedAt": "2026-12-10T…"
}
```

- `progress.jsonl`（追加）：`{ type: "node-done" | "session" | "diagnosis" | "stage-review", at, nodeId?, xp?, minutes? }`
- streak 由 `progress.jsonl` 按天推导：**当天完成一次会话即 1 天**，宽限天数内断签不清零（按宽限补齐，只降档）。

### 4.3 新增工具（尽量少）

| 工具 | 作用 | 只读 |
|---|---|---|
| `cl_goal` | 设定/读取目标（动机、产出、截止、每周时长、宽限） | 写 |
| `cl_diagnose` | 出诊断题、收回忆程度、产出起点与缺口清单 | 写 |
| `cl_plan` | 生成/修订/查看计划节点（含依赖、预算、状态） | 写 |
| `cl_today` | 今日安排：到期/新卡/预算/理由/分钟 + 7 天负载；支持「今天就这样」 | 读 |
| `cl_stage_review` | 阶段回顾：完成度、常回看的主题、下一阶段草案（用户确认才写） | 读（草案需确认） |

其余复用现有工具；`cl_start_session` 接受 `nodeId` 以便按当前单元出卡。

### 4.4 UI

- **今日屏**：顶部「今日安排」卡（到期/新卡/预计分钟/一句为什么/「今天就这样」），下面「路径」迷你条（当前单元高亮），再下面才是原有统计与快捷入口。
- **新「路径」屏**（替代现在的空「趋势」？不，趋势保留，路径放今日下方折叠）：
  - 单元卡片：标题、状态（未开始/进行中/已通关）、记牢程度、关联卡数；
  - 点单元 → 看该单元的卡与最近复习；「开始这一单元」→ 回到对话。
- **开课页**：首启用 3 步向导（目标 → 诊断 → 路径确认）；可直接「跳过，先学一张」。
- **收尾屏**：今天串起什么、明天第一件事、streak（带宽限提示，不施压）。

## 5. 游戏化分级

| 级别 | 内容 | 建议 | 理由 |
|---|---|---|---|
| 轻 | streak（宽限）、每日目标（完成一次会话即算）、连续天数 | **做** | [多邻国](https://www.duolingo.com/)公开数据：streak ≥7 天完成课程概率 3.6×；但刚性规则不如留余地（Freeze 让日活 +0.38%） |
| 中 | 单元/关卡、记牢程度、常回看的主题、XP | **只做结构，不做等级结算** | 借 [lookatstudy](https://github.com/Kaiji-Z/dsh-plugin-lookatstudy) 的「常回看的主题定关卡」，避开「应试星级」这类应试化语言 |
| 重 | 排行榜、对战、联赛、hearts、时长任务 | **不做** | 与「非应试、非惩罚」冲突；插件不联网，排行榜无处落地 |

一句话原则：**用结构和连续性推动回来，不用惩罚和比较推动留下。**

## 6. 分阶段落地（历史记录，已落地）

以下为当初的分期计划；相关能力已在后续版本中实现，当前状态以 [FEATURES.md](FEATURES.md) 为准。

- **P0（1 轮）**：本文档 + 开课协议文案 + `cl_goal` / `cl_today` 设计评审。
- **P1（1–2 轮）**：`cl_goal`、`cl_today`（含 streak 推导与 7 天预报）、今日屏改造。
- **P2（2–3 轮）**：`cl_plan` + 路径屏 + `cl_start_session(nodeId)` 按单元出卡。
- **P3（1 轮）**：`cl_diagnose` + 开课向导（3 步）。
- **P4（1 轮）**：`cl_stage_review` + 收尾屏 + 阶段回顾页。
- **不做**：排行榜、对战、hearts、付费/体力、时长任务、自动扫工作区。

## 7. 风险

- 工具数从 32 → 37，system prompt 预算上涨；每个新工具都要有「省略参数」路径，避免强制填空。
- 计划节点结构化后，旧库迁移要 fail-closed；`plan.json` 允许缺省（无目标时退回老流程）。
- streak 若按「完成会话」计，deep 模式 1 张也算完成——这是有意的，避免逼量。
