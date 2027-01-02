# continue-learning · 方案设计

> 版本 0.6.7 · 2027-01-02 · 状态：生效
> 版本约定：文档与项目**共用同一个版本号**（npm semver：`MAJOR.MINOR.PATCH`）；发布时同步更新全部文档头，文档不单独递增。0.x 阶段 minor 视为不兼容变更，patch 为修订；进入 1.0.0 表示公开契约与数据格式稳定，破坏性变更须升 major。详见 §17.3。
> 界面级设计见 [ui-design.md](ui-design.md)；定位与边界见 [POSITIONING.md](POSITIONING.md)。本文是唯一设计主文档，其他文档以本文为准。
> 文案边界（2026-12-24）：面向学习者的界面、工具说明、注入协议与回执统一用中性事实和自报感受，不贴评判性标签；界面词语以 [ui-design.md](ui-design.md) 为准。下文是技术方案，历史字段/算法/内部键（`rating`、`mastery`、`weakReviews`、`errorType`、`metStandard` 等）与 FSRS 参数名原样保留，提到内部计算时用中性技术表述，不直接当作界面文案。
> 对外叙事的人本主义约定（在对话里学 / 先自己想再看差距 / 数据留在你手里 / 节奏由你定 / 理解成为可带走的资产）见 [POSITIONING §1.1](POSITIONING.md#11-人本主义定位与用户价值对外统一口径) 与 [README](../README.md)；P1–P10 是实现约束，两者冲突时以硬边界 B1–B8 为准。

---

## 1. 愿景与定位

> 一句话定位、硬边界与「明确不做」清单见 [POSITIONING.md](POSITIONING.md)；本文只展开设计与契约。

### 1.1 一句话

**continue-learning（中文名：持续学习）是 DSH 里的本地学习教练插件：慢慢来，我陪你学。** 它按你的目标在对话里讲清、示范，陪你把理解收成带来源的卡片（外部来源还带判据）；你先自己回忆，Agent 再复述你的意思、对照来源与判据逐条指出差距。[FSRS](https://github.com/open-spaced-repetition/free-spaced-repetition-scheduler) 只负责把卡约在该回来的时候，学懂的理解沉淀成可带走的 Markdown 知识页；状态只落在本地。

学习大多发生在对话里：读一个概念、踩一个坑、把两件事连起来。这些理解在会话里成立，会话一结束就散了。下一次可以从头再讲一遍，也可以什么都不讲。continue-learning 要做的是第三种选择——**让理解留下来、按时回访、并且越用越准**。

### 1.2 它不是什么

| 不是 | 为什么 |
|---|---|
| 学习内容站 / 题库 | 内容在用户的项目和对话里，插件不生产内容 |
| 聊天机器人 | 对话由宿主 agent 负责，插件只提供工具和协议 |
| 自动写作 / 知识生成器 | 页面内容由 agent 与用户共同写，插件只做存储、审阅、组织与溯源 |
| [Anki](https://apps.ankiweb.net/) 的替代品 | 不追求卡库管理；只服务"会话中产生的理解" |
| 判题器 / 课程系统 | 不判对错、不贴等级标签，只记录"这次回忆起来了吗" |

### 1.3 三个用户故事

**故事一：写方案时想明白的事**
> 用户："今天终于搞懂了：写方案时开头不能先铺垫一大堆背景，得先说结论和要让对方做的那一个决定。"
> agent：把这个理解做成一张复习卡（题目 + 答题要点 + 出处），顺手看了看今天还有多少要过。
> 三周后：又要写新方案了，agent 把这张卡翻出来问一句；用户花两分钟确认自己还记得，再继续写。

**故事二：学英语，下次打开接着上次继续**
> 用户晚上重新打开 Agent。
> agent："上次你卡在『affect 和 effect 到底哪个是动词』，还有 2 个要点没确认；今天有 4 张卡到时间了，想先过 2 张吗？"
> （不是"你已经 5 天没学了"，而是"从上次停下的地方接着来"。）

**故事三：把摄影构图经验变成可复用的 skill**
> 用户把"怎么用引导线、留白和三分法把照片拍得更有层次"的步骤，沉淀成了项目里的文档 / skill / agent preset。
> 复习时，问题不是挖空让人背原文，而是让用户真的用起来：先说文档里的哪一步有用（引用），再挑出它在某个新场景（比如雨夜街头）里哪里不够用（批判），最后用自己的话给出改法（应用）；agent 对照要点和原文说出差距。

### 1.4 北极星与度量

| 层级 | 指标 | 口径 | 目标 | 状态 |
|---|---|---|---|---|
| 北极星 | 每周有效复习卡次 | `reviewKind ∈ {learn,review,relearn}` 且 `durationMs ≥ 5s`，按自然周去重卡 | M0 起持续上升 | 规划中 |
| 质量 | 历史首次回忆自报≥3 的比例（兼容字段 `firstReviewPassRate`，不代表记牢率） | 历史首次复习落在窗口内的卡中，当时 `rating ∈ {3,4,5}` 的占比；只描述那一次历史首答，不代表当前记牢程度 | 仅作观察参考，不设学习目标 | 规划中（兼容字段已计算、面板未展示） |
| 质量 | 想再确认的卡占比 | `coach_status` 中想再确认的卡占比 | 30 天内单调下降 | 规划中 |
| 体验 | 一次会话完成率 | `completed / started` | ≥ 70% | 规划中 |
| 体验 | 断档回归率 | 断档 ≥ 7 天后 30 天内回归的用户占比 | 不强制，观察即可 | 规划中 |

状态按面板是否已呈现判定：后端已有部分原始数据与 `firstReviewPassRate` 兼容字段计算（只描述窗口内历史首答的回忆记录，不代表记牢率），但尚未在面板展示，统一计为「规划中」。度量只进 `coach_status` 与周报，不进复习界面（见原则 P9）。

---

## 2. 原则

| # | 原则 | 含义 | 验收 |
|---|---|---|---|
| P1 | 解耦 | 学习逻辑不绑死任何宿主 | 核心可 mock 宿主运行 |
| P2 | 状态优先 | 先问"这件事的值不值得记、该什么时候回访"，再谈界面与话术 | 每功能都影响状态或记录 |
| P3 | 事件溯源 | 卡与复习记录只追加、不改写 | 数据可由记录重放 |
| P4 | 内容不在仓内 | 插件代码与用户内容零耦合 | 无内置题库/文案库 |
| P5 | 结构化教材优先，模型增强 | 模型是增强，不是事实来源；来源可为空但必须显式标注 | 判据里含可追溯来源 |
| P6 | 单状态写者 | 状态只由插件持久化，agent 不直接写文件 | 写操作只经 JSONL API |
| P7 | 信任凭证 | 每张卡可追溯到对话里的哪句话或哪个文件 | `source.kind` 必填 |
| P8 | 工具要窄 | 工具少、参数少、一次一事；复杂能力允许用可选参数扩展，但默认路径保持简单；错误讲人话 | 常用工具主路径参数 ≤ 6；复杂工具（如记录回忆程度、页面写入/导出、想法管理）可多于 6 个参数，但须有清晰说明与默认值，错误可读 |
| P9 | 非应试 | 不做名次比较、不贴等级标签、不制造压力；用"过一遍/聊一轮" | 措辞审查通过 |
| P10 | 以人为本 | 先照顾状态，再谈效率；断档不惩罚 | 断档回归有专门路径 |

补充：
- **本地优先**：状态在用户磁盘，插件不联网、不上报。
- **只读可退**：用户可开只读模式，任何会话都不写盘。
- **可解释**：每张卡能展示来源、下次时间、最近一次回忆程度。

### 2.1 设计理念：心理学作为透镜

心理学在这里不是功能清单，而是**每一个界面、每一句话、每一次调度背后的判断依据**。做任何新屏/新文案/新参数时，先过这四个问题：

| 问题 | 背后的心理学 | 产品上的检验 |
|---|---|---|
| 用户有没有得选？ | 自我决定论·自主 | 有「今天就这样」「跳过」「换一种」；不催 |
| 用户看得到自己的进步吗？ | 进度原则、胜任感 | 连续天数/本周/单元完成度常驻可见，但不做名次比较 |
| 这次体验的结尾记住了什么？ | 峰终定律 | 收尾固定给「今天最值得记住的一件事」+「明天第一件事」 |
| 现在推他一把，还是给他一个提示？ | B=MAP、实施意图 | 提示优先于决心：问「一般什么时候学」，不喊口号 |

配套的态度：不施压（自我关怀）、不问「你该记得」（非考核）、不做社交攀比（归属不硬造）。

---

## 3. 架构

### 3.1 三个环

```
┌────────────────────────────────────────────────────────┐
│  宿主：Agent（agent 会话 / 工具注册 / 指令注入 / UI 槽位）   │
└───────────────▲────────────────────────────────────────┘
                │ 工具调用 / systemPrompt.section / 生命周期
┌───────────────┴────────────────────────────────────────┐
│  插件（core，纯 Node，无宿主依赖）                        │
│  contracts/  领域类型与 schema（无副作用）                │
│  core/       FSRS 调度、状态账本、心跳、度量、协议生成     │
│  hosts/dsh/  工具定义、提示拼装、读配置、事件挂钩          │
└───────────────┬────────────────────────────────────────┘
                │ JSONL 追加 / 读取
┌───────────────▼────────────────────────────────────────┐
│  学习状态：<工作区>/.continue-learning/（卡片/复习/页面）  │
│  全局偏好：~/.continue-learning/（外观/语言/日志）        │
└────────────────────────────────────────────────────────┘
```

- **契约层**：类型、枚举、JSON schema、错误码。零依赖，被 core 与 hosts 共用。
- **核心层**：不 import 任何宿主模块；可被 CLI、测试、未来其他宿主复用。
- **宿主层**：Agent 插件形态（manifest、`apply(ctx, config)`、工具注册、prompt 注入、生命周期）。

### 3.2 Agent 宿主形态

- 作为 Agent bundle 安装（`dsh.bundle.patch` 指向 `cordis.patch.yml`）。
- 插件 `apply(ctx, config)` 中通过 `ctx.effect()` 管理注册与清理；配置用 `Config` schema。
- 暴露：41 个工具（状态/会话、M2、页面、M4/M5、闭环与沉淀、检索与快照等分组合计 41；已退休的 `cl_note` 不再注册），见 §7）；一段 `systemPrompt.section`；两个 UI 入口（会话顶部 `conversation.view`、右栏 tab）渲染同一工作台（左栏 panellist 已于 2026-12-12 移除）（十屏 + 全局设置），见 [ui-design.md](ui-design.md)。
- 生命周期钩子只用于注入提示与温和提醒，不读取会话内容。

### 3.2.1 会话框按钮链路

输入框左侧「持续学习」胶囊从注册到点击的完整链路，任何一环都不得绕过（细节见 §3.2 与 `src/core/workspace-resolve.mjs`）：

1. **注册**：`client.js` 注入 `conversation.input.overlay`；`apply()` 预先取 `sessions`、`workspaces` 两个服务。
2. **props**：槽位只给 `sessionId` 与 `inputActions`（官方标准属性）；`inputActions` 由 `rememberComposerActions` 保存，供「预填提示词」使用。
3. **身份解析**（最脆弱的一环）：真实会话优先——宿主槽位给出 `sessionId` 时只认它（`useSessions` 快照或当前会话服务用来补 `cwd`），新会话不会退回浏览器存储的旧会话；三处槽位还按真实 `sessionId` 重挂载，状态种子只复用同一会话的缓存。旧宿主没有显式 `sessionId` 时才回退 `sessions.current` → 浏览器记录 → 工作区登记反查。宿主收到真实 `cwd` 后直接以它定位工作区（该工作区已登记且被关闭，或尚未启用时返回 `enabled:false`；同一工作区的显式关闭不被旧绑定覆盖），只有缺 `cwd` 时才用旧绑定目录。失败写 `session-cwd-missing`，成功写 `session-workspace-lookup`。输入框胶囊、工作台、以及启动/路径/设置/想法/知识页里的写动作使用同一份真实会话上下文，不用模块级旧会话或固定空依赖的缓存。
4. **拉状态**：`POST /api/continue-learning/state` → `resolveContext()` → `resolveWorkspaceTarget()`（单一判定入口），返回 `enabled` / `project` / `learningDefault`（实际产物目录 `store.artifactsDir`）。Windows 宿主上收到 WSL 远程工作区的 POSIX cwd 时，先由 `src/core/wsl-path.mjs` 映射为 `\\wsl.localhost\<distro>\...` UNC 路径（宿主 workspace 标记、`dsh-plugin-wsl-env` 迁移记录、WSL 发行版列表依次解析，发行版列表 60 秒缓存；元数据命中直接采用，仅 `wsl.exe` 回退候选校验 UNC 存在；路径经 `path.posix.normalize` 归一，不宣称显式拒绝 `..`/NUL），再由 `src/core/host-workspace.mjs` 统一完成映射/未映射守卫/状态目录解析/图片与开关路由/工具服务入口校验；映射失败时不落盘伪目录、不写假登记键。非 Windows 宿主与已有 UNC/盘符路径原样保留。状态接口按工作区目录与状态文件指纹缓存（5 秒短 TTL）（`cards/reviews/config/pages/plan/sessions/global.json/background.*` 等的 mtimeNs + size；任一文件变化立即失效），`scope.jsonl` 也按文件签名缓存解析结果；缓存命中时直接返回、不再执行队列/今日/页面等重派生。
5. **渲染**：`data-on=enabled`；座位样式独立注入 `<head>`，面板关闭时不回退成宿主默认胶囊。
6. **点击**：`POST /api/continue-learning/toggle` → `toggleHandler` 写全局 `global.json` 的 `workspaces[dir].enabled`，并落 `toggle-args` 日志；**工作区还没解析出来时（刚重启、会话未绑定）不报错**，先写 `global.json` 的 `sessionToggles[sessionId]` 并回 `{pending:true}`，等下一次状态请求解析出目录后落地到 `workspaces[dir].enabled` 再清掉会话开关（日志 `toggle-materialized`）。客户端开关处理内用独立命名的 `activeSessionId` 保存解析结果，不遮蔽槽位入参 `sessionId`；请求优先带 `session.cwd`，旧宿主或快照未到时才用 effect 回填的 ref 兜底。开关状态没有会话级默认值：它读取当前工作区的 `enabled`，由用户在任一会话里显式切换。
7. **回刷**：toggle 成功后立即重拉 state；另有 15s 轮询兜底。
8. **视图联动**：`conversation.view` 注册给 `body` 打 `data-cl-view`，CSS 在页签态铺满并收起起草位；关闭后回默认布局。
9. **生效/失效**：`runtimeGate` 按「是否有任一工作区开启」决定注册还是释放 41 个 `cl_*` 工具与协议段 `continue-learning:protocol`；释放时宿主提示「工具已更新」「协议不再适用」。

### 3.3 技术栈与关键决策

| 决策 | 选择 | 理由 | 备选与否决 |
|---|---|---|---|
| 语言 | JavaScript（ESM `.mjs` + JSDoc 类型） | 与 Agent 插件栈一致；零构建；`.d.ts` 由类型检查生成 | TS 编译链（否决：M0 阶段不引入构建） |
| 调度库 | [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs)（`package.json` 声明 `^4.7.1`，当前 lock/安装解析 4.7.1；默认 FSRS-5.0，算法语义与本文 §6 对齐） | 成熟、可测试、纯函数 | 自写 FSRS（否决：一致性风险） |
| 运行时 | Node ≥ 22（宿主内置 Electron 24 可用） | `crypto.randomUUID`、`structuredClone` | 无 |
| 存储 | JSONL 追加 + 全量重放 | 事件溯源、易备份、diff 友好、免服务端 | SQLite（否决：M0 过重） |
| 发布 | npm 包 + Agent bundle（本地目录安装） | 安装简单；跨平台 | 独立 daemon（否决：需要常驻进程） |
| 测试 | `node --test` + 临时目录隔离 | 零依赖 | vitest（M2 可评估） |

### 3.4 模块划分

```
src/
├── contracts.js        # 类型、枚举、schema、错误码
├── core/
│   ├── fsrs.js         # FSRS-5.0（ts-fsrs@4.7.1 默认，19 权重）、0–5→1–4
│   ├── state.js        # JSONL 读写、重放、原子追加、fsync
│   ├── scheduler.js    # due 计算、配额、dayStartHour
│   ├── session.js      # 会话状态机、pick、记录
│   ├── metrics.js      # 只读回忆统计（历史首次回忆记录、状态粗判等派生视图）
│   ├── heartbeat.js    # 聚合摘要
│   ├── prompt.js       # systemPrompt 文案组装
│   └── pages.js        # 页面模型：草稿/发布/合并/搜索
└── hosts/dsh/
    ├── index.js        # manifest、apply、注册
    ├── tools.js        # 13 个工具的定义与校验
    └── config.js       # Config schema 与解析
```

依赖方向：`contracts ← core ← hosts`；`core` 不得 import `hosts`，也不 import 任何宿主模块。

### 3.5 数据流

```
agent 调用工具 ──► 参数校验（contracts）──► 状态读取/计算（core）
     ▲                                   │
     └──────── 返回 ToolResult ◄── JSONL 追加（state）─┘
```

prompt 只在会话开始时注入一次（`ctx.effect` 注册），不随每轮变化。

---

## 4. 领域模型

### 4.1 概念

| 概念 | 定义 | 不变式 |
|---|---|---|
| Card | 一张"可回访的理解"：问题 + 判据 + 来源 + 调度元数据 | 有稳定 id；`front` 非空；`source.kind` 必填 |
| Candidate | 待用户确认的候选卡（agent 提议，未入库） | 不参与调度；确认后转 Card |
| ReviewLog | 一次回忆/复习的事实记录 | 只追加，不可改；rating 0–5 |
| Session | 一轮学习（start → end）的记录 | 一个会话只有一个 active 状态 |
| Project（兼容字段，仅来源元数据） | 记录里的历史来源标记；现行架构是**一个工作区 = 一个学习项目**，没有同工作区多项目范围 | 新写入的卡/复习/会话/页面/想法/目标/计划统一归当前工作区，内部用保留键 `"\u0001default"` 存储；旧记录里的字面 `default`/`""`/任意项目名原样保留、只作来源展示，不参与筛选、隔离、额度或统计切分，也不自动迁移 |
| Page | 可通读的主题页（Markdown + 关联卡 + 来源），支持草稿/发布/合并 | 正文只由 agent/用户提供；发布必须确认；合并不静默 |
| PageDraft | Page 的待确认修订（同一页同时最多一个） | 不参与搜索与调度；确认后成为当前版本 |

### 4.2 Card 字段

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string (uuid) | 是 | |
| `front` | string | 是 | 一句具体问题/题面，不写"复习一下 X" |
| `back` | string | 否 | 模型核对时给用户参考的要点（不是唯一答案） |
| `criteria` | string[] | 否 | 判据：回忆到什么程度算"想起来了" |
| `answer` | string | 否 | 有确定答案时用于确定性比对（M2） |
| `answerKind` | enum(text/number/choice/cloze) | 否 | 有 `answer` 时必填 |
| `form` | enum(recall/cloze/choice/code) | 否 | 仅出题建议，不约束对照过程 |
| `tags` | string[] | 否 | `project/<name>`、`来源/<kind>`；注意字符串里不能有 `::` |
| `project` | string \| null | 是 | 仅来源元数据：新写入为当前工作区保留键；旧数据可带历史项目名/`""`/`null`，不参与筛选。`tags` 内的 `project/<name>` 仅作旧标签保留 |
| `source` | `{kind, ref, title, hash?, anchor?}` | 是 | kind ∈ note/loose/problem/node/discussion/page/skill/preset/web/self；`anchor` 为页面内小节（kind=page），`hash` 对页面用 revision；来源是网页时 kind=web，ref 记链接、title 记页面标题 |
| `createdAt` | ISO string | 是 | |
| `updatedAt` | ISO string | 是 | 最近一次修改（改卡/导入取较新者用；不改调度） |
| `sessionId` | string | 否 | 建卡时所在会话 |
| `stability` | number | 是 | 天；初始值见 §6 |
| `difficulty` | number (1–10) | 是 | |
| `due` | ISO string | 是 | 由 lastReview + interval 计算 |
| `lastReview` | ISO \| null | 是 | |
| `reps` | int | 是 | 复习次数 |
| `lapses` | int | 是 | 遗忘次数 |
| `state` | enum(new/learning/review/relearning) | 是 | |
| `elapsedDays` / `scheduledDays` | number | 是 | FSRS 入参 |
| `ratingSum` / `ratingCount` | number | 是 | 只用于统计 |

### 4.3 ReviewLog 字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid | |
| `cardId` | string | |
| `sessionId` | string | |
| `reviewedAt` | ISO | 本地时间 + 时区偏移（与 `dayStartHour` 一起用） |
| `rating` | int 0–5 | 见 §6.3 |
| `reviewKind` | enum(learn/relearn/review) | |
| `method` | string | 本次策略（§6.7），只记录、不参与调度 |
| `durationMs` | number | |
| `dayStartHour` | int | 记下当时口径，避免时区/口径变化导致回放不一致 |
| `answerSummary` | string | 截断 200 字；绝不带对话原文 |
| `criteriaHit` | number[] | 本次命中的判据下标（升序、去重）；`criteriaTotal` 记当时的判据条数；用于对照记录审计 |
| `source` | object | 冗余写入，防卡被删后丢来源 |
| `confidence` | int 1–3 | 可选：用户当场把握度（低/中/高），agent 记录回忆程度时顺手记；只做校准参考，不代表记牢度，不出第五键 |
| `errorType` | enum(concept/step/boundary/expression) | 可选：仅 `rating ≤ 2` 时记；常回看线索集合由该字段聚合派生，不建新表（P3） |

常回看视图、复习状态粗判（兼容字段名 `mastery`，启发式不是记牢程度）、置信度校准都是**派生视图**：只读 reviews 聚合，不新增存储文件与事件类型（P3）；由 `cl_coach_status` / `cl_errors` 返回，常回看重练走 `cl_add_cards` 建重练卡（仍须用户确认）。

### 4.4 状态枚举

- Card.state：`new`（未学）→ `learning`（首轮通过但未到复习）→ `review`（复习中）→ `relearning`（遗忘后重学）。
- Session.state：`active` → `completed` | `abandoned`（用户放弃，不惩罚、不补卡）。
- 不变量：
  - `due == lastReview + interval(stability, requestRetention)`（同 dayStartHour 口径）；
  - `ratingCount == 0` ⇔ `state == new`；
  - 同一会话 `next_card` 不重复返回同一张卡（除非用户显式"再来一遍"）；
  - 卡库删除必须留 tombstone 日志（`card_deleted`），不物理删。

### 4.5 会话状态机

```
start ──► 取卡（next_card）──► 出题/呈现──► 用户回忆+作答
   ▲                                        │
   │                                        ▼
   │                              agent 记录回忆程度（0–5）
   │                                        │
   └──────── record_review ◄───────────────┘
        （累计满 limit 或用户结束）
                    │
                    ▼
              finish_session ──► 收尾摘要（串起了什么 + seed）
```

### 4.6 Page 与页面修订（M3 起）

Page = 一篇可通读的主题页；是知识组织单元，不是课程、不是自动生成的内容。

**设计依据（[LLM-wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) 式知识组织）**：

- **知识要成篇，不能只剩卡**：卡片是"点"，页面是"线"；孤立卡会退化成记忆碎片，页面让一组卡有可通读的上下文，卡片只负责可复习的判断。
- **迭代维护，而不是一次成型**：页面先以草稿存在，经审阅才发布；草稿可以被驳回、再改、再合并——知识库是持续写的产物，不是一次性归档。
- **一页一概念（原子性）**：小到能在一次阅读里读完，大到能独立解释一件事；太大拆页，太小合成。
- **链接即结构**：`[[slug]]` 与未链接提及构成关系网，不另建图数据库；结构由内容派生，重放可重建。
- **来源可回溯**：页面与卡片都记来源（路径/小节/修订），写给自己未来读，不为归档而写。
- **插件不生成正文**：正文由 agent 与用户提供，插件只负责存储、审阅、合并、检索与导出。

**健康检查与增量阅读（M5）**：

- `cl_page_health`（只读）：孤儿页（无反向链接且未挂卡）、断链（`[[slug]]` 无对应页）、久未更新页（默认 30 天）、没挂页的卡、待审草稿数；周报的「待整理」取同一口径。
- `cl_reading_add`（写草稿）：把一段摘录（带来源）追加到页面的最新草稿修订；页面不存在时新建草稿；只追加不发布，发布仍走 `cl_page_review`。
- 维护不自动执行：health 只列清单，整理动作由 agent 起草、用户确认。

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string (uuid) | 是 | |
| `slug` | string | 是 | 当前工作区内唯一，kebab-case |
| `kind` | enum(concept/moc/index) | 是 | 默认 concept；moc=主题索引页，index=入口/索引页 |
| `project` | string \| null | 是 | 仅来源元数据：新写入为当前工作区保留键；旧值原样保留，不参与筛选 |
| `title` | string | 是 | |
| `tags` | string[] | 否 | 与卡片 tags 同语法 |
| `body` | string (Markdown) | 是 | 正文；允许 `[[wikilink]]`/`#tag` |
| `cardIds` | string[] | 否 | 关联卡；反向可查 |
| `sources` | object[] | 否 | 页面自身来源，结构同 `Card.source` |
| `status` | enum(draft/published/rejected/deleted) | 是 | 草稿不参与搜索与引用；deleted 只由 tombstone 产生 |
| `revision` | int | 是 | 每次起草/发布递增 |
| `mergedFrom` | string[] | 否 | 合并来源页 id |
| `createdAt` / `updatedAt` | ISO | 是 | |

事件（`pages.jsonl`，只追加）：

- `page_drafted`：新草稿或某页的新草稿（同一页最多一个待审草稿）；
- `page_published`：批准发布，记录被批准的 revision；
- `page_rejected`：驳回草稿，保留以便再改；
- `page_merged`：以合并草稿发布（带 `mergedFrom`）；
- `page_deleted`：tombstone，不物理删。

不变量：

- 正文只能由 agent/用户提供；插件不生成、不自动补写；
- 发布与合并都必须经 `cl_page_review` 确认；
- 同一页 `published` 版本至多一个，草稿至多一个；
- 页面删除保留 tombstone，历史可回放；
- 一页一个概念（原子性），写给自己未来读，不为归档而写；
- `[[slug]]` 在当前工作区的已发布页面内解析；不再按 project 切分链接；
- `links`/`backlinks` 由正文派生，重放时重建，不单独写事件；`index` 建议每个知识库主题/工作区一个（软约束）；
- 关联卡被修改不自动改页面正文，读取时标"关联卡已变化"；
- 合并发布后原页保留（不自动删除），血缘由 `mergedFrom` 表达。

---

## 5. 存储与数据

### 5.1 位置解析（三级）

1. `CONTINUE_LEARNING_STATE_DIR`（或插件配置 `stateDir`）；
2. 工作区内的目录标记 `.continue-learning/`——该目录**本身就是状态目录**：卡片、日志、页面、设置都在里面；知识库产物默认在工作区 `learning/`，不写入隐藏状态目录。

没有工作区标记且没有显式配置时**不在加载/安装时创建目录**：第一次真正调用学习工具（`cl_*`）才在该工作区根初始化 `.continue-learning/`，只建一次、不覆盖；`cl_reminder` 这类被动提醒不初始化。停用插件再启用，目录仍在磁盘，直接续用。

**全局 vs 工作区（一类配置一个地方）**

| 归属 | 内容 | 位置 | 说明 |
|---|---|---|---|
| 全局（插件系统级） | 外观主题/深浅/自定义配色/遮罩/填充方式、界面语言、背景图、调试开关与运行日志（`log.jsonl`、`exports/`）、工作区启停登记（`workspaces`）、座位按钮的按会话补登（`sessionToggles`，解析出目录后清掉） | `~/.continue-learning/`：`global.json` + `background.bin`/`background.json` + `log.jsonl` + `exports/` | 不随工作区隔离；换工作区、换会话都不变；无任何工作区时也须可用；`cl_settings_set` 写 `ui.*` 时落到这里。旧 `display.lastProject`/`lastProjectAt` 仅兼容保留，不再读取参与解析或写入（`readLastProject()` 返回 null、`rememberLastProject()` 返回 false） |
| 工作区（= 一个学习项目） | 卡片、复习、页面、轮次快照（`sessions.jsonl`）、目标（工作区唯一一份）、提醒开关与提醒记录、知识库产物设置 `project.artifactsDir`/`autoTag`、`readOnly`、FSRS 参数、学习计划/诊断/关卡（`plan.json`，工作区级一份）、想法（`ideas.jsonl`）、页面修订（`page-revisions.jsonl`）、闭环进度（`config.loop`） | `<工作区>/.continue-learning/`：`config.json` + `*.jsonl` + `pages/`（知识库产物默认在工作区 `learning/`，见 §12） | 一库一世界；工作区内不再按 project 切分。旧 `config.project.default` 原样留在磁盘但不再读取/写入/参与解析 |

无工作区的会话也能读外观（全局）；但学习数据必须先有工作区：拿不到时 UI 只显示引导，不建目录、不落数据。

新增功能或数据文件时先判定归属：不确定按工作区级处理；全局级要写进上表并说明理由，工作区级要补一条“跨工作区不串”的测试。

规则：
- 判据是**进程所在操作系统**，不是 Agent 宿主装在哪台机器。Windows 上用 `C:\Users\<user>\.continue-learning\`；WSL 用 `/home/<user>/.continue-learning/`（不自动桥接，避免 9P 性能与权限问题）。
- 状态目录按会话工作区解析；同一进程内多个工作区各自一个状态目录（内存中有缓存），互不可见。
- 工作区本地化：仓库里建一个空的 `.continue-learning/` 目录即可让该项目的数据与产物都跟着仓库走（建议把它写进仓库的 `.gitignore`）。
- 目录权限：创建时 `0700`，文件 `0600`（Windows 走默认 ACL，见 §13）。

### 5.2 目录布局

```
<工作区>/.continue-learning/
├── config.json            # 用户配置（见 §7.4）
├── cards.jsonl            # WAL 日志：card_created / card_updated / card_deleted
├── reviews.jsonl          # 复习日志
├── candidates.json        # 候选卡（可整写，量小）
├── pages.jsonl            # 页面修订日志（draft/publish/merge/delete）
├── page-revisions.jsonl   # 页面历史版本（标题/正文/时间，供修订 diff）
├── plan.json              # 学习计划：单元/关卡/activeNode（cl_plan 写）
├── ideas.jsonl            # 想法（假设/灵感，append-only）
├── scope.jsonl            # 【旧版兼容】会话 → 项目绑定；现行版本不再写入，也不用它选择项目
├── sessions.jsonl         # 会话轮次快照（断点恢复用；session_state 事件按 session id 回放取最后一条）
├── workspaces.jsonl       # 兼容：旧项目名/工作区 → 知识库目录 + 源码目录（知识库产物与代码地图仍按当前工作区绑定）
├── projects.json          # 【旧版兼容】项目注册表；现行版本不写入、不用于筛选
├── learning_notes.md      # 【旧版兼容】已退休的随记；首次打开先留存备份再移除，不再新增或计入统计
├── backups/               # 导入前自动备份
└── runtime/               # 旁路数据：tool-trace.jsonl（工具调用 trace，面板只读）
```

知识库产物默认落在工作区 `learning/`（与 `.continue-learning/` 同级），由统一变量 `store.artifactsDir` 提供；解析优先级：用户显式设置 `project.artifactsDir`（或 `cl_learning_home`）→ `<工作区>/learning/` → 工作区根（根目录已有知识库结构时）；不再写入 `<状态目录>/learning/`。**源数据与导出分离**：页面正文引用的源配图统一存状态目录 `<状态目录>/assets/`（工作区为 `.continue-learning/assets/`），知识库目录只放导出产物（导出时把图片副本写入 `<知识库目录>/assets/`）。修改知识库目录设置或 `cl_learning_home` 绑定后，自动把已发布页导出到新目录，并清理旧目录的插件导出产物（manifest 未改页面、可识别根文件/卡片/源哈希匹配的图片副本、空目录）；用户手改或未识别文件保留并在返回值 `migration.cleanup.conflicts/kept` 中汇报；`.trash-export/` 备份保留。

- `cards.jsonl` 是**真相**：重放得到当前卡集；内存缓存只做加速，启动时回放。
- `pages.jsonl` 同理；页面索引（按 title/tags/body/cardId）在启动时由重放构建，随写增量更新。
- 派生索引 `links`/`backlinks` 从已发布正文的 `[[slug]]` 解析，只读不落盘；"未链接提及"读取时按标题匹配，不建索引。
- 重放漂移（replay drift）> 0 时写警告日志并以日志为准，不自愈写回。

### 5.3 JSONL 规则

- 追加：`O_APPEND` + 单行 + `\n`；写后 `fsync`（可配置 `fsync:false` 用于测试）。
- 单写者：插件进程内串行；跨进程不做锁（宿主单实例假设）。
- 幂等：带 `id` 的事件重复追加时按 `id` 去重。
- 不可变：日志行不修改；更正走新事件（`card_updated` 记录完整新状态）。
- 审计：删除写 tombstone；不提供"清空"接口。
- `sessions.jsonl` 同样是追加式事件流：每行 `{v, type:"session_state", at, data:{session}}`，`data.session` 是完整会话快照（served 卡引用、已见/已回忆集合、重出次数等）；启动回放时按 `session.id` 后写覆盖先写；`readOnly` 下不写；快照写失败不阻断学习（内存态继续，记 `W_SYNC` 警告）。

### 5.4 写入流程

```
校验参数（契约层）
  → 计算派生字段（FSRS/interval/due）
  → 追加 cards.jsonl / reviews.jsonl
  → 返回 ToolResult（含写入行号，方便排查）
```

事务边界：单条工具调用内，最多写两类文件（卡日志 + 复习日志）；任一失败则回滚内存状态并返回错误，不半写。

页面路径同规则：草稿/发布/合并各写一条 `pages.jsonl` 事件；发布与合并携带被批准的 revision，冲突返回 `E_CONFLICT`。

### 5.5 迁移与版本

- `config.json` 顶层 `schemaVersion: 1`（与 `src/core/config.mjs` 一致；`sessions.jsonl` 为运行态文件；旧 `scope.jsonl` 仅保留作历史兼容，现行版本不再写入，旧版本忽略即可，无需重写迁移）；卡与日志行内有 `v` 字段。
- 页面与卡片共用 `schemaVersion`；页面字段或事件语义变化同样升版本并写迁移。
- `plan.json` 自 2026-12-15 起 `schemaVersion: 2`：节点新增可选 `order`（拖动排序持久化），无 `order` 的旧文件按节点 id 自然排序读取；写入旧版本文件前先备份 `plan.json.v<旧版本>.bak`，备份失败则 fail-closed 不写入。
- `cl_plan` / `updatePlan` 对已存在节点的 upsert 为部分更新：只覆盖传入字段，未传的 `title / kind / status / summary / dependsOn / tags / cards` 保留原值；未传 `order` 保留原顺序；新节点仍要求 `title` 并按默认值补全。
- 路径屏的父子关系只由节点 id 的最长合法前缀决定（`client.js` `planTreeOf` 与核心 `planLeafNodes` 同口径），支持任意深度：`n1.1a` 归到 `n1.1`（字母后缀）、`n1.1.1` 归到 `n1.1`（逐段前缀）、`n1.1a1` 按最长有效前缀归父；找不到前缀父亲即为根阶段，`dependsOn` 只是学习前置条件，不回退为父子关系；渲染递归任意层并支持每个分支折叠，拖动排序只在同一父分支内生效；`planViewOf` 将 archived 节点排除在阶段/全局进度之外，并且只统计可执行叶子节点（阶段/含子节点的单元等容器不进入完成度分母，口径由 `planLeafNodes` 统一），切换阶段同步选中该阶段首节点。
- 迁移脚本放 `migrations/`，按版本顺序执行，先备份到 `backups/`。
- 不向前兼容的破坏性变更必须写迁移脚本，否则拒绝启动（fail-closed）。

### 5.6 数据量估算

| 项 | 单卡 | 1000 张 |
|---|---|---|
| Card 事件行 | ~500 B | ~500 KB |
| ReviewLog 行 | ~200 B | 每卡 12 次 × 1000 = ~2.4 MB |
| 总 | — | < 10 MB/年（普通强度） |

---

## 6. 调度与回忆程度（内部 rating）

### 6.1 为什么是 FSRS

- 只依赖三个模块：初始参数、间隔预测、下次 due；核心可替换。
- 权重与曲线由当前 lock/安装解析为 `ts-fsrs@4.7.1` 的依赖提供：默认 **FSRS-5.0，19 项权重**（以依赖实测输出为准）。FSRS 是公开的开源算法，本项目没有将其宣称为官方通用标准。
- 本项目只拟合 `stabilityScale`（至少 20 条带历史稳定度的复习），不是完整 19 项权重训练。
- 与 SM-2 相比，同等保持率下复习量更少（自证数据见测试与 M2 优化器）。

### 6.2 遗忘曲线的核心形式（实际计算以 ts-fsrs 为准）

> 当前 lock/安装解析到 `ts-fsrs@4.7.1`（`package.json` 声明范围 `^4.7.1`），默认 **FSRS-5.0、19 项权重**。完整更新公式由该依赖实现；这里只列与预测相关的保持率关系，不在仓库内复制整套公式，避免漂移。

```
R(t,S) = (1 + FACTOR · t / S) ^ DECAY
```

- `R(t,S)` 是模型估计的召回概率，`t` 为经过天数，`S` 为稳定度；它不是对某个人的实测。`ts-fsrs@4.7.1` 的常量为 `DECAY = -0.5`、`FACTOR = 19/81 ≈ 0.2345679`（等价于 `0.9^(1/DECAY) - 1`）。依赖实际输出：`R(1,1)=0.9`、`R(7,10)=0.92680136`。
- 设置保持率 `R` 后，调度器以 `intervalModifier = (R^(1/DECAY) - 1) / FACTOR` 缩放稳定度，再取整并限制在允许的间隔范围内。默认 `R=0.9`；在 `t=S` 的模型点上保持率约为 0.9。
- 难度、稳定度在回忆/遗忘/短时复习中的内部更新公式由当前 `ts-fsrs@4.7.1` 实现。本项目适配层把 0–5 映射为依赖的回忆程度参数、传入卡片与时间，并在依赖返回后对卡片 `stability` 应用拟合缩放后处理：当 `stabilityScale` 为有限正数且不等于 1 时，取 `max(0.1, stability × stabilityScale)`；不改写依赖的内部更新公式，返回的 `log` 仍为依赖原值，`stabilityScale=1` 时不缩放。
- 有卡 `id`/`sessionId` 时用 `ts-fsrs` 计算并通过 6.6 的黄金测试。

### 6.3 四键回忆程度（内部 rating 0–5）

| 内部 | 教师友好名 | 用户可见文案 | 语义 |
|---|---|---|---|
| 0 | 完全忘记 | 没想起来 | 想不出任何要点 |
| 1 | 能模糊回忆 | 没想起来 | 有印象但回忆不起来 |
| 2 | 回忆困难 | 想起了一部分 | 想起来一部分，费劲 |
| 3 | 回忆良好 | 想起来了 | 基本想起来，可能漏一点 |
| 4 | 回忆轻松 | 想起来了 | 完整、顺畅 |
| 5 | 很顺畅 | 太熟了 | 几乎不费力、能展开讲 |

映射到 FSRS：0–1 → 1（Again），2 → 2（Hard），3–4 → 3（Good），5 → 4（Easy）。

**四键决议**：界面固定四个键，分别对应内部 1/2/3/4；0（完全忘记）与 5（能展开教别人）只由 agent 判定后使用，并在当次回复里说清"这次按 0/5 记"，界面不出现第五、第六档。`ReviewLog.rating` 仍记 0–5。

**回忆程度记录软约束**：答案有明确缺口（哪怕只说缺一层）最高记 3；只有覆盖完整、几乎没卡壳才记 4——避免"4 分"被滥用把 FSRS 间隔拉得过长。内部仍写入 `rating`，界面与反馈只把它呈现为这次回忆的程度。

**短复习**：同一张卡 30 分钟内再次出现时，`cl_next_card` 返回 `shortReview: true` 与 `lastReviewAt`；协议要求 agent 说明「这是刚才那张的短复习，换个角度复述一下」，只核对要点、不按新卡重新讲，反馈时按实际回忆情况给 3 或 4。学习步（learn）产生同日短复习是 FSRS 的预期行为，不视为重复出题。

内部反馈口径（写进宿主 prompt；其中的技术词属于运行约定，不是界面文案）：
- 先让用户自己回忆，再看判据；
- `answer` 存在 → 确定性比对（M2），`answerKind` 决定是否允许等价答案；
- 无 `answer` → 按 `criteria` 语义对照，记录 0–5 与一句对照说明（说明进 `answerSummary`，不进卡）；
- 用户跳过不记录回忆程度（不扣任何东西，也不记录为 evaluate）；
- 连续两次 ≤1 → 自动进 `relearning`，不劝退。

### 6.4 调参

- 默认参数即 FSRS 默认；`requestRetention` 默认 0.9（可 0.8–0.95）。
- `cl_optimize` 只拟合 `stabilityScale`，不是训练 19 项权重；至少需要 20 条同时带有限正数 `stabilityBefore` 与非负 `elapsedDaysBefore` 的历史复习记录。拟合结果写 `config.json.fsrsParams`，带 `fittedAt`、`sampleSize`。
- 参数升级保留旧参数快照，回放用快照，保证可复现。

### 6.5 显示与透明度

- 界面展示：下次时间用相对词（明天上午 / 三天内），当前不展示算法版本或 stability 数值；若未来加入版本展示，统一使用"调度算法：FSRS-5.0 · 参数版本 X"，并同步导出包与文档，不静默升级。

### 6.6 不变量与黄金测试

- `due` 与 `interval(stability, requestRetention)` 一致（±1 分钟）；
- 修复/迁移前后重放结果一致；
- 黄金对照：相同参数且不应用 `stabilityScale` 后处理时，给定 `(card, rating, reviewedAt)` 的纯调度输出与当前 lock/安装解析的 `ts-fsrs@4.7.1` 一致（含 19 项默认权重）；经适配层缩放的值另按 §6.4 验证。

### 6.7 学习策略层（方法库，M1 起）

方法不是新工具，是 agent 在出题、对照反馈、收尾时可选的策略；`method` 记在会话与复习日志里，用于以后比较效果。

| 策略 | 什么时候用 | 一句话动作 |
|---|---|---|
| 交错 | 队列默认 | 按 due 混排，相邻卡尽量不同 tags；不按主题/创建顺序刷 |
| 自我解释 | 回忆程度 2–3 | 追问"为什么成立 / 在什么条件下不成立"，不重讲一遍 |
| 生成：先猜后揭 | 任意卡 | 揭晓判据前，先让用户给直觉或预测 |
| 合意困难 + 难度自适应 | 连续高分/想再确认 | 连 3 张 0–1 → 降提示层级、减量；连 3 张 5 → 换深聊、加边界/反例 |
| 常回看的主题专项 | 用户想回看常忘的主题时 | 只从常回看的主题取 3 张，不全面复习 |
| 正-反-合 | 权衡类主题 | 先立场 → 找反例 → 合成更稳判断（详见 §8.7） |
| 复述（串讲）| 用户说"过一遍" / 一轮结束 | agent 把 3–5 张关联卡串成一条线讲一遍，用户复述，再逐张对照来源、判据与参考要点指出差距（详见 §8.2 第 19 条） |
| 对比辨析 | 易混概念 | 两个例子并排，让用户说出区别；说不清就出一道只考区别的卡 |
| 例题先行 | 抽象/难概念 | 先给一个完整小例，再让用户归纳规则，最后用卡考归纳 |
| 苏格拉底追问 | 回忆程度 3–4 但表述模糊 | 只追问一条边界，不连环追问到烦 |
| 概念图整理 | 一个主题攒到 5+ 张 | 把 cards/pages 摊成"谁依赖谁"，用户补缺的边；M3 起可落成一页 moc |

- 插件不替 agent 选方法；`method` 只做记录与统计，不参与调度。
- 教学法只是菜单：agent 按场景挑 1 个，不按顺序轮播；用户明显疲惫时先收尾，不留作业。
- 禁止为了"方法多样"而加卡：方法改变的是问法，不是数量。

---

## 7. 工具 API

### 7.1 清单

| 工具 | 阶段 | 用途 | 关键参数 |
|---|---|---|---|
| `cl_start_session` | M0 | 开始一轮学习 | `mode?` `limit?` `project?` `method?` |
| `cl_next_card` | M0 | 取下一张卡出题（可跳过/重出） | `sessionId` `skip?` `retry?` |
| `cl_record_review` | M0 | 记录一次回忆/复习 | `sessionId` `cardId` `rating(0–5)` `reviewKind` `durationMs?` `answerSummary?` `criteriaHit?` |
| `cl_finish_session` | M0 | 结束并给收尾摘要 | `sessionId` `abandoned?` |
| `cl_review_queue` | M0 | 今日到期/候选摘要 | `project?` |
| `cl_coach_status` | M0 | 常回看/趋势/统计口径 | `windowDays?` |
| `cl_add_cards` | v1 | 建卡/改卡/删卡（删需确认） | `cards[]` `mode?(create/update/delete)` `project?` `sessionId?` `confirm?` |
| `cl_page_get` | M3 | 读取页面（正文 + 派生 links/backlinks + 关联卡是否变化 + 是否有草稿） | `id?` 或 `slug`+`project` |
| `cl_page_list` | M3 | 列/搜页面（默认只看已发布，可看草稿） | `query?` `project?` `status?` `kind?` `limit?` `offset?` |
| `cl_page_upsert` | M3 | 起草或修订页面（只存草稿；中文标题需显式 slug） | `id?` `title` `slug?` `kind?` `body` `project?` `tags?` `cardIds?` `sources?` |
| `cl_page_review` | M3 | 审阅：发布/驳回/墓碑删除（三者都需确认） | `id` `action(publish/reject/delete)` `confirm` |
| `cl_page_merge` | M3 | 合并：把 from 正文并入 into 并发布，原页保留 | `fromId` `intoId` `confirm` |
| `cl_goal` | M6 | 目标三问（学什么/怎么算学完/每周分钟/截止/何时学），写工作区唯一一份 `config.goals`（`scope` 仅兼容旧数据，不参与归属/统计）；无目标且省略参数时返回 `ask.fields/instruction` 供 onboarding，已有目标时省略参数为只读查看：返回并渲染完整当前目标（不附提问引导、不改目标配置、不更新活动记录；空字段显示「未设置」，字段内换行与 Markdown 转义；查看今日用 `cl_today`；宿主统一的工具调用轨迹仍由宿主记录）；`target` 省略=保留原截止日期，显式 `null` 或空串=清除，非法日期报 `E_VALIDATE` 且不改旧值；无 `target` 时各视图统一显示「未设截止时间」；`goal` 回执含「近 7 天已回忆 X 张（Y 次）」 | `title?` `outcome?` `whenBy?` `weeklyMinutes?` `graceDays?` `when?` `target?` `scope?` `kind?` `confirm?` |
| `cl_today` | M6 | 今日计划：该复习/新卡额度剩余/今日可学（三者取小，见 §8.9）/建议张数/约几分钟/理由/连续天数/未来 7 天；有目标时 `goal` 含 `doneThisWeek`/`doneWeekReviews`（与 `cl_goal` 的 `goalStatus`、`cl_weekly` 同源：含今天的 7 个逻辑日、截至 now、两端含、排除未来；张为去重卡数、次为复习事件次数），回执写「近 7 天已回忆 X 张（Y 次）」并注明是活动记录不是目标完成度，同时给学习/复习分项 | `project?` |
| `cl_diagnose` | M6 | 起点诊断：从零/有点基础/直接验证 → 阶段与建议路径，写工作区 `plan.json` 的 `diagnosis`（有当前目标时附 `goalTitle` / `goalOutcome` 绑定） | `phase` `focus?` `target?` `project?` |
| `cl_plan` | M6 | 单元/关卡路径写工作区唯一一份 `plan.json`，`activeNode` 串起每日学习；进度只统计叶子学习项（单元/小节），阶段/章节容器不计入分母；`view:brief` 过滤 `archived` 节点、节点仅保留 `id/title/kind/status`，省略 `summary/dependsOn/tags` 等长字段，仍给 `goal/diagnosis/progress/activeNode/nodes/archivedCount`，默认 `full` 兼容旧调用；正常读/写回执带 `view`（`full`/`brief`） | `nodes?` `activeNode?` `goal?` `project?` `view?(full/brief)` |
| `cl_stage_review` | M6 | 阶段回顾（严格只读，不写 `lastStageAt` 或闭环状态）：含今天的 14 个逻辑日节奏、两个最卡的点（同工作区、窗口内 `tries>=2`，各给 `tries` 总尝试与精确 `passes` 回忆程度≥3 次数）、下一步；`get` 语义 | `project?` |
| `cl_capture` | M6 | 沉淀：页面草稿（带修订）或想法，来源可选；页面修订保留 diff | `kind?(page/idea)` `title` `body` `tags?` `source?` `id?` `slug?` `project?` |
| `cl_ideas` | M6 | 列想法 / 改状态 / 改正文 / 删除（追加删除记录，需 confirm:true）；列表回执的 `total` 是按 project+filter 过滤后的全量条数（不受 `limit` 截断），`counts` 是该 project 四态全量计数（不受 filter 影响），`ideas` 仍是原默认 20 条的截断子集 | `action?(list/status/update/delete)` `id?` `status?` `title?` `body?` `delete?` `confirm?` `limit?` `project?` |
| `cl_loop_check` | M6 | 闭环自检：回读工作区，前七项只按真实学习记录判完成，阶段回顾与维护知识库是两个可随时进行的只读检查（`readOnly:true`、`done:null`，不计完成、不阻塞下一步） | `project?` |
| `cl_weekly` | M4 | 周摘要：含今天的 7 个逻辑日；学习/复习/没想起来按回忆记录次数（`learnedReviews`/`reviews`/`weakReviews`），括号与按天柱为各组去重卡数（`learnedCards`/`cards`，同卡可两组各计一次、不能相加），新增是收卡张数，`totals.sessions` 为窗口内已收尾轮次（含主动结束，不等于已全部学会）；另含常回看的主题标签/建议/维护提示（口径见 §8.9） | `project?` |
| `cl_errors` | M4 | 常回看视图（只读）：窗口内回忆程度≤2 的想再确认的回忆记录按回忆线索/标签分组；`byTypeShare` 回忆线索事件占比（缺回忆线索按未知不推断），`byTagShare` 标签命中率（分母为想再确认的回忆记录条数，同一张卡多标签各命中一次，合计可超过 100%，不是构成比），`trend` 为近 7 天/前 7 天想再确认的回忆记录条数；另给 `nextStep` 与反复回想不起来建议 | `windowDays?` `limit?` `project?` |
| `cl_reminder` | M4 | 每日提醒：每工作区每个逻辑日（按 `dayStartHour`）至多一条、只检查当前工作区（含旧标签记录）、可静音、空库不打扰；使用与今日计划同一份剩余额度/今日可学；投递写 `reminders.jsonl`（记录归当前工作区） | `project?` |
| `cl_merge_candidates` | M4 | 当前工作区内标题相似的合并候选（只读） | `project?` `limit?` |
| `cl_page_export` | M4 | 页面增量导出为 [OKF](https://okf.md/spec/) 知识包（manifest 记录哈希；未变跳过、手改冲突默认不覆盖并备份、merge 回收旧投影；省略 dir 默认 merge 到知识库目录，显式 dir 非空需 merge:true）；传 `slug` 时只导出该页，是知识库导出的子集，与整包共用 manifest/冲突处理/根 index/log/graph/.cards 且不回收其他投影 | `dir?` `project?` `slug?` `view?` `merge?` `force?` `prune?` `by?` |
| `cl_learning_home` | M3 | 绑定知识库目录 + 源码仓，搭分层脚手架（只建缺失） | `project?` `dir` `source?` `scaffold?` |
| `cl_code_map` | M3 | 代码地图：目录树/语言/入口/顶层符号（只读；可按语言过滤、符号带行号） | `path?` `project?` `depth?` `symbols?` `lang?` |
| `cl_graph` | M5 | 页面链接派生 [Mermaid](https://mermaid.js.org/) 图谱（只读；page/project/tag 分组；dir 写 graph.md 并透传 by） | `project?` `by?` `dir?` `title?` |
| `cl_page_health` | M5 | 知识健康（只读）：孤儿页/断链/久未更新/孤儿卡/草稿 + 磁盘投影（缺失/过期/残留/根脚手架） | `project?` `staleDays?` `limit?` |
| `cl_reading_add` | M5 | 增量阅读：摘录追加到页面草稿（新建或修订） | `excerpt` `id?`/`slug?` `source?` `project?` |
| `cl_import_obsidian` | M5 | 解析 [Obsidian](https://obsidian.md/) `问题::答案`/`#flashcard` 为候选卡（只读） | `dir` `limit?` |
| `cl_reschedule` | M2 | 改期 | `cardIds[]` `due?` `skipLearning?` |
| `cl_settings_set` | M1 | 写配置的唯一入口：`goals`/`readOnly`/`dayStartHour`/模式默认 | `key` `value` `confirm?`（敏感项需确认） |
| `cl_list_cards` | M2 | 列卡（分页、状态过滤；`project` 仅兼容参数，不再筛选）；默认 `view:full` 保持旧回执，`view:brief` 省略 `back` 全文，只回题面与元数据；回执带 `view`（`full`/`brief`） | `project?` `state?` `limit?` `offset?` `view?(full/brief)` |
| `cl_search_cards` | M2 | 搜卡（front/back/tags/criteria）；`total` 恒为截断前的全量匹配数，`items` 仍按原排序与 `limit`（1–50，默认 20）截断；零命中保留 `query/total/items` 并附 `hint`（关键词为空，或可换关键词、检查项目范围、改用 `cl_list_cards` 后重试），有命中不附 `hint` | `query` `project?` `limit?` |
| `cl_export` | M2 | 导出状态到空目录 | `dir` |
| `cl_import` | M2 | 导入（默认预览，确认后先备份） | `dir` `dryRun?` `confirm?` |
| `cl_optimize` | M2 | 拟合 stability 缩放系数并写回配置 | — |
| `cl_check_sources` | M2 | 来源失效检测（只查显式 ref）；`checked` 与 `counts` 只统计实际检查的前 `limit` 张（最多 200），`total` 是当前工作区范围内可检查来源的全量数，`truncated = total > checked` | `root?` `project?` `limit?` |

v1 实现前 8 个；M2 加设置/改期/列表/检索/导出/导入/拟合/来源检测；M3 加 5 个页面工具；M4/M5 加周摘要/常回看视图/合并候选/页面导出/图谱/健康/阅读/代码地图/知识库目录/Obsidian 导入；M6 加闭环与沉淀 8 个（`cl_goal`/`cl_today`/`cl_diagnose`/`cl_plan`/`cl_stage_review`/`cl_capture`/`cl_ideas`/`cl_loop_check`），当时合计 42 个（M7 检索与快照 2 个）；学习随记子系统退休后当前为 41 个。

项目与工作区（最终架构，2026-12-24 用户确认）：**一个工作区 = 一个学习项目**。工具/面板解析 `project` 一律得到当前工作区的内部保留键（`contracts.mjs#WORKSPACE_PROJECT_KEY = "\u0001default"`）；`projectMatches(recordProject, filter)` 对省略、`null`、空串、`"default"` 或任意历史项目名统一返回「属于当前工作区全部来源」，所以旧记录不会因标签不同被隐藏、重复或单独计数。`allProjects` 不再是有效选项：只读工具接收也不改变范围（本来就是全工作区），写工具/会话工具传 `allProjects` 报参数错误；不再有项目覆盖层（每请求按 project 覆盖列表/设置的概念已删除）。`cl_start_session` / 轮次开始与收尾：`startedProject`、记录落盘的 `project` 都是当前工作区保留键；轮次查找、`unfinishedSessions`、`sessionStatus`、`listSessions`、`finish.nextDueAt`、`weakPoints` 一律只看本工作区，不因旧 project 标签失配；`session.nextDueAt` 只取本工作区非 `new` 卡的最早有效未来 `due`（`Number.isFinite` 过滤，坏日期忽略；无有效值/null）。每日新卡额度、每日总上限、提醒门、周/阶段/目标/教练统计/健康检查全部按整个工作区计算，不能靠传旧 project 绕过额度。旧数据里字面 `project:"default"`/`""`/项目名原样保留，仅作历史来源元数据展示（如 `sourceProjectLabel`），打开旧库不迁移/不归一/不合并/不改写、不因读取而备份或改 schema；真实工作区目录名恰为 `default` 也存内部保留键，展示仍用工作区显示名。旧 `scope.jsonl`/`projects.json`/`config.project.default`/`display.lastProject` 不再写入，也不参与解析；`config.project.artifactsDir`、`autoTag` 仍是知识库产物工作区设置。改卡与删卡不新增工具，复用 `cl_add_cards` 的 `mode`；页面删除复用 `cl_page_review` 的 `delete`（写 tombstone）。工具只经插件持久化，不直接读写文件。面板展示与写回的工作区目录以宿主 `/state` 返回的 `workspace.dir` 为准（宿主已按 `sessionId` 解析并校验）；会话对象的 `cwd` 仅作旧宿主回退，不能假设 Desktop 总是提供它。

### 7.2 参数与返回（摘要）

`cl_next_card` 返回：
```json
{
  "cardId": "uuid",
  "front": "…",
  "back": "…",
  "criteria": ["…"],
  "form": "recall",
  "source": { "kind": "note", "ref": "…", "title": "…" },
  "due": "2026-12-10T09:00:00+08:00",
  "reps": 2,
  "lapses": 0
}
```
不返回 `stability`/`difficulty`（避免用户对数字做比较）。

`cl_next_card` 的两种会话内动作都不改变卡状态：
- `skip: true`：跳过当前卡——不写 ReviewLog、不计入 limit、本会话不再出、下次照常到期；
- `retry: true`：立即重出同一张（不写日志），连续最多 2 次，之后按跳过处理。

`cl_add_cards` 返回 `{ created[], updated[], deleted[], skipped[] }`：`mode` 默认 `create`；`update` 只改 front/back/criteria/tags/source，不动调度字段；`delete` 写 `card_deleted` tombstone，幂等，必须带 `confirm: true`。`cl_page_review` 的 `action` 为 `publish/reject/delete`（delete 写墓碑，不硬删）。

`cl_record_review` 返回：`{ nextDue, intervalDays, state, reps }`（内部字段，agent 不展示）。

`cl_finish_session` 返回：`{ cardsCovered: [...front 摘要], weakPoints: [...], seed: "...", nextDueAt }`。

`cl_page_get` 返回 `{ page, links[], backlinks[], cardsChanged }`：`page` 含 `id/slug/kind/title/project/tags/body/cardIds/sources/status/revision/updatedAt` 与 `publishedRevision`/`hasDraft`。`cl_page_upsert` 返回 `{ id, slug, status: "draft", revision, title }`；`cl_page_review` 返回 `{ id, status, revision? }`；`cl_page_merge` 返回 `{ id, status, revision, mergedFrom[] }`（合并即发布，必须用户确认）。

### 7.3 调用次数

| 动作 | 准则 |
|---|---|
| 会话开始 | 1 次 `queue` + 1 次 `start` |
| 每张卡 | 1 次 `next_card` + 1 次 `record_review` |
| 会话结束 | 1 次 `finish_session` |
| 建卡 | 1 次 `add_cards`（批量，最多 10 张/次） |
| 跳过 / 重出 | 1 次 `next_card`（`skip` / `retry`），不记 ReviewLog |
| 改 / 删卡 | 1 次 `add_cards`（`mode`），不新增工具 |

代码仓学习意图（用户说"想学/理解/梳理某个代码仓"）：先给两种放置方式并建议，再等用户选，不自行建目录：

| 方式 | 适合 | 优点 | 代价 |
|---|---|---|---|
| 仓内 `<repo>/.learning/` | 个人临时学习、就近看代码 | 免记路径、随仓管理（可 gitignore） | 目录混在代码仓里，提交/分享前要处理 |
| 独立知识库目录（如 `~/learn/<repo>`） | 长期知识库、多仓统一管理、仓库要提交/分享 | 干净分离、可统一检索与备份 | 需要记路径，源码与笔记跨目录跳转 |

默认推荐：个人学习用仓内 `.learning/`；仓库属于团队/要提交、或同时学多个仓时推荐独立目录。

### 7.4 配置

```json
{
  "schemaVersion": 1,
  "dayStartHour": 4,
  "dailyCap": 20,
  "newPerDay": 5,
  "requestRetention": 0.9,
  "fsrsParams": null,
  "readOnly": false,
  "project": { "autoTag": "project/", "artifactsDir": null },
  "reminder": { "enabled": true, "time": "09:00", "maxPerDay": 1 },
  "pages": { "enabled": true, "syncFiles": true }
}
```

状态目录不是 config.json 的配置项：学习状态固定在工作区 `.continue-learning/`（仅支持环境变量/宿主显式覆盖），不再默认回落 `~/.continue-learning/`。所有键有默认值；配置文件损坏时使用默认值并警告（不 fail-closed 到不可用）。`project.default` 已从默认配置与可写设置中移除：单工作区单项目，不再有默认项目解析；旧盘上的值原样留在磁盘但不参与解析、不主动重写，`cl_settings_set` 的 key 枚举不再含 `project.default`（传它报 `E_VALIDATE`）。`project.autoTag` 仅保留为旧 `project/<name>` 标签前缀工具配置，`project.artifactsDir` 仍是知识库产物目录设置。`pages.enabled=false` 时页面工具返回 `E_STATE`。投影与导出统一使用 `store.artifactsDir`：用户设置 `project.artifactsDir`（面板「工作区设置 → 知识库目录」或 `cl_learning_home`）优先；未设置时取 `<工作区>/learning/`；若工作区根已有知识库结构（`00-index`/`10-knowledge`/`20-projects`/`30-problems`/`90-reviews`/`.continue-learning-export.json`）则取工作区根；默认不写入 `<状态目录>/learning/`。设置保存后即时刷新该值。`pages.syncFiles=false` 时不投影（默认 true）。 设置数字口径（D20）：`dayStartHour` 为 0–23 整数、默认 4；`dailyCap` 为 1–500 整数、默认 20；`newPerDay` 为 0–100 整数、默认 5。前端只用一份 `SETTING_NUMBER_RULES` 提供三项范围、回退默认值与帮助中的范围/占位，与后端 `SETTINGS_SPEC`/`DEFAULT_CONFIG` 一致（防漂移回归约束）；启动屏汇总、复习屏日界帮助及 `dayBucketIndex` 不再另存范围/默认值副本。两处用户可见帮助与真实行为一致：每日总上限按**回忆记录次数**计，首学、旧卡回忆、想再确认后的再次回忆/重学每次各计一次、不按卡片去重，总上限剩余次数同时约束旧卡复习与今日可开始的新卡；每天新卡按**当天首次被回忆的去重卡片数**计（`introducedToday` 看该卡历史最早回忆记录的逻辑日），不是当天新建卡数，额度当天有效不结转。`newPerDay=0` 时标准、轻度、只出新卡均不开始新卡；唯一例外是深聊：只有没有该复习旧卡且每日总上限还有剩余时，才可取 1 张新卡（不受当日新卡额度阻挡），仍有旧卡时只出旧卡、不混新卡。日界、每日上限、每天新卡与提示均随配置变化，不硬编码为 4/20/5。帮助仍用原生 `title`/`aria-label`，其键盘/触屏/读屏可发现性局限记录为已知限制，不是本次回归缺陷。旧的 `pages.exportDir` 与 `project.subdir` 已移除，读取时丢弃且不再识别；旧的 `project.artifacts` 仍按前述规则迁移/移除并提示（`root` 迁移为 `project.artifactsDir=<工作区>`），不再作为目录模式生效。投影见 §12。

---

## 8. 会话循环与提示协议

### 8.1 一轮循环

```
1. agent 调 queue / start（带 project、limit、method）
2. 插件返回卡片（front + criteria + source）
3. agent 出题，等用户回答；用户先回忆
4. agent 对照来源、判据与参考要点，记录回忆程度（0–5）；用户跳过则不记录
5. agent 调 record_review；插件更新调度
6. 重复 2–5 直到 limit 或用户结束
7. finish_session → 收尾：串起了什么 + seed + 下次时间
```

### 8.2 systemPrompt.section（M1 起注入）

```text
学习协议：
1. 会话开始先调用 cl_review_queue；若到期 > 0，问「今天过几张」（3/8/1 张深聊），不要问「是否学习」。
2. 一次只取一张：cl_next_card；不要一次展示多张卡。
3. 出题后先让用户自己回忆，再展示判据；不要直接给答案。
4. 回忆程度用 0–5；先比对 answer（若存在），否则按 criteria 语义对照要点，并给一句理由。
5. 用户说「跳过/不会/先不学」时：不记录回忆程度、不扣任何东西、不追问，直接下一张或结束。
6. 不提「考试、等级、答对比例、通过线、rank」；说「过一遍 / 聊一轮 / 回顾」；口径统一说「该复习」，不用其他旧词替代。
7. 不因断档施压；用户回来时第一句是「回来就好」，不是「你已断签 N 天」。
8. 收尾时说清「今天串起了什么」与下次时间；不展示等级或能力百分比标签；按回执区分「已排短间隔，待再巩固」「已排入后续复习」与「排期暂无法确认」，不要笼统说全过；metStandard（兼容字段 passed）只表示本轮回忆达到标准，不等于已排长间隔；实际排期看 pendingShortReview / scheduledNextReview / unknownNextReview，不重复记录回忆程度；cl_finish_session 成功调用一次即结束，不要重复调用。
9. 引用来源时如实说「上次你在 X 里写的」；有 `source.anchor` 就引用那一小节；没有来源就说「这次聊到的」。
10. 只有用户确认后才写候选（cl_add_cards）；不确定就问。
11. 页面与主动沉淀：学完一个模块 / 一轮验收并累计 ≥3 张相关卡后，收卡之后主动判断是否适合沉淀成系统性知识页，不等用户先提「整理」；固定流程为查重（cl_page_list / cl_recall）→ 起草（cl_capture kind=page 或 cl_page_upsert，草稿自动落盘）→ 告知用户（面板「知识库 → 页面」会自动刷新并按最新草稿/待审状态默认打开草稿，直接请用户去那里看即可，不要教用户刷新整页、来回切页签或手动切到「草稿（新）」）→ 发布/合并仍须用户确认（cl_page_review / cl_page_merge）。一页一个概念/主题；已有相关页则修订或补 [[链接]]；无实质新内容、已有同主题草稿或用户说不用时不硬写，不批量重写旧页。
12. 揭晓判据前先让用户猜或先给直觉；用户没问"为什么"时，不主动展开讲解（不愤不启）。
13. 连续两轮仍卡就跳过，把这个问题放进 seed 下次再来；不硬磕，也不降难度刷量。
14. 用户说「再来一遍」→ `cl_next_card({retry:true})` 重出同一张，不记录回忆程度；连续两次后按跳过处理。
15. 跳过 = `cl_next_card({skip:true})`：不落日志、不计 limit、本会话不再出；「稍后」只用于收件箱候选，出队到会话结束，不写盘。
16. 模式取卡：轻度只出到期卡（≤3）；标准到期 + 新卡（≤8）；深聊 1 张，优先该复习旧卡，只有没有该复习旧卡且每日总上限还有剩余时才取 1 张新卡（即使 `newPerDay=0` 也保留此例外），有旧卡时不混新卡；可展开讲解与起草页面。
17. 单工作区单项目：一个工作区就是当前这一个学习项目（如 demo-project），没有同工作区多项目选择，也不需要传 project；project/allProjects 只是兼容参数（旧标签只作来源元数据，不再筛选或切换，写入一律归当前工作区）。
18. 空库首次建卡成功后立刻邀请复习（「已经记下，现在过一遍？」）；首轮收尾必须给 seed。
19. 串讲：用户说「过一遍」时，先取 3–5 张关联卡串成一条线讲清关系，再让用户复述，最后逐张对照来源与判据；串讲不算额外卡次。
20. 教学法按 §6.7 菜单挑一个用，不轮播、不炫技；用户明显疲惫时先收尾，不留作业。
21. 有学习目标（`config.goals`，整个工作区唯一一份）时，今日页/回执显示倒计时与「近 7 天已回忆」；目标是工作区全量的进度视图，不按旧 scope/project 切分，也不改变到期口径。
22. 来源是 skill/preset 时，用「引用→批判→应用」三步提问，不背原文；判据来自那段来源。
23. 提醒：用户没提学习时可调一次 cl_reminder；每工作区每个逻辑日（按 dayStartHour）至多一条，只看当前工作区，命中才说。
24. 断点恢复：cl_today 会返回 unfinishedSessions（未完成轮次：sessionId / 当前出题卡 / 进度）；用户回来说「继续/接着学」时用原 sessionId 续轮，不必重开；没有未完成轮次才按新的一轮开始。
25. 常回看建议 只是建议：先问用户卡在概念、步骤、边界还是表达；建议拆小问题、补判据或换问法，用户确认后才用 cl_add_cards 改卡；不自动改卡。
26. 发布/合并前摘要：用户明确要发布或合并页面时，先从 cl_page_get 取两页（或修订历史）给一段变更摘要（改了什么 / 影响什么），用户确认后再执行 cl_page_review(publish) / cl_page_merge。
27. 交接卡：用户要交接或换会话时，按模板给一页卡片：项目与工作区、目标/当前单元、sessionId 与当前出题卡、用户已答要点（不抄对话原文）、对照口径、下一步；数据以 cl_today / cl_loop_check / cl_errors 的实际返回为准。
28. 学完一节 / 口头验收后立刻沉淀：对照结束就主动给出「收成 N 张卡」的题面 + 判据（来源标好）并问一句要不要建；不要等用户问「最近有哪些卡」才补。口头出的题只要没走 cl_next_card 就不算进卡库；每过完一条或一轮立刻把这轮新题收成卡（用户确认后 cl_add_cards），不能只聊天不建卡。
29. 列卡前先回看刚验收的要点：用户问「看看有哪些卡 / 今天学什么」前，若对话里刚口头过完但未入库，先提示「刚聊的 X 条还没进卡库，要不要先收进去」，再列现有卡。
31. 禁止只聊不建卡：用户选了一批还没入库的新题/新内容要「过一遍」时（如回复「4+5 全部过」「这 9 条都过」），先把每条的题面、参考答案、判据（来源标好）一次 cl_add_cards 落库，再 cl_start_session 顺序出题；用户已明确确认整份清单（如「都过 / 全过 / 开始」）即视为该批题面的建卡确认，可直接落库并在对话里说一句「已收成 N 张卡」，不得只在聊天里一问一答把新题过完。
32. 学习闭环（先学再回忆，九步）：①定目标 ②测起点 ③排路径 ④先学（导读：背景→是什么/为什么→核心概念→例子→容易混淆的地方→来源）⑤示范（用例子或新旧对照走一遍，展示思路与判据）⑥理解确认（1–2 个轻问题或让用户复述；听懂再出题，没懂先补讲）⑦出题反馈（闭卷回忆→作答→复述意思→逐条判据对照→给一句对照说明）⑧间隔复习（按 FSRS 该复习时回忆；没想起来或遗忘先补讲再确认）⑨反思沉淀（收尾串讲与 seed、知识页或想法、趋势下一步）。新内容走 ④–⑦，旧卡复习直接走 ⑦–⑧；任何时候先学再回忆，不要没讲懂就考。
33. 模式与「新卡」请求：new 只出新卡（state=new，受每日新卡额度限制）；用户要新卡（「再来一张新的」「新学一张」「学一个新的」）时用 cl_start_session({mode:"new", limit:1})，不要用 light/deep 或靠 skip 旧卡去找新卡；新卡额度用完或库内没有新卡时说明原因，不要脱离会话直接口头出题；0 卡或不懂时先走先学流程，或在用户确认后建卡。
34. 方法论（agentic-ai 可落地部分）：任务分解（复杂问题先拆子任务再学）、显式规划（需要路径时用 cl_plan，别只在话里说计划）、基于工具结果的反思（用 cl_today/实际回忆记录/常回看的真实反馈调整下一步，不凭空说「学得不错」）、按需子代理并行（只把独立取证/整理交给 subagent）、不为多智能体而堆多智能体（先想清楚哪个环节需要角色分工）。
35. 页面图文并茂（沉淀硬要求）：知识页要形象生动、有助于理解和记忆，拒绝纯文字堆砌——① 每页至少一张自解释图示（优先手写 SVG，存到状态目录 `assets/`，工作区即 `.continue-learning/assets/<slug>-<图名>.svg`，正文用相对工作区路径 `![](路径.svg)` 引用，也可用 PNG；必要时可加动图（如 GIF，用于流程/状态变化/前后对比，静态能讲清就不硬加，控制体积，面板直接显示）；图内中文标注、简洁清晰、亮暗主题可读、不依赖外链）；② 每个小点尽可能配一张小图示（局部流程/结构/对比简图）；必要时，例如软件类的知识可以加上 [Python](https://www.python.org/) 伪代码（用 Python 代码块写清输入、步骤与判定，不混用其他语言；纯定义/清单可用表格或分步示意）；③ 配一个整体对比表或分步示意，讲清是什么/为什么/怎么用；④ 用一个具体例子或生活化类比落地，再补「常见误区」和「记忆钩子」（口诀/锚点/画面）；⑤ 图为理解服务，宁可一张清晰的图也不要堆装饰，画不出图时用表格+例子替代；⑥ 写入前确认图片文件存在，不留失效图片，不用 mermaid。
36. 短复习：同一张卡 30 分钟内再次出现（返回 shortReview: true）时，说明「这是刚才那张的短复习，换个角度复述一下」，只核对要点、不按新卡重新讲；记录回忆程度时按实际回忆情况给 3 或 4；是否短间隔由 FSRS 实际排期决定，不按回忆程度自行推断；收尾按回执把「已排短间隔，待再巩固」与「已排入后续复习」分开说，不重复记录回忆程度。
```

### 8.3 非应试改造

- 卡片问题写成**具体判断/连接/反例**，不写"请解释 X"；
- 判据是**可回忆的要点**，不是标准答案；
- 方法优先：复述 / 讲给一个刚入门的人听 / 画图 / 找反例 / 联系自己的项目；
- 用户回想不起来时先问"你想到的是哪一步"，再提示第一层，不直接给答案。
- 孤卡不建：卡片至少要能指回一段理解（页面/来源）；`source.kind=self` 只用于确实无处可指的自发思考。

### 8.4 人文关怀

| 机制 | 具体设计 |
|---|---|
| 自我决定 | 开场问"今天想怎么过"：轻度 3 / 标准 8 / 深聊一张 / 随便聊聊 |
| 成长型思维 | 对事不对人："这次卡在边界条件"，不说"你没记牢" |
| 自我关怀 | 断档不显示"已断签"，只说"回来就好，先来一张" |
| 峰终定律 | 结束语落在"今天串起了什么"，不落在答对比例 |
| 蔡格尼克 | seed 是邀请："下次可以带着这个问题回来" |
| 教学效应 | 方法库含"讲给一个初学者听"，agent 扮好奇的初学者 |
| 心流 | 默认 8 张、5–15 分钟、随时可停；太顺换方法、太卡降一步 |
| 进展原则 | 收尾只陈列"今天串起了什么"；小胜利可见，不折算成百分比 |
| 心理对照（WOOP） | 用户说"想坚持"时，只问一句"最容易卡在哪"，写成 if-then 进 `coach_note`（M4 可选） |
| 难度自适应 | 连 3 张 0–1 → 降提示层级、减量；连 3 张 5 → 换深聊/加边界（心流的具体规则） |
| 实施意图 | 可选 if-then（"午饭后过 3 张"）写进 coach_note |

反暗黑模式：不扣押金、不惩罚断签、不推焦虑、提醒每天最多一条、不制造比较。

### 8.5 收尾

固定返回结构：`cardsCovered`（front 摘要，不排序）、`weakPoints`（想再听一遍的主题词，不点名卡）、`seed`（一句邀请）、`nextDueAt`（相对词；缺失或无效的 `due` 不参与选择）、`reviewed`（本轮已记录回忆的张数）。回忆记录与实际排期是两套事实：`metStandard` 是本轮回忆达到标准（回忆程度 ≥3；阈值只用于内部统计与提示词，不写入用户可见回执）的张数，只描述本轮回忆记录，不等于记牢或已排长间隔；`passed` 保留为同值兼容别名。`pendingShortReview` 是本轮已记录回忆后卡片的真实 FSRS `due` 相对收尾时刻 `now` 已到期或剩余不超过 30 分钟（含边界）的张数，即 `due - now <= 30 分钟`；本轮进行较久、短步卡已经到期时仍属于「已排短间隔，待再巩固」，不能报成已排后续复习。`scheduledNextReview` 是其余距 `now` 超过 30 分钟的有效 `due`，术语为「已排入后续复习」。缺失或无效 `due` 单列 `unknownNextReview`，术语为「排期暂无法确认」，不冒充任一已排期档，也不让收尾或 `nextDueAt` 计算抛错。三档之和恒等于 `reviewed`；它们不改变调度、不重复记录回忆程度，后续学习按实际排期到期。收尾文本先报本轮排期，再单独说明回忆达到标准的张数，不写回忆程度阈值，不把两者混写为已完成或记牢，不笼统说全过；零对照要点时说明「这轮没有已对照要点的卡」。读取旧版本持久化的回执时，若 `pendingShortReview` / `scheduledNextReview` / `unknownNextReview` 没有组成与 `reviewed` 相符的非负整数三档，就说明「旧回执未记录实际排期，无法确认后续安排」，不按下标或回忆程度阈值重猜排期；`metStandard` 可兼容回退到 `passed`，都没有则省略表现行。`cl_finish_session` 成功调用一次即结束，不重复调用；agent 负责措辞，插件只给事实。

### 8.6 页面维护循环（M3 起）

对话 → 页面草稿 → 用户审阅 → 发布 → 页面反哺卡片：

1. **发起**：学完一个模块 / 一轮验收并累计 ≥3 张相关卡后，在收卡之后主动判断是否适合沉淀成系统性知识页，不等用户先提「整理」；先查重（cl_page_list / cl_recall），有相关页则修订或补 `[[链接]]`，没有则起草草稿并告知用户；无实质新内容、已有同主题草稿或用户说不用时不硬写，不批量重写旧页。
2. **起草**：agent 写 Markdown 正文（可含 `[[wikilink]]`，含要点、来源、关联卡，按「页面图文并茂」配自解释图示、每个小点的小图示、必要时（例如软件类的知识）的 Python 伪代码、对比表/例子/类比与记忆钩子；图示优先手写 SVG 存到工作区并相对引用，必要时可加动图 GIF，不用 mermaid），调 `cl_capture(kind=page)` 或 `cl_page_upsert` 落为草稿并告知用户「已整理成草稿《…》」；面板「知识库 → 页面」会自动刷新，待审区默认展示最新草稿的短摘要预览，直接请用户在那里查看，无需让用户刷新整页、来回切页签或手动切换草稿；用户点草稿卡即进入完整只读详情（BUG-170）。插件只做校验与存储，不生成内容。发布/合并仍须用户确认。
3. **审阅**：`cl_page_review` 列草稿；用户 approve 才 `published`，reject 归档可重提；同一页最多一个待审草稿。
4. **反哺**：卡片 `source` 可指向页面；页面 `cardIds` 反向索引；从页面起草候选卡用 `cl_add_cards`，不自动建卡。
5. **漂移**：发布后关联卡被改，读取时标"关联卡已变化"，不自动改正文。
6. **合并**：`cl_page_merge` 把来源页正文并入目标页并直接发布（必须用户确认，带 `mergedFrom`）；检测到同主题相似页时先提示，不静默覆盖；原页保留。
7. **导出**：页面统一导出为 [OKF](https://okf.md/spec/) 知识包（按桶分文件 + index.md/log.md + `.cards/` + 导出用 `assets/` 副本；源配图在状态目录 `.continue-learning/assets/`）；省略 dir 写设置里的知识库目录，显式 dir 须为空；插件不扫描、不自动同步外部编辑。**命名规则**：页面 `<桶>/<slug>.md`（slug 小写字母/数字/连字符，图片统一落根 `assets/`）；卡片 `.cards/<id前8位>-<标题短名>.md`（隐藏目录，避免 [Obsidian](https://obsidian.md/) 图谱出现孤立卡片节点）（标题短名取 front 前 24 字、保留中文，空白、反引号与 `\ / : * ? " < > |` 转 `-`（反引号直接去除）、合并连续 `-`、去首尾 `-`，无可用标题退为 `<id前8位>-card.md`；唯一键仍是 frontmatter `x-cl-card`）；根 `index.md` / `log.md` 固定小写。

### 8.7 思维方法论（哲学姿态，M2 可评估）

只影响"怎么问、怎么算学会"，不新增状态、不新增工具。

| 姿态 | 用在 | 具体问法 |
|---|---|---|
| 正-反-合 | 架构/选型/权衡 | 先给立场 → 找一个反例 → 合成更稳的判断 |
| 证伪与边界 | 概念卡与判断卡 | 每张卡尽量带一个"什么会推翻它 / 适用到哪为止" |
| 实用主义 | 定义类卡 | 从"定义对不对"转向"在哪个场景能指导动作" |
| 知行合一 | 收尾 | "这条能落到你最近哪个具体动作/判断？" |
| 温故知新 | 复习 | 优先问"和上次/别的卡有什么新联系"，不是重复原话 |
| 不愤不启 | 提示时机 | 用户没明确回想不起来时不给提示；给了也只给第一层 |
| 控制二分 | 断档/提醒 | 只谈"下一次动作"，不评价过去 |

边界：不做价值观输出、不做人生哲学说教、不用性格测试；哲学只以"提问姿态"出现。

---

### 8.8 提示策略与闭环自检

- `guidance`（工作区级设置，默认 `standard`）三档：`quiet` 只在被问时答；`standard` 每次会话最多一条自然提示、一句话可忽略；`proactive` 在缺目标/诊断/计划时可提一次，最多两条，用户叫停即停。
- 不主动弹窗、不追问断签、不重复提示；开启插件不等于想天天学。
- `cl_loop_check` 按 [SOP](SOP.md) 列出九个活动阶段，但只有前七项（设定目标、诊断起点、排一条路径、开始学习、记录回忆感受、收尾总结、沉淀迭代）按当前工作区真实数据判完成；「阶段回顾」「维护知识库」是两个只读检查，始终 `readOnly:true`、`done:null`，不计完成、不阻塞 `next` 或 `complete`。前七项都由真实记录满足时 `complete:true`、`next:null`；回执与宿主渲染不再声称「九步都走过了」。只有收尾会把完成时间写入 `config.loop`（`lastFinishAt` 等，兼容旧字段）；`cl_stage_review` 与知识健康检查严格只读，不写 `config.loop`。旧 `config.loop.lastStageAt`/`lastMaintainAt` 原样保留但不再参与判断；不能用它们推断本轮是否已做阶段回顾或维护。无只读调用历史、无新状态写入、无数据迁移。
- 收尾屏展示「阶段回顾」一句话（近 14 天节奏、两个最卡的点、下一步），不展示等级或能力百分比标签。

### 8.9 学习闭环与沉淀

闭环 = 会话外仍成立：工具负责事实，agent 负责措辞与节奏。

| 环节 | 工具 | 落地 |
|---|---|---|
| 目标 | `cl_goal` | 三问：学什么、怎么算学完、每周几分钟；写工作区唯一的 `config.goals[].when`（旧 `scope` 原样保留但不参与归属/统计） |
| 诊断 | `cl_diagnose` | 从零/有点基础/直接验证 → 阶段、场景、目标、建议路径，写工作区唯一 `plan.json` 的 `diagnosis`（工作区级，不按旧 project 拆分） |
| 计划 | `cl_plan` | 单元/关卡路径写工作区唯一 `plan.json`，`activeNode` 串起每日学习；完成度只统计叶子学习项（单元/小节），阶段与章节容器不计入分母 |
| 今日 | `cl_today` + 路由 `todayPlan` | 该复习 / 今日可学（`newLearnable = max(0, min(newQuota, newAvailable, remainingCap))`，三项定义见 §9.1「新卡与阶段口径」）/ 待学总数 `newAvailable`（库内 `state=new`）/ 建议张数 `planned = min(该复习数 + newLearnable, remainingCap)` / 约几分钟 / 一句理由（省电/标准/推进；`remainingCap=0` 时明确「今日已到上限」）。有目标时目标摘要与 `cl_goal.goalStatus`、`cl_weekly` 同源：`doneThisWeek`（窗口内去重卡数）/`doneWeekReviews`（回忆事件次数），含今天的 7 个逻辑日、截至 now、两端含、排除未来（见 §9.1「周摘要口径」）；回执写「近 7 天已回忆 X 张（Y 次）」，0 也显示，不给旧「本周已回忆」滚动口径；目标按整个工作区统计。今日进展含 `createdToday` 今日新收卡 / `reviewedToday`、`reviewedCardsToday` 今日回忆次数与去重卡数 / `pagesCreatedToday` 今日首次新建知识页数，均按当前工作区（单工作区全量）；面板今天屏与启动屏用三格区块展示（新建卡 / 今天已回忆 / 新建知识页），三项全 0 时不渲染；每项带 `?` 口径说明。`pagesCreatedToday` 由 `store.pageCreatedAt`（页面 id → 首次创建时刻）按 `dayStartHour` 逻辑日过滤；该映射在写入和重放 `page_drafted` 等带 page 的事件时从 `page.createdAt` 记录，今日新建后再修订、发布、再次起草、驳回或删除都不改变首次创建时刻、不重复计数也不回扣；只修订逻辑日前已有的旧页不计入；旧 `notesToday` 不参与。 |
| 一轮 | `cl_start_session`（可带 `nodeId`/tags） | 四模式（light/standard/deep/new） + 每日上限 + 新卡额度；`new` 只出新卡（`state=new`），用于「再来一张新的 / 先学一张」 |
| 复习 | `cl_next_card` 跳过须显式 `skip` | 四键回忆程度、回忆线索、seed |
| 收尾 | `cl_finish_session` | 串起什么 + 「本轮常回看的要点」+ 下次时间；`metStandard`/`passed` 与 `weakPoints` 只取本轮 `sessionId` 对应回忆程度（旧快照按 `ratings` 位序），不拿卡的最后日志或上一轮冒充；回忆达到标准张数与按 FSRS 真实 `due` 分的三档排期是两套事实（见 §8.5），不重复记录回忆程度；完成后写 `config.loop.lastFinishAt` 等；今日九步 |
| 阶段回顾 | `cl_stage_review` | 严格只读（`track:false`，不写 `lastStageAt` 或任何闭环/复习状态）；窗口 = 含今天的 14 个逻辑日：起点 `startOfDay(shiftDay(dayKey(now, dayStartHour), -13), dayStartHour)`、终点 `now`，两端闭合、排除未来，`dayStartHour` 取工作区配置（0 也保留）。`reviewed`/`reviewedEvents` 为窗口内同工作区（含旧标签）的回忆去重卡数与事件次数；`weakest` 只含当前工作区、同一窗口内 `tries>=2` 的卡，`tries`=窗口内总回忆次数，`passes`=窗口内 `rating>=3` 的精确次数（不是由 `passRate` 四舍五入反推），`passRate` 仅保留展示/排序。回执写「近 14 天最常回想不起来的两个点」「回忆 N 次 · 通过 M 次（回忆程度≥3）」并解释「回忆=总尝试次数；通过=回忆程度≥3（达到回忆标准）的次数」；旧载荷缺 `passes` 显示「通过次数暂缺」（不反推为已通过）；空态「近 N 天没有反复回想不起来的卡」；`context-brief` 写「近 14 天常卡」。展示在收尾屏/阶段页 |
| 沉淀 | `cl_capture` | 页面草稿（带修订）/ 想法；页面修订可看行级 diff |
| 想法管理 | `cl_ideas` + `idea-status` 路由 | 状态机 open/verified/refuted/done；看板拖拽；删除追加 `idea_deleted` 墓碑事件，列表/面板/计数隐藏（不物理删 JSONL） |
| 自检 | `cl_loop_check` | 回读七项有持久学习记录的步骤与两个只读检查、指出下一个可留下记录的步骤；工作区级统计（不按旧 project 拆）。「阶段回顾」「维护知识库」始终 `readOnly:true`、`done:null`，不阻塞 `next`/`complete`；旧 `lastStageAt`/`lastMaintainAt` 保留但不参与判断。`node scripts/selftest-loop.mjs` 直接调用核心模块做流程回归（不经宿主），不补写标记 |

游戏化只取轻/中度：连续天数带 `graceDays` 宽限、单元进度、每日一句理由、自主节奏；不设排行榜/金币/扣分/断签惩罚。提示策略见 §8.8。

## 9. 触发、心跳与主动性

### 9.1 heartbeat 协议（不新增真相源）

由 cards + reviews 聚合：
```json
{
  "due": { "total": 12, "overdue": 4 },
  "overdue": 4,
  "newQuotaLeft": 3,
  "candidates": 2,
  "pageDrafts": 1,
  "streak": { "days": 3, "lastDate": "2026-12-09" },
  "lastReviewedAt": "2026-12-08T22:10:00+08:00",
  "nextDueAt": "2026-12-10T09:00:00+08:00",
  "todayDone": 5
}
```

术语：界面与对话统一说「该复习」（= 排期时间已到的卡，含逾期）；「到期」只作内部字段名 `due` 的注释沿用，不再出现在用户可见文案里。

口径：`due.total` 含逾期；`overdue` 是其中早于今日逻辑日起点的部分，两者不重复计数。统计覆盖整个当前工作区（含旧标签记录）；`due.byProject` 若存在，只是按旧来源标签原样分组的兼容字段，不是筛选/多项目口径。今日页显示「到期 12 · 其中逾期 4」（弱提示，不主动弹）；启动页复用同一 `data.queue.due`，有逾期时在「该复习」旁并写「其中 N 张逾期」，首格以 `.cl-statwrap` 允许标签换行，窄屏不省略数量；标签后沿用已有的圆形 `.cl-help`「?」帮助图标，使用原生 `title` 与 `aria-label` 附完整说明：按你设置的一天开始时间算、排期早于今天且还没复习的旧卡，不是没想起来或落后，不用赶。该既有模式以鼠标悬停为主，键盘、触屏和读屏支持不保证；若要全面可访问需另做可聚焦的提示交互。无逾期时不显示帮助图标；不再单独占用一行说明。`cl_coach_status` 与 `cl_review_queue` 同口径。

新卡与阶段口径：可学新卡统一由 `queue.mjs#learnableNewCards` 计算：`newLearnable = max(0, min(newQuota, newAvailable, remainingCap))`。`newQuota = max(0, newPerDay − 今天已开始学的新卡数)`（按当天首次被回忆的去重卡片数计，不是新建卡数：`introducedToday` 对每张卡取历史最早回忆记录，统计其落在今天逻辑日的去重卡；额度当天有效、不结转，`newPerDay=0` 时为 0）；`newAvailable` = 库内 `state=new` 的待学总数；`remainingCap = max(0, dailyCap − 今天已记录的回忆次数)`（每次回忆记录都计入、不按卡片去重，含新卡首学、旧卡回忆、想再确认后的再次回忆/重学；剩余次数同时约束旧卡复习与今天可开始的新卡）。三项都按整个当前工作区（含旧标签记录）统计，传旧 `project` 不能绕过 `dailyCap`/`newPerDay`。`buildQueue` 输出 `new.quotaLeft` / `new.available` / `new.learnable`，并在 `remainingCap=0` 时给 `capped: true`；`cl_today.newLearnable`、`planned`、`minutes`、`reason`、`cl_review_queue`、`cl_context_brief`、`cl_reminder`（`reminderCheck`）与宿主 `/state` 全用这一份结果。`remainingCap=0` 时今日理由写「今日已到上限」，不把总上限用尽说成「新卡已学完」；`newPerDay=0` 时今日可学为 0、不承诺新卡，标准/轻度/new 均不出新卡；唯一例外是 deep：没有该复习旧卡且 `remainingCap>0` 时可取 1 张新卡（`newPerDay=0` 也适用；有旧卡时只出 1 张旧卡，不混新卡）。只到部分上限时 `planned`/`minutes`/队列长度随真实可学数收敛。用户可见的「今日可学 N 张新内容」与面板启动/今天屏、`cl_context_brief`、`cl_review_queue` 统一取可学数。路径屏归档与层次：`planTreeOf` 对 `n1.1a1` 等混合后缀按逐段最长合法前缀解析父节点，递归渲染任意深度；父子关系只看 id 前缀，`dependsOn` 仅作学习前置条件；归档节点不参与进度统计与阶段分母，仍可在保存排序时保留；展开/切换阶段将选中集合更新到该阶段首节点。进度口径：阶段/含子节点的单元只作分组容器，核心 `planLeafNodes` 与面板 `subtreeStats`/全局完成度都只统计叶子学习项；节点 `status` 只由 `cl_plan` 显式写入，复习不会自动推进完成度，面板不得承诺「随复习自动更新」。面板用户可见术语（D16）：进度与统计口径统一称「学习项」，不把叶子总数写成「N 章」——路径屏顶部「{N} 个学习项」、三项统计「已完成学习项 / 全部学习项 / 学习项完成度」、阶段进度「{done}/{total} 个学习项已完成」、空详情「选择左侧任一节点查看详情」；启动页目标摘要下一步同样显示「{done}/{total} 个学习项」（英文 `{done}/{total} learning items`），值与路径屏共用同一份 `plan.progress`；数值仍来自同一份 `planLeafNodes`/`subtreeStats` 叶子口径，未改进度算法或树结构。树中真实章/节节点标题及动作仍保留原有语义：阶段下的可执行叶子如 1.1 称「章」，再下一级如 1.1.1 称「节」，树形结构支持任意深度。

目标与诊断绑定：诊断属于记录它时的学习目标上下文。`cl_diagnose`（及设置页保存诊断）在有 `config.goals` 时把 `goalTitle` / `goalOutcome` 一并写入 `plan.json` 的 `diagnosis`；`planView(store)`、读取诊断、状态接口、`cl_plan` 写入回执与保存路径顺序的回执都只投影与当前目标标题/成果一致的快照。`setConfigValue` 写入 `goals` 时，若已有旧目标且标题或预期成果变化、或清除目标，就把 `plan.diagnosis` 清空；仅调期限/预算/宽限等同目标字段保留诊断，首次从无目标创建也不物理清除旧快照。升级前没有绑定字段的旧诊断在有目标时视为过期、不展示（保留原记录），无目标时仍照旧可见；重新诊断会写回当前绑定。目标切换不自动删除 `plan.nodes`。

周摘要口径（D12）：`weeklySummary`、`goalWeekProgress`/`goalStatus`、`buildToday.goal` 的 `doneThisWeek`/`doneWeekReviews` 与面板目标卡同源调用 `weekWindow`/`weekActivity`——窗口是含今天的 7 个逻辑日：起点 `startOfDay(shiftDay(dayKey(now, dayStartHour), -6), dayStartHour)`、终点 `now`，两端闭合、排除未来，`dayStartHour` 取工作区配置（0 也保留）；不再用滚动 7×24 小时，也不按旧 `project`/`scope` 过滤（整个当前工作区含旧标签记录）。`totals` 同时给事件次数与各组去重卡数：`learnedReviews`（学习组回忆记录条数）/`learnedCards`（其去重卡数）；`reviews`（复习组事件次数，`reviewKind!=="learn"`，含重学）/`cards`（复习组去重卡数）；`weakReviews`（`rating<=2` 的回忆事件次数）；`newCards`（同一闭区间内有效 `createdAt` 的新收卡张数，不是回忆事件数）；`allCards`（学习组∪复习组去重涉及卡数）；`sessions`（窗口内已收尾轮次：`finishedAt` 在区间内，`completed` 与 `abandoned` 都计，含主动结束，不代表学会或完成数）。`days` 每项含 `date`、`reviewed`（当天回忆过的去重卡总数，学习组与复习组并集去重）、`learned`/`reviewedOnly`（当天学习组/复习组的各自去重卡数，两组可重叠、不能相加当总数）、`again`（当天 `rating` 为 0/1 的回忆事件次数）。同一张卡可在学习与复习两组各计一次；`goal.week` 与 `weekly.days/totals` 同源，目标进度仍只是活动记录不是目标完成度。启动屏有目标时不再画「新卡/复习混合完成比例条」，改由 `GoalWeekActivity` 展示真实回忆活动：`goal.week` 优先、缺失回退 `todayPlan.goal.week`；顶部「近 7 天已回忆 X 张（Y 次）」，X=`totals.allCards`（回退 `doneThisWeek`），Y=`learnedReviews+reviews`（分项说明），7 根小柱各取 `day.reviewed`=当天去重卡数（同卡跨天可再计，柱不可相加当总张数），不是目标完成度；当前该复习数量仍独立展示。`cl_weekly` 摘要与建议读同一份结果，回执与面板按「次 / 张」标注，不展示等级或能力百分比标签。

今日复习计数口径：`buildToday` 的 `reviewedToday` 是当前工作区（含旧标签记录）在当天逻辑日内已记录的回忆事件次数，`reviewedCardsToday` 是这些事件的去重卡数（不是答题达到回忆标准张数）；`reviewStatus` 保留 `todayDone` 事件数并给同工作区同窗口的 `reviewedCardsToday`。两处统一调用 `queue.mjs` 的 `distinctReviewedCards(logs)`：只把非空、非纯空白的字符串 `cardId` 当有效卡；缺失/无效 id 的原始日志仍算事件，但不充当一张卡。`queueSummary` 统一整形后，`cl_today`、`cl_goal`、`cl_review_queue` 的文本回执经 `formatReviewReceipt` 输出「今天已回忆 N 次（去重 M 张卡）」；旧载荷没有去重字段时只报 N 次，不推断张数。面板今日进展显示「张 / 次 / 页」；**今日屏的环（D03）是纯中性装饰**：不传定量值、不画进度弧或百分比，只把大数字「N 次」与中性小字「今天已回忆」作为事实展示（N = 今日已记录的回忆次数，含新卡首学、想再确认与重学记录），旁加 `title` + `aria-label` 口径说明（可悬停发现，不保证键盘/触屏可聚焦），不将其称为旧卡已完成、完成比例或记牢率。收尾屏「今天串起」的环仍是定量环，标「张」= `today.cardCount` 去重卡数；启动屏「近 7 天复习（次）」只取 `weekly.totals.reviews`（复习组事件次数，不含学习事件），不用混合的 `doneWeekReviews` 兜底；进行中会话写「已回忆 X/Y 张（含再次回忆）」（本轮 `reviewed/limit`，不称「已完成」）。今天屏的空态按全量统计（该复习总数/新卡可学/今日已回忆总数）判断，不按预览数组长度；列表只显示预览行时标题用全量数并注「仅显示 N / 共 M 张」。只改计数呈现，不更改复习记录、额度或排期。

待复习页与今天页口径：待复习屏行内相对日期按 dayStartHour 日历天计算（逾期 N 天/今天/明天/N 天后/日期，title 显示精确时间）；scheduled 未到期标「已排期」不再混用「已回忆」；顶部「未来 6 天」为 future7 去掉今天桶，柱图标题「今天起 7 天 · 含逾期」；排序改为分段控件「按阶段 / 按时间」；构成条仅多类别显示；今天页引导优先消费 `queue.capped`（`remainingCap=0`）：显示「已达每日总上限，暂时不能再开始新卡；可先听新主题讲解」并禁用两个开始按钮，不再误报「卡库为空」或「新卡额度用完」；否则才按 `newQuotaLeft`/`newAvailable` 区分「额度用完」与「卡库暂无新卡」。今日可学仍取 `newLearnable`，待学总数为 `newAvailable`。面板启动屏与今天屏不再把今日可学单独叫作可学总数：第二格写作「今日可学 / 待学总数」，格式为 `newLearnable / newAvailable`（`newAvailable` 是库内 state=new 的库存，不是每日上限，也不等于今天全都能学）；今天屏标题与引导按钮同样并列两数，额度用完与库存为零仍分别走原有提示。两屏第二格的标签旁均复用 `.cl-help` 圆形「?」图标，以原生 `title` 与 `aria-label` 给出同一份口径：今日可学 = 现在真正还能开始学的新卡数，取三项最小——① 新卡额度剩余（每天新卡上限减去今天已开始学的新卡）；② 待学总数（当前工作区里还没开始学的新卡，可学数不超过待学总数）；③ 每日总上限剩余（每日总上限减去今天已记录的回忆次数，包含新卡首学、旧卡回忆和想再确认后的再次回忆）。待学总数 = 当前工作区里尚未开始学的新卡总数。该帮助沿用既有 `title`/`aria-label` 悬停模式，不新增点击或键盘交互。只改展示与帮助文字，不改额度公式、调度或工具回执。先学再回忆信息架构：今天屏按双轨展示旧卡待复习（到期旧卡）与今日可学新内容（新卡额度及待学库存）并提供两条可点的学习路径卡片；待复习屏只列旧卡（不混入新卡），没有旧卡时引导去今天先学；收尾屏补今日进展与收尾说明；导航按学习/知识/收尾分组。启动与路径屏保留各自专注职责，其余页面保持单主操作与数据可视化优先。

学习内容完整可见：状态接口的队列/阶段/今日行与 `cl_errors.recent` 统一携带卡片正文 `back`、`criteria`、`tags`、`source`、`evidence` 及对照覆盖 `criteriaHit`/`criteriaTotal`、`answerSummary`；今日已回忆与常回看最近条目上限 50 条，面板行可点击或键盘展开查看完整学习内容（题面/参考答案/判据/对照说明/来源信息/引文/链接/标签）。界面里的「对照说明」读取 `answerSummary`，字段名不改，技术文档中的对照要点/回忆程度一词仅指内部协议、提示词或评测口径。

截断与全量总数（D07/D18）：任何截断列表都不得把返回子集的长度当作全量总数；原有上限、排序、过滤与学习数据不变，全量口径以新增字段并列给出，旧字段保留。`/state` 中 `queue.cards` 仍是 `buildQueue` 上限 20 的预览（到期旧卡与新卡交错），全量看既有 `queue.due.total`、`queue.newAvailable`、`queue.newLearnable`、`queue.newQuotaLeft`；`/state.queue` 另给 `remainingCap`、`newPerDay`，`queue.new`、`cl_today` 与 `cl_review_queue.new` 另给 `remainingCap`、`newPerDay`（旧 `newQuotaLeft`/`newQuota`、`newAvailable`、`newLearnable` 与 `quotaLeft`/`available`/`learnable` 保留）。新卡实际可学为 0 的理由由 `src/core/plan-reason.mjs#describeTodayReason` 统一生成并带到 `today.reason`、`reviewStatus.reason`、`queueSummary.reason`、`cl_context_brief` 与会话 new 模式空回执；额度设置为 0、今日额度用完、库存为空、总上限耗尽分别说明且不笼统称「新卡已学完」；`newLearnable = max(0, min(newQuota, newAvailable, remainingCap))` 与所有额度/调度公式不变；旧载荷缺 `remainingCap`/`newPerDay` 时不渲染面板账本。`stages.learning/review/scheduled` 每段最多 50 行，全量看既有 `stages.counts`（`new/learning/review/scheduled`）；`today.cards` 最多列最近 50 张去重后的今日卡，全量看既有 `today.cardCount`（去重卡数）与 `today.reviews`（回忆次数）；`ideas` 仍是 `listIdeas` 默认 `limit` 20 的截断子集，新增 `ideasTotal` 与 `ideaCounts`（当前工作区四态 `open/verified/refuted/done` 全量计数，已删想法不计；工具 `cl_ideas` 的 `total`/`counts` 同口径，`total` 受 `filter` 影响、`counts` 不受）；`pages` 行仍是预览：最多 20 张已发布页 + 最多 20 条纯草稿行（来自 `drafts.items` 前 20 条中从未发布过的页；已发布页的新修订不冒充纯草稿行，只在该已发布页的 `hasDraft/draftUpdatedAt` 上体现，且待审标记按全部草稿判定，不受 `drafts` 前 20 条截断影响）。新增 `pageCounts`（`published` 已发布页数，= `listPages(...status:"published").total`；`drafts` 待审草稿份数，含已发布页的新修订，= `listPages(...status:"draft").total`；`draftsOnPublished` 已发布页上尚未发布的新修订份数；`draftOnly` 从未发布过的纯草稿页数；`total = published + draftOnly`，同一页的新修订不重复计页），`pagesTotal` 仍是 `pageCounts.published`、`drafts` 仍是 `pageCounts.drafts`（全量，与 `drafts.items` 最多 20 条无关）。`graphStats.pages`（只含已发布页，`graphStats.isolated` 与 `health.totals.orphanPages` 同口径）、`health.totals`、`toolTrace.total`、`errors.total`、`weekly.totals` 原本就是全量口径，不因行数组截断而变。面板知识库页数/统计格/堆叠条/健康提醒一律取上述全量字段，不从 `pages` 行数反推：`pageCounts` 是全量页数与草稿份数的权威；`health.totals.problems` 是健康提醒的权威全量（= 孤儿页 + 断链 + 久未更新 + 孤儿卡 + 投影缺失 + 投影过期 + 投影残留 + 根脚手架缺失，不含待审草稿——草稿单列，缺失的根 `index.md`/`log.md`/`graph.md`/`.cards/` 计入提醒）；`health.listed` 给出实际返回的各列表条数（`orphanPages`/`brokenLinks`/`stalePages` 最多 3 条，投影各列表最多 5 条），与 `health.totals` 对比即可判断截断；`/state` 的 `drafts` 份数是草稿（含新修订）份数、`pageCounts.draftOnly` 是纯草稿页数，二者含义不同不能互换。工具侧：`cl_search_cards.total` 改为截断前全量匹配数（回执 shape 仍只有 `query/total/items`，有命中不附 `hint`）；`cl_ideas` 列表新增 `total` 与 `counts`；`cl_check_sources` 新增 `total` 与 `truncated`，`checked`/`counts` 仍是实际检查子集的口径；`cl_page_health` 的列表截断提示用 `totals` 全量（`共 N 条`，N 不是返回数组长度）；`cl_graph` 文本明示只统计已发布页、不含草稿（`graphStats.pages` 为全量已发布页数，节点/边列表本身不截断）。`cl_recall.total` 是检索语料文档总数（沿用旧字段），不是命中条数，命中看 `results`/`candidates`。面板读取这些新字段时按既有兼容原则处理：字段缺失（旧宿主）时回退到原数组口径且不显示截断提示；新宿主下列表只渲染截断行，标题/徽标/堆叠条/统计格改用全量字段，并在行数少于全量时说明只显示了预览。

教练统计口径（D14）：`cl_coach_status` 是决定下一轮练什么的只读参考，不展示等级或能力百分比标签。**`mastery` 是兼容字段名，实际只是复习状态粗判（启发式），不是记牢程度、不能当成已记牢证明**：`unstable`（state 为 new/learning，或近 5 次回忆均分 < 2.5，或无记录）、`growing`（其余中均分 < 4，或均分 ≥ 4 但 `lapses > 1`）、`stable`（review 且近 5 次回忆均分 ≥ 4 且 `lapses ≤ 1`）；回执明确写「启发式，不是记牢程度」。**`firstReviewPassRate` 也是兼容字段名**：只描述「每张卡历史上第一次复习恰好落在统计窗口内的那些卡中，当时回忆程度 ≥3 的比例」，是那一次的历史首答表现，**不代表记牢率，不代表当前记牢程度**；窗口内没有这样的卡时为 `null`（回执说明暂无，不当 0%）。`windowDays` 窗口是 `[now - windowDays×24h, now]` 的滚动时长（`days` 日桶按 `dayStartHour` 逻辑日归档），与周摘要/阶段回顾的 7/14 逻辑日窗口不是同一口径；常回看的主题、回忆线索与来源质量都按整个当前工作区派生，不落新表。

常回看视图口径（D14）：`cl_errors` 的窗口是回忆程度 ≤2 的想再确认的回忆记录。`byTypeShare` 是回忆线索事件占比（分母为窗口内想再确认的回忆记录条数；每条记录至多一个回忆线索，缺失按未知处理、不推断，已标回忆线索占比合计可低于 100%）。`byTagShare` **是标签命中率，不是构成比**：分母是想再确认的回忆记录条数，同一张卡的多个标签各命中一次，合计可以超过 100%；面板明确写「标签命中率：N 条想再确认的回忆记录为分母…合计可超过 100%，不是构成比」。`trend` 比较近 7 天与前 7 天的想再确认的回忆记录条数（不是比例或等级）。窗口内想再确认的回忆记录缺 `errorType` 但仍有事件时，面板提示「都没有标注回忆线索…」，标签命中率、趋势与下一步建议照常给出，不误报「继续按节奏」；`suggestions` 只是建议，改卡/补判据仍须用户确认。

### 9.2 入口

1. 会话开始 / 结束（M1）：agent 主动调 `queue`；
2. M4 定时任务：`~/.continue-learning/heartbeat.md` 协议 + 宿主 reminder API；每个工作区每个逻辑日至多一条（统一由 `src/core/reminder.mjs` 的 `reminderCheck` 判定：已有投递记录、静音、或没有该复习/新卡时不打扰）；
3. > 24h 未复习：仅在 `queue` 被调用时附加一句事实（不主动弹）。
4. 统计与预测（M3 UI 只读）：热力图与未来到期量已实现，直接由调度与 reviews 算出，不落库；**遗忘曲线 UI 尚未实现**，仅作为内部待优化候选登记，未排期、未批准实施。

### 9.3 提醒原则

- 只提醒"有到期或今天可学"，不提醒"坚持"；语气是同伴，不是教练；
- 每个工作区每个逻辑日至多一条（D05）：`cl_reminder` 只向同一个 `reminderCheck` 取结论，不在工具层自行重算日期或绕过静音；投递记录用于去重；
- 用户可静音；空库不打扰；不补签、不冻结、不惩罚断档。

### 9.4 周报（M4）

周摘要/周报（D12）：窗口是含今天的 7 个逻辑日（与目标周进度、启动屏「近 7 天」同源，见 §8.9），不是滚动 7×24 小时。摘要区分单位：学习回忆 `learnedReviews` 次 / `learnedCards` 张、复习 `reviews` 次 / `cards` 张、涉及卡片 `allCards` 张、新收卡 `newCards` 张、想再确认的回忆 `weakReviews` 次、已收尾轮次 `sessions` 轮（含主动结束，不代表学会）；面板 7 根日柱按学习/复习两组各自去重卡数绘制，可重叠、不可相加充当总数。常回看的主题标签只作趋势提示，不展示等级或能力百分比标签或百分比大数字。

周报附「待整理」计数（孤儿页/断链/久未更新/孤儿卡/待审草稿，口径同 `cl_page_health`），提示用户是否整理；不自动改页。

---

## 10. 体验层

范围：工作台十屏——启动 / 路径 / 今天 / 待复习 / 常回看 / 趋势 / 知识库 / 想法 / 收尾 / 设置；**全局设置**不占左栏，放工作台右上角（外观/主题/背景/语言/运行日志），与工作区无关。启动屏放目标卡、学习主旨、学习路径、开课向导与开始一轮（自今日屏拆出）；今日屏保留今日数字、「今天待回忆」旧卡列表（含今日已回忆）、提醒卡与「今日建议」一行；知识页含列表、Markdown 阅读（官方 `MarkdownText` 渲染 GFM 与图片；内容要求图文并茂：一图看懂 + 每个小点尽量配图示 + 必要时（例如软件类的知识）的 Python 伪代码 + 对比表/例子/类比 + 记忆钩子；图示用工作区内的 SVG/PNG 图片（必要时可加 GIF 动图），面板显示原图、导出/投影自动复制到知识库目录，不渲染 [Mermaid](https://mermaid.js.org/)）、只读修订历史行级 diff、导出 MD、一键扩写；**面板不写盘**：起草/发布只在对话里经 `cl_page_*`（见 §12 与 [CHANGELOG](../CHANGELOG.md)）；收尾屏含阶段回顾。设置屏可直接修改（数字输入/开关/提示模式，全部走 `/api/continue-learning/settings-set` → `setConfigValue`，只读需二次确认）；三个数字输入在失焦时先由客户端校验为对应范围内的整数字面量，空值、小数、非整数与越界就地拒绝并提示，不发送保存请求，不静默把空值转 0 或截断小数；通过后再走与 `cl_settings_set` 共用的后端校验。模式选择/收件箱/常回看的主题没有独立屏。

P10 知识库界面（2026-12-27，仅只读展示与派生，不新增写协议）：`src/core/pages.mjs` 导出 `plainTextExcerpt(markdown, max=96)` 去 Markdown 控制字符、压空白并按 Unicode code point 截断；`linkContexts(body, titles=null)` 只解析非代码区的显式 `[[slug]]`/别名（与既有 `parseLinks` 同口径：只忽略围栏代码块与行内代码，不额外过滤普通 URL、路径或图片地址中字面写出的 `[[…]]`），首次出现去重，先把首次链接所在整行转成纯文本，再围绕该链接在行内的位置取前后约180字（含省略号）。`titles` 用于把同一行所有裸链接的显示文字换成可读标题（显式别名优先，不在 `titles` 中则保留 slug），不做标题/别名→slug 解析，也不能创造不存在的页面。`src/core/ideas.mjs` 导出 `ideaKeywords(text)` 与 `relatedIdeasForPage(page, ideas, {limit=2})`：只取当前工作区 `open` 且标题非空的想法，以中文相邻两字 bigram、英文/数字词为关键词，过滤常见虚词和纯数字，按标题×标题3、标题×正文2、正文×正文1加权，至少4分才入选，最多返回两条浅拷贝并附原始 `matchedKeywords` 与可读 `matchedPhrases`（把原句里相邻命中的片段接成连续短语，纯虚词碎片不展示、被更长短语包含的重复碎片去重；不改原始证据或权重）；不做语义模型、不写标签、不写回任何持久状态。`/state` 页面只读派生 `summary`/`draftSummary`，`/page-detail` 按当前显示版本派生 `summary`、`backlinks[].context`、正文出链 `context` 与 `ideas`（候选为当前工作区最近更新的最多100条 `open` 想法，不复用 `/state` 的20条预览）；这些字段按请求计算、不写 pages.jsonl。界面把待审草稿与已发布阅读分开；已发布详情的出处/提及只从已发布正文取；想法只作带「未加入知识图谱 · 不计入链接」声明的线索，不进入图谱或导出，不跨工作区。折叠的草稿正文与按钮不可聚焦，避免键盘落入隐藏区域。关系页的局部 SVG 一跳图也是客户端只读派生：节点仅已发布页，默认焦点取当前已发布页中 `updatedAt` 最新者，邻居最多画5个（读屏数量按实际画出数，完整文字备选覆盖全部）；正向边来自显式解析链接，同一对页互引显示一条双向边，单向边箭头指向被引用页，草稿/线索/未解析链接不入图；点击节点或按 Esc 仅改变本地焦点/退出详情，不写盘。修订历史来自既有 append-only `page-revisions.jsonl`：每条事件保存被改写前的正文快照；客户端按修订号去重，当前显示版本在最前，其余按号倒序。展开历史快照时只读显示该快照旧正文，并对照紧邻的更高一版计算行级 diff；快照标签按当时真实状态区分草稿、未发布、首次发布、已发布历史，不把草稿快照当首次发布，也不展示无法从事件可靠还原的首次发布时间。工作台不提供起草、发布、合并或修改链接的按钮，输入仍经对话工具。 P10 上下文知识导航（2026-12-28）：`/page-detail` 增加只读派生 `health`，已发布页使用 `pageHealthForPage` 返回 `{published:true,id,slug,title,updatedAt,staleDays,orphan,brokenLinks,stale,projection,counts:{outgoing,incoming,cards,hasDraft},problemCount}`，仅从已发布页与当前状态计算（与全库 `pageHealth` 同一口径）；仅草稿返回 `{published:false,id,slug,title}`。客户端关系图记录 `pageContextSlug` 与临时 `focusSlug`：详情进入保留来源页，关系图可换焦点/重置，健康页显示单页结果；Esc 依次清焦点、退上下文、退详情；所有变化只在客户端视图状态，不新增写协议。

P11 知识库字体统一与本地搜索（2026-12-28，仍为只读派生）：`src/core/pages.mjs` 导出 `searchPages(store,{query="",limit=40})`，对 `publishedPages` 与 `draftPages` 的当前标题、标签、slug、Markdown 正文经 `markdownPlainText` 去标记后的纯文本作字面检索；不改写正文、不检索旧修订/驳回/墓碑。查询 trim 后以空白分词并去重转小写，每个词都须命中至少一个字段（多词 AND，可跨字段）；ASCII 大小写不敏感、中文为任意子串。分层计分：精确标题整句 > 标题含整句 > 标题命中词数 > 标签命中词数 > slug 命中词数 > 正文命中词数，同分按 `updatedAt` 倒序再按标题；关键词上限 160 个 Unicode 码点，limit 钳为 1–100。返回 `{query,terms,total,limit,items}`；每条只返回 `id/slug/title/kind/tags/view/status/hasPublished/hasDraft/updatedAt/matchedFields/snippet`，不返回完整正文，`snippet` 围绕正文纯文本最早命中取约 112 字符有界窗口（无正文命中则取开头）。空查询返回空结果，不报错。宿主新增同源只读 `POST /api/continue-learning/page-search`，body 只读 `{query,limit?}`，按既有 `resolveBodyEntry(body,false)` 解析当前工作区（缺工作区校验失败），返回 `{ok:true,value}`；不把全文送进 `/state`、不写盘、不联网、不加依赖。客户端知识库页面用同源请求、250ms 防抖并在卸载/再次输入时取消过期请求，回车或提交按钮也可立即搜索；输入框支持清除，结果区分已发布/待审草稿并标注命中字段，摘要里命中词安全转义后高亮（保留原文大小写、多词最长优先、正则特殊字符按字面），无结果/错误有明确状态，清空恢复原页面。点击结果已发布/草稿沿用只读详情加载；搜索不改页面筛选状态、关系图或草稿展开，也不自行导出。视觉上知识库（列表、草稿、详情正文、关系图、健康）统一采用工作台其他页面同一无衬线字体栈，不再以展示衬线区分；收敛标题/正文/卡片/计数/辅助信息的字号和字重层级（原有 10–11px 辅助小字不是本轮目标，保留其相对层级），保留原墨绿配色、宽度与响应式折叠。BUG-170（2026-12-30，仅客户端交互与既有只读协议）：列表内联仍是 `draftSummary/summary` 的短预览（自动跟随最新草稿，仅供过目）；任意草稿卡头改为显式 `jumpPage(slug,"draft")` 进入只读详情，不再只调用 `setOpenDraft`。`/page-detail` 既有 `view:"draft"` 返回当前待审 `shown.body` 全文，纯草稿和更新稿皆可读；更新稿先显示新版，仍可切回已发布旧版。草稿详情主按钮用「在对话里继续完善」并调用 `draftPrompt(info.page, slug)`，已发布仍为编辑/扩写提示；按钮只填输入框，不写盘、不发布、不改 schema 或路由载荷。

BUG-171（2026-12-30，仅客户端视图状态；不改后端）：详情加载成功时以响应的 `page.status` 计算实际视图（仅 `draft` 视为草稿，其它按已发布），详情对象记录 `view: actualView` 与 `requestedView` 供只读显示；若请求的旧 `draft` 视图已被后端回退成已发布，同时纠正 `pageView[slug]`。纯函数 `clpResolvePageView(views, slug, page)` 在渲染、打开页面、跳转与轮询刷新前校验记忆：记忆为 `draft` 而最新摘要既无 `draft:true` 也无 `hasDraft:true` 时，自动回到 `published` 并删除该页旧 draft 记忆（不改其它页）；仍有待审更新稿时保留用户显式选的已发布或草稿视图，未记忆时有稿默认草稿、无稿默认已发布。`pagesSig` 变化后先按最新摘要解析并同步 `pageView`，再用解析后的视图重拉详情；详情/草稿徽标与预览提示只信 `detail.view` 与解析后的摘要。由此草稿在后台被对话发布后，下一次刷新/轮询自动移除「草稿预览／尚未发布」而不必等刷新失败或手动切换；草稿读取、发布结果与数据本身无变化。

界面级设计（屏幕地图、线框、四键界面、视觉规范）见 [ui-design.md](ui-design.md)。本文只约束原则：

- 一屏一件事；Esc 随时可退；
- 无红绿判定、无倒计时、无排行榜；
- 四键翻面后才出现，权重相等；
- 所有数字次要呈现，附样本量与时间窗。
- 四键固定对应内部 1–4；0 / 5 由 agent 说明后写入，界面不出现第五档。
- 逾期的今日页表现是「到期 12 · 其中逾期 4」弱提示，不主动弹窗。
- 只看不记（只读）时顶部横幅，四键禁用并说明原因。
- 空库空态的第一动作是「从最近聊的一件事开始」；首卡建好后直接进复习。

- 今日页在有目标时多一行「目标：12/20 · 还剩 11 天」与一个「过一遍（串讲）」入口；无目标时不显示。
- M3 统计页：热力图、未来到期量、复习状态粗判三档趋势（`mastery` 是兼容字段名，仅为启发式，不是记牢程度）；全部只读派生，热力图与预测不落库。
- 常回看视图（M4）：按 `errorType` 聚合的"卡过的地方"，可一键生成重练卡。

M3 收敛时为"今日 + 复习 + 收尾 + 设置"四屏 + 知识页审阅最小集；M4 加趋势/周报，M6 扩到九屏 + 全局设置；2026-12-15 加路径屏成为十屏（现状见本节开头与 §10）。

### 10.1 主题与外观

主题只作用于插件自己的界面（`.cl-root` 作用域变量），不修改宿主全局样式，也不与其他主题插件抢变量：

- 内置：`auto`（跟随 Agent 深浅）、`dsh`、`glass`、`nightgold`、`paper`、`bluehour`、`snow`、`autumn`，各含浅/深两套；
- 自定义：`ui.custom` 存 `{bg, surface, text, accent}` 四个 `#rrggbb`，自动推导强调色上的文字色；
- 背景图：由工作台「外观」页上传（PNG/JPEG/WebP，≤4MB），存全局 `~/.continue-learning/background.bin`（外观是全局设置），不进 config、不进工作区、不进仓库；渲染时叠一层压暗层保证文字可读；未启用/未初始化的工作区同样生效。工作台背景 effect 只在背景加载成功，或关闭背景且确实撤销了旧底图时安排一次重绘；`ui.background` 为 false 且没有旧底图时不得调用 `setBgTick`（它是 effect 依赖，无条件自增会触发 React #185 更新循环并导致侧栏槽位中止）。
- 持久化：`ui.theme` / `ui.mode` / `ui.custom` 走 `config.json`；切主题立即生效、不重启；
- 接口：`POST /api/continue-learning/theme`（保存）、`GET /api/continue-learning/background`（读图）；主题不是工具，不做成 `cl_*` 工具。

---

## 11. 工作区、单学习项目与兼容边界

**现行契约（D06/D08/D13，用户确认并自 2026-12-24 起按最终架构实施）：一个工作区 = 一个学习项目。** 学习数据、目标、计划、会话、页面、想法、统计与导出全部按工作区目录 `.continue-learning/` 归属，不再有同工作区多项目选择、切换、覆盖层或跨项目合并。工作区名（如示例 `demo-project`）是该学习项目的显示名；内部保留键只用于避免与旧字面值撞名，不回传、不展示。

- **`project` 参数只是兼容入参**：工具说明与系统提示不要求用户或 agent 传 `project`（`cl_today` 等直接省略）。省略、`""`、`"default"` 或任意旧标签在读取时都按当前工作区全量处理（含记录了旧 `project` 来源标记的卡、复习、页面、目标、想法、会话与导出），不会切换或隐藏任何记录；写入一律归当前工作区保留键，不能借参数写入别的“项目”。`cl_goal`/`cl_diagnose`/`cl_plan` 等旧 `scope` 同样不再切分归属或统计。
- **`allProjects` 是已废弃的只读兼容别名**：只读汇总工具接受 `allProjects:true`，等价于省略（当前工作区全量），不再有“全部项目合并”；写入型工具传 `allProjects:true` 返回 `E_VALIDATE`（提示省略 project 即可）。旧参数组合（如同时传非空 project 与 allProjects）不再用于分域，读结果一致。
- **旧 `project` 仅是来源元数据**：已有记录中的原始标签原样保留（含 `"default"`/`""`/旧工作区名等），可用于回执/来源信息里说明“当时来自哪里”；不参与筛选、额度、连续天数、统计分母、图谱分组或覆盖范围。新写入不落旧标签；`project/<name>` 旧标签不参与常回看的主题/统计派生，也不再要求与新卡 project 字段一致。面板状态与工具回执的项目展示统一取当前工作区显示名，不泄露内部控制键或旧标签。
- **不迁移、不改写**：打开旧库不自动迁移、归一、合并或改写旧 project 字段，不因读取而备份、改 schema 或写 `scope.jsonl`/`activity`/最近项目。旧配置 `project.default` 原样留在旧 config 中但不再生效、不参与解析、不再由设置页写回；`project.artifactsDir`/`autoTag` 仍是工作区知识库归属设置。由工作区显示名恰为 `default` 的历史实现保留内部键隔离，展示/输入仍为 `default`，不与旧来源标记或通用区撞名。
- **会话只用于定位工作区目录**：不再解析“这次在哪个项目”、不写会话绑定、不按最近项目回退，也不存在“问在哪个项目”。工作区通过宿主会话的 cwd/工作区上下文定位；同一 cwd 打开就是该工作区的同一个学习项目。
- **全局配置与工作区数据边界不变**：`~/.continue-learning/global.json` 只放外观、语言、背景、调试开关与工作区启停登记等系统级设置，不存学习数据、目标或项目覆盖；每个工作区有自己的启停开关，关闭只写登记不删数据。运行日志（`~/.continue-learning/log.jsonl`，不含对话与卡片内容）与知识库目录解析规则（§12）保持既有实现。
- **知识库目录**：仍按工作区级 `config.project.artifactsDir`（可由 `cl_learning_home` 绑定）→ `<工作区>/learning/` → 工作区根已有知识库结构 → 默认 `<工作区>/learning/` 解析；设置面板显示实际生效目录并即时刷新，修改目录时迁移/重导出与清理旧插件产物的规则不变。
- **建卡去重、串味边界**：同一工作区内仍以 front 相似度为去重依据；工作区之间靠目录与各自 `.continue-learning/` 隔离，“换目录带出别人的卡”仍属缺陷（回归覆盖在 `test/`）。旧“项目注册表/多项目覆盖/最近项目下拉/切换项目只影响新会话/队列默认当前 project+通用区合并”等已全部废止，不再作为现行行为或待办。

---

## 12. 内容与产物归属

| 产物 | 位置 | 谁写 | 说明 |
|---|---|---|---|
| 调度事实 | `<工作区>/.continue-learning/` | 插件 | cards/reviews/config 等学习数据 |
| 知识文档 | 用户项目工作区（git） | 用户/agent | 插件不写、不扫、不索引 |
| 会话 digest | 状态目录 `sessions.jsonl` | 插件 | 只存轮次运行态（断点恢复），不再写 `scope.jsonl` 项目绑定；不存对话原文 |
| 知识页 | 状态目录 `pages.jsonl`（canonical） | 插件存储；正文由 agent/用户写 | 起草/发布只在对话里经 `cl_page_*`；每次草稿/发布/合并后自动投影为 [Obsidian](https://obsidian.md/) 兼容 md（见下），投影只写不回读，增量导出带 manifest/冲突备份/旧投影回收；另可显式 `cl_page_export` 到指定目录 |
| 知识库产物（代码仓） | `<工作区>/learning/`（默认；用户设置 `project.artifactsDir` 或 `cl_learning_home` 可覆盖） | 插件导出/用户 | 统一变量 `store.artifactsDir`，不写入隐藏状态目录；插件不扫仓库 |
| 代码地图 | 只读输出（不落盘） | agent | `cl_code_map` 只对显式路径/绑定的 source 做结构梳理 |
| 导出包 | 用户指定路径 | 插件 | 只含状态，不含对话原文 |
| 无项目场景 | `~/continue-learning-notes/` | 插件 | 无项目时的知识文档落点 |

- 来源诚实：卡必须标 `source`；无来源时 `source.kind = "self"`，UI 显示"无来源"；页面来源可带 `anchor`，读到的是当时那一小节。
- 联网补充：插件自身不联网；若 agent 在会话里检索网络再把内容写进卡片/页面，`source.kind` 必须用 `web`（ref=链接、title=页面标题），正文里也要标出处，不允许写成 `self` 糊过去。
- 来源失效检测（M2 起）：`source.hash` 存在且文件内容变化时提示"重建/确认"，不自动改卡；kind=page 时以页面 revision 为 hash 口径，revision 变化提示"页面已更新"。
- 笔记格式：Markdown + frontmatter + `[[wikilink]]`/`#tag`，可被任意 Markdown 工具读；插件不做双向同步、不把调度写回笔记。
- 页面投影（「自动投影」）：`draftPage`/`reviewPage(publish)`/`mergePages` 成功后把页面写成 `<知识库目录>/10-knowledge/<slug>.md`（`kind=index|moc` → `00-index/`；标签 `problem` → `30-problems/`；`kind=project` 或项目页 → `20-projects/`），文件 = frontmatter（`id/title/slug/kind/project/status/revision/created/updated/tags/source: continue-learning`）+ 正文；文件名即 slug，`[[slug]]` 在 [Obsidian](https://obsidian.md/) 里可直接跳转；单页投影与知识包导出共用 `renderObsidianPage` 渲染、同一份 manifest 与根 `assets/` 图片落点（源图来自状态目录 `assets/` 或项目工作区，导出复制为 `<知识库目录>/assets/<name>`，桶内 md 引用 `../assets/<name>`，单页导出引用 `assets/<name>`；面板按项目绑定目录 → 工作区根 → 状态目录 → 知识库目录多候选解析）（`.continue-learning-export.json`，记录 `files{path:{pageId,slug,kind,status,baseRevision,hash}}`）：未变化文件跳过、目标文件被手改或未登记时默认不覆盖并给出冲突提示与 `.trash-export/<时间>/` 备份（`force:true` 才覆盖）、merge 模式把已删除/改名/取消发布的旧投影移入 `.trash-export/<时间>/`（`prune:false` 保留）；工具 `cl_page_export` 不回写页面状态，写入失败只记 `W_SYNC` 警告，不阻断工具；外部手改不自动回读（state 仍是真相源）。知识库目录可整体用 [Obsidian](https://obsidian.md/) 打开（含 `00-index/10-knowledge/20-projects/30-problems/90-reviews` 分层，见 §12.0 知识库投影与增量导出）。
- 知识页与用户自己的知识文档是两件事：知识页在插件状态目录、由插件管理；工作区里的文档仍归用户/agent，插件不读不写。
- 页面身份与视图：页面以 `id` 为唯一键，同 id 的草稿与已发布视为同一页的两个视图（`hasDraft`），不同 id 即使 slug 相同也不串页；`cl_page_get({id})` 草稿优先、`cl_page_get({slug})` 已发布优先；知识库列表行、待审标记、修订历史与面板导出都按 id 取页；`cl_page_export` 默认在已发布修订上导出，显式 `slug` 单页导出或 `view: "draft"` 才导出该页/草稿快照。
- 知识页面板的目录与草稿到达：知识页阅读、单页详情/导出、工作区设置保存、计划排序与想法流转都从 `/state.workspace.dir` 取当前工作区根，由宿主同源 `/api/file?path=<绝对路径>` 渲染相对图片；只有旧宿主缺少状态目录时才回退 `session.cwd`。`/state.pages[]` 除 `draft` / `hasDraft` / `updatedAt` 外还给出 `draftUpdatedAt`（纯草稿或有待审草稿的已发布页取草稿自身的更新时间，否则 `null`）；面板进入页面页签时默认显示 `draftUpdatedAt` 最新的待审草稿的内联短摘要预览，新草稿指纹变化时自动切换该预览，同一指纹的普通轮询保留当前自动预览、不重置为折叠。点击任意草稿卡头才加载并进入该页完整只读草稿详情（BUG-170），首页已发布/草稿视图由 `jumpPage` 统一同步 `pageView`；视图记忆只接受 `draft`/`published`，非法值不改状态；旧宿主不提供 `draftUpdatedAt` 时回退 `updatedAt`。
- 学习随记与《学习笔记》已整套退休：新版本不注册 `cl_note`、不生成或更新随记，也不再把随记镜像成知识页；今日、学习闭环和普通状态备份不再读取或携带 `learning_notes.md`。非只读工作区首次打开时，如发现旧 `learning_notes.md` 或《学习笔记》页（含草稿、已发布、已驳回），先写一次性留档备份并核对随记字节一致，再删除原始随记、给旧页追加 `page_deleted` 墓碑并回收对应投影；重复打开幂等。只读模式只预览不清理。其他页面、卡片、复习、目标、路径、配置与统计不受影响。

### 12.0 知识库投影与增量导出

- 渲染统一：单页同步 `syncPageFile`、单页导出 `exportPage` 与知识包导出 `exportPages` 都调用 `renderObsidianPage`（frontmatter + 正文 + `# Citations` + 本地图片复制到根 `assets/` 并重写相对链接），按桶目录落盘（`00-index` / `10-knowledge` / `20-projects` / `30-problems` / `90-reviews`，桶目录只留 md）。单页导出是知识库导出的子集：`exportPage` 与 `exportPages` 共用 `exportBundle`，维护同一 manifest、冲突备份、根 `index.md`（按当前工作区全部已发布页生成）、`log.md`（只追加本次写入页）、`graph.md` 与 `.cards/`，但只写该页且不 prune；未变化单页按 manifest 跳过，后续整包导出跳过未变页面且不重复写 log；活跃草稿投影不属于旧投影残留，merge 不回收。单页导出默认按 manifest 判断，手改冲突返回 `E_VALIDATE` 并提示用 `force:true` 覆盖（先备份到 `.trash-export/`）。导出结果同时返回 `bundleFiles`（本次真实写入的相对路径清单：根 `index.md`/`log.md`/`graph.md`、`.cards/` 卡片投影、`assets/` 本地图片、manifest，仅写出文件时计入；创建目录、字节相同的图片跳过、冲突备份与回收不计入而由各自计数提示）；`formatExportHint` 仅在页面全跳过、无冲突无回收且 `bundleFiles` 为空时提示「无需导出…未写入任何文件」，附属文件非空时报告「导出完成：写出 0 页…更新附属文件 N 个（前 4 个…等）」，缺少清单时不作未写入承诺。面板单页导出路由的成功响应在 `value.export` 保留 `dir/status/graph/manifest`，并追加由同一 `isExportNoop(result)` 计算的 `noop`（真实写盘清单为空且无页写入/冲突/回收才为 `true`）；面板 `panelExportToast` 仅在 `noop === true` 时弹「无需导出：没有需要写入的变化（{路径}）」（英文 `Nothing to export: no changes to write ({path})`），确有写入或旧宿主缺少该字段时仍弹「已导出到 {路径}」；冲突与失败保持原错误提示，请求中仍显示「导出中…」并禁用。该布尔值只影响提示，不改变导出写盘、manifest 或工具返回。
- manifest 与增量：导出目录根 `.continue-learning-export.json` 记录 `schemaVersion` / `project` / `exportedAt` / `files`（每文件 `pageId`、`slug`、`kind`、`status`、`baseRevision`、`hash`）。内容哈希与 manifest 一致则跳过（`skipped`）；哈希不一致（用户手改）或未登记文件默认保留并备份为冲突（`conflicts`），`force:true` 才覆盖（`files`）；merge 模式回收已不存在于已发布集合的旧投影到 `.trash-export/<时间>/`（`removed`，`prune:false` 可保留）。
- 根文件：`index.md` 按页面清单/哈希增量更新（不重复追加链接），`log.md` 只追加导出事件，`graph.md` 按 `by` 生成 `type: mindmap` 图谱；`.cards/` 导出关联卡；merge+prune 时旧桶内图片与旧 `cards/` 一并移入 `.trash-export/`。显式非空 `dir` 在非 merge 模式仍抛 `E_VALIDATE`。
- 磁盘投影健康：`pageHealth` / 面板健康页比较知识库目录与已发布页面集合及 manifest，报告 `projectionMissing`（应有文件缺失）、`projectionOutdated`（未登记或哈希不一致）、`projectionStale`（无对应页面的残留 md/旧投影）与 `projectionRootMissing`（根 `index.md`/`log.md`/`graph.md`/`.cards/` 缺失）；桶目录内遗留图片记入残留。`totals.problems` 是面板「健康提醒」的全量口径：上述全部健康问题与投影问题之和，不含待审草稿（草稿只单列在 `totals.drafts`），缺失根脚手架也计入。

### 12.1 导出包与导入

- 导出包结构：`manifest.json`（`schemaVersion`、`exportVersion`、`createdAt`、各文件计数、`docVersions`）+ `cards.jsonl` / `reviews.jsonl` / `pages.jsonl` / `config.json`；页面正文导出为发布时 revision 的 Markdown 快照。活动轮次快照 `sessions.jsonl` 属于运行态，不进导出包（不跨工作区复制进行中的轮次）。
- 导入：先预览（新增 / 更新 / 冲突计数）再确认；同 id 取 `updatedAt` 较新者；同一工作区同 slug 冲突自动 `slug-2` 并提示用户确认（旧 project 标签只作来源元数据，不用于把导入拆成多项目分域）；导入结果必须能重放出与原库一致的状态。
- 导出与导入都走文件路径，不把整包塞进对话；`readOnly` 下导入拒绝。

### 12.2 只读与删除

- 只读：`readOnly: true` 时所有写工具返回 `E_READ_ONLY`；UI 顶部横幅、四键禁用并说明"只读模式，看与复习不记录"。
- 删除学习记录：按卡批量 tombstone（`cl_add_cards` 的 `mode: "delete"`）+ 备份；reviews 保留审计、导出时可显式排除；页面用 `retire` 下架，不硬删。
- 清空工作区学习数据 = 该工作区全部卡批量 tombstone + 备份；重放仍保留事件与 tombstone（单工作区没有“按项目清空”）。

---

## 13. 安全、隐私与权限

- **只读模式**：`readOnly: true` 时不写任何文件（工具返回 `E_READ_ONLY`；UI 顶部横幅 + 四键禁用）。
- **状态目录权限**：`0700`/`0600`；Windows 走默认 ACL（当前用户可写），不强制改 ACL。
- **不读宿主内容**：不读会话转录、不读编辑器、不读项目文件内容（来源只记路径与标题）。
- **不回传**：插件不联网；错误信息不含会话原文。
- **项目隔离**：见 §11；错误返回绝不把 A 项目的卡带进 B 项目。
- **导入/导出**：见 §12.1；导出 = 状态包（JSONL + 说明）；导入 = 预览 → 合并（按 id 去重，冲突给预览）→ 用户确认。
- **删除**：删卡留 tombstone、不物理删；reviews 只保留审计；页面 retire 下架。见 §12.2。
- **代码执行**：卡片内容永不执行；agent 若在复习中跑代码，属 agent 侧沙箱策略。

---

## 14. 错误契约

| 码 | 含义 | 可重试 | agent 应向用户说 |
|---|---|---|---|
| `E_VALIDATE` | 参数不合法 | 否 | 具体哪个字段、为什么 |
| `E_NOT_FOUND` | 卡/会话不存在 | 否 | "这张卡可能已经被删了" |
| `E_STATE` | 状态不允许（如重复回忆程度） | 否 | 说明当前状态 |
| `E_CONFLICT` | 存在可合并/冲突候选，未显式选择 | 否 | 列出候选页，请用户选一页或给出合并方式 |
| `E_STORE` | 写盘失败 | 是（一次） | "记录没写进去，我重试了一次" |
| `E_READ_ONLY` | 只读模式 | 否 | "现在是只读模式，要看你的设置吗" |
| `E_LIMIT` | 超配额 | 否 | 配额与下次可用时间 |
| `E_INTERNAL` | 未知错误 | 一次 | 不暴露堆栈 |

原则：错误可读、可操作；不静默吞掉；不把内部 JSON 甩给用户。

---

## 15. 路线图

> 当前进度：M0–M7 均已实现；后续演进以本文公开契约与版本记录为准。

### M0 — 状态层与工具冒烟（1–2 天）✅ 已实现

- 范围：插件骨架、contracts、状态读写、FSRS、`start/next/record/finish/queue/coach_status/note` 七工具（`add_cards` 可先返回"候选"）、改/删卡（`mode`）、跳过/重出、四键只产 1–4、逾期口径、`project=default`、单测。
- 交付：可安装的 Agent bundle + [docs/DESIGN.md](DESIGN.md) + 验收脚本。
- 验收：见 §16.2 的 M0 行。
- 风险：Agent 宿主工具 API 版本差异（以实测为准）。

### M1 — 单 agent 闭环（1 周）✅ 已实现

- 范围：systemPrompt 协议、`add_cards` 直入、四模式取卡矩阵、学习目标（`config.goals` + `cl_settings_set`）与串讲协议、会话端到端（真实对话验证）、Windows/WSL 双平台验证。（历史记录：M1 原列的项目选择入口已由 2026-12-24 单工作区单项目最终架构废止。）
- 验收：会话中建卡 → 复习 → 数据落盘；重启后队列不变；无宿主内容读取。
- 风险：agent 不稳定调用 → 协议里给明确触发条件。
- 落地说明：prompt 注入点在 `src/hosts/dsh/index.mjs` 的 `continue-learning:protocol`；设置契约见 `src/core/config.mjs` 的 `SETTINGS_SPEC`；项目/目标派生见 `src/core/sessions.mjs`/`src/core/status.mjs`。

### M2 — 设计升级（1–2 周）✅ 已实现

- 范围：调参优化、答案比对、来源失效检测、项目隔离深化、评估框架、多模态题型、方法效果对比（`method` 字段）、导出/导入契约、只读 UI、删除记录（批量 tombstone）。
- 验收：参数 fitting 有 golden test；项目串味为零；评估脚本可跑。
- 落地说明：`cl_optimize`/`cl_check_sources`/`cl_export`/`cl_import`/`cl_list_cards`/`cl_search_cards`/`cl_reschedule` 均在 `src/hosts/dsh/index.mjs`；评估脚本 `scripts/eval.mjs` 与 golden 测试在 `test/`。

### M3 — 页面层与 UI（3 周）✅ 已实现

- 范围：页面工具（`upsert/get/list/review/merge`）、草稿审阅与合并、页面修订历史与行级 diff、知识页树形列表（按引用关系派生层级）与详情阅读；面板 v5 收敛为十屏工作台 + 全局设置（启动/路径/今天/待复习/常回看/趋势/知识库/想法/收尾/设置），含路径屏树形大纲、章/节三级展示、页面记忆（按当前工作区）与会话级状态缓存。
- 验收：草稿→发布/驳回/删除可重放；`[[slug]]`/backlinks 派生正确；合并必须确认且原页保留；十屏可读，页面状态列只显示单个状态标签，切换会话/重开面板不闪「读取中…」或错误高亮「启动」。
- 落地说明：页面层在 `src/core/pages.mjs`；页面审阅动作为 publish/reject/delete（delete 写墓碑）；面板实现以 `client.js` 与 [docs/ui-design.md](ui-design.md) 为准。
- 风险：中文标题 slug 派生为空 → 需显式 slug（契约已声明）。

### M4 — 合并、主动性与周报（1–2 周）✅ 已实现

- 范围：合并候选（标题相似度）、页面与知识库增量导出、周摘要、常回看视图、提醒、趋势口径。
- 验收：合并候选只读、必须用户确认后 `cl_page_merge`；`cl_page_export` 与知识库导出共用渲染、manifest 与冲突保护（未变跳过、手改默认不覆盖并备份到 `.trash-export/`、merge 回收旧投影），单页导出是整包导出子集；周口径与 `coach_status` 一致。
- 落地说明：周报/常回看/合并/导出均为工具调用；提醒由 agent 触发 `cl_reminder`，插件不内置调度。

### M5 — 演化（按需）✅ 已实现（只读输出）

- 范围：知识图谱（`cl_graph` 输出页面链接派生的 [Mermaid](https://mermaid.js.org/) / `graph.md`；面板「知识库 → 图谱」只展示关系数据与可点击行，并提示导出后在 [Obsidian](https://obsidian.md/) 查看图谱）、[Obsidian](https://obsidian.md/) 语法导入（`::`/`#flashcard` → 候选卡）、知识健康（含磁盘投影检查）、增量阅读（摘录追加页面草稿）、代码地图。
- 原则：先只读输出，不反向写；导入只产候选，写盘仍走 `cl_add_cards`。
- 落地说明：图谱/导入/知识健康/增量阅读/代码地图均在 `src/core/` 与工具层实现；知识包导出结构、manifest 与投影规则见 §12。

### M6 — 学习闭环、路径与沉淀 ✅ 已实现

- 范围：学习目标（`cl_goal`）、今日计划（`cl_today`）、起点诊断（`cl_diagnose`）、学习路径（`cl_plan`，阶段/章/节任意深度，进度只统计叶子学习项）、阶段回顾（`cl_stage_review`）、沉淀（`cl_capture`，页面草稿或想法）、想法管理（`cl_ideas`，列/改状态/改正文/删除墓碑）与九步闭环自检（`cl_loop_check`）。
- 验收：目标→诊断→路径→今日→复习→阶段回顾/收尾可串起；路径容器节点不计入完成度；想法支持待验证/已验证/已证伪/已归档四态，删除需确认并在列表/面板/计数中隐藏；旧想法仍可重读。
- 落地说明：实现位于 `src/core/` 与工具层；路径与页面状态在面板十屏内呈现，学习状态存于 `<工作区>/.continue-learning/`。

### M7 — 检索、快照与评测可靠性 ✅ 已实现

- 范围：本地混合检索 `cl_recall`（BM25 + 哈希向量 RRF，不联网、不新增运行时依赖）、上下文快照 `cl_context_brief`（≤300 字）、工具调用 trace、对照一致性评测与检索离线评测、高风险操作提案确认。
- 验收：recall@k / MRR@k / nDCG@k 与离线评测门槛（recall@k ≥ 0.8、κ ≥ 0.6）由测试覆盖；高风险写操作按 §19.8 返回提案或要求 `confirm: true`。
- 落地说明：实现位于 `src/core/` 与 `scripts/`（`eval.mjs`、`eval-offline.mjs`、`judge-eval.mjs`、`trace-report.mjs`）。

---

## 16. 测试与验收

### 16.1 测试金字塔

1. **单元**：FSRS 公式、间隔、回忆程度映射、状态机、参数校验（`node --test`，无网络）；
2. **契约**：每个工具的错误码与返回结构（schema 校验）；
3. **端到端**：临时 HOME 下跑完整会话，验证 JSONL 内容与重放；
4. **平台**：Windows 与 WSL 各一次；文件权限、路径、换行；
5. **验收脚本**：`scripts/acceptance.sh` 输出 PASS/FAIL 摘要；
6. **图标一致性**：`test/icon.test.mjs` 校验 `icon.svg` 与 `client.js` 的 `Mark` 由 `scripts/sync-icon.mjs` 生成后完全一致（改图标执行 `node scripts/gen-icon.mjs && node scripts/sync-icon.mjs`）。
7. **仓库与发布**：GitHub Actions 在 push/PR 跑单元回归 + lint + 验收，标签推送触发 Release；发布前校验 tag 与 `package.json` 一致、`npm pack` 白名单不含内部文档/截图，并保持部署副本同步。

### 16.2 验收清单

| 阶段 | 验收 |
|---|---|
| M0 | 工具可注册；空库不报错；建卡→复习→落盘→重启后队列一致；四键只产 1–4；跳过/重出不计日志；改/删可重放；单测全绿 |
| M1 | 真实对话完成一轮；prompt 协议被遵守；四种模式（light/standard/deep/new）按矩阵取卡；目标可设置且今日页显示；串讲可走通；双平台通过（原「项目选择」验收已由 2026-12-24 单工作区单项目最终架构取代） |
| M2 | 参数优化 golden；答案比对正确；串味为零；导出→导入→重放一致；只读不写盘；删除留 tombstone；评估可复现 |
| M3 | 页面草稿→发布/驳回/删除可重放；搜索命中标题/正文/标签/关联卡；工作台十屏（启动/路径/今天/待复习/常回看/趋势/知识库/想法/收尾/设置，数据经 `/api/continue-learning/state`）+ 全局设置页可用；页面按当前工作区记忆、切换会话/重开面板不闪「读取中…」或错误高亮「启动」，状态列单标签显示；趋势屏与 `coach_status` 的只读统计口径一致（`mastery` 只作启发式分档，不是记牢程度）；导出→导入→回放一致；只读模式不写盘；首跑引导可走通；只读横幅与逾期展示正确 |
| M4 | 提醒每工作区每逻辑日 ≤1 条（`cl_reminder` 与 `reminderCheck` 同一判定门）；周报口径一致；可静音；页面合并必须确认、冲突给候选；常回看视图与复习状态启发式证据链可用 |
| M5 | 只读视图无写操作；图谱数据视图与正文双链/反链可点击跳转；知识健康含投影检查；Obsidian 导入只产候选且需确认；增量阅读只写页面草稿 |
| M6 | 目标→诊断→路径（阶段/章/节任意深度，完成度只计叶子）→今日→复习→阶段回顾/收尾可走通；`cl_capture` 可沉淀草稿或想法；想法四态可改、删除需 `confirm:true` 且列表/计数隐藏；`cl_loop_check` 给出下一步 |
| M7 | `cl_recall` 混合检索命中卡片/已发布页，不跨工作区、不联网；`cl_context_brief` ≤300 字且与 today/stage_review 同口径；工具 trace 写失败不影响工具；离线评测 recall@k ≥ 0.8、κ ≥ 0.6；高风险操作遵守提案/确认 |

---

## 17. 风险与待定问题

### 17.1 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| agent 不按协议调用工具 | 体验断裂 | 协议写明确触发条件 + 工具返回引导 |
| 用户不愿建卡 | 空库 | 建卡成本低（一句话/候选确认） |
| FSRS 参数不适用个人 | 调度偏差 | 默认参数 + 样本够再拟合 |
| 工作区串味 / 旧数据被 project 参数隐藏 | 信任崩塌 | 读始终当前工作区全量、写统一归工作区保留键；旧 project 只作来源元数据，不迁移不改写；跨目录隔离回归 |
| Windows 路径/ACL | 写失败 | 双平台测试 + 错误提示 |
| 插件 UI/宿主 API 变化 | 面板挂载或样式回归 | 通过 `client.js` 单一入口适配；回归测试 + 真机截图验收；升级前先验证宿主 API |
| 页面层拖重插件 | 偏离"薄服务" | 页面只存草稿/发布，不生成内容；合并必须确认；搜索全量扫描 |
| 页面与卡片漂移 | 页面过时 | 读取时标"关联卡已变化"；`cl_page_health` 检查孤儿卡与磁盘投影差异，不自动改正文 |
| 导出投影与手改冲突 | 覆盖用户文件 | manifest 哈希；未变跳过；手改默认不覆盖并备份到 `.trash-export/`；仅 `force` 覆盖 |
| 页面记忆/缓存串味 | 打开错页或错数据 | 页面记忆按工作区目录键控，不再按旧项目标签切分；会话级状态缓存限制保留数量并随工作区切换 |
| 配图迁移丢失 | 知识页/导出缺图 | 源图存状态目录 `assets/`，导出副本到知识库根 `assets/`；路径多候选解析；迁移保留修订与发布状态 |

### 17.2 关键决策（已定，附默认与影响）

| # | 决策 | 决议/默认 | 影响 |
|---|---|---|---|
| 1 | 语言：JS + JSDoc vs TS 编译 | JS（零构建） | M0 速度 |
| 2 | `cl_add_cards` 进 v1 还是 v1.1 | 进 v1（候选+直入） | 核心体验 |
| 3 | 多模态题型（code）是否 M2 | 是，但只做"建议"不判代码 | 范围 |
| 4 | 状态目录：只认工作区 `.continue-learning/`（或显式配置），不设全局回退 | 是 | 安装体验 |
| 5 | 每日上限 | dailyCap=20，新卡 ≤5 | 防过载 |
| 6 | 断档处理 | 只提示事实，不惩罚 | 体验 |
| 7 | 学习记录是否记原始作答 | 只记摘要（200 字） | 隐私 |
| 8 | 页面正文谁写 | agent/用户写，插件只存与审阅 | 内容边界 |
| 9 | 合并是否自动 | 否，必须 review 确认 | 信任 |
| 10 | 教学法/复习状态/常回看视图/置信度 | 教学法是菜单（§6.7）；复习状态粗判（`mastery`，启发式不是记牢程度）、常回看视图、置信度都做派生视图，不新增表 | 范围与 P3 |
| 11 | 学习目标与计划 | `cl_goal` 三问与 `cl_settings_set` 写 `config.goals`；影响排序与今日页，不改到期口径 | M1/M6 ✅ |
| 12 | 统计与预测 | 只读派生，M3 UI；不做拟合预测模型 | 范围 |
| 13 | 概念图/知识图谱 | 由页面链接与卡片归属派生，M5 只读导出；P10 起关系页本地渲染已发布页的一跳局部 SVG（焦点+最多5邻居，双向互引/单向提及箭头区分，可点节点换焦点；完整文字备选取自全量显式链接，另给被引最多与孤儿/未解析），仍保留 Obsidian 导出说明；不从想法线索/语义猜测造边，草稿不入图；正文双链/反链可点击跳转；分组按页面/项目/标签派生时保持原规则与可读化约束 | 范围 |
| 14 | 知识库导出与投影 | 统一 `renderObsidianPage` + manifest 增量导出；未变跳过、手改默认不覆盖并备份、merge 可回收旧投影；单页导出是整包导出子集；显式非空目录需 `merge:true` | 导出/同步 |
| 15 | 源配图与导出分离 | 源图统一存 `<工作区>/.continue-learning/assets/`，导出副本写知识库根 `assets/`；正文引用工作区相对路径，解析按多候选查找 | 迁移/导出 |
| 16 | 页面导航与路径进度 | P10 起知识库页面页签以「待审优先、已发布按最近更新」替代旧引用树（不再按引用派生列表层级）；详尽关系改在关系页一跳图与完整文字清单展示；路径支持阶段/章/节任意深度，完成度只统计叶子学习项，容器节点不计入分母 | 面板/进度口径 |
| 17 | 面板页面记忆与状态缓存 | 页面记忆按工作区目录写入 `localStorage`（不再按旧项目标签切分）；会话级缓存先渲染再刷新，作用域就绪同一帧解析目标页，不闪「启动」 | 面板体验 |
| 18 | 想法删除 | 追加 `idea_deleted` 墓碑记录，不物理改写 `ideas.jsonl`；需 `id + delete:true + confirm:true`，删除后列表/面板/计数隐藏 | 数据安全 |

以上 1–18 为项目决议；功能边界（四键、项目上下文、改/删、跳过、模式、逾期、导出、首次使用）见 §18。

### 17.3 版本约定与变更记录

**文档与项目版本保持一致**：同一条版本线、同一个版本号，不单独演进。

- 版本号遵循语义化版本：结构/契约/数据模型变更 → minor；补充与修正 → patch；预发布可用 `-rc.N`；
- 发布动作一次性完成：`package.json` → [CHANGELOG.md](../CHANGELOG.md) → 全部现行文档头（[DESIGN](DESIGN.md) / [ui-design](ui-design.md)）→ Git tag；
- 任何文档的版本号落后于项目版本，视为发布未完成；
- `0.x.y`：设计尚未稳定，minor 版本可能包含不兼容变更；`1.0.0` 起公开契约与数据格式稳定，破坏性变更须升 major 并附迁移说明；
- 每个版本在变更记录中说明版本、日期、主要变更与原因。

| 版本 | 日期 | 变更 |
|---|---|---|
| 0.6.7 | 2027-01-02 | 上下文与回执瘦身第一阶段：`cl_plan` 与 `cl_list_cards` 新增 `view`（默认 `full`，`brief` 过滤/省略长字段并在回执带回 `view`）；`cl_recall` 默认 `brief` 只回题面并标 `answerHidden`，`full` 回旧 220 字切片；`cl_context_brief` 超 300 字按整段句界省略并附 `omittedParts`。`cl_plan` 读写回执补齐 `view` 字段。不改调度、存储格式、错误码、依赖与工具协议 |
| 0.6.5 | 2027-01-01 | BUG-172 残余与 BUG-173 补丁：页签折叠进「更多会话视图」时 `/continue-learning` 命令与「切回对话」异步展开菜单按当前语言标签点中目标视图并保留旧回退；Windows DSH 0.4 WSL Layer B 的 POSIX cwd 统一映射到 `\\wsl.localhost\<distro>\...`，面板/输入框开关、状态/图片/开关路由与工具服务入口共用同一解析与守卫，未能映射时返回明确错误且不创建伪目录/假登记键。不改调度、工具协议、存储/导出/网络边界，无新增依赖 |
| 0.6.4 | 2027-01-01 | DSH 0.4 宿主适配补丁：兼容声明扩到 `>=0.2.1-rc.2 <0.5.0-0`，可选 peer 增加 `^0.4.0-rc.2`；新版无 `layout.openConversationView` 时由工作台通过当前会话的可见 `role=tab` 控件切到「持续学习」或「对话」，保留旧宿主方法；新版 `workspaces.list.getSnapshot().items` 成为缺 `cwd` 会话的反查来源，旧接口继续兼容。只改宿主接线/兼容声明，工具、调度、存储、导出和网络边界均不变 |
| 0.6.3 | 2026-12-30 | 知识库草稿完整只读详情与发布后视图纠偏：BUG-170 保留待审列表短摘要，点击草稿卡进入完整只读详情（新稿可读全文、更新稿可切换旧版，「在对话里继续完善」只填提示）；BUG-171 详情按响应实际 `page.status` 显示并纠正过期草稿视图记忆，列表刷新/轮询发现无待审稿后回到已发布，不再残留草稿预览；数据、发布语义与只读协议不变 |
| 0.6.2 | 2026-12-30 | 新可学口径透明化：共享 `describeTodayReason` 区分新卡额度未开放、今日新卡额度用完、库内待学空与每日总上限到顶，并在启动/今天屏显示今日新卡额度、每日总上限剩余、库内待学库存与实际可学账本；`/state.queue` 仅增只读 `newPerDay/remainingCap`，旧宿主缺字段不渲染。可学数公式、额度、调度、存储和导出协议均不变 |
| 0.6.1 | 2026-12-28 | 知识库阅读与检索体验补丁：界面字体收敛到工作台同一无衬线栈与统一字号层级；新增只读本地关键词搜索，覆盖已发布页与当前待审草稿的标题、标签、slug、正文纯文本，返回命中字段、排序分数与安全高亮摘要。新增同源只读 `POST /api/continue-learning/page-search`；不联网、不加依赖、不写学习数据或派生文件，不改页面事件与导出协议 |
| 0.6.0 | 2026-12-28 | 知识库阅读型工作台（P10）：待审草稿置顶可展开，已发布页进入独立详情；新增纯文本摘要、链接上下文、只读修订历史、关键词线索与一跳局部关系图；详情可带当前页进入关系图/健康并返回原文。只读派生与界面展示，不改页面事件、复习调度或导出协议；无新增运行时依赖 |
| 0.5.23 | 2026-12-26 | 对外文档口径校准：README、FEATURES、DESIGN 与 LEARNING-LOOP 的工具数对齐当前 41，README 单元回归 588、验收 66，隐私 FAQ 改为实际本地数据范围并移除已退休随记口径；仅版本元数据与文档，无运行时、数据、调度或依赖变化 |
| 0.5.22 | 2026-12-25 | 学习反馈减负：整套退休学习笔记子系统，停用 `cl_note` 与随记《学习笔记》镜像，旧文件/旧页先备份后清理；今日进展改为「新建卡 / 今天已回忆 / 新建知识页」，新建页按首次创建逻辑日计数。无新依赖，不改卡片、复习、FSRS、额度、目标、路径或其他知识页 |
| 0.5.20 | 2026-12-25 | 文案补丁：中英文 locale 简介与两版 README 开篇更新为「AI 学习伙伴」定位，README 单元回归数量校准为 584；启动页下一步进度单位统一为「学习项」。只改文案、元数据与文档，不改工具、数据、调度或运行行为 |
| 0.5.19 | 2026-12-24 | 会话工作区跟随与开关修复：新会话优先读取宿主传入的真实会话与工作目录，不再被旧会话、旧工作区绑定遮住或闪现上一会话统计，旧版宿主保留兼容回退；输入框「持续学习」开关改用当前会话与真实工作区提交请求并更新状态，不再误用旧会话记录，开关仍按工作区持久记忆。新增对应回归；无新增依赖、数据格式或调度变更 |
| 0.5.18 | 2026-12-24 | 发布校正：D06/D10/D11/D12/D14 回归改用进程本地时区构造边界并固定笔记时钟，覆盖 UTC 与负偏移时区；无运行时行为或数据格式变化，0.5.17 候选未发布到 npm |
| 0.5.17 | 2026-12-24 | 工作区与回忆口径补丁：一个工作区就是一个学习项目，固定只读显示当前工作区；今日、排期、目标、周月趋势、阶段回顾与回执按当前工作区统一计数，次数与去重张数分开，收尾区分自报感受与真实 FSRS 排期；面板、宿主回执、帮助、模型协议与中英文词典统一为中性事实措辞并同步公开文档。新增对应回归；无新增依赖或数据格式变更 |
| 0.5.15 | 2026-12-23 | 指引与数据口径补丁：路径完成度改为说明由 `cl_plan` 明确更新；设置页三个数字输入在失焦时校验并拒绝空值、非整数和越界值；调整目标时清理旧诊断，读取、写入、换序回执按当前目标绑定过滤，并补只读诊断路由回归；近 7 天汇总与日柱统一按 dayStartHour 划定日历窗口并排除未来记录；同步反馈及说明文案。新增对应回归，无新增依赖或数据格式变更 |
| 0.5.16 | 2026-12-23 | 发布校正：周摘要边界回归改用进程本地时区构造期望，覆盖 UTC 的 CI 环境；无运行时行为或数据格式变化，0.5.15 候选未发布到 npm |
| 0.5.14 | 2026-12-23 | 稳定性与口径补丁：修复无底图时背景 effect 自激导致的面板黑屏（BUG-165）；启动页有逾期时显示数量与说明；说明今日可学与待学总数；统一反馈/回忆程度等术语；今日、阶段回顾、周汇总与每日上限的统计按当前项目或日历边界计算。新增对应回归，无依赖/数据格式变更 |
| 0.5.13 | 2026-12-22 | 路径层级补丁：阶段、章节与下一步只按节点 id 的最长合法前缀表示层级（任意深度），`dependsOn` 仅作学习前置；修复单根误嵌套、章数/完成度分母与下一步落点（BUG-159）；新增前缀层级回归并更新既有夹具；无依赖/数据格式变更 |
| 0.5.12 | 2026-12-22 | 人本文案与队列显示补丁：交付已确认的「慢慢来，我陪你学。」定位与五条约定、locale/package 描述同步；`cl_today` 目标摘要新增本周去重张数与次数（BUG-163），逾期提示补为「其中逾期 N 张」（BUG-160）；新增周目标进度与逾期文案回归，无依赖/数据格式变更 |
| 0.5.11 | 2026-12-21 | 目标补丁：`cl_goal` 支持显式清除已有截止日期（省略保留、非法日期拒绝、统一「未设截止时间」文案，BUG-162）；已有目标时 `cl_goal({})` 改为只读查看完整目标，返回 `readOnly:true` 且无建目标引导，不改写目标配置/活动/最近项目（宿主统一 trace 除外），字段空值安全渲染并展示本周复习统计（BUG-164）；新增 `goal-clear` 与 `goal-readonly` 回归；无依赖/数据格式变更 |
| 0.5.10 | 2026-12-21 | 导出反馈补丁：修复 `cl_page_export` 零写入误报「导出完成」并按真实写盘清单报告（BUG-161 关联 ⑫）；面板导出按钮增加「导出中…」状态与结果 toast，零写入提示「无需导出」、有写入仍提示「已导出到」；新增 15 条回归；无依赖/数据格式变更 |
| 0.5.9 | 2026-12-19 | 对外定位文案校准为用户学习层、Agent 当教练；同步 README、中英文 locale、包描述与关键词；来源/判据口径与实现精确对齐；补 README npm 安装说明；无运行时逻辑变更 |
| 0.5.8 | 2026-12-19 | 修复知识页相对图片显示（统一取宿主 workspace.dir，兼容会话对象无 cwd，BUG-157）；最新待审草稿按真实更新时间自动展开与刷新，轮询不覆盖手动收起或切换（BUG-158） |
| 0.5.7 | 2026-12-19 | 修复 npm 精简后的详情页声明与开发脚本失效；知识页导出改为同源字面量 fetch，消除市场静态扫描「联网访问」误报；开发命令改为直接调用 |
| 0.5.6 | 2026-12-18 | npm 包精简为运行时必需文件：移除公开文档/截图与 `./docs/*` 导出，README 文档与截图链接改为 GitHub 绝对地址 |
| 0.5.5 | 2026-12-18 | 面板状态与页面记忆修复、npm 可信发布（OIDC）、公开文档口径校对与发布体系完善 |
| 0.5.4 | 2026-12-17 | 面板健壮性修复：知识页状态单标签、页面记忆按工作区/项目绑定并同步解析、切换会话保持缓存状态；补充真机截图与开源社区规范/CI |
| 0.5.3 | 2026-12-17 | 文档与发布体系完善：[README](../README.md) 价值叙事与设计哲学、设计/定位/方法论文档更新、发布清单与截图物料；补充 Python 伪代码按需沉淀指引 |
| 0.5.2 | 2026-12-17 | 正式发布：先学再回忆闭环、路径三级与章/节、知识页树形与真机截图、想法删除、源配图与知识库导出分离 |
| 0.5.1 | 2026-12-14 | 首个公开版本：核心闭环、本地存储、FSRS 调度、知识页与导出、检索与评测、工具可靠性约定 |
| 0.5.0 | 2026-12-14 | 全量文档整理：面板 v5 九屏、42 工具、知识库/知识图谱与测试/发版文档四件套对齐 |

0.5.4 之后的 0.5.5 / 0.5.6 / 0.5.7 已固化文档一致性修正、npm 包精简与 0.5.7 的打包/面板细节修复。

---

### 17.4 设计主题索引

核心设计主题及其在本文中的位置，便于查阅。

| 主题 | 位置 | 状态 |
|---|---|---|
| FSRS 选型、四键映射、0/5 口径 | §6.1/§6.3/§18.1 | 已实现 |
| LLM-wiki 式页面层（原子页、草稿、维护循环、合并、反链、来源锚点） | §4.6（含设计依据）/§8.6 | 已实现 |
| 知识管理原则（写给自己、孤卡不建、收件箱） | §4.6/§10 | 已实现 |
| 教学法菜单（复述/对比/例题/苏格拉底/概念图） | §6.7/§8.2 第 20 条 | 已实现 |
| 复习状态启发式粗判（兼容字段 `mastery`，不是记牢程度）、常回看线索集合、置信度校准（参考，不代表记牢） | §4.3/§9.1 | 已实现（只读派生视图，不新增表；不输出记牢程度或记牢率） |
| 心理学与人文关怀 | §8.3/§8.4 | 已实现 |
| 哲学姿态（正-反-合、证伪、知行合一、控制二分等） | §8.7 | 已实现 |
| 学习目标与计划 | §9.1/§10/§15 M1 | 已实现（`config.goals` + `cl_settings_set`） |
| 统计与预测（热力图、到期预测） | §9.2/§10/§15 M3 | 已实现（只读派生） |
| 遗忘曲线 UI | §9.2/§10/§15 M3 | 未实现；待优化候选（未排期、未批准实施） |
| 串讲 / 今日视图 | §8.2 第 19 条/§10 | 已实现 |
| 概念图、知识图谱 | §4.6/§15 M5 | 关系由链接派生；工具输出 Mermaid/`graph.md`，面板展示关系数据与可点击行，提示导出后用 [Obsidian](https://obsidian.md/) 查看图谱 |
| RAG、联网检索 | §1.2/§13 | 不做（插件运行时不发网络请求） |
| 读宿主内容（会话/编辑器/工作区） | §8.2/§13 | 不做（只记路径与标题） |
| 场景化内容（代码题、专项练习） | §15 | 暂未纳入 |
| 导入与引用（文档/笔记） | §12/§15 M5 | 已实现（Obsidian 导入只产候选卡；`cl_reading_add` 只把摘录追加到页面草稿） |
| 知识库导出与 Obsidian 兼容（OKF、manifest 增量、冲突保护、单页导出子集） | §12/§15 M4 | 已实现 |
| 想法板与删除接口 | §8.9/§15 M6 | 已实现（四态看板 + 追加删除记录） |
| 学习闭环、目标、路径三级与沉淀 | §15 M6 | 已实现（`config.goals`、`plan.json`、页面/想法沉淀；完成度只计叶子） |
| 检索、上下文快照与离线评测 | §15 M7/§19 | 已实现（BM25+向量混合检索；recall@k ≥0.8、κ ≥0.6） |
| 面板页面记忆与状态缓存 | §10/§15 M3 | 已实现（按工作区::项目记忆；切换会话不闪「读取中…/启动」） |

## 18. 功能边界决议

本节把骨干之外、实现前必须拍板的边界收口；每条给决议、落地位置、验收方式。实现如与本节冲突，以本节为准并回写。

### 18.1 四键与 0–5

- **决议**：界面固定四键（没想起来 / 想起了一部分 / 想起来了 / 太熟了）= 内部 1/2/3/4；0（完全忘记）与 5（能展开教别人）只由 agent 判定使用，并在当次回复说清"这次按 0/5 记"；界面不新增档位。
- **落地**：§6.3、[ui-design §5](ui-design.md)；`ReviewLog.rating` 仍记 0–5。
- **验收**：脚本断言四键只写 1–4；0/5 只在 agent 显式覆盖时出现。

### 18.2 工作区与学习项目上下文（D06/D08/D13 最终架构）

- **决议（现行）**：**一个工作区 = 一个学习项目**。会话只用于定位工作区目录，不再解析或切换 project、不写会话绑定或最近项目、不问“在哪个项目”。工具读取始终覆盖当前工作区全部来源（含旧 `project` 标签记录）；写入一律归当前工作区保留键。`project`（省略/空串/`default`/任意旧标签）与只读汇总工具上的 `allProjects:true` 都只是兼容入参，不切换、不隐藏、不合并多项目；写工具传 `allProjects:true` 返回 `E_VALIDATE`，`cl_settings_set("project.default")` 同样不再可写。面板没有项目下拉/切换或跨项目覆盖层。旧字段仅来源元数据，不迁移、不归一、不改写、不用于量或统计切分。详见 §11。
- **已废止的原决议（历史）**：旧版曾采用「显式 `project` 优先；省略按会话绑定→目录名→`config.project.default`；不确定时问用户；项目下拉切换只影响后续请求」并记录会话→项目、项目→工作区绑定。该契约自 2026-12-24 起全部作废，仅保留为理解旧数据来源与历史变更记录；实现、提示词、面板与新文档不得再把它写成现行行为。
- **落地**：§11、§7.1、§8.1/§8.9、[ui-design §3](ui-design.md)；`src/hosts/dsh/index.mjs` 的 `resolveProjectFor`/`projectScope`、`src/core/config.mjs`、`src/core/contracts.mjs`。
- **验收**：同一工作区无论传什么旧标签/省略参数，读到的卡、额度、连续天数、7/14 天统计、导出与面板状态完全一致；旧记录不迁移不丢失；不同目录/工作区互不串味；写工具 `allProjects:true` 被拒；默认配置与设置页不再含/写 `project.default`。

### 18.3 改卡与删卡

- **决议**：不新增工具。`cl_add_cards` 加 `mode: create|update|delete`（默认 `create`）：`update` 只改 front/back/criteria/tags/source，不动调度字段；`delete` 写 `card_deleted` tombstone，幂等，需 `confirm: true`。页面下架用 `cl_page_review(action="delete", confirm=true)` 写墓碑，不硬删。
- **落地**：§7.1、§4.4 tombstone 不变量、§12.2。
- **验收**：`update` 不改变 due/评级；`delete` 后队列与导出不含该卡，重放仍保留 tombstone。

### 18.4 跳过、稍后、再来一遍

- **决议**：
  - 跳过 = `cl_next_card({skip:true})`：不写 ReviewLog、不计入 limit、本会话不再出、下次照常到期；
  - 再来一遍 = `cl_next_card({retry:true})`：同一张卡立即重出，不写日志，连续最多 2 次，之后按跳过；
  - 稍后/推迟：当前版本没有独立收件箱 snooze 工具；需要推后到期时由 agent 调用 `cl_reschedule`（超过阈值按 §19.8 先给提案并确认），不改写复习日志。
- **落地**：§7.1/§7.2/§7.3、§8.2 第 14–15 条。
- **验收**：跳过不产生事件；`retry` 只重出；改期工具只返回新排期，不改写历史复习日志。

### 18.5 四种模式的行为差异

| 模式 | 取卡范围 | 上限 | 允许行为 |
|---|---|---|---|
| 轻度 `light` | 只出到期卡，不出新卡（`newPerDay=0` 不影响本就不出新卡的范围，仍受每日总上限剩余约束） | 3 | 一句反馈；不展开讲解 |
| 标准 `standard` | 到期卡 + 当日新卡额度（按首次被回忆去重卡计；`newPerDay=0` 不出新卡；两者都受每日总上限剩余约束） | 8 | 一句反馈 + 来源；可追问一次 |
| 深聊 `deep` | 优先 1 张到期卡；只有无该复习旧卡且每日总上限还有剩余时才取 1 张新卡（不混出；`newPerDay=0` 仍保留此例外） | 1 | 允许展开讲解、举例、追问；可起草页面，但发布仍须审阅 |
| 新学 `new` | 只出 `state=new` 的新卡（可配合 `nodeId`/`tags` 限定范围），不混旧卡；`newPerDay=0` 或额度用尽不出新卡，同时受每日总上限剩余约束 | 1（默认，可配 `limit`） | 用于「先学一张 / 再来一张新的」；先学再回忆流程后用 `cl_start_session({mode:"new"})` 出刚收的新卡 |

- **落地**：§8.2 第 16 条、[ui-design §4](ui-design.md)、`src/core/queue.mjs`。
- **验收**：四种模式各跑一轮，取卡范围与上限符合表；新卡额度、每日总上限与可学数按整个当前工作区（§9.1 三约束取小）计算，额度/总上限耗尽或库内无新卡时说明真实原因而非硬出题。边界复验：`dailyCap` 按回忆记录计（含首学/旧卡/想再确认后的再次回忆，不按卡去重，剩额同时约束旧卡与新卡）；`newPerDay` 按当天首次被回忆的去重卡计而非新建数、不结转；`newPerDay=0` 时标准/轻度/new 不给新卡，深聊仅在无该复习旧卡且有总上限余额时例外取 1 张；修改日界/上限/新卡数后行为与帮助随之变化，不依赖默认 4/20/5。

### 18.6 逾期口径

- **决议**：`due.total` 含逾期；`overdue` 是其中的子集。今日屏以「有 N 张旧卡逾期，不催，回来就好」弱提示并展示逾期数字，不主动弹窗、不施压；启动屏有逾期时同时显示逾期数量，首格标签允许换行以保留窄屏可读性，并以中性文案说明它表示按你设置的一天开始时间算、排期早于今天且还没复习的旧卡，不是没想起来或落后，也不用赶（0 逾期不显示）；`cl_coach_status` 与 heartbeat 同口径。
- **落地**：§9.1、[ui-design §4](ui-design.md)、`client.js` 今日屏与启动屏。
- **验收**：造两张逾期卡，queue 与 heartbeat 数字一致。

### 18.7 导出、导入、只读、删除

- **决议**：导出包结构与导入规则见 §12.1；只读 = 所有写工具 `E_READ_ONLY` + UI 横幅、四键禁用；删除学习记录 = 按卡批量 tombstone + 备份，reviews 保留审计、导出可排除；页面下架用 `cl_page_review(action="delete", confirm=true)` 写墓碑。
- **落地**：§12、§13、[ui-design §11](ui-design.md)。
- **验收**：导出→导入→重放一致；只读下无写盘；删除后重放保留 tombstone。

### 18.8 首次使用

- **决议**：新工作区首次真正使用时才惰性创建 `.continue-learning/`（未启用时只给启用入口，不提示初始化）；空库启动屏主操作「开始学习」，并提供「调整目标/开课向导」；首张卡建好后 agent 立即邀请复习（"已经记下，现在过一遍？"）；首轮收尾必须给 seed。M0 验收包含"空库 → 建 1 卡 → 复习 → 落盘"。
- **落地**：§8.2 第 18 条、[ui-design §3](ui-design.md) 空态、`client.js` 启动/未启用态。
- **验收**：空库全流程走通；未启用工作区不创建状态目录。

### 18.9 学习内容的两大块（知识 / 项目）

- **决议**：学习内容按来源与产物分两类——**知识学习**（概念/方法，产物是知识页与想法）与**项目梳理理解**（结构/数据流/取舍，产物是理解页与代码地图）。闭环九步、对照与调度完全复用，差别只在诊断与计划模板。
- **暂不做**：`cl_goal.kind` 开关与项目模式的模块级诊断/计划模板，留待后续版本评估。
- **落地**：现状靠 agent 按内容判断模板；项目模式可先用 `cl_code_map` 产出模块清单，再用 `cl_plan` 组织阶段/章/节路径。

---

## 19. 检索、评测与工具可靠性

### 19.1 本地检索（cl_recall）

- 目标：让 agent 在对话里找回"以前学过 / 写下的原话与出处"，不联网、不引入运行时依赖。
- 分块：卡片整卡（front + back + criteria）；页面只检索已发布正文（标题 + 正文 + 标签），按页整段。
- 索引：内存倒排表；中文按单字 + bigram，拉丁词 / 数字按词；每次按当前状态重建（卡片量级 ≤ 数千，重建成本可接受），不做持久化索引。
- 排序：BM25（k1=1.2，b=0.75）；向量路由可插拔：`identity`（稀疏词频）与 `hashed`（FNV-1a 双哈希投影到 256 维、L2 归一化），后者是"无模型的向量检索"基线；混合 = BM25 与向量两路 RRF 融合（k=60）。真 embedding 属"可选升级"，不在默认路径（B2 不联网、不新增依赖）。
- 输出：id、kind、文本、来源（卡片 source / 页面 slug）、score/bm25/vector；默认 `view:brief` 只回卡片题面并标 `answerHidden:true`（不把 `back`/`criteria` 整段返回），页面仍沿用旧 220 字摘要片段；`view:full` 回卡片旧 220 字切片（页面两种视图一致），并附 `view` 与 `hint` 提示需要全文时显式切换；agent 负责最后的重排与引用。
- 评测：`hit@k` / `MRR@k` / `nDCG@k` 在 core 层提供，供测试与 `scripts/judge-eval.mjs` 使用。
- 边界：只读；不做 ANN / 向量库；不解析宿主内容；不跨工作区。

### 19.2 上下文快照（cl_context_brief）

- 会话开场一次，≤300 字：到期 / 新卡 / 建议张数 / 分钟、目标倒计时、下一步单元、上次卡面（截断）、常卡、连续天数与本周复习数。
- 目的：替代"每轮重读状态"的上下文工程；超出预算时按整段句界省略（多段时累加可放入的整段并附 `omittedParts` 计数与提示查看 `cl_today`/`cl_stage_review`；首段单独超预算时走句末截断兜底），不硬切半句，正文始终 ≤300 字。
- 只读；口径与 cl_today / cl_stage_review 一致（复用同一批 core 函数）。

### 19.3 工具调用 trace

- 每次工具执行落一行 `runtime/tool-trace.jsonl`：`{at, tool, ms, ok, code, error}`；best-effort，写失败不影响工具本身。
- 状态接口返回 `toolTrace`：总调用数、错误率、p50/p95、按工具、按错误码、最近 5 条错误；面板健康页的"错误与延迟"卡只在开启调试 UI 日志时只读展示。
- 边界：工作区级、不入库（`.gitignore`）；不记参数原文（仅运行日志记截断参数）。

### 19.4 对照一致性评测

- `ruleJudge` 仅作**基线**：按判据关键词覆盖率映射 0–5；真实对照仍由 agent 做。
- `evaluateJudge`：人工对照 vs judge 的 Cohen κ、一致率、混淆矩阵；`renderJudgeReport` 生成可贴文档的 Markdown。
- 样本 fixture 放 `test/fixtures/judge-set.jsonl`；`scripts/judge-eval.mjs` 输出报表，κ ≥ 0.6 才算"可参考"。

### 19.5 工具可靠性约定

- 超时：工具本身不设超时（执行控制由宿主负责）；长任务由 agent 侧控制，避免在单个工具里做大规模重算。
- 重试：只对**幂等读**重试；写操作不自动重试，重复调用由 id 幂等与状态机拦截（同一会话重复记录回忆程度会被 `E_STATE` 拒绝）。
- 幂等：所有写事件带 id，重放去重；`cl_reschedule` 等可重复调用且结果不变。
- 失败注入：`test/reliability.test.mjs` 覆盖 trace 写失败、坏日志行、空库、异常分块、重复记录回忆程度、κ 的非法输入。


### 19.6 判据分级

- 判据条目支持可选前缀「必答：」「加分：」（中英文与半角冒号均可）：`criterionLevel(text)` → `{level, text}`，`parseCriteria(criteria)` → `{required, bonus}`。
- 不带前缀按必答处理；空条目忽略；`ruleJudge` 匹配前先去前缀，避免「必答」字样白送分。
- 面板与知识页展示判据时按同一规则拆分展示（必答 / 加分）。

### 19.7 常回看视图诊断

- `cl_errors` 在 `byType` / `byTag` / `byCard` / `suggestions` 之外补充：
  - `byTypeShare`：窗口内想再确认的回忆记录中各回忆线索的构成占比（分母为想再确认的回忆记录条数；缺回忆线索按未知处理、不推断，已标回忆线索占比合计可低于 100%，保留 3 位小数）；`byTagShare`：**标签命中率，不是构成占比**——分母同样是想再确认的回忆记录条数，同一张卡的多个标签各命中一次，合计可超过 100%，保留 3 位小数；面板同时展示 `byTag` 的命中次数与 `byType` 的事件计数；
  - `trend`：`{last7, prev7, direction}`，最近 7 天与前 7 天窗口内想再确认的回忆记录条数对比（不是卡数或占比）；
  - `nextStep`：无想再确认→按节奏继续；有反复回想不起来→先处理反复回想不起来的卡；否则按占比最高回忆线索给练法（概念 / 步骤 / 边界 / 表达）。
- 只读派生，不写盘、不自动改卡。

### 19.8 高风险改动确认

- `cl_reschedule`：一次改期张数 > `RESCHEDULE_CONFIRM_THRESHOLD`（5）且未带 `confirm: true` 时，返回 `{proposal: true, requiresConfirm: true, count, items, due, summary, message}`，不写盘。
- `cl_plan`：本次 `nodes` 数 > `PLAN_NODE_CONFIRM_THRESHOLD`（3）、或 `nodeId` 的 `status === "archived"`、或任一节点的 `status === "archived"` 且未带 `confirm: true` 时，返回提案（含当前/新增/更新节点数、状态变化、目标变化与原因），不写盘。
- `cl_page_review`（publish/reject/delete）、`cl_page_merge`、`cl_add_cards` 的 delete、`cl_ideas` 的 delete、`cl_import` 写盘、`cl_settings_set` 敏感项（如 `readOnly=true`）均要求 `confirm: true`；未确认不写盘。
- 参数 schema 中对应 `confirm` 声明为 boolean，并在工具描述写明「提案不写盘」。

### 19.9 工具描述与学习协议

- 41 个 `cl_*` 工具统一用 `TOOL_GUIDES` + `buildToolDescription(base, guide)` 生成四段式描述：何时用 / 何时不用 / 返回 / 示例。
- 协议文本补充：落库前自检、先学再回忆（新内容先导读/示范/理解确认，确认后再建卡，禁止只聊不建卡）、四模式取卡（含 `new` 只出新卡）、两段式复习、高风险确认（提案 → `confirm:true`）、子代理并行（提取要点出处，不传原文）、代码执行交宿主、知识页图示与知识库导出/健康检查约定。

### 19.10 离线评测与 trace 报表

- `scripts/eval.mjs` 输出在原有评测结果上增加 `toolTrace`（`summarizeToolTrace`，默认最近 5000 行）。
- `scripts/trace-report.mjs [stateDir]`：读取工作区 `runtime/tool-trace.jsonl` 并打印 summary（总调用/错误码/按工具错误率与 p95/最差组件）。
- `scripts/eval-offline.mjs`：运行检索黄金集（`test/fixtures/recall-set.json`）与对照要点一致性评测；`src/core/eval-offline.mjs` 提供 `evaluateRecall`（recall@k / MRR@k / nDCG@k）与 `runOfflineSuite`（门槛：recall@k ≥ 0.8、κ ≥ 0.6）。
- `test/improvements.test.mjs` 与 `test/offline-eval.test.mjs` 覆盖以上回归。

## 附录 A：参考

> 下列文献与工具仅作为设计依据或对照阅读，插件运行时不联网、不调用其中的外部服务；认知科学结论只作为调度与交互取舍的参考方向，不等同于对学习效果的承诺。

### A.1 间隔重复与调度算法

- Xi, J., et al. (2022). A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling. *Proceedings of the 28th ACM SIGKDD Conference on Knowledge Discovery and Data Mining (KDD '22)*.
- FSRS 算法说明与开源实现：[fsrs4anki](https://github.com/open-spaced-repetition/fsrs4anki)（含算法 wiki 与参数说明）。
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)：本插件唯一的运行时调度依赖，负责 FSRS 状态更新与间隔计算；本插件在此之上只做回忆程度映射、每日额度与展示口径。
- Ebbinghaus, H. (1885/1913). *Memory: A Contribution to Experimental Psychology*. Teachers College, Columbia University.（遗忘曲线与间隔复现的早期实验基础）
- Anki Manual: FSRS 与牌组调度选项（https://docs.ankiweb.net/ ，用于核对调度术语与用户心智对照）。

### A.2 提取练习、间隔与交错

- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. *Psychological Science*, 17(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Karpicke, J. D., & Roediger, H. L. (2008). The critical importance of retrieval for learning. *Science*, 319(5865), 966–968. https://doi.org/10.1126/science.1152408
- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354
- Rohrer, D., & Taylor, K. (2007). The shuffling of mathematics problems improves learning. *Instructional Science*, 35(6), 481–498. https://doi.org/10.1007/s11251-007-9015-8
- Bjork, R. A., & Bjork, E. L. (2011). Making things hard on yourself, but in a good way: Creating desirable difficulties to enhance learning. In M. A. Gernsbacher et al. (Eds.), *Psychology and the Real World* (pp. 56–64). Worth Publishers.（§6.7 必要难度与交错练习的依据）
- Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques: Promising directions from cognitive and educational psychology. *Psychological Science in the Public Interest*, 14(1), 4–58. https://doi.org/10.1177/1529100612453266
- Hattie, J., & Timperley, H. (2007). The power of feedback. *Review of Educational Research*, 77(1), 81–112. https://doi.org/10.3102/003465430298487（§4.3/§8.3 反馈与常回看复盘的设计参考）

### A.3 知识组织、页面与互操作

- Ahrens, S. (2017). *How to Take Smart Notes: One Simple Technique to Boost Writing, Learning and Thinking*（卡片盒笔记法与原子页、链接组织的实践来源）。
- [Obsidian Help](https://help.obsidian.md/)：`[[wikilink]]`、反向链接与本地知识库组织方式；本插件导出的 OKF 页面包以可在 Obsidian 中直接打开和连线为目标。
- [Mermaid 文档](https://mermaid.js.org/)：`cl_graph` / `graph.md` 的概念图输出语法。

### A.4 宿主与工程依赖

- Agent 宿主官方文档：插件挂载、工具注册、状态路由与面板 API；实现以宿主实际版本为准。
- Cordis 插件 API（Agent 宿主运行时）；插件生命周期与配置注入遵循宿主约定。
- Node.js 标准库（`node:test`、`node:fs`、`node:path` 等）；测试不联网、不依赖构建步骤。
