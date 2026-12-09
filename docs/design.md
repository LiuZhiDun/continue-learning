# continue-learning 设计文档

> 版本 v0.1 · 2026-12-09 · 状态：设计稿（未开始实现）
> 仓库仅含引擎代码，不含任何内容数据。开源方式：先 private，基本可用后改 public。

## 0. 一句话定位

`continue-learning` 是一个**与 Agent、与内容都解耦的学习与练习框架**：内核只做"学—练—记"的通用闭环，具体学什么由内容包（pack）决定；第一个内容包是 LeetCode 刷题，后续可扩展到任意知识领域。

## 1. 目标与原则

目标：

- G1 通用：内核不假设任何领域（LeetCode / 语言 / 知识库都只是 pack）。
- G2 可移植：CLI / MCP / DSH 三种宿主，Agent 无关。
- G3 自持有：代码、数据、依赖完全独立，不依赖任何其他项目。
- G4 可审计：人类可读、git 友好、确定性重放。
- G5 内容自由：仓库零内容数据，内容由使用者提供或自建。

原则：

- P1 内核零内容（no embedded data）。
- P2 内核零 LLM（LLM 只在宿主侧，可选）。
- P3 端口-适配器（hexagonal，contracts 即端口）。
- P4 文件即数据库（JSONL 事实日志 + 原子写，零原生依赖）。
- P5 幂等（导入 / 同步 / 复习可安全重试）。
- P6 开源友好（代码 MIT，无第三方版权内容）。

## 2. 术语

| 术语 | 含义 |
|---|---|
| Material | 学习材料（markdown / 源码 / 文档路径），可被引用而非复制 |
| Item | 待学 / 待练对象（一道题、一个知识点） |
| Card | 问答单元（prompt / answer + 调度状态），Item 1:N Card |
| Progress | 某 Item 的学习进度（状态、复习次数、正确率、备注） |
| Event | 不可变事实事件（review / create / error ...），唯一事实来源 |
| Pack | 内容包：声明式（YAML）或代码包（TS），提供 items / cards / sources |
| Host | 承载环境：CLI / MCP / DSH |

## 3. 分层架构

```
Host adapters (cli / mcp / dsh-plugin)
        │ 调用 CoachApi
Core (领域逻辑：调度、事件、投影、导入、同步)
        │ 依赖 port 接口
Contracts (类型 + zod schema + pack manifest 规范)
        │
Packs (demo / leetcode / ...)     Storage (JSONL + 快照 + 锁)
```

Core 不 import 任何 pack、不 import 任何 host；三者都只依赖 contracts。

## 4. 契约（packages/contracts）

### 4.1 LearningPack

```ts
interface LearningPack {
  id: string;
  name: string;
  version: string;
  capabilities: Capability[]; // progress | sync | search | panel
  init(): Promise<void>;      // 加载 / 校验（声明式包由框架代劳）
  listItems(opts: ListOpts): Promise<Item[]>;
  listCards(opts: ListOpts): Promise<Card[]>;
  cardTemplates?(item: Item): Promise<CardTemplate[]>;
  source?: Source;
}
```

### 4.2 Source（进度来源）

```ts
interface Source {
  id: string;
  kind: 'file' | 'dir' | 'remote';
  sync(store: ProgressStore): Promise<SyncReport>;
}
```

### 4.3 HostAdapter

```ts
interface HostAdapter {
  id: 'cli' | 'mcp' | 'dsh';
  start(api: CoachApi): Promise<void>;
  complete?(prompt: string): Promise<string>; // 宿主侧 LLM，知识包可选
}
```

### 4.4 CoachApi（核心对外唯一入口）

| 方法 | 输入 | 输出 | 说明 |
|---|---|---|---|
| due(now?, opts) | 时间 / 过滤 | Card[] | 到期卡（由调度器决定） |
| next(now?) | — | Card \| null | 下一张推荐卡 |
| review(cardId, grade, opts) | grade 0-5 | { card, progress } | 种事件并更新调度 |
| progress(itemId?) | — | Progress[] | 进度投影 |
| logError(itemId, note?) | — | ErrorRecord | 记错题 |
| errors(filter) | — | ErrorRecord[] | 错题本 |
| search(query, opts) | 文本 | Item[] | 内容检索（适配层，可选能力） |

所有写方法幂等：事件带 `dedupeKey`；同一 (cardId, grade, at) 重复调用不重复计数。

### 4.5 grade 映射

对外 0-5（0 完全不会 … 5 秒答），对内 FSRS 1-4：`0→Again, 1-2→Hard, 3-4→Good, 5→Easy`。

## 5. 领域模型

### 5.1 Card

