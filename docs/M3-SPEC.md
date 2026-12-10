# M3 实施说明：页面层与轻 UI

版本：`0.1.0-rc.1`　对应 DESIGN §4.6 / §8.6 / §9.2。

## 范围

- 页面存储：`pages.jsonl`，事件 `page_drafted / page_published / page_rejected / page_merged / page_deleted`；只追加，重放重建。
- 草稿/发布/驳回/合并/墓碑五条路径；发布、驳回、删除、合并都必须 `confirm: true`。
- 结构派生：`[[slug]]` 解析、反向链接、关联卡"已变化"提示；不建图数据库。
- 轻 UI：`cl_review_queue` / `cl_next_card` / `cl_finish_session` 的 `render` 输出会话内 Markdown 卡片（今日摘要、出题面板、收尾摘要）。
- 工具：`cl_page_upsert` / `cl_page_get` / `cl_page_list` / `cl_page_review` / `cl_page_merge`（工具总数 21）。

## 契约要点

- Page 字段与 DESIGN §4.6 一致；`slug` ASCII kebab-case，中文标题需显式传 `slug`（自动派生可能为空 → `E_VALIDATE`）。
- 同一 project 内 `slug` 冲突 → `E_CONFLICT`；跨项目允许同 slug。
- 同一页最多一个待审草稿；再次 `cl_page_upsert`（带 `id`）替换旧草稿，`revision = 已发布 revision + 1`。
- 驳回保留页面（`status: rejected` 可从 `cl_page_get` 读到，可继续起草）；删除写墓碑，列表不再出现。
- 合并：来源页正文以 `## 来自《标题》` 追加进目标页并直接发布；`mergedFrom` 记血缘；原页保留；禁止跨项目合并。
- `cl_page_get` 返回 `{ page, links[], backlinks[], cardsChanged }`；`links` 未解析时保留 slug。

## 偏差（相对 DESIGN 原文）

1. UI 未做独立侧栏面板：M3 以"工具结果的会话内卡片"落地轻 UI；侧栏四屏与统计页整体后移到 M4（DESIGN §9.2 同步标注）。
2. 合并直接发布（带确认），不单独产生"合并草稿"；DESIGN §8.6 已按实现改写。
3. 页面删除用 `delete`（墓碑），未实现 `retire` 动作；DESIGN §7.2 已同步。
4. 草稿搜索默认只搜已发布（`status=published`），草稿需显式 `status=draft`。

## 验证

- `test/pages.test.mjs` 6 例：起草→确认→发布、中文标题/slug 冲突、修订替换/驳回再改、合并血缘、links/backlinks、墓碑删除。
- 全量 38 例通过；eslint 0 问题。
- 本机 DSH 会话：21 工具激活；页面工具联调见下轮同步后的冒烟记录。
