# 知识体系（[OKF](https://okf.md/spec/) v0.3 + [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)）（0.5.12）

> 本文记录 **当前实现**，不是理想目标；产品方向与边界见 [POSITIONING.md](POSITIONING.md)。面板、知识库目录与 Obsidian 之间的已知差异在 §4 逐项注明。

## 1. 目录结构（当前实现）

知识库根默认是：显式 `project.artifactsDir` / `cl_learning_home` 指定目录 → 工作区 `<工作区>/learning/` → 工作区根。首次建立知识库时，`scaffoldLearningDir` 只创建**缺失**的文件（不覆盖已有内容）：

```text
<知识库>/
├── AGENTS.md                 # 给在 Obsidian 里工作的 agent 的目录约定
├── README.md                 # 给人看的说明
├── 00-index.md               # 脚手架生成的静态总入口，指向五个桶的 index
├── log.md                    # 追加式变更日志（脚手架只建表头）
├── 00-raw/
│   ├── index.md
│   └── _template.md
├── 10-knowledge/
│   ├── index.md
│   └── _template.md
├── 20-projects/
│   ├── index.md
│   └── _template.md
├── 30-problems/
│   ├── index.md
│   └── _template.md
└── 90-reviews/
    ├── index.md
    └── _template.md
```

**脚手架阶段不会创建、由发布或导出产生的文件：**

- 各桶下的 `<slug>.md` 页面（发布/导出时写入）。
- 知识库根的 `index.md`（导出时生成的根索引）、`graph.md`（导出时生成的 Mermaid mindmap）、`.cards/`（隐藏的卡片导出目录）与 `.continue-learning-export.json`（导出 manifest）。
- `assets/`：只有导出页面确实引用了本地图片时才创建，并把源图复制到这里。
- `00-index/` 下没有脚手架自带的 `index.md`；只有当页面 `kind` 为 `index` / `moc` 并发布/导出后，桶里才会出现 `00-index/<slug>.md`。

**分桶规则（`bucketForPage`）：**

| 判定 | 落点 |
| --- | --- |
| 标签含 `problem` 或 `problem/*` | `30-problems/` |
| `kind` 为 `index` / `moc` | `00-index/` |
| 页面数据中 `kind` 为 `project` / `review`（仅历史或手工状态） | `20-projects/` / `90-reviews/` |
| 其他 | `10-knowledge/` |

当前 `cl_page_upsert.kind` 只接受 `concept` / `moc` / `index`。`template: project | problem | review | source` 只会在正文为空时套用骨架，**不会改变 `kind`**；因此正常通过工具建页时，`20-projects/`、`90-reviews/` 桶没有常规写入入口，`30-problems/` 靠 `problem/` 标签进入但页面 `type` 仍是 `concept`。

**配图约定：** 源图放在状态目录的 `assets/`（相对于工作区是 `.continue-learning/assets/<name>`），正文用相对路径引用 `![](.continue-learning/assets/xxx.svg)`。发布/导出时把图片复制到知识库根 `assets/`，并把页面里的引用改写为 `../assets/<name>`；桶目录里只保留 markdown。单页导出与整包导出共用同一套分桶和图片处理。

**链接与图谱：** 页面正文用 `[[slug]]` 做 Wikilink，导出后符合 OKF；知识库目录中不单独生成 Obsidian 的 `.obsidian/` 配置，图谱可用 Obsidian 打开导出目录查看。面板「知识库 → 图谱」以数据列表展示统计与页面关系，不渲染 SVG/Mermaid。

## 2. OKF 契约（实际写入字段）

**知识页 frontmatter（`obsidianMarkdown` 实际写入）：**

