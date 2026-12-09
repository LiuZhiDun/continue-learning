# M0-SPEC — 状态层与工具冒烟

> 版本：0.0.1-rc.1 ｜ 日期：2026-12-09 ｜ 关联：[DESIGN.md](DESIGN.md) §4–§7、§15 M0、§16
>
> 本文是 M0 的实现规格：工具 schema、状态文件、算法与验收。冲突时以 DESIGN.md 为准。

## 1. 范围

M0 只做状态层与工具冒烟，不做 UI、不做 prompt 注入、不做页面。

- 8 个工具：`cl_review_queue`、`cl_start_session`、`cl_next_card`、`cl_record_review`、`cl_finish_session`、`cl_coach_status`、`cl_note`、`cl_add_cards`；
- 状态目录 + JSONL 追加/重放/幂等/墓碑；
- FSRS-4.5 调度（`ts-fsrs@4.x`，17 参数默认值）；
- 四键 → 内部 1–4；`cl_record_review` 接受 0–5；
- 跳过/重出、改卡/删卡（`cl_add_cards.mode`）、只读、项目隔离；
- 单测 + 端到端（临时 HOME）+ 可安装 DSH bundle。

## 2. 工具契约

所有工具返回 `content: [{ type: "text", text }]`，`text` 是给 agent 的 JSON 或短文本；失败抛带 `E_*` 前缀的 Error，不返回半成品。

| 工具 | 参数 | 返回 | 错误 |
|---|---|---|---|
| `cl_review_queue` | `project?`(string，空=通用区) | `{due:{total,overdue,byProject},new:{quotaLeft},candidates,nextDueAt,lastReviewedAt,todayDone}` | — |
| `cl_start_session` | `mode?`(light/standard/deep，默认 standard)、`limit?`、`project?`、`method?` | `{sessionId,mode,limit,project}` | `E_VALIDATE`、`E_LIMIT` |
| `cl_next_card` | `sessionId`、`skip?`、`retry?` | `{cardId,front,back?,criteria?,form?,source,due,reps,lapses}` 或 `{done:true}` | `E_NOT_FOUND`、`E_STATE` |
| `cl_record_review` | `sessionId`、`cardId`、`rating`(0–5 整数)、`reviewKind?`(learn/relearn/review)、`durationMs?`、`answerSummary?`(≤200 字)、`method?`、`confidence?`(1–3)、`errorType?` | `{nextDue,intervalDays,state,reps}` | `E_VALIDATE`、`E_NOT_FOUND`、`E_STATE`、`E_READ_ONLY`、`E_STORE` |
| `cl_finish_session` | `sessionId`、`abandoned?` | `{cardsCovered[],weakPoints[],seed,nextDueAt}` | `E_NOT_FOUND`、`E_STATE` |
| `cl_coach_status` | `windowDays?`(默认 30)、`project?` | `{windowDays,reviews,firstReviewPassRate,blindSpots[],errorTypes[],mastery:{unstable,growing,stable},days[]}` | — |
| `cl_note` | `text`(≤2000)、`project?` | `{ok:true,path}` | `E_VALIDATE`、`E_READ_ONLY`、`E_STORE` |
| `cl_add_cards` | `cards[]`、`mode?`(create/update/delete，默认 create)、`project?`、`sessionId?`、`confirm?`(delete 必填) | `{created[],updated[],deleted[],skipped[]}` | `E_VALIDATE`、`E_NOT_FOUND`、`E_CONFLICT`、`E_READ_ONLY`、`E_STORE` |

### 2.1 `cl_add_cards` 卡片输入

`create`：`front` 必填；`back`/`criteria`/`tags`/`form`/`answer`/`answerKind` 可选；`source` 必填（`{kind,ref,title,hash?}`，`kind=self` 时 `ref` 可为空）。
`update`：必须带 `id`，只改 `front/back/criteria/tags/source`，不动调度字段。
`delete`：必须带 `id` 且 `confirm:true`，写 `card_deleted` 墓碑，幂等。

## 3. 状态文件（与 DESIGN §5.2 一致）

M0 实现 `config.json`、`cards.jsonl`、`reviews.jsonl`、`candidates.json`、`learning_notes.md`、`backups/`；`pages.jsonl` 留 M3。

- 目录解析：`CONTINUE_LEARNING_STATE_DIR` / 插件配置 `stateDir` → 项目内 `.continue-learning` → `os.homedir()/.continue-learning`；
- `config.json`：默认值见 DESIGN §7.4；损坏时读默认并警告，不拒绝启动；
- 事件行：`{v:1, type, at, data}`；`cards.jsonl` 类型 `card_created/card_updated/card_deleted`；
- 追加写：单行 + `\n`，写后 `fsync`（测试可关）；按事件内 `id` 幂等；
- 重放：启动回放得到卡集；漂移 > 0 记警告日志，以日志为准，不自愈写回。

## 4. 算法

### 4.1 队列

1. `due`：`state != new && due <= now`，按 `due` 升序，`overdue = due < dayStart`；
2. `new`：`state == new`，按 `createdAt` 升序，配额 = `newPerDay - 今日已引入新卡数`；
3. `dailyCap`：`今日有效复习数 >= dailyCap` 时不再取卡；
4. 模式：`light` 只取 due（≤3）；`standard` due + new（≤8）；`deep` 取 1 张 due 或新卡，不混排；
5. 交错：按 `tags` 轮转，相邻卡尽量不同主题。

### 4.2 会话

