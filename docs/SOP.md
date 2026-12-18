# 学习闭环 SOP

> 版本 0.5.4 · 2026-12-17

一页纸说清：谁在什么时候做什么、产物落在哪、怎么算这一步完成了。学习协议（systemPrompt）是给 agent 的执行版，本文是给人看的对照版；冲突时以 [DESIGN.md](DESIGN.md) 为准。

## 角色

| 角色 | 负责 |
|---|---|
| 用户 | 决定学什么、想达到什么、什么时候学；回答或跳过 |
| agent | 判断、讲解、判分、起草内容；决定调用哪个 `cl_*` |
| 插件 | 存状态、算调度、管权限与错误；不判分、不生成正文 |

## 九个阶段

| # | 阶段 | 触发（用户话术） | 插件动作 | agent 动作 | 产物 / 验收 |
|---|---|---|---|---|---|
| 1 | 设定目标 | 「我想学 X」「目标是一周后能讲清」 | `cl_goal` | 问三句：学什么、什么效果、每周多少分钟；顺口问什么时候学 | `config.goals[project]` 有 title/outcome/weeklyMinutes/when |
| 2 | 诊断 | 「从零开始 / 有点基础 / 直接测」 | `cl_diagnose` | 按起点给路径建议 | `plan.json` 的 `diagnosis` + 建议节点 |
| 3 | 计划 | 「帮我排一条路径」 | `cl_plan` | 确认后写入节点（单元/关卡） | `plan.nodes` 有 title/kind/status/tags |
| 4 | 每日学习 | 「开始学习」「今天过几张」 | `cl_today` → `cl_next_card` | 一次一张，先让用户回忆再对答案 | 会话 `started`；用户看到进度与理由 |
| 5 | 复习 | 回答后自动 | `cl_record_review` | 一句判分理由（先复述再给差距） | `reviews.jsonl` 追加；四键文案 |
| 6 | 收尾 | 「收尾」「今天先到这」 | `cl_finish_session` | 一句费曼式总结 + seed + 下次时间 + 最值得记住的一件事 | 会话 `completed`；不展示分数 |
| 7 | 沉淀 | 「记一条想法」「沉淀成一页」「更新那页」；学完模块 / 一轮验收累计 ≥3 张相关卡后自动触发 | `cl_capture` / `cl_page_*` | 先查重，再主动起草系统性知识页草稿（要点 + 来源 + 链接 + 关联卡）并告知用户；发布/合并等用户确认 | 知识页草稿或想法；页面修订记录 |
| 8 | 阶段回顾 | 「这阵子学得怎么样」 | `cl_stage_review`（P4） | 用一句话说完成度/最常卡住的点/下一步 | 回顾屏或对话结论 |
| 9 | 维护 | 「整理一下知识库」 | `cl_page_health` → `cl_merge_candidates` | 列清单、问用户、逐条确认 | 更新后的页面与合并结果 |

## 可自检的完成条件

每一步都有可核对的数据面：目标→`config.goals`；诊断→`plan.diagnosis`；计划→`plan.nodes`；学/复习→`cards.jsonl` + `reviews.jsonl`；收尾→`config.loop.lastFinishAt`；沉淀→页面/想法；阶段回顾→`config.loop.lastStageAt`；维护→`config.loop.lastMaintainAt`。`cl_loop_check` 会按这九步回读并给出「下一步」，agent 跑完一轮可以自己核对缺哪步。仓库里另有 `npm run loop`（`scripts/selftest-loop.mjs`），不经过宿主、在临时目录把九步完整跑一遍，改完后可当回归用。

## 提示与打扰

开工前先判断要不要打扰：用户表达学习意图、或收尾这种自然边界才介入；`guidance=quiet` 只在被问时答，`standard` 每次会话最多一条提示，`proactive` 最多两条且用户叫停即停。不追问断签、不推销功能。

## 边界（不做什么）

- 插件不判分、不生成正文、不自动发布页面；agent 可在模块验收后主动起草草稿并告知用户，发布/合并仍须确认；
- 不施压：断档、跳过、休息都不追问；
- 不排名、不展示分数；
- 页面发布/合并、`readOnly`、删除类操作必须用户确认。

## 和 harness / workflow 的关系

- **harness**：本仓库用 `node:test` + `scripts/acceptance.sh` 做验收（临时状态目录，不碰真实数据）；Agent 本身是宿主，不另起 harness。
- **workflow**：Agent 的 workflow 是 agent 侧的多步编排能力，不是学习者的概念；本插件不内置 workflow 引擎，闭环编排由 agent 按上面的 SOP 驱动。
- **SOP 的自动化**：能自动的都做成 `cl_*` 工具（存状态、算调度、校验）；判断类（讲什么、怎么判）留给 agent。


## 5. 为什么不做强制流程

2026-12-11 决定：维持「软约束」。协议 + 九步自检 + 工具状态机负责把流程讲清楚，但不拦截临时学习（例如用户只想「随便过两张」时不强迫先设目标、先诊断）。

若将来要更强的确定性，再按需增加可选的硬闸门（`loop.enforce`），默认关闭、拒绝时给出「下一步该调用哪个工具」的指引。