```yaml
---
type: "concept"              # 当前写入 page.kind（concept / moc / index）
id: "page-..."
title: "标题"
aliases: ["标题"]            # 当前固定为标题
slug: "page-slug"
kind: "concept"
project: "demo-project"      # 未绑定项目为空字符串
status: "published"          # draft / published（或历史状态）
revision: 1
created: "2026-12-17T09:30:00.000Z"
updated: "2026-12-17T09:30:00.000Z"
tags: ["learning-loop"]
source: continue-learning
sources:                     # 仅当页面带 sources 时写入
  - "https://example.com/page"
---
```

- 当前页面导出**不写** `description`、`summary`、`verified`（页面数据没有 summary 字段，页面来源结构是 `{kind, ref, title, hash?}`）。卡片导出才在 `verified: external-verified` 时写 `verified`。
- 有 `sources` 时正文末尾追加 `# Citations`，每行是 `- <标题> — <url 或 ref>`；**不含引文正文**（页面 `sources` 没有 `quote` 字段；卡片的引文在卡片/证据里）。
- 根 `index.md` 的 frontmatter 只有 `okf_version: "0.3"`、`title`、`source: continue-learning`、`generated`，**没有 `type` 字段**；正文是项目内已发布页面的 `[[slug]] — 标题` 列表。
- 导出目录里的页面、索引、日志都用相对链接与 Obsidian 可识别的普通 Markdown；不引入专有语法。

**字段与分桶：**

- 一个知识页一个概念，slug 项目内唯一。
- `00-index` 没有脚手架 `index.md`，发布时 `appendIndexEntry` 会跳过该桶；发布 `index` / `moc` 页面时，正文仍写进 `00-index/<slug>.md`，且不会自动补建 `00-index/index.md`。
- 页面类型与中文标签（面板）：`concept` → 概念，`index` → 索引，`moc` → 地图。代码保留 `project` / `problem` / `review` 的标签与模板，但当前工具不开放这三种 `kind`。

## 3. LLM Wiki 维护环（当前实现）

1. **原始资料**：`00-raw/` 放剪藏、摘录、转写文本；目前没有工具会自动写入 `00-raw/`（可手动放文件，或由对话中的 agent 写入）。`cl_reading_add` 是把摘录追加到已有页面的草稿，不是写入 raw 层。
2. **编译**：协议约定（**非代码强制**）在学完 ≥3 张相关卡、或用户要求整理时，先查重再用 `cl_page_upsert` 起草知识页并关联卡片；正文由用户与 agent 提供，插件不自动生成。正文图文并茂：至少一张自解释图示（优先手写 SVG，存到工作区；也可 PNG/GIF，不用 Mermaid），每个小点尽可能配小图示，必要时（例如软件类知识）加 Python 伪代码 + 对比表/具体例子或类比 + 常见误区 + 记忆钩子。
3. **确认与发布**：草稿用 `cl_page_review action=publish` 发布（需 `confirm:true`）；UI 或对话里先看草稿、确认后再发布。面板「知识库 → 页面」会在草稿创建/修订后自动刷新并默认打开最新草稿/待审草稿，无需让用户刷新整页或手动切换草稿。`reject` 驳回、`delete` 下架/删除也走 `cl_page_review` 并需要确认。
4. **归档与反哺**：发布/修订会写回状态日志；知识页可通过 `cardIds` 反哺卡片来源与记忆钩子。合并走 `cl_page_merge`（需用户确认）并保留修订记录。

**发布、索引与日志各自做什么：**

| 动作 | 立即写入 | 不会写入 |
| --- | --- | --- |
| 发布/修订页面（`syncPageFile`） | 桶内 `<slug>.md`、manifest、该桶 `index.md`（若已存在，按 `[[slug]]` 去重追加）、`log.md` 追加一行；若磁盘同名文件被手改，保留原文件并给 `W_SYNC` 提醒，不覆盖 | 根 `index.md`、`graph.md`、`.cards/`、`assets/` 的整包更新 |
| 整包导出（`cl_page_export({dir})`） | 页面、根 `index.md`、`graph.md`、`.cards/`、manifest；有图片时复制 `assets/`；有页面实际写入时追加 `log.md` | —（按 manifest 增量跳过、冲突保留） |
| 单页导出（`cl_page_export({slug})`） | 该页文件、根 `index.md`、`graph.md`、`.cards/`、manifest；是整包导出的子集，不回收其他投影 | 其他页面文件 |
| 脚手架 | `AGENTS.md`、`README.md`、`00-index.md`、`log.md`、五个桶的 `index.md` 与 `_template.md` | `00-index/index.md`、根 `index.md`、`graph.md`、`.cards/`、manifest、`assets/` |