- 会话在内存；进程重启后旧 `sessionId` 返回 `E_NOT_FOUND`（M0 接受，M1 再做持久化）；
- `next_card` 会话内不重复返回；`skip` 不写日志、不计 limit；`retry` 最多连续 2 次；
- `record_review` 每卡每会话一次；`reviewKind`：首评 `learn`，`lapses>0` 且 `state=relearning` 为 `relearn`，否则 `review`；
- 评分映射：0/1→Again、2→Hard、3/4→Good、5→Easy；`consecutive ≤1 两次` 置 `relearning`；
- 写序：先追加 `reviews.jsonl`，再追加 `card_updated`；任一失败回滚内存并返回 `E_STORE`。

### 4.3 收尾

`cardsCovered` 为 front 截断 80 字；`weakPoints` 取本次低分卡 tags（≤3，不点名卡）；`seed` 用最低分卡的 front 截断 60 字；`nextDueAt` 取全库最早 due。

## 5. Bundle 骨架

```
continue-learning/
├── package.json          # type=module, exports ., dsh.bundle.patch
├── cordis.patch.yml      # insert: continue-learning
├── src/
│   ├── contracts.mjs     # E_*、枚举、校验、评分映射
│   ├── core/
│   │   ├── time.mjs      # 本地 ISO、dayStartHour 口径
│   │   ├── config.mjs    # 默认值、读写
│   │   ├── store.mjs     # JSONL 追加/重放/幂等/备份
│   │   ├── fsrs.mjs      # ts-fsrs 4.x 封装
│   │   ├── queue.mjs     # 队列与 heartbeat
│   │   ├── cards.mjs     # 建/改/删卡
│   │   ├── sessions.mjs  # 会话状态机
│   │   └── status.mjs    # 教练状态
│   └── hosts/dsh/index.mjs  # apply(ctx, config) + defineTool
├── locale/{en,zh}.json
├── docs/DETAIL.md
└── icon.svg
```

## 6. 测试矩阵

| 层 | 覆盖 |
|---|---|
| 单元 | 评分映射、校验、dayKey、FSRS due 一致性（±1min）、幂等 |
| 存储 | 追加→重放一致、墓碑、损坏 config 回退、只读拒绝 |
| 会话 | 取卡/跳过/重出/评分/收尾、重复评分 E_STATE、跨会话不重复 |
| 隔离 | 同库两 project 互不串卡；空 project=通用区 |
| 端到端 | 临时 HOME：建卡→复习→重开后队列一致 |
| 平台 | WSL 与 Windows 各跑一次 `npm test` |

`scripts/acceptance.sh` 运行 `node --test` 并输出 PASS/FAIL 摘要；M0 验收对应 DESIGN §16.2 M0 行。

## 7. 已知限制（M0）

- 会话不持久化（重启丢失 active 会话）；
- `cl_add_cards` 尚未做候选确认流（M1）；
- 无 prompt 注入（M1）、无 UI（M3）、无页面（M3）；
- 参数拟合、答案比对、导出/导入为后续阶段。

## 8. 实现现状（2026-12-09 本机验收）

已按本规格落地，代码在 `src/`，测试 7 个文件 22 例。

- 验收：`node --test`（显式文件列表）22/22 通过；`eslint .` 0 问题；`bash scripts/acceptance.sh` 通过（含冒烟）。
- 真实安装：bundle 安装进 Windows 桌面 profile，8 个工具在会话中激活；用 RAG 三题做过完整一轮（建卡 → 开轮 → 出题/评分 ×3 → 收尾 → 教练状态 → 笔记），状态文件可重放。

### 8.1 与规格的偏差（联调修正）

| 项 | 现状 | 原因 |
|---|---|---|
| 测试入口 | `node --test` 列显式文件，不用 `node --test test/` | Node 22 把目录当测试文件；`npm/npx` 在 WSL 指向 Windows 二进制会报 UNC 错误，验收用 `/usr/bin/node` |
| ts-fsrs 行为 | 首次评 3 → `learning` 10 分钟步进；再评 3 → `review` 约 1 天；首次评 5 直接 `review` 16 天；0/1 → `relearning` | ts-fsrs 4.7.1 的 learning steps 语义，规格里的"再评即 review"按此校正 |
| 工具 schema | 所有对象显式 `additionalProperties: false` | dsh-tools 校验要求显式声明；`cards.items` 与 `source` 曾因缺失被拒 |
| 状态目录 | 宿主进程 cwd 不是会话工作区，项目根 `.continue-learning` 标记在 M0 未命中，状态回退到 `~/.continue-learning`；`config.stateDir` / `CONTINUE_LEARNING_STATE_DIR` 可覆盖 | 工作区目录要等 M1 接入 workspace 服务 |
| 卡片视图 | 取卡返回 `card.cardId`；`ReviewLog` 增加 `project` | 便于宿主侧关联，字段兼容 |
| 删除 | `mode=delete` 必须 `confirm: true`，留墓碑；已验证 | 规格 §7 安全要求 |

### 8.2 已知限制（M0 内不处理）

- 会话只存内存，重启后旧 `sessionId` 失效（DESIGN 已接受的决议）。
- 收尾的 `weakPoints` 目前取标签（标签缺失时取卡面摘要），后续可优先取错题 `errorType` 与低分卡。
- `coach_status.days` 按窗口全量返回 30 行（可只返非零天，属输出优化）。
- 安装副本在 `C:\Users\<user>\dsh-plugins\continue-learning`；修改源码后需同步副本并重新加载 bundle，或重启 DSH。