```ts
interface Card {
  id: string;          // 稳定 id，由 pack 生成后不再变化
  itemId: string;
  packId: string;
  title: string;
  prompt: string;
  answer: string;
  difficulty?: 1 | 2 | 3;
  tags?: string[];
  url?: string;
  source?: string;     // 来源出处（用户提供）
  state: 'new' | 'learning' | 'review' | 'relearning' | 'suspended';
  fsrs: FsrsState;     // ts-fsrs 的 Card 状态
  createdAt: number;
  updatedAt: number;
}
```

### 5.2 状态机

```
new ──review──▶ learning ──(Good/Easy)──▶ review
                   │                        │
                   └──(Again)──▶ relearning ◀─(Again 超阈值 → leech → suspended)
```

- leech 阈值默认 5 次 Again，进入 suspended，可手动恢复。
- suspended 卡默认不出现在 due 队列。

### 5.3 事件类型

| type | 触发 | 关键字段 |
|---|---|---|
| card.create | 导入 / 新卡 | card |
| card.patch | 编辑卡片 | cardId, patch |
| review | 复习 | cardId, grade, at, scheduler |
| error.add | logError | itemId, note, at |
| error.resolve | 消错 | errorId, at |
| sync | source.sync 结束 | sourceId, added, updated, removed |
| migrate | schema 升级 | from, to |

## 6. 存储

### 6.1 目录

默认 `~/.continue-learning`（`--state-dir` 或 `CL_STATE_DIR` 覆盖）：

```
state.json            # dataVersion、创建时间
events.jsonl          # 事实日志（append-only）
snapshot.json         # 投影快照（cards / progress / errors）
snapshot.meta.json    # 快照覆盖到的 offset
.lock                 # flock
packs/<packId>/       # 包私有数据（可选）
log/                  # 可选本地日志
```

### 6.2 写入协议

1. `flock(.lock)` → 2. append `events.jsonl` 并 fsync → 3. 更新内存投影 → 4. 每 N 事件或每 60s 写 `snapshot.json` + `snapshot.meta.json` → 5. unlock。

- 读：快照 offset 落后时，重放剩余事件补齐。
- 损坏：坏行跳过并记录，不整库失败。
- 迁移：`state.json.dataVersion` 不匹配时，按版本链逐级迁移。

### 6.3 确定性

- 快照是纯投影，可由事件流完全重建；clock / rng 必须可注入。
- 事件超阈值时可写新快照并归档旧事件（可选压缩）。

## 7. 调度

- 算法：FSRS（`ts-fsrs`，MIT），封装在 `Scheduler` 接口之后，可替换。
- 队列：`due`（`scheduledAt ≤ now`）+ `new`（受 limit 约束）；默认新卡优先，可配。
- policy（包声明，用户可覆写）：

| 参数 | 默认 | 说明 |
|---|---|---|
| retention | 0.9 | FSRS 目标保留率 |
| dailyNewLimit | 20 | 每日新卡上限 |
| dailyReviewLimit | 200 | 每日复习上限 |
| leechThreshold | 5 | 反复失败阈值 |
| newFirst | true | 新卡是否优先 |
| topicRotation | false | 专题轮转（M2+） |

- 附加策略（M2+）：cram 模式（不改调度）、错题加权、专题轮转。
- 幂等：事件 `dedupeKey = sha256(cardId|grade|at)`。

## 8. 内容包规范

### 8.1 声明式包（packs/demo）

```
packs/demo/
  pack.yaml       # id / name / version / capabilities / policy / cards
```

- 无代码，框架直接加载；`cards` 只能是**合成假数据**（如 "synthetic sum of two ints"），用于验证链路。

### 8.2 代码包（packs/leetcode）

- 题目元数据由用户提供，仓库不含任何题面 / 题单数据，三种接入方式：
  - A. 用户数据目录放 `problems.yaml`（题号 / 难度 / 链接），包只读它；
  - B. 读用户本地 leetgo 工作区解析题号与语言；
  - C. 用户只给题号列表，展示时只显示题号。
- 能力：`listItems` / `listCards`（按需生成卡：做 / 讲 / 错因）、`sync`、`logError`。
- 不做判题、不执行代码、不抓取网络、不复制题面。

### 8.3 第二个领域（M3）

语言 / 知识点包，复用同一套 contracts，用于验证通用性。

## 9. 运行形态

### 9.1 CLI

```
cl init
cl due [--limit N] [--json]
cl next
cl review <cardId> <grade 0-5>
cl progress [itemId] [--json]
cl errors [--json]
cl error <itemId> [--note "..."]
cl sync [--source id]
cl cards [--pack id]
cl packs
cl config get <key> | cl config set <key> <value>
cl stats [--json]
```

### 9.2 MCP（M3）

- tools：`cl_due`、`cl_next`、`cl_review`、`cl_progress`、`cl_errors`、`cl_error`、`cl_search`、`cl_sync`。
- resources：`cl://today`、`cl://stats`（只读快照）。
- prompt：`today-review`（今日复习工作流模板）。
- 规范：幂等、输出预算（不返回整库）、错误码、稳定 ID。