> 因此 `00-index.md` 是脚手架静态入口，导出根 `index.md` 是导出生成的入口；两者并存，用途不同。`log.md` 只追加不改写；`cl_page_health` 会报告缺口与投影漂移。

## 4. 三处一致性现状（面板 / 知识库目录 / Obsidian）

| 内容 | 面板 | 知识库目录 | Obsidian |
| --- | --- | --- | --- |
| 标题 | 页面标题 | `<slug>.md` frontmatter `title` + H1 | 同目录文件 |
| 类型 | 中文 chip：概念 / 索引 / 地图 | frontmatter `type` 与 `kind`（当前实际为 concept / moc / index） | 读 frontmatter；模板里的 project/problem/review/source 仅是骨架约定 |
| 来源 | 详情区显示来源标题/链接列表 | frontmatter `sources` + 可选 `# Citations`（标题 — 链接，无引文） | 显示同样的 Markdown；不单独显示引文 |
| 分类目录 | 不在面板显示 | 由 `bucketForPage` 按标签/kind 决定 | 文件所在目录 |
| 变更 | 状态里的修订历史与差异 | frontmatter `revision` + `log.md` 追加 | 文件内容；**插件不维护 Obsidian 文件历史**，需要自配 Git/备份 |
| 图谱 | 数据列表（统计/页面关系/未解析链接） | 导出 `graph.md` mindmap | Obsidian 关系图谱 |
| 健康检查 | 知识库 → 健康：孤儿页、断链、久未更新、孤儿卡、草稿、投影缺失/过期/残留 | `cl_page_health` 检查根脚手架 `index.md`/`log.md`/`graph.md`/`.cards/` 缺失与磁盘投影漂移 | 以磁盘实际文件为准 |

## 5. 导出与健康检查

**整包导出：**

```text
cl_page_export({ dir: "<空目录>" })                     # 首次全量
cl_page_export({ dir: "<现有知识库目录>", merge: true })  # 合并增量
cl_page_export({ dir: "<现有知识库目录>", prune: true })  # 回收已删除页面
```

- 首次全量 bundle：`index.md`、`log.md`、`graph.md`、`.cards/`、manifest，以及按桶分文件的页面；有本地图片时附带 `assets/`。
- 目标目录非空且未传 `merge` / `prune` 时默认拒绝覆盖；手改冲突不静默覆盖（保留原文件并提示），确需覆盖用 `force`；清掉的管理文件移入 `.trash-export/<stamp>/`。
- 增量幂等：manifest 记录已写页面与签名，无变化的页面跳过不重写。
- 单页导出是整包导出的子集，共享 manifest、冲突处理、根 `index.md`/`log.md`/`graph.md`/`.cards/`，只写该页，不回收其他投影。
- `cl_page_health` 检查：孤儿页（无关联卡且无入链）、断链、久未更新（>30 天）、孤儿卡、草稿，以及投影缺失、过期、残留、根脚手架缺失。

## 6. 明确不做

- 不做 Obsidian vault 操作工具集（读/改笔记）：vault 操作交给 [dsh-obsidian](https://github.com/mingzeng21/dsh-obsidian)。
- 不做个人工作台/任务管理、不做本体/知识推理、不做云同步/多端（与「本地磁盘、单写者、插件不联网」冲突）。
- 完整的定位、边界与不做清单见 [POSITIONING.md](POSITIONING.md) 与 [FEATURES.md](FEATURES.md)。
