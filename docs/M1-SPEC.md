# M1 实现说明（单 agent 闭环）

版本：0.0.1-rc.1（与项目版本一致）
状态：已实现；真实对话端到端验收见 §7。

## 1. 范围对照（DESIGN §15 M1）

| M1 范围 | 状态 | 落点 |
|---|---|---|
| systemPrompt 学习协议 | ✅ | `src/hosts/dsh/index.mjs` 的 `PROMPT_TEXT` 与 `registerTools` 末尾的 `section()` |
| `cl_add_cards` 直入 | ✅ | M0 已有；协议规定"用户确认后才建卡" |
| 项目选择入口（最近项目） | ✅ | `cl_review_queue.recentProjects` + `config.project.default` + 协议解析顺序 |
| 三种模式取卡矩阵 | ✅ | `buildQueue`（light ≤3 只到期；standard ≤8；deep 1 张不混新卡） |
| 学习目标（`config.goals` + `cl_settings_set`） | ✅ | `SETTINGS_SPEC.goals`、`goalStatus`、队列返回 `goal` |
| 串讲协议 | ✅ | 协议：先说 3–5 张关联卡的线，再逐张判分；串讲不额外计卡次 |
| 会话端到端（真实对话 100 张） | ⏳ 人工验收 | 工具链路 M0 已冒烟；100 张是体验验收，不是代码项 |
| Windows/WSL 双平台 | ✅ | WSL 开发与测试；Windows 侧 bundle 已安装并激活（`C:\Users\<user>\dsh-plugins\continue-learning`） |

## 2. prompt 注入

- 注入方式：`export const inject = ["tools", "systemPrompt"]`，在工具注册后调用
  `systemPrompt.section({ name: "continue-learning:protocol", order: getSectionOrder("TOOLS_SDK") + 1, text: PROMPT_TEXT, interpolate: false })`。
- 位置：工具说明之后、紧邻工具区；`getSectionOrder` 不可用时回退 5000。
- 失败策略：`section()` 抛错只 `logger.warn`，不阻断插件激活（提示词是引导，工具才是真相）。
- 文本内容（`PROMPT_TEXT`，DESIGN §8.2 的精简版）：工具唯一入口、先 queue 再问「3/8/1 深聊」、一次一张、四键=1/2/3/4、0/5 由 agent 判定并说明、跳过/重出、收尾三句、项目解析顺序、建卡需确认且带 source、非应试话术、目标进度、三模式、串讲、页面（M3 起）、设置只经工具。
- 已知限制：DSH 的 prompt 是"每轮可见的规则"，不是硬约束；agent 仍可能不调用工具，验收靠真实会话观察（§7）。

## 3. `cl_settings_set` 契约

参数：`key`（枚举）、`value`（字符串，按 JSON 解析：`"true"`/`"4"`/`"null"`/`{"title":"…"}`）、`confirm?`（敏感项）。

| key | 类型 | 约束 |
|---|---|---|
| `readOnly` | boolean | 敏感：设为 `true` 必须 `confirm: true`；只读模式下是唯一可写键（用于关掉自己） |
| `dayStartHour` | int | 0–23 |
| `dailyCap` | int | 1–500 |
| `newPerDay` | int | 0–100 |
| `requestRetention` | number | 0.7–0.97 |
| `project.default` | string/null | ≤64 字符 |
| `reminder.enabled` | boolean | — |
| `goals` | object/null | `title` 1–80；`target` `YYYY-MM-DD` 可选；`scope` ≤64 可选 |

- 写入走 `saveConfig`（临时文件 + fsync + rename，`config.json` 0o600）；写后同步内存 `store.config`。
- 未知 key 返回 `E_VALIDATE`；只读模式写其他键返回 `E_READ_ONLY`。

## 4. 项目与目标派生

- `store.listProjects({limit})`：由 cards + reviews 聚合 `{project, cards, reviews, lastActivityAt}`，按最近活动倒序；`null` 项目在工具层显示为 `default`。
- 项目解析顺序（协议）：`config.project.default` → `cl_review_queue.recentProjects` 第一项 → `default` → 仍不确定问用户一句；本轮内不切换。
- `goalStatus(store,{now})`：`{title, target, scope, daysLeft, cards, doneThisWeek, dueInScope}`；`doneThisWeek` 为 7 天内去重卡数；目标不改变到期口径，只影响展示。

## 5. 测试

- `test/settings.test.mjs`：设置持久化、非法值、`readOnly` 敏感项与只读态、`goalStatus`、`listProjects` 排序，5 例。
- 全量：27 pass、eslint 0。
- 验收脚本：`bash scripts/acceptance.sh`（测试 + 冒烟）。

## 6. 偏差与未做

- `value` 统一为字符串（JSON 解析），不是任意类型——受 DSH 工具 schema 限制（`additionalProperties` 必须显式）。
- 状态目录仍按 `os.homedir()` 回退（插件进程 cwd 不是会话工作区）；"每工作区一个状态目录"需要 workspace 服务，留 M2 与项目隔离一起做。
- 目标/项目只在工具返回值与提示词里体现，UI 是 M3。
- 本阶段不升版本：M1 与 M0 同属 `0.0.1-rc.1`，一次发布。

## 7. 验收命令与步骤

```bash
/usr/bin/node --test test/*.test.mjs   # 27 pass
/usr/bin/node node_modules/eslint/bin/eslint.js .   # 0 问题
bash scripts/acceptance.sh
```

真实会话验收（人工）：
1. 新会话里说"继续学习 AgentKnowledgesTestCL"，观察 agent 是否先 `cl_review_queue`、是否问"3/8/1"而不是"是否学习"。
2. 学 3–5 张：是否一张一张、先回忆后判据、评分后给一句理由。
3. 说"过一遍 RAG"，观察是否先串讲 3–5 张再逐张判分。
4. 说"今天先到这"：收尾是否只说串起了什么 / seed / 下次时间，不报分数。
5. `cl_settings_set` 设 `goals` 后，`cl_review_queue` 是否返回 `goal` 与 `recentProjects`。
6. 重启会话后 `cl_review_queue` 数字不变（状态重放）。
