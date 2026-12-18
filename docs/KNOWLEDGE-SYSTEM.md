# 知识体系（[OKF](https://okf.md/spec/) v0.3 + LLM Wiki）（0.5.4）

> 本文是知识库目录的**唯一权威说明**：UI、目录文件、[Obsidian](https://obsidian.md/) 三处看到的内容与结构必须与本文一致。

## 1. 目录结构（`scaffoldLearningDir` 生成）

```
<知识库目录>/
├── AGENTS.md            # 目录宪法：OKF frontmatter 契约 + LLM Wiki 维护规则（给 Obsidian 里的 agent 看）
├── README.md            # 怎么用（人读）
├── 00-index.md          # 总入口（目录导航）
├── log.md               # 追加式操作日志（谁在什么时候改了哪页）
├── 00-index/index.md    # 索引页（kind=index / moc）
├── 00-raw/              # 原始资料（LLM Wiki 的 raw 层；agent 摘录进这里，编译成知识页）
├── 10-knowledge/        # 概念页（一页一概念）
├── 20-projects/         # 项目页
├── 30-problems/         # 问题页
└── 90-reviews/          # 复盘页
```

脚手架只建缺失文件、不覆盖已有内容；写文件统一 `wx`（已存在即跳过）。

> **源配图与导出分离**：页面正文引用的源配图统一放在状态目录 `assets/`（工作区即 `<工作区>/.continue-learning/assets/`），正文用相对工作区路径引用；知识库目录只放导出产物，导出/投影时再把图片副本写到知识库根 `assets/`。

## 2. OKF v0.3 字段映射（[Open Knowledge Format](https://okf.md/spec)）

| OKF 字段 | 本项目来源 |
|---|---|
| `type` | 由 `kind` 派生：`concept` / `index` / `moc`；前端显示中文（概念页 / 索引 / 地图） |
| `title` | 页面标题 |
| `description` | 页面摘要（`summary`） |
| `tags` | 页面标签 |
| `aliases` | 标题（便于 [Obsidian](https://obsidian.md/) 别名检索） |
| `sources` | 页面 `sources[].ref`（有 `url` 时优先） |
| `verified` | 来源 `external-verified` 时写入 |
| `# Citations` | 页面 `sources` 的引文（无则省略） |

**硬规则**：`type` 必填；`index.md` 只做导航；`log.md` 只追加。

## 3. LLM Wiki 维护环

> 知识页图文规范：一图看懂（自解释 SVG/PNG，中文标注、简洁清晰、亮暗可读）+ 每个小点尽量配小图示，必要时（例如软件类的知识）加上 [Python](https://www.python.org/) 伪代码（写清输入、步骤与判定，不混用其他语言；纯定义/清单可用表格或分步示意）+ 对比表或分步示意 + 具体例子/生活化类比 + 常见误区 + 记忆钩子；插图为理解服务，不堆装饰；导出/投影时本地图片统一复制到知识库根 `assets/`，桶内页面改写为 `../assets/<name>`，单页导出改写为 `assets/<name>`（桶目录只留 md）。（[llm-wiki 模式](https://github.com/zosmaai/pi-llm-wiki)）

1. **raw**：来源原文/摘录进 `00-raw/`（`cl_reading_add` 或手动）；
2. **compile**：agent 把 raw 编译成一页一概念的知识页（`cl_page_upsert` 起草 → 用户确认 → 发布）；学完一个模块/一轮验收并累计 ≥3 张相关卡后，agent 主动先查重再起草草稿（`cl_capture(kind=page)` / `cl_page_upsert`）并告知用户（草稿落盘后面板「知识库 → 页面」会自动刷新并默认打开最新草稿/待审草稿，直接请用户去那里查看即可，无需让用户刷新整页、来回切页签或手动切换），不等用户先提「整理」；无实质新内容、已有同主题草稿或用户说不用时不硬写，发布/合并仍须用户确认；知识页要图文并茂：至少一张自解释图示（优先手写 SVG，存到状态目录 `assets/`，工作区即 `.continue-learning/assets/<slug>-<图名>.svg`，正文相对工作区路径引用 `![](路径.svg)`，也可 PNG；必要时可加动图 GIF，静态能讲清就不硬加，不用 [mermaid](https://mermaid.js.org/)）+ 每个小点尽可能配小图示，必要时（例如软件类的知识）加上 Python 伪代码 + 对比表/具体例子或类比 + 记忆钩子；
3. **index/log**：每次发布/导出自动维护 `index.md` 与 `log.md`（`index.md` 按清单/哈希增量更新不重复，`log.md` 只追加）；导出同时维护 manifest（`.continue-learning-export.json`、冲突备份/`.trash-export/` 回收与 `graph.md`）；
4. **maintain**：`cl_page_health` 查断链/孤儿/久未更新，并检查磁盘投影（缺失/过期/残留/根脚手架）；`cl_merge_candidates` 合并重复页；`cl_page_upsert` 返回质量提示（每小点图示与 Python 伪代码等轻量告警）但默认不阻断；
5. **export**：`cl_page_export` 产出可被 [Obsidian](https://obsidian.md/) / [OKF](https://okf.md/spec/) 工具直接读取的 bundle：默认 merge 增量（未变跳过、手改冲突默认不覆盖并备份、`force:true` 覆盖、`prune:false` 保留旧文件），旧投影移入 `.trash-export/`；不再有 `format` 参数。

## 4. 三处一致（UI / 目录 / [Obsidian](https://obsidian.md/)）

| 项 | UI | 目录文件 | [Obsidian](https://obsidian.md/) |
|---|---|---|---|
| 页面标题 | 列表标题 | `title` | 笔记标题 |
| 类型 | 中文 chip（概念页/索引/地图） | `type` | 属性 `type` |
| 来源 | 「来源」小节 | `sources` + `# Citations` | 属性 + 引文段 |
| 分类目录 | 不单独展示 | `00-index` / `10-knowledge` / `20-projects` / `30-problems` / `90-reviews` | 同左 |
| 变更 | 修订历史 | `log.md` + 每页 `revision` | 文件历史 |

## 5. 导出

```bash
cl_page_export({ dir: "<空目录>" })                  # 首次全量 bundle：index.md / log.md / graph.md / .cards/ + assets/ + manifest
cl_page_export({})                                   # 默认 merge 增量导出到知识库目录
cl_page_export({ dir: "<目录>", merge: true })       # 增量合并（冲突默认不覆盖，备份到 .trash-export/）
cl_page_export({ dir: "<目录>", merge: true, force: true, prune: true, by: "tag" })
cl_page_export({ slug: "concept" })                 # 单页导出：知识库导出的子集（默认已发布修订）
cl_page_export({ slug: "concept", view: "draft" })   # 单页导出草稿快照
cl_graph({ by: "tag" })                              # page / project / tag 分组
cl_graph({ dir: "<目录>", by: "tag" })               # OKF mindmap（graph.md）并尊重 by
```

- 增量契约：manifest `.continue-learning-export.json` 记录每文件 `pageId/slug/kind/status/baseRevision/hash`；哈希一致跳过，手改/未登记默认保留 + 冲突提示 + 备份，`force:true` 才覆盖；删除/改名/取消发布的旧投影移入 `.trash-export/<时间>/`（`prune:false` 保留）。`merge` 且 `prune:true` 时同时把旧版投影在桶目录里的图片副本与旧 `cards/` 移入 `.trash-export/<时间>/`（新卡片统一写隐藏目录 `.cards/`、图片统一写根 `assets/`，避免 [Obsidian](https://obsidian.md/) 图谱出现孤立卡片节点）。修改知识库目录设置或 `cl_learning_home` 绑定时会自动把已发布页重新导出到新目录，并清理旧目录的插件导出产物（manifest 未改页、生成根文件/卡片/源哈希匹配的配图副本与空目录；用户手改/未识别文件保留并返回冲突清单，`.trash-export/` 备份保留）。旧版本正文若引用 `.continue-learning/learning/assets/...`，可用 `migratePageAssets` 迁移（复制到状态目录 `assets/`、改写正文为 `.continue-learning/assets/...`、保留发布/草稿状态与修订史）。
- 单页投影与导出包共用同一渲染与 manifest；显式单页导出 `cl_page_export({ slug, view? })` 与面板页面详情「导出」属于知识库导出的子集：写同一份 manifest、冲突备份、根 `index.md`/`log.md`/`graph.md`/`assets/`/`.cards/`，只写目标页且不 prune 其他投影；后续整包导出按 manifest 跳过未变页面，`log.md` 不重复记录；面板导出默认按已发布修订，显式草稿视图才导出草稿；导出不回写页面状态。
- 健康检查投影项：缺失（应有未写）、过期/被改（未登记或哈希不一致）、残留（无对应页面的旧 md 或桶目录内旧图片副本）、根脚手架缺失（index.md/log.md/graph.md/.cards/）。

## 6. 不做清单（见 [FEATURES.md 附录 K](FEATURES.md#附录-k-已知限制与后续方向)）

不做 vault 操作工具集、不做个人工作台、不做本体推理、不做云同步。

## 图谱粒度与面板入口

- `cl_graph by=page`（默认）是页面级 `flowchart LR`；`by=project` 按项目分组、`by=tag` 按标签分组，输出 `subgraph` 分区（多标签页分别进入各标签组、不生成空组；没打标签的页面存在时才归「未打标签」）；已解析链接用实线、未解析链接用虚线；`cl_graph({dir})` 写 `graph.md` 时同样按 `by`。
- 面板「知识页」→「图谱」页签：页数 / 链接数 / 孤页 / 未解析、被引用最多 + 页面关系数据列表（标题、被引用/出链/未解析计数，点击页面行打开页面）与未解析链接列表，并提示导出知识包后用 [Obsidian](https://obsidian.md/) 打开知识库目录查看关系图谱；正文 `[[slug]]` 与「被引用」反链也可点击跳转。
- 面板「启动」→「知识库」卡：页数、链接数、孤页，一键跳「知识页」。
- 左导航带数量徽标（该复习 = `todayPlan.due.total` / 队列 = `queue.due.total` / 知识页 = 已发布页数 / 想法 open），数字来自同一个状态接口，不额外请求；想法删除追加 `idea_deleted` 记录（append-only 墓碑），已删想法不再计入列表与数字。

## 笔记默认进入知识库

- `cl_note` 在 `learning_notes.md` 保留原文的同时，默认把正文追加到当前项目的知识库页草稿《学习笔记》（`appendNoteToKnowledge`）：同一项目复用同一 id，按 `## YYYY-MM-DD HH:MM` 分段；只读模式拒绝，草稿需 `cl_page_review` 发布。
- 知识库列表、健康与图谱只把已发布页计入页数/断链/孤页统计；草稿仅在列表中以「待审」显示并可点开预览；健康页同时展示磁盘投影缺失/过期/残留/根脚手架指标与明细。

## 增量导出幂等

重复导出且内容无变化时，不重写已存在的 `index.md`、`graph.md`、`.cards/`、页面文件与 `.continue-learning-export.json`（`updatedAt` 不变化）；根 `index.md` 的项目标题与签名按目录内页面集合推导，使迁移、单页导出与整包导出保持一致。切换知识库目录时，清理旧目录的 `log.md` 同时识别 `page` 与 `export` 日志行。
