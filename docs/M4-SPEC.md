# M4 实施说明：合并候选、页面导出、周报

版本：`0.1.0-rc.1`　对应 DESIGN §8.6 / §9.2 / §15 M4。

## 范围

- `cl_merge_candidates`（只读）：同项目已发布页按标题字符 2-gram 相似度 ≥0.5 给出配对，供用户选择是否 `cl_page_merge`。
- `cl_page_export`：把已发布页导出为工作区 Markdown（frontmatter + 正文 + 关联卡摘要）；目标目录必须为空或不存在；只读快照，不回写。
- `cl_weekly`（只读）：近 7 天复习卡数、新增卡、没想起来次数、按天分布、弱项标签 Top3、一句建议；口径与 `coach_status` 一致，不出现分数。
- `cl_errors`（只读）：窗口内评分 ≤2 的复习，按 `errorType` 与标签分组，附最近卡面/判分摘要；用于「总在哪些地方卡住」，不出现分数。
- 提醒：不在插件内置调度；由 DSH 计划任务在会话里触发（agent 调 `cl_weekly`/`cl_review_queue`）。

## 契约

- `cl_merge_candidates` 返回 `{ pairs: [{a:{id,slug,title}, b:{...}, score}] }`，最多 10 对。
- `cl_page_export` 返回 `{ dir, pages, files[] }`；`dir` 必须是空目录或不存在，否则 `E_VALIDATE`。
- `cl_weekly` 返回 `{ since, days[], totals{reviews,cards,newCards,weakReviews}, weakTags[], recommendations[] }`。
- 工具总数 24（M4 新增 3 个）。

## 验证

- `test/m45.test.mjs` 周摘要/合并候选/导出 3 例。
- 全部 43 例通过；eslint 0 问题。