### 9.3 DSH 插件（M2）

- 工具：`coach_due`、`coach_next`、`coach_review`、`coach_log_error`、`coach_progress`。
- 与 CLI 共用 CoachApi 与数据目录；先不做面板。
- 面板（M4 可选）：借 dsh client slots，只读统计 + 复习入口；不做 iframe 内嵌。

## 10. 配置

优先级：`defaults < pack < user < env < CLI flags`。

| key | 默认 | 说明 |
|---|---|---|
| stateDir | `~/.continue-learning` | 数据目录 |
| scheduler | fsrs | 调度算法 |
| retention | 0.9 | 目标保留率 |
| dailyNewLimit | 20 | |
| dailyReviewLimit | 200 | |
| leechThreshold | 5 | |
| newFirst | true | |
| locale | zh-CN | 输出语言 |

## 11. 错误与日志

- 错误码分层：`E_CONTRACT`（包不合规）、`E_STORE`（IO / 损坏）、`E_STATE`（状态冲突）、`E_SOURCE`（同步源不可用）、`E_USAGE`（参数错误）。
- 错误输出：code + message + hint + context（不含敏感信息）。
- 日志：本地可选，无遥测。

## 12. 安全与权限

- 包只能读声明过的路径；默认访问范围限定为用户显式配置的 source。
- 写操作仅限 stateDir。
- 默认无网络；代码包需要网络能力必须在 pack.yaml 显式声明。
- 无遥测、无后台常驻服务（MCP / DSH 按宿主连接生命周期运行）。

## 13. 测试

- golden：固定事件流 → 调度器输出快照，逐字节对比（确定性重放）。
- 契约测试：所有包跑同一套 compliance suite（list / cards / review）。
- 存储：崩溃点模拟、锁竞争、迁移链。
- fixtures：全部合成，不含真实题库内容。

## 14. 里程碑

| 阶段 | 内容 | 验收 |
|---|---|---|
| M0 | contracts + core + CLI + demo 包 | `cl init/due/review/progress` 跑通，测试绿 |
| M1 | leetcode 代码包（用户自备元数据） | 读用户 problems.yaml / leetgo 状态，按时复习 |
| M2 | DSH 插件 | 插件内 coach 工具可用，与 CLI 共享数据 |
| M3 | MCP server + 第二领域包 | 任意 MCP 宿主接入；跨领域共存 |
| M4 | 可选面板 | 宿主 slots 内只读统计与复习入口 |

## 15. 边界与不做

- 不判题、不执行用户代码、不做沙箱。
- 不做多用户 / 网关 / 账号体系。
- 仓库不含任何题库 / 题面 / 题解数据。
- 不把 LLM 放内核（宿主侧可选）。
- 不做浏览器扩展、不做云同步。
- 不做 Anki 全功能复刻（聚焦学习闭环）。

## 16. 开源策略

- License：MIT（仅代码）；数据不进仓库，无需数据许可。
- README 声明：仅引擎；内容由使用者自备；与 LeetCode 无关联。
- 发布节奏：先 private 开发，基本可用后改 public；改 public 前 `gitleaks` 扫历史。

## 17. 已确认决定

| 决定 | 内容 |
|---|---|
| 项目名 / 目录 | `continue-learning` / `~/projects/continue-learning` |
| 仓库 | 仅代码，零内容数据；MIT；private → public |
| 内容包 | demo 用合成 fixture；leetcode 元数据用户自备（A 主 B 可选） |
| 技术栈 | TypeScript / Node ≥22 ESM / pnpm workspace / zod / ts-fsrs / JSONL / vitest |
| 数据目录 | 默认 `~/.continue-learning`，可覆盖 |
| 内核边界 | 不依赖 CU、不依赖 algorithm 仓库、内核无 LLM |

## 18. 待定

- [ ] leetcode 元数据接入方式：A（problems.yaml）/ B（leetgo 工作区）/ C（仅题号）。
- [ ] CLI 前缀 `cl` 是否可接受（备选 `continue-learning`、`ccl`）。
- [ ] npm scope：`@continue-learning/*`。
- [ ] M2 面板是否进路线图。
- [ ] 是否需要 `cl doctor`（自检 / 修复）。

## 附录 A：借鉴来源

- Anki / FSRS：调度、卡模型、leech、cram（AnkiConnect 式本地 API 作为 P3）。
- Obsidian / Logseq / org-mode：文件即数据、投影、原子笔记。
- LeetHub / leetgo：事件驱动进度、元数据来源、题单版本化。
- MCP 规范：tools / resources / prompts 三件套。
- cognition-unlimited：检索分层、领域隔离、E2E 评测、配置分层（仅借思路，代码零依赖）。
