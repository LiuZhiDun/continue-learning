# Changelog

本项目的所有重要变更记录在此文件。

格式基于 [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/)，
版本号遵循 [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html)。

## [Unreleased]

## [0.0.1-rc.1] - 2026-12-09

### Added

- 首版完整设计（18 节）：`docs/DESIGN.md`、`docs/CONVENTIONS.md`、`docs/ui-design.md`、`AGENTS.md`、`.gitignore`。
- 页面层（LLM-wiki）：`Page` 模型与追加式 `pages.jsonl`（草稿/发布/驳回/合并/下架）；5 个页面工具（`cl_page_get`/`cl_page_search`/`cl_page_upsert`/`cl_page_review`/`cl_page_merge`）；页面维护循环（起草 → 审阅 → 发布 → 反哺卡片）；页面原子性与 `kind`（concept/moc/index）；`[[slug]]` 反链与未链接提及派生索引；`Card.source.anchor`。
- 学习策略层（§6.7）、心理学补充（§8.4）、思维方法论（§8.7）；`ReviewLog.method` 用于方法效果对比。
- §18 功能边界决议：四键与 0–5、项目上下文、改/删卡、跳过/重出/稍后、三种模式矩阵、逾期口径、导出/导入/只读/删除、首次使用。
- 工具契约：`cl_add_cards.mode`（create/update/delete）、`cl_next_card.skip`/`retry`、`cl_page_review.retire`、P1 `cl_import`；`Card.updatedAt`；导出包结构（`manifest.json` + 各 JSONL）与导入冲突规则（同 id 取较新、同 slug 自动 `slug-2`）。
- UI：知识页三屏（列表/阅读/草稿审阅）、收件箱、逾期弱提示、只读横幅、最近项目下拉（M1）、删除学习记录入口。
- 教学法菜单扩展（复述/对比/例题/苏格拉底/概念图整理）与串讲协议；掌握度/错题本/置信度校准（`ReviewLog.confidence`/`errorType`，派生视图不建表）。
- 学习目标与计划（`config.goals` + `cl_settings_set`）；统计与预测（热力图/遗忘曲线/到期预测，只读派生）；概念图由页面链接派生（M5 只读导出）。
- §17.4「讨论结论与章节对照」：逐条列出讨论主题落在哪一节、未落的原因。

### Changed


