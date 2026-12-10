# Continue Learning（继续学习）

给 agent 加一个"记得住"的学习层。判分由 agent 做，调度交给 FSRS，状态只在本地磁盘。

## 提供的工具（M0）

| 工具 | 作用 |
|---|---|
| `cl_review_queue` | 看一眼今天到期什么、还能学几张新卡 |
| `cl_start_session` | 开始一轮（light / standard / deep） |
| `cl_next_card` | 取下一张卡出题 |
| `cl_record_review` | 记录一次 0–5 评分（四键：没想起来 / 有点卡 / 想起来了 / 太熟了） |
| `cl_finish_session` | 收尾：串起了什么、弱项、下次的 seed |
| `cl_coach_status` | 只读统计：首轮通过率、盲区、掌握度、趋势 |
| `cl_note` | 给教练/未来的自己留一句笔记 |
| `cl_add_cards` | 建卡 / 改卡 / 删卡（一卡一题，必须带来源） |
| `cl_settings_set` | 改设置（只读、每日配额、默认项目、学习目标等） |
| `cl_list_cards` / `cl_search_cards` | 列卡 / 搜卡 |
| `cl_reschedule` | 改期（推到指定时间或下一个学习日） |
| `cl_export` / `cl_import` | 导出 / 导入（先预览，确认后备份再合并） |
| `cl_optimize` | 用历史复习拟合参数（样本 ≥20 条） |
| `cl_check_sources` | 检查来源文件是否还在、内容是否变过 |
| `cl_page_upsert` | 起草/修订页面（只写草稿，不发布） |
| `cl_page_get` | 读一页：正文、派生链接、反向链接、关联卡变化 |
| `cl_page_list` | 列/搜页面（默认已发布） |
| `cl_page_review` | 发布/驳回/删除页面（都需确认） |
| `cl_page_merge` | 合并两页（确认后发布，原页保留） |
| `cl_weekly` | 近 7 天周摘要（只读） |
| `cl_errors` | 错题视图：低分复习按错因/标签分组（只读） |
| `cl_merge_candidates` | 标题相似的合并候选 |
| `cl_page_export` | 把页面导出到工作区（只读快照） |
| `cl_graph` | 由页面链接派生 Mermaid 图谱 |
| `cl_import_obsidian` | 解析 Obsidian 闪卡为候选 |

## 状态与隐私

- 状态目录：`<工作区>/.continue-learning/`（放一个空目录即本地化）；可用 `CONTINUE_LEARNING_STATE_DIR` 或插件配置 `stateDir` 覆盖；没有标记时用全局 `~/.continue-learning/`（首次真正使用自动创建）。
- 只写本地文件：`cards.jsonl`、`reviews.jsonl`、`candidates.jsonl`、`learning_notes.md`、`config.json`。
- 不读会话转录、编辑器内容、工作区文件内容；不联网；不保存对话原文。
- `readOnly: true` 时不写盘。

## M0 限制

- 会话不持久化（进程重启后旧 sessionId 失效）。
- 建卡直接入队，无候选页。
- 无系统提示词注入、无卡片 UI（M1/M3）。
- 调度版本：ts-fsrs 4.7.1（FSRS-4.5）；首次评分 3 会进入 10 分钟学习步进，属正常。
- 会话工作区目录已接入：按 `exec.agent.session.header.cwd` 解析，每个工作区一个状态目录；UI 路由用请求体里的 `cwd`，互不可见。

## 路线

M0 状态层 → M1 agent 协议 + 提示词 + 真实会话 e2e → M2 教练 → M3 UI → M4 集成 → M5 新平台。
