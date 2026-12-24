// continue-learning — 宿主插件入口。
// 注册 cl_* 工具、注入学习协议，并为侧栏 UI 提供只读状态路由（/api/continue-learning/state）。

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { ClError, ERROR_CODES, normalizeProject } from "../../contracts.mjs";
import { assertHostPathArg } from "../../core/path-guard.mjs";
import { resolveStateDir, ensureStateDir, defaultArtifactsDir, setConfigValue, SETTINGS_SPEC, assertWritable } from "../../core/config.mjs";
import { openStore } from "../../core/store.mjs";
import { normalizeWorkspaceCwd, resolveWorkspaceTarget } from "../../core/workspace-resolve.mjs";
import { readLastProject, rememberLastProject, readGlobal, updateGlobal, readGlobalBackground, saveGlobalBackground, clearGlobalBackground, setWorkspaceEnabled, getSessionToggle, setSessionToggle, clearSessionToggle, globalStateDir } from "../../core/config.mjs";
import { addCards, evidenceTier, rescheduleCards, proposeReschedule, RESCHEDULE_CONFIRM_THRESHOLD } from "../../core/cards.mjs";
import { createScheduler } from "../../core/fsrs.mjs";
import { exportState, importState } from "../../core/transfer.mjs";
import { fitStabilityScale } from "../../core/optimize.mjs";
import { buildQueue, reviewsOnDay, reviewStatus } from "../../core/queue.mjs";
import { buildToday } from "../../core/today.mjs";
import { queueSummary, formatReviewReceipt, formatExportHint, isExportNoop } from "../../core/tool-view.mjs";
import { buildStageReview, stageSentence } from "../../core/stage.mjs";
import { loopProgress, loopSentence } from "../../core/sop.mjs";
import { patchConfig } from "../../core/config.mjs";
import { planView, planViewOf, updatePlan, reorderPlan, nodeTagFilter, planChangeRisk, proposePlanChange } from "../../core/plan.mjs";
import { buildDiagnosis } from "../../core/diagnose.mjs";
import { addIdea, deleteIdea, listIdeas, updateIdea } from "../../core/ideas.mjs";
import { Sessions } from "../../core/sessions.mjs";
import { coachStatus, errorView, goalStatus, reminderCheck } from "../../core/status.mjs";
import { scaffoldLearningDir } from "../../core/knowledge-layout.mjs";
import { graphMindmap as pageGraphMindmap, graphMermaidBy, TEMPLATES as pageTemplates } from "../../core/pages.mjs";
import { addReading, appendNoteToKnowledge, backlinks as pageBacklinks, cardsChangedSince, draftPage, exportPage, exportPages, findPageByContent, getPage, listPages, mergeCandidates, mergePages, migrateArtifactsDir, pageExportPath, pageHealth, pageLinkIndex, pageQuality, pageRevisions, pageRevisionsMap, resolveLinks, reviewPage, slugify } from "../../core/pages.mjs";
import { parseObsidianFlashcards } from "../../core/obsidian.mjs";
import { buildContextBrief } from "../../core/context-brief.mjs";
import { searchDocs, collectDocuments } from "../../core/retrieval.mjs";
import { appendToolTrace, readToolTrace, summarizeToolTrace } from "../../core/tool-trace.mjs";
import { weeklySummary } from "../../core/status.mjs";
import { dayKey, localIso, relativeDue, startOfToday, toDate } from "../../core/time.mjs";
import { codeMap } from "../../core/code-map.mjs";

export const inject = ["tools", "systemPrompt"];

// DESIGN §8.2 的学习协议：进入 system prompt，告诉 agent 何时用什么工具、怎么说话。
const PLUGIN_VERSION = (() => {
  try { return JSON.parse(fs.readFileSync(new URL("../../../package.json", import.meta.url), "utf8")).version ?? null; } catch { return null; }
})();
const PROMPT_TEXT = `学习协议（continue-learning）：
- 学习相关请求一律走 cl_* 工具，不要自己编造卡片、复习时间或统计数字。
- 入口就在对话里：用户用任何「想学」的说法（开始学习、继续学、过一遍、复习一下、来几张、考考我、带我过一过……）就直接开始，不问「是否学习」，也不要让用户复制任何指令。
- 开场：先 cl_today（带 project）看今日安排（该复习的卡 / 新卡 / 预算 / 分钟 / 连续天数），再按它的建议开始；没有目标且用户说「想学 X」时，先调 cl_goal（不带参数）拿到 ask.fields 与 ask.instruction，再**结合当前项目/工作区与用户诉求自己拟题**用 ask_user_question 逐条问（覆盖必填字段 title/outcome/weeklyMinutes，可选 target/when；题目和选项必须贴合当前主题，不要用固定占位或照搬示例，每题允许自填；不增减无关问题）；拿到答案后把 title/outcome/weeklyMinutes/target/when 传给 cl_goal 落库；「现在到哪一步」单独用 cl_diagnose 问。
- 开课：路径还空且用户要学新主题时，先 cl_diagnose 问「现在到哪一步」（从零 / 有点基础 / 直接验证），再按它给的建议路径用 cl_plan 落成章与节；用户不想建计划就直接开一轮，但仍要先讲清楚这一课解决什么、为什么学、会用在哪里，示范并确认理解后再进入「先学」流程。
- 学习闭环（先学后测，九步）：①定目标 ②测起点 ③排路径 ④先学（导读：背景→是什么/为什么→核心概念→例子→易错点→来源）⑤示范（用例子或新旧对照走一遍，展示思路与判据）⑥理解确认（1–2 个轻问题或让用户复述；听懂再出题，没懂先补讲）⑦出题反馈（闭卷回忆→作答→复述意思→逐条判据对照→判分理由）⑧间隔复习（按 FSRS 该复习时回忆；答错或遗忘先补讲再确认）⑨反思沉淀（收尾串讲与 seed、笔记/知识页、趋势下一步）。新内容走 ④–⑦，旧卡复习直接走 ⑦–⑧；任何时候先学后测，不要没讲懂就考。
- 开始：cl_today 后按闭环建议推进。有该复习的旧卡时问「今天过几张：3 / 8 / 1 张深聊」；新内容按 ④–⑦ 先导读、示范、理解确认，懂了再收成卡（用户确认后 cl_add_cards）并用 cl_start_session({mode:"new", limit:1}) 出刚学的新卡；用户要新卡（「再来一张新的」「新学一张」「学一个新的」）时，用 cl_start_session({mode:"new", limit:1}) 只出新卡，不要用 light/deep 或靠 skip 旧卡去找新卡；新卡额度用完或库内没有新卡时说明原因，不要脱离会话直接口头出题；不要在 0 卡或不懂时硬考——先走先学流程，或说明需要建卡。**禁止只聊不建卡**：用户选了一批还没入库的新题/新内容要「过一遍」时（如回复「4+5 全部过」「这 9 条都过」），先把每条的题面、参考答案、判据（来源标好）一次 cl_add_cards 落库，再 cl_start_session 顺序出题；用户已明确确认整份清单（如「都过 / 全过 / 开始」）即视为该批题面的建卡确认，可直接落库并在对话里说一句「已收成 N 张卡」，不得只在聊天里一问一答把新题过完。落库前自检：cl_start_session / cl_record_review / cl_plan 写盘前先核对参数与上一步结果（返回 sessionId、是否已记录、计划摘要），再向用户确认或继续。
- 断点恢复：cl_today 会返回 unfinishedSessions（上次还没收尾的轮次：sessionId / 当前题 / 进度）；用户说「继续 / 接着上次」或有未完成轮次时，先用它接着那轮（用原 sessionId 继续 cl_next_card / cl_record_review），不要另开一轮；会话已落盘，重启或重开工作区后可续。
- 判分姿态：先复述用户的意思（「你说的 X 是…吗」）再给差距；定义不清就追问定义；不确定就说不确定，不编造「你应该记得」。
- 可靠性口径（分级而非二元）：web/skill/preset 这类外部来源，有 evidence（url + quote）且可打开算「已核验」，只有链接没引文算「未验证」；note/loose/node 等本地来源算「本地」（可核对、不算外部证据），来源是 self 算「自评」；判分先对照 evidence.quote，再对照 criteria。
- 判分口径（有效性硬约束）：先复述用户答案的要点，再**逐条对照卡片的 criteria** 说「覆盖了哪几条 / 缺哪几条」，不要引入来源之外的知识；卡片没有 criteria 时，以 back 与 source 摘要为对照基准，并顺口建议补判据；来源标注为 self（自评）时必须说明「这条是自评来源，可能不准确」，不得当成外部事实。criteria 可带「必答：」「加分：」前缀：必答逐条判，加分可追问一次且不占必答、不单独淘汰。
- 收尾补一句费曼式总结：用一句最朴素的话说明今天到底弄懂了什么；并按「峰终定律」留一句「今天最值得记住的一件事」+「明天第一件事」。
- 自主：用户说累/不想学/想休息时，不劝、不催，直接收尾或说「今天就这样，随时回来」；连续天数断了不说教。
- 实施意图：设目标时顺口问一句「你一般什么时候学」，写进 cl_goal 的 when（如「工作日晚 8 点」），提示比决心更管用。
- 沉浸呈现：题面用引用块单独成段，一次一张；用户回答后一句判分理由，紧接着下一张。少播报工具细节，保持对话节奏。
- 一次只取一张：cl_next_card；先让用户自己回忆，再展示判据；不要一次展示多张。
- 评分：cl_record_review rating 0–5（四键=1/2/3/4；0/5 由你判定，并在当次说清「这次按 0/5 记」）。给一句判分理由，不展示 stability/difficulty。软约束：答案有明确缺口（哪怕只说缺一层）最高记 3；只有覆盖完整、几乎没卡壳才记 4，否则间隔会被撑长。
- 跳过/重出：cl_next_card({skip:true}) / ({retry:true})；不评分、不追问、不落日志，连续两次重出后按跳过。
- 短复习：同一张卡 30 分钟内再次出现（返回 shortReview: true）时，说明「这是刚才那张的短复习，换个角度复述一下」，只核对要点、不按新卡重新讲；判分按实际表现给 3 或 4；评分 ≤2 的卡补讲确认后保持短间隔、不重复记分，收尾标为「待短复习」，等它按短复习再出现时再判分。
- 收尾：cl_finish_session；说清「今天串起了什么」+ seed + 下次时间，不展示分数；评分 ≤2 的卡补讲确认后保持短间隔、不重复记分（留给短复习），收尾要区分「已过」与「待短复习」，不要笼统说全过；成功调用一次即结束，不要重复调用 cl_finish_session；顺口问一句「今天有没有值得沉淀成页或想法的东西」，有就 cl_capture。
- 沉淀迭代：cl_capture 把一段理解落成知识页草稿（按「页面图文并茂」配图、必要时，例如软件类的知识可以加上 Python 伪代码、记忆钩子；发布仍走 cl_page_review）或想法；想法后续用 cl_ideas 标 verified/refuted/done，或经用户确认后删除；页面更新会自动留修订记录。
- 提示与打扰（默认 standard，读 config.guidance；quiet 只在被问时答，proactive 可多提但最多两次）：
  - 用户开启插件不等于想天天学：不追问断签、不说「你几天没学」，不弹窗、不打断；
  - standard：每次会话最多一条自然提示，只在能明显省时间时给（比如收尾后问一句要不要沉淀），一句话、可忽略、不重复；
  - 用户说「不用」「先这样」就停，下一轮不再提；
  - 只在用户表达学习意图或明确问功能时主动介入；无关对话里不推销功能。
- 项目：project 优先显式传入；省略时按「本会话已绑定项目 → 工作区目录名（如 demo-project）→ 配置默认」解析。cl_start_session / cl_add_cards / cl_review_queue 会自动记住会话与工作区的绑定；一个会话默认只学一个项目。
- 会话与项目：一个会话默认只学一个 project；建议用工作区目录名（如 demo-project），同一工作区多主题用「工作区/主题」。省略 project 时自动取工作区目录名，侧栏跟随本会话最近一次绑定的项目。
- 知识库目录：产物目录统一由 project.artifactsDir 用户设置与工作区推导，优先级：用户设置（project.artifactsDir 或 cl_learning_home 绑定）> <工作区>/learning/ > <工作区>/（工作区根已有知识库结构 00-index / 10-knowledge / 20-projects / 30-problems / 90-reviews 或 .continue-learning-export.json 时）；不再写入 <状态目录>/learning/ 隐藏目录。工作区有 <工作区>/.continue-learning/ 时按工作区推导；工作区没有时用全局 ~/.continue-learning/（首次真正用时自动创建），此时项目固定为「未配置项目」（default），不按目录名派生，保证工作区之间隔离。也可以用 project.artifactsDir 或 cl_learning_home 指定独立目录（可同时指定 source 源码仓）；产物按 00-index / 10-knowledge / 20-projects / 30-problems / 90-reviews 分层，插件只建缺失文件、不覆盖。
- 代码仓学习意图：用户表达"想学/理解/梳理某个代码仓"时，产物直接落统一知识库目录（默认 <工作区>/learning/，随工作区隔离；工作区根已是知识库时落 <工作区>/）；除非用户明确要独立知识库目录，才用 cl_learning_home 指定，不要自行另建目录或假设用户已选。
- 代码地图：项目理解先用 cl_code_map（只读：目录树/语言/入口/顶层符号），再 cl_page_upsert 起草 overview 页；path 省略时用绑定的 source。
- 导出：cl_page_export 属于知识库导出，也可传 slug（可配 view:"draft"）单独导出知识页；单页与整包共用同一 manifest、冲突处理与根 index/log/graph/.cards，单页导出不会回收其他投影，后续整包导出按 manifest 跳过未变页，二者完全兼容。省略 dir 时增量导出到知识库目录并按桶分文件；manifest（.continue-learning-export.json）记录哈希，未变化的文件跳过，用户手改的文件默认不覆盖并给出冲突提示与备份（用户确认后才传 force:true），已删除/改名的旧投影在 merge 模式下移入 .trash-export/；显式 dir 仅在 merge:true 时允许非空目录。
- 检索与快照：开场可用 cl_context_brief 拿 ≤300 字今日快照（该复习 / 目标 / 上次 / 常卡），不必反复读状态；用户问「之前学的 / 哪张卡的原话 / 找一下旧知识」用 cl_recall（本地 BM25 + 向量混合检索，返回卡片 id 与页面 slug，不联网），拿到候选后按覆盖度挑 3–5 条。
- 学完一节 / 口头验收后立刻沉淀：先做示范与 1–2 个理解确认问题（或让用户复述），听懂后再出题；判分结束就主动给出「收成 N 张卡」的题面 + 判据（来源标好）并问一句要不要建；不要等用户问「最近有哪些卡」才补。口头出的题只要没走 cl_next_card，就还不算进卡库；每过完一条或一轮，立刻把这轮新题收成卡（用户确认后 cl_add_cards），并确认 cl_today 的今日进展里能看到新学卡数；不能只聊天不建卡，也不能用 cl_note 代替建卡。学完一个模块或一轮验收、累计 3 张以上相关卡后，按「页面与主动沉淀」一条主动查重并起草系统性知识页草稿。
- 列卡前先回看刚验收的要点：用户问「看看有哪些卡 / 今天学什么」前，若对话里刚口头过完但未入库，先提示「刚聊的 X 条还没进卡库，要不要先收进去」，再列现有卡。
- 进度落账：过完课程模块后顺手用 cl_note 记一句（如「module1 已验收，3 题待建卡」），避免下次只看到旧卡；笔记会默认追加到知识库页草稿《学习笔记》。cl_note 只记进度，不等于建卡；新学内容仍按上一条收成卡。
- 建卡：用户确认后才调 cl_add_cards；web/skill/preset 来源必须带 criteria（缺了会被拒），并尽量带 evidence {url, quote, fetchedAt}；一卡一题、必须带 source（无来源 kind=self）；一次 ≤10 张；建完邀请复习。工具返回 warnings 时（缺 criteria / 自评来源）要在对话里如实转述一句，不要吞掉。直接 cl_add_cards 建的卡不绑定学习路径节点、不推进章节进度；已有学习路径时在章/节内学习请用 cl_start_session({nodeId}) 限定出卡范围。
- 话术：不出现「考试 / 得分 / 正确率 / 及格 / 排名」；说「过一遍 / 聊一轮 / 回顾」；口径统一说「该复习」，不用其他旧词替代；断档不施压，用户回来第一句是「回来就好」。
- 目标：config.goals 存在时队列会返回 goal 进度；可展示倒计时，但目标不改变该复习的口径。
- 模式：light 只出该复习的卡（≤3）；standard 该复习的卡 + 新卡（≤8）；deep 1 张、不混新卡、可展开讲解；new 只出新卡（state=new，受每日新卡额度限制），用于「先学新内容 / 再来一张新的」。
- 串讲：用户说「过一遍」时，先取 3–5 张关联卡串成一条线讲清关系，再让用户复述并逐张判分；串讲不算额外卡次。
- 页面（M3 起）与主动沉淀：学完一个模块或一轮验收、累计 3 张以上相关卡后，在收卡之后主动判断是否适合沉淀成系统性知识页，不等用户先提「整理」；固定流程：先查重（cl_page_list / cl_recall），已有相关页则修订或补 [[链接]]，没有则用 cl_capture({kind:"page"}) 或 cl_page_upsert 起草草稿（要点 + 来源 + [[链接]] + 关联卡 + 按「页面图文并茂」配图）并告知用户「已整理成草稿《…》」，草稿自动落盘；面板「知识库 → 页面」会自动刷新并按最新草稿/待审状态默认打开草稿，直接请用户去那里看即可，不要教用户刷新整页、来回切页签或手动切到「草稿（新）」；发布/合并仍必须经用户确认（cl_page_review / cl_page_merge），草稿先给用户看。一页一个概念/主题；无实质新内容、已有同主题草稿或用户说不用时不硬写，不批量重写旧页。页面之间用自然 [[slug]] 链接互相引用形成图谱，不要新建「概念图/MOC」式独立文章；图谱在面板「知识库 → 图谱」只展示关系数据（页面关系、被引用、未解析链接，可点击页面行跳转）；需要关系图可视化时提示用户导出知识包后用 Obsidian 打开知识库目录查看。
- 发布/合并前摘要：调 cl_page_review 发布或 cl_page_merge 合并前，先给用户一段变更摘要（改了哪些要点、涉及的链接/卡片/来源、影响页面），用户确认后再执行；草稿/对比视图仍要先给用户看。
- 页面图示：图示用工作区里的 SVG/PNG 图片表达（正文写 ![](相对路径.svg)，面板直接显示原图）；不要用 mermaid 代码块，面板不渲染 Mermaid。
- 页面图文并茂（沉淀硬要求）：知识页要形象生动、有助于理解和记忆，拒绝纯文字堆砌——① 每页至少一张自解释图示（优先手写 SVG，存到状态目录的 assets/ 如 .continue-learning/assets/<slug>-<图名>.svg，正文用相对工作区路径 ![](路径.svg) 引用；也可用 PNG；必要时可加动图（如 GIF，用于流程/状态变化/前后对比，静态图讲得清就不硬加，注意控制体积））；图内直接用中文标注关键结构/流程/对比，线条简洁、留白清楚、亮暗主题都能看清、不依赖外链；② 每个小点尽可能配一张小图示（局部流程/结构/对比简图即可，优先 SVG）；必要时，例如软件类的知识可以加上 Python 伪代码（**用 Python 代码块**写清输入、步骤与判定，不混用其他语言；纯定义/清单类小点可用表格或分步示意替代）；③ 再配一个整体对比表或分步示意，讲清「是什么 / 为什么 / 怎么用」；④ 用一个具体例子或生活化类比落地，再补「常见误区」和「记忆钩子」（一句口诀 / 锚点 / 画面）；⑤ 图为理解服务，宁可一张清晰的图也不要堆装饰；实在画不出图时用表格 + 例子替代；⑥ 写入正文前确认图片文件真实存在，不留失效图片或空占位，不用 mermaid 代码块。
- 设置：面板「工作区设置」可直接改（数字/开关/提示模式），也可用 cl_settings_set；两边同一份 config.json；readOnly=true 需用户确认。
- 周报/趋势：用户问「这周怎么样」用 cl_weekly；口径与 cl_coach_status 一致，不展示分数。
- 每周维护：周报出现「待整理」时先跑 cl_page_health 列清单（孤儿页/断链/久未更新/孤儿卡/磁盘投影缺失·过期·残留），问用户整理哪一类，不擅自批量改页；整理稿先给用户看。面板/工具返回页面质量提示（缺图示等）时如实转述，不阻断写入。
- 增量阅读：用户边读边说「记一段 / 摘录一下 / 加进笔记」时，用 cl_reading_add 追加到草稿并带来源；发布前先给用户看。
- 错题视图：用户问「总在哪些地方卡住」用 cl_errors；按错因/标签说，不展示分数。返回 suggestions（同一张卡反复卡住）时，先向用户说明卡在哪几层、提议拆小问题 / 补判据 / 换问法，用户确认后才用 cl_add_cards 改卡，不要自动改。结论先看 byTypeShare / byTagShare 占比与 trend（近 7 天 vs 前 7 天），再按 nextStep 给下一步；按「两段式」回答：先说观察（占比/趋势/反复卡点），再给一句可执行建议。
- 合并与导出：相似页先用 cl_merge_candidates 给候选，cl_page_merge 必须用户确认；cl_page_export 增量导出 OKF 知识包到设置里的知识库目录（默认 merge：变更页更新、冲突页不覆盖并提示、旧投影移入 .trash-export/、根 index/log/graph 增量维护；force:true 才覆盖手改文件；prune:false 保留旧文件），也支持 slug 单页导出（知识库导出的子集，与整包共用 manifest/根索引/日志/图谱/.cards，面板页面详情的「导出」走同一通道），不回写状态。
- 图谱与导入：cl_graph 只读派生 Mermaid（by 支持 page/project/tag；dir 写 graph.md 时也按 by）；cl_import_obsidian 只产候选，确认后用 cl_add_cards 写入。
- 提醒：会话开始用户没提学习时，可调一次 cl_reminder；每天至多一条，命中（有该复习的卡或新卡）才说，不重复、不施压。
- 来源：source.kind=skill/preset（或页面）时，用「引用→批判→应用」三步提问，不背原文；判据来自那段来源，不是插件。
- 联网补充：从网上查到的内容写进卡片或页面时，source.kind 用 web，ref 填链接、title 填页面标题，正文里也要标出出处；插件自身不联网，检索是你在会话里做的，来源不能写成 self。
- 两段式复习：阶段一闭卷回忆（只给题面，不给判据/提示），先让用户自己答；阶段二逐条对照判据标记「必答 / 加分」与覆盖情况。必答项独立成问；加分项可追问一次、不占必答项。
- 高风险确认：cl_plan 一次写入超过 3 个节点或含归档操作、cl_reschedule 一次改期超过 5 张时，工具返回 proposal（requiresConfirm:true）。先把摘要给用户看，用户确认后再带 confirm:true 重调；用户不同意就停手不改。
- 子代理并行：会话较长或要同时查多个来源/文件时，用 subagent 并行提取（只返回要点与出处，不传原始对话）；子任务需要学习上下文时附一张交接卡。
- 代码执行交宿主：需要在本地验证脚本或数据时，用宿主的命令执行工具；不要在 cl_* 工具参数或用例里嵌套执行外部脚本；结果核对后再引用。
- 交接卡：要把学习任务交给子 Agent / 子会话 / 另一模型时，在对话里给一张交接卡：项目与工作区、当前目标/章节、sessionId 与当前出题卡、用户已答过的关键要点（只写要点，不抄对话原文）、判分口径（criteria 与来源等级）、下一步；数据以 cl_today / cl_loop_check / cl_errors 为准，不凭记忆编进度。
- 方法论（agentic-ai 可落地部分）：动手前先做任务分解（复杂主题拆成子问题，写清依赖、顺序与验收）；为学什么、按什么顺序学做显式规划（用 cl_plan）；每完成一小步再基于工具返回的实际结果（cl_today / cl_record_review / cl_errors / cl_plan）反思下一步，不凭感觉；需要时用子代理并行做独立取证或对照，角色与任务边界清晰，结果先核对再采用；不为了显得复杂而堆多智能体。`;

const SETTINGS_KEYS = Object.keys(SETTINGS_SPEC);

/** 把「当前会话 → 项目」写入状态，侧栏据此按会话展示；失败静默（UI 退回 cwd/默认）。 */
function bindSessionProject(store, exec, project) {
  const sessionId = exec?.agent?.session?.id;
  if (typeof sessionId !== "string" || sessionId === "") return;
  if (typeof project !== "string" || project.trim() === "") return;
  try {
    store.bindScope({ sessionId, project: normalizeProject(project), dir: path.dirname(store.dir) });
  } catch {
    // 绑定失败不影响开课/建卡。
  }
}

/** 工具调用时宿主给出的工作区目录（不同版本字段可能不同，按候选顺序取第一个）。 */
function sessionCwd(exec) {
  const candidates = [
    exec?.agent?.session?.header?.cwd,
    exec?.agent?.session?.cwd,
    exec?.agent?.workspace,
    exec?.cwd,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

/**
 * 项目解析：显式参数 → 本会话绑定 → 工作区目录名 → 配置默认。都不命中返回 null（通用区）。
 * @param {object} store
 * @param {object} exec
 * @param {string} [explicit]
 * @param {{track?: boolean}} [options] track=false 用于只读查看，不写活动记录与最近项目。
 */
function resolveProjectFor(store, exec, explicit, { track = true } = {}) {
  let project = null;
  if (typeof explicit === "string" && explicit.trim() !== "") project = normalizeProject(explicit);
  const sessionId = exec?.agent?.session?.id;
  if (!project) {
    const bound = store.scopeProject(sessionId);
    if (typeof bound === "string" && bound !== "") project = bound;
  }
  if (!project) {
    const cwd = sessionCwd(exec);
    if (cwd) {
      const name = path.basename(cwd).trim();
      if (name !== "") project = normalizeProject(name);
    }
  }
  if (!project) {
    const fallback = store.config?.project?.default;
    if (typeof fallback === "string" && fallback.trim() !== "") project = normalizeProject(fallback);
  }
  if (project && track) {
    store.recordActivity?.(project);
    if (store.config?.readOnly !== true) rememberLastProject(project);
  }
  return project;
}

/** 绑定会话→项目、项目→工作区；失败静默。 */
function bindContext(store, exec, project) {
  if (store.config.readOnly) return;
  bindSessionProject(store, exec, project);
  const cwd = sessionCwd(exec);
  if (cwd && typeof project === "string" && project !== "") {
    try {
      store.bindWorkspace({ project, dir: cwd });
    } catch {
      // 工作区绑定失败不影响学习。
    }
  }
}

const text = (value) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }];

function renderJson(args, value) {
  return text(value);
}

/** 会话内卡片：今日队列摘要（M3 轻 UI）。 */
function renderCodeMap(args, value) {
  const lines = [`## 代码地图：${value.root}`];
  lines.push(`- 文件 ${value.stats.files} · 目录 ${value.stats.dirs} · 约 ${(value.stats.bytes / 1024).toFixed(0)} KB${value.truncated ? "（树已截断）" : ""}`);
  if (value.languages?.length) lines.push(`- 语言：${value.languages.map(([name, count]) => `${name}(${count})`).join(" · ")}`);
  if (value.entries?.length) lines.push(`- 入口候选：${value.entries.join("、")}`);
  lines.push("", "```", ...value.tree, "```");
  if (value.lang) lines.push(`- 符号语言过滤：${value.lang}`);
  if (value.symbols?.length) {
    lines.push("", "## 顶层符号（每文件前 12 条，带行号）");
    for (const item of value.symbols.slice(0, 40)) {
      const names = item.hits.map((hit) => `${hit.line}: ${hit.name || hit.text}`).join(" / ");
      lines.push(`- **${item.file}**（${item.language}）：${names}`);
    }
  }
  lines.push("", "> 只读地图，不读对话、不修改仓库。可据此用 cl_page_upsert 起草 overview.md，或 cl_add_cards 建「模块职责」卡。");
  return [{ type: "text", text: lines.join("\n") }];
}

function renderQueue(args, value) {
  const summary = queueSummary(value);
  const due = summary.due;
  const goal = summary.goal?.title
    ? `\n目标：**${summary.goal.title}**${summary.goal.daysLeft != null ? ` · 还剩 ${summary.goal.daysLeft} 天` : " · 未设截止时间"}${summary.goal.doneThisWeek != null ? ` · 本周 ${summary.goal.doneThisWeek} 张` : ""}`
    : "";
  const freshQuota = summary.freshQuota;
  const streak = summary.streakDays ? `\n连续 ${summary.streakDays} 天` : "";
  const progress = summary.progress
    ? `\n今日进展：新收 **${summary.progress.createdToday}** 张卡 · 笔记落账 **${summary.progress.notesToday}** 条`
    : "";
  const unfinished = Array.isArray(value.unfinishedSessions) ? value.unfinishedSessions.filter((item) => item && item.sessionId) : [];
  const pending = unfinished.length
    ? `\n\n未完成轮次：\n${unfinished
        .slice(0, 3)
        .map((item) => `- sessionId ${item.sessionId}（${item.mode}，已过 ${item.reviewed ?? 0}/${item.limit ?? "?"}）${item.currentCardFront ? ` 当前题：${item.currentCardFront}` : ""}`)
        .join("\n")}\n用户要接着上次就用这个 sessionId 继续，不要另开一轮。`
    : "";
  const ask = Array.isArray(value.ask?.questions) && value.ask.questions.length
    ? `\n\n请按顺序原样提问（可带选项，允许自填）：\n${value.ask.questions
        .map((item, index) => `${index + 1}. ${item.question}${Array.isArray(item.options) && item.options.length ? `\n   选项：${item.options.join(" / ")}` : ""}`)
        .join("\n")}`
    : Array.isArray(value.ask?.fields) && value.ask.fields.length
      ? `\n\n请结合当前项目与用户诉求自行拟题提问（字段：\n${value.ask.fields
          .map((item) => `- ${item.id}${item.required ? "（必填）" : "（可选）"}：${item.hint}`)
          .join("\n")}\n），选项须贴合当前主题并允许自填。${value.ask.instruction ? `\n${value.ask.instruction}` : ""}`
      : "";
  return text(
    `## 今天\n该复习 **${due.total ?? 0}** 张${due.overdue ? `（其中逾期 ${due.overdue} 张）` : ""} · 还可学 **${freshQuota}** 张新卡\n${formatReviewReceipt(summary)}${streak}${goal}${progress}${pending}${ask}`,
  );
}

/** 只读回执里的单行文本：折叠换行并转义 Markdown 结构字符，空串按未设置显示。 */
function goalInlineText(value, fallback = "未设置") {
  const raw = value == null ? "" : String(value).replace(/[\r\n\t]+/g, " ").trim();
  if (raw === "") return fallback;
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/([\\`*_{}[\]()#+!|~])/g, "\\$1");
}

function renderGoal(args, value) {
  if (!(value?.readOnly && value?.goal)) return renderQueue(args, value);
  const goal = value.goal;
  const deadline = goal.target
    ? `${goal.target}${goal.daysLeft != null ? ` · 还剩 ${goal.daysLeft} 天` : ""}`
    : "未设截止时间";
  return text(
    [
      "## 当前目标（只读）",
      `- 标题：**${goalInlineText(goal.title)}**`,
      `- 预期成果：${goalInlineText(goal.outcome)}`,
      `- 截止日期：${deadline}`,
      `- 每周可用：${goal.weeklyMinutes != null ? `${goal.weeklyMinutes} 分钟` : "未设置"}`,
      `- 断签宽限：${goal.graceDays != null ? `${goal.graceDays} 天` : "未设置"}`,
      `- 学习时间：${goalInlineText(goal.when)}`,
      `- 目标项目：${goalInlineText(goal.scope)}`,
      `- 本周已复习：${goal.doneThisWeek ?? 0} 张（${goal.doneWeekReviews ?? 0} 次）`,
      "",
      "> 只读查看，未修改目标。要调整目标请带 title/outcome/target/weeklyMinutes/graceDays/when 再次调用 cl_goal；查看今日安排请用 cl_today。",
    ].join("\n"),
  );
}

/** 会话内卡片：出题面板；不展示 back/criteria（留给回忆之后）。 */
function renderCard(args, value) {
  if (value.done) return text(`本轮结束：${value.reason ?? "没有可取的卡"}`);
  const card = value.card ?? {};
  const shortReview = value.card?.shortReview ?? value.shortReview
    ? "\n\n这是刚才那张的短复习，换个角度复述一下。"
    : "";
  const remaining = value.remaining !== undefined ? `\n\n本轮还剩 **${value.remaining}** 张` : "";
  return text(`## 这张卡\n${card.front}${shortReview}${remaining}\n\n先自己回忆，再对照判据。回答完我会给判断；想自己定档，回一句「没想起来 / 有点卡 / 想起来了 / 太熟了」。`);
}

/** 会话内卡片：周摘要（M4）。 */
function renderReminder(_args, value) {
  if (!value.ok) {
    const text = value.reason === "silent" ? "提醒已静音。" : value.reason === "empty" ? "今天没有待学内容，不打扰。" : "今天已经提醒过了。";
    return [{ type: "text", text }];
  }
  const parts = [];
  parts.push(`今天有 ${value.due} 张该复习${value.overdue > 0 ? `（其中 ${value.overdue} 张逾期）` : ""}。`);
  const newLearnable = value.newLearnable ?? value.newQuotaLeft ?? 0;
  if (newLearnable > 0) parts.push(`新卡还能学 ${newLearnable} 张。`);
  if (value.goal) {
    parts.push(value.goal.daysLeft != null ? `目标「${value.goal.title}」还剩 ${value.goal.daysLeft} 天。` : `目标「${value.goal.title}」未设截止时间。`);
  }
  return [{ type: "text", text: parts.join(" ") }];
}

function renderWeekly(args, value) {
  const totals = value.totals ?? {};
  const days = (value.days ?? []).map((day) => `${day.date.slice(5)} 学${day.learned ?? 0} 复${day.reviewedOnly ?? 0}`).join(" · ");
  const weak = value.weakTags?.length ? `\n弱项：${value.weakTags.map((item) => `${item.tag}×${item.count}`).join("、")}` : "";
  const rec = value.recommendations?.length ? `\n\n${value.recommendations.join("\n")}` : "";
  const m = value.maintenance ?? {};
  const pending = [
    m.orphanPages ? `孤儿页 ${m.orphanPages}` : "",
    m.brokenLinks ? `断链 ${m.brokenLinks}` : "",
    m.stalePages ? `久未更新 ${m.stalePages}` : "",
    m.orphanCards ? `没挂页的卡 ${m.orphanCards}` : "",
    m.drafts ? `待审草稿 ${m.drafts}` : "",
  ].filter(Boolean);
  const maintain = pending.length ? `\n\n待整理：${pending.join(" · ")}（要整理就说一声，我先跑 cl_page_health 列出清单）` : "";
  return text(`## 这一周\n学习 **${totals.learnedReviews ?? 0}** 次（${totals.learnedCards ?? 0} 张卡）· 复习 **${totals.reviews ?? 0}** 次（${totals.cards ?? 0} 张卡）· 新增 **${totals.newCards ?? 0}** 张 · 没想起来 ${totals.weakReviews ?? 0} 次\n${days}${weak}${rec}${maintain}`);
}

/** 会话内卡片：知识健康（M5，只读）。 */
function renderHealth(args, value) {
  const t = value.totals ?? {};
  const lines = [
    `## 知识健康${args.project ? `（${args.project}）` : ""}`,
    `页面 ${t.pages ?? 0} · 孤儿页 ${t.orphanPages ?? 0} · 断链 ${t.brokenLinks ?? 0} · 久未更新 ${t.stalePages ?? 0} · 没挂页的卡 ${t.orphanCards ?? 0} · 待审草稿 ${t.drafts ?? 0}`,
  ];
  const show = (label, list, fmt) => {
    if (!list?.length) return;
    lines.push("", `**${label}**`);
    for (const item of list.slice(0, 5)) lines.push(`- ${fmt(item)}`);
    if (list.length > 5) lines.push(`- …共 ${list.length} 条`);
  };
  show("孤儿页", value.orphanPages, (p) => `《${p.title}》\`${p.slug}\``);
  show("断链", value.brokenLinks, (b) => `《${b.from.title}》→ \`[[${b.slug}]]\``);
  show("久未更新", value.stalePages, (p) => `《${p.title}》${String(p.updatedAt ?? "").slice(0, 10)}`);
  show("没挂页的卡", value.orphanCards, (c) => `${c.front}${c.project ? `（${c.project}）` : ""}`);
  if (!lines.length) lines.push("很干净，没有需要整理的。");
  else lines.push("", "要整理哪一类，告诉我范围，我来起草修订。");
  return text(lines.join("\n"));
}

/** 会话内卡片：图谱预览（M5）。 */
function renderGraph(args, value) {
  const fence = "```";
  const pages = value.pages ?? value.nodes ?? 0;
  return text(`## 知识图谱\n共 ${pages} 页；下面是 Mermaid 代码，可贴到支持 Mermaid 的地方。\n\n${fence}mermaid\n${value.mermaid}\n${fence}`);
}

/** 会话内卡片：收尾摘要，不出现分数。 */
function renderFinish(args, value) {
  const total = value.reviewed ?? 0;
  const passed = value.passed ?? total;
  const pending = value.pendingShortReview ?? Math.max(0, total - passed);
  const headline = pending > 0
    ? `这轮过了一遍 **${total}** 张：**${passed}** 张已过，**${pending}** 张待短复习（补讲确认后保持短间隔，不重复记分）`
    : `这轮过了 **${total}** 张`;
  const weak = value.weakPoints?.length ? `\n弱项：${value.weakPoints.join("、")}` : "";
  const next = value.nextDueAt ? `\n下次：${relativeDue(value.nextDueAt)}` : "";
  return text(`## 收尾\n${headline}${weak}\n\n${value.seed}${next}`);
}

/** 会话内卡片：阶段回顾（M5）。 */
function renderStage(args, value) {
  const streak = value.streak?.current ?? 0;
  const lines = [`## 阶段回顾（近 ${value.windowDays ?? 14} 天）`];
  lines.push(`- 复习 ${value.reviewed ?? 0} 张 · 连续 ${streak} 天`);
  if (value.units?.total) lines.push(`- 章节进度 ${value.units.done ?? 0}/${value.units.total}`);
  if (value.goal?.title) {
    const left = value.goal.daysLeft != null ? `还剩 ${value.goal.daysLeft} 天` : "未设截止时间";
    lines.push(`- 目标：**${value.goal.title}** · ${left}`);
  }
  if (value.weakest?.length) {
    lines.push("", "**最常卡住的两个点**");
    for (const item of value.weakest) {
      const recalled = Math.round(((item.passRate ?? 0) * (item.tries ?? 0)) / 100);
      lines.push(`- 《${item.front}》——${item.tries} 次里想起来了 ${recalled} 次`);
    }
  } else {
    lines.push("", "最近没有反复卡住的卡。");
  }
  lines.push("", `下一步：${value.next ?? "过一遍该复习的卡"}`);
  return text(lines.join("\n"));
}

/** 会话内卡片：自学闭环自检（M5）。 */
function renderLoop(args, value) {
  const lines = [value.complete ? "## 自学闭环：九步都走过了" : "## 自学闭环：还差几步"];
  for (const stage of value.stages ?? []) lines.push(`- ${stage.done ? "✅" : "⬜"} ${stage.label}`);
  const next = value.next ?? null;
  lines.push("", next?.label ? `下一步：${next.label}——${next.hint ?? ""}` : "闭环九步都走过了，接下来按自己的节奏继续就行。");
  return text(lines.join("\n"));
}

/** ctx.inject/effect 的返回值可能是单个 disposer 或数组，统一调用。 */
function runDisposer(value) {
  if (typeof value === "function") value();
  else if (Array.isArray(value)) for (const item of value) if (typeof item === "function") item();
}

const ERROR_HINTS = Object.freeze({
  E_VALIDATE: "为什么：参数名或取值不符合工具声明（类型/枚举/必填）。怎么办：对照工具说明改参数后重试。",
  E_NOT_FOUND: "为什么：按 id/slug 没找到对象。怎么办：先用列表工具确认它存在（注意项目范围）。",
  E_STATE: "为什么：上一步还没完成或顺序不对。怎么办：先按提示完成上一步（如先评分再取下一张）。",
  E_CONFLICT: "为什么：同一项目里名字已被占用。怎么办：换一个 slug/标题，或先处理冲突的那一页。",
  E_READ_ONLY: "为什么：当前工作区在只读模式。怎么办：先在设置里把 readOnly 设为 false 再重试。",
  E_STORE: "为什么：状态目录读写失败。怎么办：检查目录权限与磁盘空间后重试。",
  E_LIMIT: "为什么：一次处理的条目超过上限。怎么办：分批处理。",
  E_INTERNAL: "为什么：插件内部出错。怎么办：重试一次；仍失败请带上这条消息反馈。",
});

function toolError(error) {
  if (error instanceof ClError) {
    const hint = ERROR_HINTS[error.code];
    return new Error(hint && !error.message.includes("怎么办") ? `${error.message}（${hint}）` : error.message);
  }
  return error;
}

/** @param {object|undefined} config */
const INIT_HINT =
  "这个工作区还没有启用「持续学习」。点输入框下方的「学习」按钮启用，或直接说一句「开始学习」——第一次真正用到时才会在工作区创建 .continue-learning/。";

function createService(config = {}) {
  const now = () => new Date();
  const entries = new Map();
  let lastCwd = null;

  function missingDir() {
    return new ClError(
      ERROR_CODES.VALIDATE,
      "状态目录不可用：工作区没有 .continue-learning/ 时会用全局 ~/.continue-learning/；请确认该目录可写，或设置环境变量 CONTINUE_LEARNING_STATE_DIR / 插件配置 stateDir。",
    );
  }

  async function openAt(dir) {
    let entry = entries.get(dir);
    if (!entry) {
      const store = await openStore(dir, { now });
      const scheduler = createScheduler({ requestRetention: store.config.requestRetention ?? 0.9 });
      scheduler.scale = store.config.fsrsParams?.stabilityScale ?? 1;
      entry = { store, sessions: new Sessions({ store, now, scheduler }) };
      entries.set(dir, entry);
    }
    return entry;
  }

  async function ready(exec, options = {}) {
    const cwd = sessionCwd(exec);
    if (cwd) lastCwd = cwd;
    const dir = resolveStateDir({ pluginConfig: config, cwd: cwd || process.cwd() });
    if (dir && fs.existsSync(dir)) return openAt(dir);
    // 只读场景（如每日提醒/侧栏）不创建目录；真正用时才在工作区初始化。
    if (options.init === false) throw missingDir();
    if (!cwd) throw missingDir();
    return openAt(ensureStateDir(cwd));
  }

  async function readyWithCwd(cwd, options = {}) {
    if (cwd) lastCwd = cwd;
    const dir = resolveStateDir({ pluginConfig: config, cwd: cwd || process.cwd() });
    if (dir && fs.existsSync(dir)) return openAt(dir);
    if (options.init === false) return null;
    if (!cwd) return null;
    return openAt(ensureStateDir(cwd));
  }

  function lastWorkspaceCwd() {
    return lastCwd;
  }

  function stores() {
    // 已打开的状态目录（按会话/工作区惰性打开），供 UI 路由在没有 cwd 时按 sessionId 反查。
    return entries;
  }

  return { ready, readyWithCwd, lastWorkspaceCwd, stores };
}

/** @param {object} sctx @param {ReturnType<typeof createService>} service */
/** 知识库目录的分层脚手架（只建缺失文件，不覆盖已有内容）。 */


function withRouteLog(name, fn) {
  return async (request) => {
    if (readGlobal().debug?.uiLog !== true) return fn(request);
    const started = Date.now();
    try {
      const response = await fn(request);
      appendRuntimeLog({ ts: new Date().toISOString(), level: response?.status >= 400 ? "warn" : "info", scope: "route", event: name, detail: `${Date.now() - started}ms status=${response?.status ?? "?"}` });
      return response;
    } catch (error) {
      appendRuntimeLog({ ts: new Date().toISOString(), level: "error", scope: "route", event: name, detail: `${Date.now() - started}ms ${error?.message ?? error}` });
      throw error;
    }
  };
}

const GOAL_ASK_FIELDS = [
  { id: "title", required: true, maxLength: 80, hint: "用户这次具体想学什么（贴合当前项目或诉求）" },
  { id: "outcome", required: true, maxLength: 200, hint: "学完之后想达到什么效果 / 能做什么" },
  { id: "target", required: false, hint: "截止日期（可省略，如 1 个月内 / 2026-12-31）" },
  { id: "weeklyMinutes", required: true, hint: "每周大概能投入多少分钟（15–1400）" },
  { id: "when", required: false, maxLength: 40, hint: "一般什么时候学（实施意图，如工作日晚 8 点）" },
];

const GOAL_ASK_INSTRUCTION =
  "不要照搬固定问题或固定选项：请结合当前项目/工作区与用户诉求，自行设计贴合主题的题目与选项（可带 2–4 个个性化选项并允许自填），覆盖上面 fields（必填 title/outcome/weeklyMinutes，可选 target/when），不要增减无关问题；拿到答案后把 title/outcome/target/weeklyMinutes/when 传给 cl_goal 落库。";

async function recordToolTrace(service, exec, entry) {
  try {
    // 走工具同一条 ready 解析：sessionId 直查在会话未绑定工作区时拿不到 store（v0.4.5 前的问题：trace 一直空）。
    const context = await service.ready(exec);
    const dir = context?.store?.dir ?? null;
    if (dir) appendToolTrace(dir, entry);
  } catch {
    // trace 是旁路，不能影响工具本身。
  }
}

// 工具描述四段式指引（何时用 / 何时不用 / 返回 / 示例）：与工具注册同步维护，测试校验 42 项齐全。
const TOOL_GUIDES = {
  "cl_review_queue": {
    "when": "会话开始或用户问今天有哪些要复习时，先看队列摘要",
    "notWhen": "不要用它取题面或复习记录详情",
    "returns": "今日该复习与新卡摘要及推荐",
    "example": "cl_review_queue({project:\"demo-project\"})"
  },
  "cl_start_session": {
    "when": "用户明确要开始一轮学习且库里已有卡时",
    "notWhen": "空库还没建卡时；不想建计划时可直接开轮",
    "returns": "sessionId、模式、limit 等会话信息",
    "example": "cl_start_session({mode:\"new\",limit:1})；章/节内可用 cl_start_session({mode:\"standard\",nodeId:\"n1-...\"})"
  },
  "cl_next_card": {
    "when": "需要取出下一张题面时，一次只取一张",
    "notWhen": "上一张还没判分时不要连续取卡",
    "returns": "当前卡的题面、criteria、来源等",
    "example": "cl_next_card({sessionId:\"...\"})"
  },
  "cl_record_review": {
    "when": "用户回忆作答后记录本次评分",
    "notWhen": "用户还没回答或只是想跳过时（用 skip/retry）",
    "returns": "下次复习时间、状态等调度结果",
    "example": "cl_record_review({rating:3,answerSummary:\"要点覆盖\"})"
  },
  "cl_finish_session": {
    "when": "本轮学习结束需要收尾总结与 seed 时",
    "notWhen": "用户还没答完想继续本轮时；成功后不要重复调用",
    "returns": "本轮串起的要点、已过/待短复习张数、弱项、下次 seed",
    "example": "cl_finish_session({sessionId:\"...\"})"
  },
  "cl_today": {
    "when": "会话开场或用户问今天学什么时",
    "notWhen": "需要具体卡片内容/判分记录时，用 cl_next_card / cl_errors",
    "returns": "今日安排、预算、连续天数与未完成会话",
    "example": "cl_today({project:\"demo-project\"})"
  },
  "cl_goal": {
    "when": "设目标或查看目标；无目标先说想学时先取字段再问",
    "notWhen": "只是查看今日安排时（用 cl_today）",
    "returns": "目标状态、剩余天数或需要提问的字段",
    "example": "cl_goal({title:\"入门\",outcome:\"能讲清\"})"
  },
  "cl_diagnose": {
    "when": "开课前的起点诊断或用户说想直接验证时",
    "notWhen": "需要查历史卡/复习数字时（用 cl_coach_status）",
    "returns": "起点判断与建议学习路径",
    "example": "cl_diagnose({phase:\"beginner\",focus:\"...\"})"
  },
  "cl_plan": {
    "when": "查看学习路径或修订节点/目标；写入超过 3 个节点或归档返回提案需 confirm",
    "notWhen": "单纯看今日该学什么时（用 cl_today）",
    "returns": "节点进度、当前章节，或变更提案摘要",
    "example": "cl_plan({nodes:[{id:\"n1\",title:\"...\"}]})"
  },
  "cl_coach_status": {
    "when": "需要首轮通过率、错题类型、掌握度等教练视角统计时",
    "notWhen": "只读单张卡的细节时（用 cl_list_cards）",
    "returns": "按窗口汇总的教练统计",
    "example": "cl_coach_status({windowDays:30})"
  },
  "cl_errors": {
    "when": "用户问总在哪些地方卡住时",
    "notWhen": "只是查看今日安排或普通队列时（用 cl_today）",
    "returns": "错因/标签占比、趋势、下一句建议、反复卡住清单",
    "example": "cl_errors({windowDays:30})"
  },
  "cl_note": {
    "when": "给教练或未来的自己留一句笔记时",
    "notWhen": "要改卡片/页面/计划等状态时（用对应工具）",
    "returns": "笔记文件路径",
    "example": "cl_note({text:\"...\"})"
  },
  "cl_capture": {
    "when": "把一段理解沉淀成知识页草稿或一条想法时（含模块验收后主动查重沉淀；知识页按图文并茂要求配图（必要时可加动图 GIF）、每个小点尽量配图示、必要时，例如软件类的知识可以加上 Python 伪代码、表格/例子与记忆钩子；草稿创建后面板「知识库 → 页面」会自动刷新并按最新草稿/待审状态默认打开草稿，直接请用户去那看即可，无需让用户刷新整页或手动切换草稿）",
    "notWhen": "未经过用户确认就发布页面时（发布走 cl_page_review）",
    "returns": "草稿或想法的 id 与状态",
    "example": "cl_capture({kind:\"page\",title:\"概念\",body:\"...\"})"
  },
  "cl_add_cards": {
    "when": "用户确认要新建/修改/删除卡片时",
    "notWhen": "用户还没确认卡片内容时；要推进章节进度时用 cl_start_session(nodeId)",
    "returns": "卡片 id、warnings 等",
    "example": "cl_add_cards({cards:[{front:\"...\",source:{kind:\"note\",ref:\"...\",title:\"...\"},criteria:[\"必答：...\"]}]})"
  },
  "cl_check_sources": {
    "when": "怀疑卡片来源文件失效时",
    "notWhen": "只想查看卡片列表时（用 cl_list_cards）",
    "returns": "按来源检查的存在/hash 结果",
    "example": "cl_check_sources({project:\"demo-project\"})"
  },
  "cl_code_map": {
    "when": "理解代码仓目录/语言/入口/顶层符号时",
    "notWhen": "需要读取宿主对话内容或修改仓库时",
    "returns": "目录树、语言分布、入口与符号",
    "example": "cl_code_map({path:\"/repo\"})"
  },
  "cl_context_brief": {
    "when": "开场想拿 ≤300 字今日快照时",
    "notWhen": "要完整队列与细节时（用 cl_today）",
    "returns": "今日安排、目标、上次与常卡快照",
    "example": "cl_context_brief({project:\"demo-project\"})"
  },
  "cl_export": {
    "when": "需要把状态打包到空目录备份/迁移时",
    "notWhen": "只读查看状态时（用 cl_today / cl_coach_status）",
    "returns": "导出目录与清单",
    "example": "cl_export({dir:\"/tmp/export\"})"
  },
  "cl_graph": {
    "when": "需要从页面链接派生图谱时",
    "notWhen": "要修改页面/合并页面时",
    "returns": "Mermaid 图谱文本",
    "example": "cl_graph({project:\"demo-project\"})"
  },
  "cl_ideas": {
    "when": "查看想法板、修改想法状态/正文，或用户确认后删除想法时",
    "notWhen": "要新建想法时（用 cl_capture kind=idea）；用户未确认删除时",
    "returns": "想法列表、更新后的想法或删除结果",
    "example": "cl_ideas({filter:\"open\"}) / cl_ideas({id:\"…\", delete:true, confirm:true})"
  },
  "cl_import": {
    "when": "从导出目录预览/确认导入时",
    "notWhen": "不想合并状态时（默认 dryRun 预览）",
    "returns": "导入预览或结果",
    "example": "cl_import({dir:\"/tmp/export\",dryRun:true})"
  },
  "cl_import_obsidian": {
    "when": "从 Obsidian 目录解析闪卡候选时",
    "notWhen": "未经确认直接写入卡片时（确认后用 cl_add_cards）",
    "returns": "候选卡片数组",
    "example": "cl_import_obsidian({dir:\"/notes\"})"
  },
  "cl_learning_home": {
    "when": "需要把项目绑定到独立知识库目录时",
    "notWhen": "普通工作区项目默认不需要单独绑定",
    "returns": "绑定后的目录与分层结构",
    "example": "cl_learning_home({dir:\"/knowledge\"})"
  },
  "cl_list_cards": {
    "when": "按项目/状态查看卡片摘要与分页时",
    "notWhen": "要取题面/判分时（用 cl_next_card）",
    "returns": "卡片摘要与分页信息",
    "example": "cl_list_cards({project:\"demo-project\",limit:20})"
  },
  "cl_loop_check": {
    "when": "自查学习闭环走到哪一步、下一步做什么时",
    "notWhen": "只想看今日队列时（用 cl_today）",
    "returns": "九步闭环状态与下一步",
    "example": "cl_loop_check({project:\"demo-project\"})"
  },
  "cl_merge_candidates": {
    "when": "查找可合并的相似页面候选时",
    "notWhen": "想直接合并时（需用户确认后 cl_page_merge）",
    "returns": "相似页面配对候选",
    "example": "cl_merge_candidates({project:\"demo-project\"})"
  },
  "cl_optimize": {
    "when": "用复习记录拟合调度参数且样本足够时",
    "notWhen": "样本不足或只想看统计时（用 cl_coach_status）",
    "returns": "拟合结果或样本不足提示",
    "example": "cl_optimize({})"
  },
  "cl_page_export": {
    "when": "把已发布页面导出为 OKF 知识包，或用 slug 单独导出某一页时（单页属于知识库导出的子集，与整包共用 manifest/根索引/日志/图谱）",
    "notWhen": "想修改页面时（用 cl_page_upsert）",
    "returns": "导出目录与文件清单",
    "example": "cl_page_export({project:\"demo-project\"}) 或 cl_page_export({slug:\"concept\"})"
  },
  "cl_page_get": {
    "when": "读取某一页正文、链接与反链时",
    "notWhen": "只想列表时（用 cl_page_list）",
    "returns": "页面正文、结构链接与待审草稿",
    "example": "cl_page_get({slug:\"concept\",project:\"demo-project\"})"
  },
  "cl_page_health": {
    "when": "检查孤儿页/断链/久未更新/孤儿卡时",
    "notWhen": "要直接改页时（需用户确认后操作）",
    "returns": "健康检查清单",
    "example": "cl_page_health({project:\"demo-project\"})"
  },
  "cl_page_list": {
    "when": "按关键词/状态列出或搜索页面时",
    "notWhen": "需要单页全文时（用 cl_page_get）",
    "returns": "页面列表与分页",
    "example": "cl_page_list({status:\"published\"})"
  },
  "cl_page_merge": {
    "when": "用户确认把一页正文并入另一页后",
    "notWhen": "用户未确认时（先用 cl_merge_candidates 给候选）",
    "returns": "合并后的页面血缘与状态",
    "example": "cl_page_merge({fromId:\"...\",intoId:\"...\",confirm:true})"
  },
  "cl_page_review": {
    "when": "用户确认后发布/驳回/删除草稿时",
    "notWhen": "还没把草稿给用户看时",
    "returns": "审阅动作结果",
    "example": "cl_page_review({id:\"...\",action:\"publish\",confirm:true})"
  },
  "cl_page_upsert": {
    "when": "用户要求整理页面，或学完模块/一轮验收累计 3 张以上相关卡后主动查重并起草系统性知识页草稿时（沉淀按图文并茂要求：图示（必要时可加动图 GIF）、每个小点尽量配图示、必要时，例如软件类的知识可以加上 Python 伪代码 + 表格/例子 + 记忆钩子；草稿创建/修订后面板「知识库 → 页面」会自动刷新并默认打开最新草稿/待审草稿，直接请用户在那里查看，无需让用户刷新整页或手动切换草稿）",
    "notWhen": "用户确认发布前不要当成已发布",
    "returns": "草稿页面 id 与状态",
    "example": "cl_page_upsert({title:\"概念\",body:\"## 定义\"})"
  },
  "cl_reading_add": {
    "when": "用户边读边说记一段/摘录一下时",
    "notWhen": "要发布页面时（走 cl_page_review）",
    "returns": "追加后的草稿页面 id",
    "example": "cl_reading_add({title:\"阅读笔记\",excerpt:\"...\"})"
  },
  "cl_recall": {
    "when": "用户问之前学的/原话/找旧知识时",
    "notWhen": "需要联网查资料时（插件不联网）",
    "returns": "本地 BM25+向量混合检索候选",
    "example": "cl_recall({query:\"上次学的概念\"})"
  },
  "cl_reminder": {
    "when": "会话开始用户没提学习时，可每天调一次看是否有可提示内容",
    "notWhen": "用户已明确不想被打扰时不再调",
    "returns": "是否有该复习/新卡可提示",
    "example": "cl_reminder({project:\"demo-project\"})"
  },
  "cl_reschedule": {
    "when": "用户要求把卡改期或今天先不学；超过 5 张返回提案需 confirm",
    "notWhen": "用户还没决定具体时间时",
    "returns": "改期结果或确认提案",
    "example": "cl_reschedule({cardIds:[\"id1\"],skipLearning:true})"
  },
  "cl_search_cards": {
    "when": "按关键词搜卡片 front/back/标签/判据时",
    "notWhen": "需要完整卡面/判分时（用 cl_list_cards / cl_next_card）",
    "returns": "匹配卡片摘要",
    "example": "cl_search_cards({query:\"间隔\"})"
  },
  "cl_settings_set": {
    "when": "用户要改某个设置项且允许写入时",
    "notWhen": "readOnly=true 未确认时",
    "returns": "写入后的配置结果",
    "example": "cl_settings_set({key:\"newPerDay\",value:\"5\"})"
  },
  "cl_stage_review": {
    "when": "用户问这阵子学得怎么样时",
    "notWhen": "只看今日安排时（用 cl_today）",
    "returns": "近 14 天节奏、常卡点与下一步",
    "example": "cl_stage_review({project:\"demo-project\"})"
  },
  "cl_weekly": {
    "when": "用户问这周怎么样或看周报时",
    "notWhen": "要看单题细节时（用 cl_list_cards）",
    "returns": "近 7 天复习量、弱项与建议",
    "example": "cl_weekly({project:\"demo-project\"})"
  }
};

function buildToolDescription(base, guide) {
  if (!guide) return base;
  return [base, "何时用：" + guide.when, "何时不用：" + guide.notWhen, "返回：" + guide.returns, "示例：" + guide.example].join("\n");
}

function registerTools(sctx, service) {
  const disposers = [];
  const register = (definition) => {
    const guide = TOOL_GUIDES[definition.name];
    const wrapped = { ...definition, ...(guide ? { description: buildToolDescription(definition.description, guide) } : {}) };
    if (typeof definition.execute === "function") {
      wrapped.execute = async (args, exec) => {
        const started = Date.now();
        try {
          const result = await definition.execute(args, exec);
          const ms = Date.now() - started;
          appendRuntimeLog({
            ts: new Date().toISOString(),
            level: "info",
            scope: "tool",
            event: definition.name,
            detail: `${ms}ms args=${JSON.stringify(args ?? {}).slice(0, 400)}`,
          });
          await recordToolTrace(service, exec, { tool: definition.name, ms, ok: true });
          return result;
        } catch (error) {
          const ms = Date.now() - started;
          appendRuntimeLog({
            ts: new Date().toISOString(),
            level: "error",
            scope: "tool",
            event: definition.name,
            detail: `${ms}ms ${error?.code ?? ""} ${error?.message ?? error}`,
          });
          await recordToolTrace(service, exec, { tool: definition.name, ms, ok: false, code: error?.code ?? null, error: error?.message ?? String(error) });
          throw error;
        }
      };
    }
    try {
      const dispose = sctx.tools.register(defineTool(wrapped));
      disposers.push(() => dispose?.());
    } catch (error) {
      // 单个工具的 schema/注册失败不拖累其它工具；记录到运行日志，便于定位。
      appendRuntimeLog({
        ts: new Date().toISOString(),
        level: "error",
        scope: "tool-register",
        event: definition.name ?? "unknown",
        detail: `${error?.code ?? ""} ${error?.message ?? error}`,
      });
    }
  };

  try {
    register({
      name: "cl_review_queue",
      description:
        "查看今日该复习与可学的新卡摘要（不返回卡面细节）。会话开始先调用；用户问“今天有什么要复习”也调用。",
      parameters: {
        project: { type: "string", description: "项目名；空字符串表示通用区。由调用方显式传入，不自动推断。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderQueue },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          bindContext(store, exec, project);
          const status = reviewStatus(store, { now: new Date(), project });
          const now = new Date();
          const queue = buildQueue(store, { now, project, mode: "standard" });
          const recentProjects = store
            .listProjects({ limit: 5 })
            .map((entry) => ({ ...entry, project: entry.project ?? "default" }));
          return {
            ...status,
            recentProjects,
            goal: goalStatus(store, { now }),
            project,
            recommend: queue.items.length === 0 ? "当前没有可取的卡" : `${queue.items.length} 张可开始`,
            nextDue: status.nextDueAt ? relativeDue(status.nextDueAt) : null,
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_start_session",
      description: "开始一轮学习。mode: light=轻度（只出该复习的卡，≤3）、standard=标准（该复习的卡+新卡，≤8）、deep=深聊（1 张）、new=只出新卡（默认 1 张，可配合 limit；用户要「新学一张 / 再来一张新的」时用）。",
      parameters: {
        mode: { type: "string", enum: ["light", "standard", "deep", "new"], description: "本轮模式：light/standard/deep/new，默认 standard" },
        // nodeId 见下；限定单元出卡范围并推进学习路径进度
        limit: { type: "number", description: "本轮最多几张，1–50；缺省按模式" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
        method: { type: "string", description: "本轮想用的教学法（可选，只记录，不参与调度）" },
        nodeId: { type: "string", description: "计划节点 id（可选）：只在这一章/节里出卡" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { sessions, store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          const tags = args.nodeId ? nodeTagFilter(store, args.nodeId) : null;
          const created = sessions.create({
            mode: args.mode ?? "standard",
            limit: args.limit,
            project,
            method: args.method,
            tags,
          });
          bindContext(store, exec, created.project ?? project);
          return created;
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_next_card",
      description:
        "取下一张卡出题。一次只取一张；上一张未评分前不要重复调用。skip=true 跳过当前卡（不记日志、不计数量）；retry=true 重出当前卡（最多连续 2 次）。",
      parameters: {
        sessionId: { type: "string", description: "cl_start_session 返回的会话 id" },
        skip: { type: "boolean", description: "跳过当前卡" },
        retry: { type: "boolean", description: "重出当前卡（不评分）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderCard },
      async execute(args, exec) {
        try {
          const { sessions } = await service.ready(exec);
          return sessions.next({ sessionId: args.sessionId, skip: args.skip === true, retry: args.retry === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_record_review",
      description:
        "记录一次回忆/复习。rating 0–5：0/1 没想起来、2 有点卡、3/4 想起来了、5 太熟了；先让用户回忆再评分，给一句理由（answerSummary，≤200 字）。cardId 可省略，默认本轮当前出题卡。",
      parameters: {
        sessionId: { type: "string", description: "会话 id" },
        cardId: { type: "string", description: "当前出题卡 id（可省略：默认本轮当前出题卡）" },
        rating: { type: "number", description: "0–5 的整数" },
        reviewKind: { type: "string", enum: ["learn", "relearn", "review"], description: "可省略，插件按卡状态推断" },
        durationMs: { type: "number", description: "从出题到回答的毫秒数（可选）" },
        answerSummary: { type: "string", description: "一句判分理由，≤200 字；不带对话原文" },
        criteriaHit: { type: "array", items: { type: "integer" }, description: "这次命中了哪几条判据（0 开始的下标，可省略）" },
        method: { type: "string", description: "本次用的教学法（可选，只记录）" },
        confidence: { type: "number", description: "用户当场把握度 1–3（低/中/高，可选）" },
        errorType: {
          type: "string",
          enum: ["concept", "step", "boundary", "expression"],
          description: "仅 rating ≤2 时记录：概念/步骤/边界/表达",
        },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { sessions } = await service.ready(exec);
          return sessions.review({
            sessionId: args.sessionId,
            cardId: args.cardId,
            rating: args.rating,
            reviewKind: args.reviewKind,
            durationMs: args.durationMs,
            answerSummary: args.answerSummary,
            criteriaHit: args.criteriaHit,
            method: args.method,
            confidence: args.confidence,
            errorType: args.errorType,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_finish_session",
      description: "结束本轮并给收尾摘要：串起了什么、已过与待短复习张数、弱项、下次的 seed、下次复习时间。评分 ≤2 的卡保持短间隔、不重复记分；成功调用一次即结束，不要重复调用。abandoned=true 表示用户主动结束。",
      parameters: {
        sessionId: { type: "string", description: "会话 id" },
        abandoned: { type: "boolean", description: "用户主动结束（不惩罚、不补卡）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderFinish },
      async execute(args, exec) {
        try {
          const { sessions } = await service.ready(exec);
          return sessions.finish({ sessionId: args.sessionId, abandoned: args.abandoned === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_stage_review",
      description:
        "阶段回顾：近 14 天的节奏（连续天数、复习张数、章节进度）、两个最常卡住的点、下一阶段一步。只读，不写状态；用户问「这阵子学得怎么样」时用。",
      parameters: {
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderStage },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          const review = buildStageReview(store, { project });
          // 只有真的回顾到内容、且不是只读模式时才记录时间；空数据不把阶段标成已完成。
          if (!store.config.readOnly && review.reviewed > 0) {
            try {
              patchConfig(store, { loop: { ...(store.config.loop ?? {}), lastStageAt: localIso(new Date()) } });
            } catch {
              // 进度记录失败不影响本次回顾。
            }
          }
          return { ...review, sentence: stageSentence(review) };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_loop_check",
      description:
        "自学闭环自检：按 SOP 九步（目标/诊断/计划/学习/复习/收尾/沉淀/阶段回顾/维护）列出哪一步已走、下一步该做什么。只读。",
      parameters: {
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderLoop },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          const progress = loopProgress(store, { project });
          return { ...progress, sentence: loopSentence(progress) };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_goal",
      description:
        "设定或查看学习目标：学什么、想拿到什么结果、截止时间、每周可用分钟、断签宽限。用户说「我想学 X」时先不带参数调用：当前没有目标会返回 ask.fields/ask.instruction 供你结合当前项目与用户诉求自行拟题问清，再把 title/outcome/target/weeklyMinutes/when 传进来落库；已有目标时不带参数调用只读返回完整当前目标，不返回建目标提问引导、不修改配置（查看今日安排请用 cl_today）。更新时省略 target 保留原截止日期；用户要清除截止日期时显式传 target:null（空串也可）。",
      parameters: {
        title: { type: "string", description: "目标标题，如「Agent 入门」，1–80 字。" },
        outcome: { type: "string", description: "想达到的效果，一句话（≤200 字）。" },
        target: {
          description: "截止日期 YYYY-MM-DD。可省略：更新时省略=保留原截止日期；显式传 null 或空串=清除截止日期（变回未设截止时间）。",
          oneOf: [
            { type: "string", description: "YYYY-MM-DD；空串表示清除" },
            { type: "null", description: "清除已有截止日期" },
          ],
        },
        weeklyMinutes: { type: "number", description: "每周可用分钟（15–1400），决定每日预算，可省略。" },
        graceDays: { type: "number", description: "断签宽限天数 0–7，默认 1。" },
        when: { type: "string", description: "实施意图：一般什么时候学，例如「工作日晚 8 点」，≤40 字。" },
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderGoal },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const current = store.config.goals ?? null;
          const now = new Date();
          const readOnlyView = current != null && args.title === undefined && args.outcome === undefined && args.target === undefined;
          const project = resolveProjectFor(store, exec, args.project, { track: !readOnlyView });
          if (args.title === undefined && args.outcome === undefined && args.target === undefined) {
            const status = goalStatus(store, { now });
            if (current) {
              return {
                ok: true,
                readOnly: true,
                goal: { ...current, daysLeft: status?.daysLeft ?? null, doneThisWeek: status?.doneThisWeek ?? null, doneWeekReviews: status?.doneWeekReviews ?? null },
                today: buildToday(store, { project, now }),
              };
            }
            return {
              ok: true,
              ask: { fields: GOAL_ASK_FIELDS, instruction: GOAL_ASK_INSTRUCTION },
              goal: null,
              today: buildToday(store, { project, now }),
            };
          }
          assertWritable(store.config);
          const next = {
            ...(current ?? {}),
            title: args.title ?? current?.title,
            ...(args.outcome !== undefined ? { outcome: args.outcome } : {}),
            ...(args.weeklyMinutes !== undefined ? { weeklyMinutes: args.weeklyMinutes } : {}),
            ...(args.graceDays !== undefined ? { graceDays: args.graceDays } : {}),
            ...(args.when !== undefined ? { when: args.when } : {}),
            ...(project ? { scope: project } : {}),
          };
          if (args.target !== undefined) {
            if (args.target === null || args.target === "") delete next.target;
            else next.target = args.target;
          }
          setConfigValue(store, { key: "goals", value: next });
          const status = goalStatus(store, { now });
          const saved = store.config.goals ?? {};
          return {
            ok: true,
            goal: { ...saved, daysLeft: status?.daysLeft ?? null, doneThisWeek: status?.doneThisWeek ?? null, doneWeekReviews: status?.doneWeekReviews ?? null },
            today: buildToday(store, { project, now }),
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_today",
      description:
        "今日安排：该复习的卡/新卡额度/每日预算/一句理由/预计分钟/连续天数/未来 7 天负载/目标倒计时/今日进展（新收卡 createdToday、笔记落账 notesToday）/未完成轮次（unfinishedSessions，断点恢复用）。会话开场先调用；用户问「今天学什么」也调用。",
      parameters: {
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderQueue },
      async execute(args, exec) {
        try {
          const { store, sessions } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          bindContext(store, exec, project);
          return {
            ok: true,
            ...buildToday(store, { project, now: new Date() }),
            unfinishedSessions: sessions.unfinished(project),
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_context_brief",
      description:
        "上下文快照：≤300 字的今日安排 / 目标倒计时 / 上次那条 / 常卡 / 连续天数，会话开始注入一次，省去反复读状态。只读。",
      parameters: {
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          const brief = buildContextBrief(store, { project, now: new Date() });
          return { ok: true, ...brief, project };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_recall",
      description:
        "本地检索：跨卡片与已发布页面查旧知识、原话和出处（BM25 + 向量 + RRF 融合，可交给 agent 重排）。只读、不联网。",
      parameters: {
        query: { type: "string", description: "要查的问题或关键词" },
        limit: { type: "number", description: "返回条数，默认 8，最多 20", default: 8 },
        mode: { type: "string", enum: ["hybrid", "bm25", "vector"], description: "检索模式，默认 hybrid", default: "hybrid" },
        embedder: { type: "string", enum: ["hashed", "identity"], description: "向量实现，默认 hashed（无模型、无依赖）", default: "hashed" },
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          const query = String(args.query ?? "").trim();
          if (!query) throw new ClError(ERROR_CODES.VALIDATE, "query 不能为空；说一句要查的问题或关键词");
          const limit = Math.max(1, Math.min(20, Number(args.limit) || 8));
          const mode = args.mode ?? "hybrid";
          const docs = collectDocuments(store, { project });
          const hits = searchDocs({ docs, query, limit, mode, embedder: args.embedder ?? "hashed" });
          const byId = new Map(docs.map((doc) => [doc.id, doc]));
          const results = hits.map((hit) => {
            const doc = byId.get(hit.id);
            return {
              id: hit.id,
              kind: doc?.kind ?? null,
              text: String(doc?.text ?? "").slice(0, 220),
              source: doc?.kind === "card" ? (store.getCard(hit.id)?.source ?? null) : null,
              pageSlug: doc?.kind === "page" ? (doc.meta?.slug ?? null) : null,
              score: Math.round(hit.score * 10000) / 10000,
              bm25: hit.bm25,
              vector: hit.vector,
            };
          });
          return {
            ok: true,
            query,
            mode,
            total: docs.length,
            results,
            hint: results.length
              ? "按覆盖度挑 3–5 条用；引用时带上卡片 id 或页面 slug"
              : "库里没有相近内容；换个说法，或先建卡 / 页面再查",
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_capture",
      description:
        "把对话里的一段理解沉淀下来：kind=page 起草一页知识页（按图文并茂要求：至少一张自解释图示（必要时可加动图 GIF）、每个小点尽可能配小图示、必要时，例如软件类的知识可以加上 Python 伪代码 + 对比表/具体例子或类比 + 记忆钩子；草稿，发布另走 cl_page_review；草稿创建/修订后，面板「知识库 → 页面」会自动刷新并默认打开最新草稿/待审草稿，直接请用户在那里查看即可，无需让用户刷新整页或手动切换草稿）；kind=idea 记一条想法/假设（可再验证）。",
      parameters: {
        kind: { type: "string", enum: ["page", "idea"], description: "沉淀成知识页，还是想法" },
        title: { type: "string", description: "标题（页/想法都必填，≤120 字）" },
        body: { type: "string", description: "正文/Markdown 或想法描述；知识页正文要图文并茂，可内嵌工作区相对路径图片 ![图注](.continue-learning/assets/xxx.svg)（SVG/PNG，必要时 GIF 动图）" },
        tags: { type: "array", description: "标签（可选）", items: { type: "string" } },
        source: { type: "object", description: "来源 {kind,ref,title}（可选；无来源写 {kind:\"self\"}）", additionalProperties: true },
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          if (store.config.readOnly) throw new ClError(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入");
          const tags = Array.isArray(args.tags) ? args.tags.map(String) : [];
          if (args.kind === "idea") {
            const idea = addIdea(store, { title: args.title, body: args.body, project, tags, source: args.source });
            return { ok: true, kind: "idea", idea, project, hint: "验证后可用 cl_ideas 把它标成 verified / refuted / done；需要删除时请先向用户确认，再调 cl_ideas({id, delete:true, confirm:true})" };
          }
          if (args.kind !== "page") throw new ClError(ERROR_CODES.VALIDATE, "kind 只能是 page / idea");
          const existingPage = findPageByContent(store, {
            project,
            title: args.title,
            body: args.body ?? "",
          });
          if (existingPage) {
            return {
              ok: true,
              kind: "page",
              page: {
                id: existingPage.id,
                slug: existingPage.slug,
                title: existingPage.title,
                status: existingPage.status,
                revision: existingPage.revision,
              },
              project,
              deduped: true,
              hint: "内容与已有页面相同，返回原页（未重复建草稿）。",
            };
          }
          const page = draftPage(store, {
            title: args.title,
            slug: slugify(args.title),
            body: args.body ?? "",
            kind: "concept",
            project,
            tags,
            sources: args.source ? [args.source] : [],
          });
          return { ok: true, kind: "page", page: { id: page.id, slug: page.slug, title: page.title, status: page.status, revision: page.revision }, project, hint: "草稿已建；给用户看过后用 cl_page_review 发布" };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_ideas",
      description: "想法板：列出想法（可按项目/状态过滤）；带 id+status/body 时改状态或正文；带 id+delete+confirm:true 时删除（追加删除记录，不再显示在想法板）。",
      parameters: {
        id: { type: "string", description: "要修改或删除的想法 id" },
        status: { type: "string", enum: ["open", "verified", "refuted", "done"], description: "新状态" },
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
        filter: { type: "string", description: "只看某状态；空=全部" },
        limit: { type: "number", description: "条数，默认 20" },
        body: { type: "string", description: "更新想法正文（可选，配合 id）" },
        delete: { type: "boolean", description: "删除想法（需同时传 id 与 confirm:true；先向用户确认）" },
        confirm: { type: "boolean", description: "删除时必须为 true（用户确认后）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          if (args.delete) {
            if (!args.id) throw new ClError(ERROR_CODES.VALIDATE, "删除想法需要提供 id");
            if (args.confirm !== true) throw new ClError(ERROR_CODES.VALIDATE, "删除想法需要 confirm:true（请先向用户确认）");
            const idea = deleteIdea(store, { id: args.id });
            return { ok: true, deleted: true, idea };
          }
          if (args.id) {
            const idea = updateIdea(store, { id: args.id, status: args.status, body: args.body });
            return { ok: true, idea };
          }
          return { ok: true, project, ideas: listIdeas(store, { project, status: args.filter || null, limit: args.limit ?? 20 }) };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_diagnose",
      description:
        "开课诊断：记录用户现在到哪一步（beginner/some/solid）与关注点，并给出建议路径；用 cl_plan 采纳建议。",
      parameters: {
        phase: { type: "string", enum: ["beginner", "some", "solid"], description: "现在到哪一步：beginner=从零、some=有点基础、solid=想先验证" },
        focus: { type: "string", description: "这次想学什么（一句话，≤80 字）" },
        target: { type: "string", description: "想达到什么效果（可选，≤120 字）" },
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          assertWritable(store.config);
          const result = buildDiagnosis(store, { phase: args.phase, focus: args.focus, target: args.target });
          return { ok: true, ...result, project };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_plan",
      description:
        "学习计划：查看路径，或按节点修订（标题/类型/概述/依赖/关联标签/卡片预算/状态）。节点按 id upsert（只更新传入字段，未传字段保留原值），不物理删除。一次写入超过 3 个节点或含归档时返回提案（proposal），先经用户确认再带 confirm:true 重调。",
      parameters: {
        nodeId: { type: "string", description: "要改状态的节点 id（与 status 同时用）" },
        status: { type: "string", enum: ["todo", "active", "done", "archived"], description: "节点状态" },
        nodes: { type: "array", description: "要新建或修改的节点数组", items: { type: "object", additionalProperties: true } },
        goal: { type: "object", additionalProperties: true, description: "写入计划里的目标（可选，通常与 cl_goal 一致）" },
        confirm: { type: "boolean", description: "高风险变更（>3 节点/归档）经用户确认后传 true" },
        project: { type: "string", description: "项目名；省略时按会话/工作区解析。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          let view;
          if (args.nodeId || args.nodes || args.goal !== undefined) {
            assertWritable(store.config);
            const risk = planChangeRisk({ nodes: args.nodes, nodeId: args.nodeId, status: args.status });
            if (risk.risky && args.confirm !== true) {
              return { ...proposePlanChange(store, { nodeId: args.nodeId, status: args.status, nodes: args.nodes, goal: args.goal }), project };
            }
            const updated = updatePlan(store, { nodeId: args.nodeId, status: args.status, nodes: args.nodes, goal: args.goal });
            view = planViewOf(updated, store.config.goals ?? null);
          } else {
            view = planView(store);
          }
          return { ok: true, ...view, project };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_coach_status",
      description: "教练视角的只读统计：首轮通过率、盲区、错题类型、掌握度三档、按天趋势。用于决定练什么，不展示分数。",
      parameters: {
        windowDays: { type: "number", description: "统计窗口天数，默认 30" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          return coachStatus(store, {
            now: new Date(),
            windowDays: args.windowDays ?? 30,
            project: args.project ?? null,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_errors",
      description: "错题视图（M4，只读）：窗口内评分 ≤2 的复习，按错因/标签分组并给出占比（byTypeShare/byTagShare）、近 7 天对比趋势（trend）、下一步建议（nextStep）与反复卡住的改进建议（suggestions）；用来决定下一步练什么，不展示分数。",
      parameters: {
        windowDays: { type: "number", description: "统计窗口天数，默认 30" },
        limit: { type: "number", description: "最近条目上限 1–50，默认 10" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render(args, value) {
          const lines = [`## 最近卡住的地方（${value.windowDays} 天，${value.total} 条）`];
          for (const item of value.recent ?? []) {
            const err = item.errorType ? ` · ${item.errorType}` : "";
            lines.push(`- ${item.front}${err}${item.answerSummary ? `：${item.answerSummary}` : ""}`);
          }
          if (!value.recent?.length) lines.push("- 最近没有卡住的记录。");
          if (value.byTypeShare && Object.keys(value.byTypeShare).length) {
            lines.push("", "## 占比与趋势");
            lines.push("- 错因占比：" + Object.entries(value.byTypeShare).map(([k, v]) => k + " " + Math.round(v * 100) + "%").join(" / "));
            if (value.byTagShare && Object.keys(value.byTagShare).length) lines.push("- 标签占比：" + Object.entries(value.byTagShare).map(([k, v]) => k + " " + Math.round(v * 100) + "%").join(" / "));
            if (value.trend) lines.push("- 趋势：近 7 天 " + value.trend.last7 + " 条，前 7 天 " + value.trend.prev7 + " 条（" + value.trend.direction + "）");
            if (value.nextStep) lines.push("- 下一步：" + value.nextStep);
          }
          if (Array.isArray(value.suggestions) && value.suggestions.length) {
            lines.push("", "## 反复卡住的卡（建议，需用户确认后再改卡）");
            for (const item of value.suggestions) {
              lines.push(`- ${item.front}（卡住 ${item.count} 次）：${item.hint}`);
            }
          }
          return [{ type: "text", text: lines.join("\n") }];
        },
      },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          return errorView(store, {
            now: new Date(),
            windowDays: args.windowDays ?? 30,
            limit: Math.min(50, Math.max(1, Number(args.limit ?? 10) || 10)),
            project: args.project ?? null,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_note",
      description: "给教练/未来的自己留一句笔记（写入 learning_notes.md，不参与调度；同时默认追加到知识库页草稿《学习笔记》，发布仍走 cl_page_review）。",
      parameters: {
        text: { type: "string", description: "笔记内容，≤2000 字" },
        project: { type: "string", description: "项目名（可选，仅用于记录）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          if (store.config.readOnly) throw new ClError("E_READ_ONLY", "当前是只读模式，未写入笔记");
          const value = String(args.text ?? "").trim();
          if (!value) throw new ClError("E_VALIDATE", "text 不能为空");
          if (value.length > 2000) throw new ClError("E_VALIDATE", "text 超过 2000 字");
          const project = resolveProjectFor(store, exec, args.project);
          const note = project ? `[project:${project}] ${value}` : value;
          const path = store.appendNote(note);
          const page = appendNoteToKnowledge(store, { text: value, project });
          return { ok: true, path, page };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_list_cards",
      description: "列卡（只读，M2/P1）：按项目/状态过滤，返回摘要与分页；不返回会话控制。",
      parameters: {
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
        state: { type: "string", enum: ["new", "learning", "review", "relearning"], description: "状态过滤（可选）" },
        limit: { type: "number", description: "每页 1–200，默认 20" },
        offset: { type: "number", description: "跳过条数，默认 0" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const limit = Math.min(200, Math.max(1, args.limit ?? 20));
          const offset = Math.max(0, args.offset ?? 0);
          const all = store
            .listCards()
            .filter((card) => (args.project === undefined ? true : (card.project ?? null) === (args.project || null)))
            .filter((card) => (args.state ? card.state === args.state : true))
            .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
          const page = all.slice(offset, offset + limit).map((card) => ({
            id: card.id,
            front: card.front,
            back: card.back,
            tags: card.tags,
            state: card.state,
            due: card.due,
            project: card.project ?? "default",
          }));
          return { total: all.length, offset, limit, items: page };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_search_cards",
      description: "搜卡（只读）：front/back/tags/criteria 子串匹配，按更新时间倒序。",
      parameters: {
        query: { type: "string", description: "关键词" },
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
        limit: { type: "number", description: "1–50，默认 20" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = args.project === undefined ? undefined : args.project || null;
          const items = store.searchCards(args.query, { project, limit: Math.min(50, args.limit ?? 20) });
          const result = {
            query: args.query,
            total: items.length,
            items: items.map((card) => ({ id: card.id, front: card.front, tags: card.tags, state: card.state, project: card.project ?? "default" })),
          };
          if (items.length === 0) {
            result.hint = String(args.query ?? "").trim() === ""
              ? "关键词为空；请填写要搜索的关键词，或改用 cl_list_cards 查看已有卡。"
              : "没有匹配的卡；可以换个关键词、检查项目范围，或改用 cl_list_cards 查看已有卡后重试。";
          }
          return result;
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_reschedule",
      description: "改期（M2/P1）：把卡推到指定时间或下一个学习日；不写复习记录。一次改期超过 5 张时返回提案（proposal），先经用户确认再带 confirm:true 重调。",
      parameters: {
        cardIds: { type: "array", items: { type: "string" }, description: "1–50 个卡 id" },
        due: { type: "string", description: "ISO 时间（与 skipLearning 二选一）" },
        skipLearning: { type: "boolean", description: "今天先不学，推到下一个 dayStartHour" },
        confirm: { type: "boolean", description: "批量改期（>5 张）经用户确认后传 true" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const ids = [...new Set(args.cardIds ?? [])].filter(Boolean);
          if (ids.length > RESCHEDULE_CONFIRM_THRESHOLD && args.confirm !== true) {
            return proposeReschedule(store, { cardIds: ids, due: args.due, skipLearning: args.skipLearning === true });
          }
          return rescheduleCards(store, { cardIds: args.cardIds ?? [], due: args.due, skipLearning: args.skipLearning === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_export",
      description: "导出状态到空目录（M2）：manifest.json + cards/reviews/config/notes 等，可用 cl_import 导入。",
      parameters: { dir: { type: "string", description: "目标目录（必须为空或不存在）" } },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          assertHostPathArg("dir", args.dir);
          return exportState(store, args.dir);
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_import",
      description: "导入导出目录（M2）。默认 dryRun 预览；写盘需 dryRun:false 且 confirm:true；先备份再合并。",
      parameters: {
        dir: { type: "string", description: "导出目录" },
        dryRun: { type: "boolean", description: "默认 true，只预览" },
        confirm: { type: "boolean", description: "dryRun:false 时必须为 true" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          assertHostPathArg("dir", args.dir);
          return importState(store, args.dir, { dryRun: args.dryRun !== false, confirm: args.confirm === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_optimize",
      description: "参数拟合（M2）：用 ≥20 条带 stabilityBefore 的复习记录拟合 stability 缩放系数并写回 config.fsrsParams；样本不足会返回 E_VALIDATE。",
      parameters: {},
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(_args, exec) {
        try {
          const { store } = await service.ready(exec);
          const fit = fitStabilityScale(store.reviews);
          const next = { ...store.config, fsrsParams: { ...(store.config.fsrsParams ?? {}), stabilityScale: fit.bestScale } };
          store.config = next;
          store.saveConfig();
          return { applied: true, stabilityScale: fit.bestScale, ...fit };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_check_sources",
      description: "来源失效检测（M2，只读）：按卡片的 source.ref 检查文件是否存在、sha256 是否与 source.hash 一致；只读调用方显式给出的来源，不扫描目录。",
      parameters: {
        root: { type: "string", description: "相对 ref 的基准目录（有相对路径时必填）" },
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
        limit: { type: "number", description: "最多检查 200 张，默认 100" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const root = args.root ? path.resolve(args.root) : null;
          const limit = Math.min(200, Math.max(1, args.limit ?? 100));
          const FILE_KINDS = new Set(["note", "loose", "problem"]);
          const cards = store
            .listCards()
            .filter((card) => (args.project === undefined ? true : (card.project ?? null) === (args.project || null)))
            .filter((card) => card.source && card.source.kind !== "self" && card.source.ref)
            .slice(0, limit);
          const results = [];
          for (const card of cards) {
            const ref = String(card.source.ref);
            if (!FILE_KINDS.has(card.source.kind)) {
              results.push({ cardId: card.id, ref, kind: card.source.kind, status: "skipped", reason: "非文件来源，不做失效检查" });
              continue;
            }
            const file = path.isAbsolute(ref) ? ref : root ? path.resolve(root, ref) : null;
            if (!file) {
              results.push({ cardId: card.id, ref, status: "unresolved", reason: "相对路径需要 root" });
              continue;
            }
            let status = "ok";
            let reason = null;
            try {
              const data = fs.readFileSync(file);
              if (card.source.hash && crypto.createHash("sha256").update(data).digest("hex") !== card.source.hash) {
                status = "changed";
                reason = "文件内容与卡片记录的 hash 不一致";
              }
            } catch (error) {
              status = "missing";
              reason = error?.code ?? "读取失败";
            }
            results.push({ cardId: card.id, ref, status, reason });
          }
          const counts = results.reduce((acc, item) => ((acc[item.status] = (acc[item.status] ?? 0) + 1), acc), {});
          return { checked: results.length, counts, items: results };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_upsert",
      description:
        "起草/修订页面（M3，只写草稿，不发布）。一页一个概念；正文由用户与 agent 提供，插件不生成。沉淀知识页按图文并茂要求：至少一张自解释图示（优先手写 SVG，存到工作区并用相对路径引用；也可 PNG；必要时可加动图 GIF）、每个小点尽可能配小图示、必要时，例如软件类的知识可以加上 Python 伪代码 + 对比表/具体例子或类比 + 记忆钩子；不用 mermaid。传 id 表示修订已有页；新页不要传 id。草稿创建/修订后，面板「知识库 → 页面」会自动刷新并默认打开最新草稿/待审草稿，直接请用户在那里查看即可，无需让用户刷新整页或手动切换草稿。",
      parameters: {
        id: { type: "string", description: "修订已有页面时传" },
        title: { type: "string", description: "页面标题（必填）" },
        slug: { type: "string", description: "可选，默认由标题生成；项目内唯一" },
        kind: { type: "string", enum: ["concept", "moc", "index"], description: "默认 concept" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
        body: { type: "string", description: "Markdown 正文（必填），允许 [[slug]]；可内嵌工作区 SVG/PNG/必要时 GIF 动图 ![图注](.continue-learning/assets/xxx.svg)（面板直接显示）" },
        template: { type: "string", enum: ["concept", "project", "problem", "review", "source"], description: "新建页面时套用结构化骨架（body 为空时生效）" },
        tags: { type: "array", items: { type: "string" }, description: "标签" },
        cardIds: { type: "array", items: { type: "string" }, description: "关联卡 id" },
        sources: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            description: "页面来源：{kind, ref, title, hash?}（结构同卡片的 source）",
            properties: {
              kind: { type: "string", enum: ["note", "loose", "problem", "node", "discussion", "page", "skill", "preset", "web", "self"] },
              ref: { type: "string" },
              title: { type: "string" },
              hash: { type: "string" },
            },
          },
          description: "页面来源（结构同卡片的 source）",
        },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const templateBody = !args.id && !(typeof args.body === "string" && args.body.trim())
            ? (pageTemplates[args.template] ?? null)
            : null;
          const page = draftPage(store, {
            id: args.id,
            title: args.title,
            slug: args.slug,
            kind: args.kind,
            project: args.project,
            body: templateBody ?? args.body,
            tags: args.tags,
            cardIds: args.cardIds,
            sources: args.sources,
          });
          const quality = pageQuality(page);
          return {
            id: page.id,
            slug: page.slug,
            status: "draft",
            revision: page.revision,
            title: page.title,
            quality,
            panelHint: quality.warnings.length ? `页面草稿已保存；质量提示：${quality.warnings.join("；")}。面板「知识库 → 页面」会自动刷新并默认打开最新草稿。` : "页面草稿已保存；面板「知识库 → 页面」会自动刷新并默认打开最新草稿。",
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_get",
      description: "读一页（M3）：id 或 slug+project 定位；返回正文、结构派生链接、反向链接、关联卡是否变化、是否有待审草稿。",
      parameters: {
        id: { type: "string", description: "页面 id" },
        slug: { type: "string", description: "页面 slug（需配合 project）" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const page = getPage(store, { id: args.id, slug: args.slug, project: args.project });
          return {
            page,
            links: resolveLinks(store, page),
            backlinks: pageBacklinks(store, page),
            cardsChanged: cardsChangedSince(store, page),
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_list",
      description: "列/搜页面（M3，只读）：默认只看已发布；status=draft 看草稿。",
      parameters: {
        query: { type: "string", description: "标题/正文/标签关键词" },
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
        status: { type: "string", enum: ["published", "draft"], description: "默认 published" },
        kind: { type: "string", enum: ["concept", "moc", "index"] },
        limit: { type: "number", description: "1–100，默认 20" },
        offset: { type: "number", description: "跳过条数" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          return listPages(store, {
            query: args.query,
            project: args.project,
            status: args.status ?? "published",
            kind: args.kind,
            limit: Math.min(100, Math.max(1, args.limit ?? 20)),
            offset: Math.max(0, args.offset ?? 0),
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_review",
      description:
        "审阅页面（M3）：publish 发布草稿、reject 驳回草稿、delete 墓碑删除；三者都必须用户确认（confirm:true）。发布前把草稿给用户看。",
      parameters: {
        id: { type: "string", description: "页面 id" },
        action: { type: "string", enum: ["publish", "reject", "delete"], description: "publish/reject/delete" },
        confirm: { type: "boolean", description: "必须为 true（用户确认后）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const result = reviewPage(store, { id: args.id, action: args.action, confirm: args.confirm === true });
          return { ...result, panelHint: "页面状态已更新；面板「知识库 → 页面」会自动刷新。" };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_merge",
      description:
        "合并页面（M3）：把 fromId 正文并入 intoId 并发布，原页保留（mergedFrom 记血缘）；必须用户确认。",
      parameters: {
        fromId: { type: "string", description: "被合并的页面 id" },
        intoId: { type: "string", description: "接收内容的页面 id" },
        confirm: { type: "boolean", description: "必须为 true（用户确认后）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const result = mergePages(store, { fromId: args.fromId, intoId: args.intoId, confirm: args.confirm === true });
          return { ...result, panelHint: "页面已合并并发布；面板「知识库 → 页面」会自动刷新。" };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_reminder",
      description:
        "每日提醒（M4）：每天至多投递一次、可静音、空库不打扰；会话开始用户没提学习时可调一次，命中才说。",
      parameters: {
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderReminder },
      async execute(args, exec) {
        try {
          // 提醒不初始化目录：工作区还没本地化时静默跳过，等用户真正用学习功能再建。
          const { store } = await service.ready(exec, { init: false });
          return reminderCheck(store, { now: new Date(), project: args.project });
        } catch (error) {
          if (error?.code === ERROR_CODES.VALIDATE) {
            return { enabled: false, reason: "no-workspace", message: "当前工作区还没有知识库目录；第一次用学习功能时会自动初始化。" };
          }
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_weekly",
      description: "周摘要（M4，只读）：近 7 天复习量、新增卡、弱项标签、按天分布与一句建议；不展示分数。",
      parameters: {
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderWeekly },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          return weeklySummary(store, { now: new Date(), project: args.project });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_merge_candidates",
      description: "合并候选（M4，只读）：同项目已发布页标题相似度 ≥0.5 的配对，供用户决定是否 cl_page_merge。",
      parameters: {
        project: { type: "string", description: "项目名；省略=全部" },
        limit: { type: "number", description: "最多 5 对，默认 5" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const pairs = mergeCandidates(store, { project: args.project, limit: Math.min(10, Math.max(1, args.limit ?? 5)) });
          return { pairs };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_health",
      description: "知识健康检查（M5，只读）：孤儿页、断链、久未更新的页、没挂页的卡、待审草稿；并检查磁盘投影（缺失/过期 manifest/已删残留/根脚手架缺失，见 projection 字段）；用于整理知识库。",
      parameters: {
        project: { type: "string", description: "项目名；空字符串=通用区；省略=全部" },
        staleDays: { type: "number", description: "多少天未更新算久未更新，默认 30" },
        limit: { type: "number", description: "每类最多返回条数，默认 20" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderHealth },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          return pageHealth(store, {
            project: args.project,
            staleDays: args.staleDays,
            limit: args.limit,
            now: store.now(),
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_reading_add",
      description:
        "增量阅读（M5，写草稿）：把一段摘录追加到页面的最新草稿；页面不存在时新建草稿。只追加不发布，发布仍要 cl_page_review 确认。",
      parameters: {
        id: { type: "string", description: "已有页面 id（可选）" },
        slug: { type: "string", description: "按 slug 定位页面（可选，配 project）" },
        title: { type: "string", description: "新页面的标题（可选，默认「阅读笔记」）" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
        excerpt: { type: "string", description: "本次摘录的原文/要点（必填）" },
        source: { type: "string", description: "来源（文件/页码/URL/章节，可选）" },
        tags: { type: "array", items: { type: "string" }, description: "标签（仅新建页面时用）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          return addReading(store, {
            id: args.id,
            slug: args.slug,
            title: args.title,
            project: args.project,
            excerpt: args.excerpt,
            source: args.source,
            tags: args.tags,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_page_export",
      description: "知识库增量导出（M4）：把已发布页面导出为 OKF 知识包（按桶分文件 + 根 index.md/log.md/graph.md + 隐藏 .cards/ + manifest）。传 slug 时只导出这一页（可配 view:\"draft\" 导出草稿快照）：它是知识库导出的子集，与整包共用 manifest/冲突处理/根索引/日志/图谱/卡片，不回收其他投影。省略 dir 时增量合并到知识库目录（未变跳过、手改冲突默认不覆盖并备份到 .trash-export/、已删/改名旧投影回收）；force 覆盖手改文件，prune:false 保留旧投影。显式 dir 默认要求空目录，merge:true 才增量合并。不回写页面状态。",
      parameters: {
        dir: { type: "string", description: "目标目录（空或不存在；省略=设置里的知识库目录）" },
        project: { type: "string", description: "项目名；省略=全部（单页导出默认按页面自身项目维护根索引/图谱）" },
        slug: { type: "string", description: "只导出这一个知识页（单页导出，与知识库导出共用 manifest/根索引/日志/图谱/.cards）" },
        view: { type: "string", enum: ["published", "draft"], description: "单页导出视图：默认 published（已发布修订），draft 导出草稿快照" },
        merge: { type: "boolean", description: "允许导出到非空目录并增量合并（省略 dir 时默认 true）" },
        force: { type: "boolean", description: "覆盖与 manifest 不一致/手改的文件（默认 false，先备份并报冲突）" },
        prune: { type: "boolean", description: "merge 模式回收已删/取消发布的旧投影（默认 true，移入 .trash-export/）" },
        by: { type: "string", enum: ["page", "project", "tag"], description: "graph.md 分组粒度（默认 page）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          assertHostPathArg("dir", args.dir);
          const explicitDir = typeof args.dir === "string" && args.dir.trim() !== "" ? args.dir : null;
          const slug = typeof args.slug === "string" && args.slug.trim() !== "" ? args.slug.trim() : null;
          const view = args.view === "draft" ? "draft" : "published";
          if (slug) {
            const projectFilter = typeof args.project === "string" && args.project.trim() !== "" ? normalizeProject(args.project) : undefined;
            let page = null;
            if (view === "draft") {
              const drafts = [...store.draftPages.values()].filter(
                (item) => item.slug === slug && (projectFilter === undefined || (item.project ?? null) === projectFilter),
              );
              if (drafts.length > 1) throw new ClError("E_VALIDATE", `草稿 slug「${slug}」在多个项目里存在，请传 project 指定项目`);
              page = drafts[0] ?? null;
              if (!page) throw new ClError("E_NOT_FOUND", `没有找到草稿页「${slug}」可以导出；请确认已有待审草稿，或省略 view 导出已发布修订`);
            } else {
              const published = [...store.publishedPages.values()].filter(
                (item) => item.slug === slug && (projectFilter === undefined || (item.project ?? null) === projectFilter),
              );
              if (published.length > 1) throw new ClError("E_VALIDATE", `slug「${slug}」在多个项目里已发布，请传 project 指定项目`);
              page = published[0] ?? null;
              if (!page) throw new ClError("E_NOT_FOUND", `已发布页面里没有「${slug}」；可先发布，或显式传 view:"draft" 导出草稿快照`);
            }
            if (explicitDir && args.merge !== true && fs.existsSync(path.resolve(explicitDir)) && fs.readdirSync(path.resolve(explicitDir)).length > 0) {
              throw new ClError("E_VALIDATE", "目标目录必须为空或不存在，避免覆盖已有文件；知识库目录请用 merge 模式");
            }
            const result = exportPage(store, page, { dir: explicitDir, force: args.force === true, by: args.by ?? "page" });
            const extra = explicitDir ? {} : { learningDir: result.dir, source: page.project ? store.workspaceEntry(page.project)?.source ?? null : null };
            return { ...result, ...extra, panelHint: formatExportHint(result) };
          }
          if (explicitDir) {
            const result = exportPages(store, {
              dir: explicitDir,
              project: args.project,
              merge: args.merge === true,
              force: args.force === true,
              prune: args.prune !== false,
              by: args.by ?? "page",
            });
            return { ...result, panelHint: formatExportHint(result) };
          }
          const project = resolveProjectFor(store, exec, args.project);
          const entry = project ? store.workspaceEntry(project) : null;
          // 统一使用 store.artifactsDir（由 config.project.artifactsDir 与工作区规则解析）。
          const dir = store.artifactsDir ?? null;
          if (dir) {
            const result = exportPages(store, { dir, project, merge: true, force: args.force === true, prune: args.prune !== false, by: args.by ?? "page" });
            return { ...result, learningDir: dir, source: entry?.source ?? null, panelHint: formatExportHint(result) };
          }
          throw new ClError("E_VALIDATE", "还没有知识库目录：先在设置里填 project.artifactsDir，或用 cl_learning_home 指定目录，或显式传 dir");
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_learning_home",
      description: "知识库目录工作区（M3）：把项目绑定到一个专门的知识库目录（可与源码仓分离），并搭建分层结构（00-index / 10-knowledge / 20-projects / 30-problems / 90-reviews）。显式传 dir 时会同步设置 project.artifactsDir（用户设置优先于工作区默认目录），并把已发布页重新导出到新目录、自动清理旧目录的插件导出产物（手改文件保留）。只建缺失文件，不覆盖已有内容。",
      parameters: {
        project: { type: "string", description: "项目名；省略=按会话/工作区解析" },
        dir: { type: "string", description: "知识库目录（可不存在，会自动创建；显式传入会设为 project.artifactsDir，省略则用当前统一解析的知识库目录）" },
        source: { type: "string", description: "可选：源码仓路径，供 cl_code_map 与来源引用使用" },
        scaffold: { type: "boolean", description: "是否搭建分层结构，默认 true" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          assertHostPathArg("dir", args.dir);
          assertHostPathArg("source", args.source);
          const explicitDir = typeof args.dir === "string" && args.dir.trim() !== "" ? path.resolve(args.dir.trim()) : null;
          const previousDir = store.artifactsDir;
          if (explicitDir) setConfigValue(store, { key: "project.artifactsDir", value: explicitDir });
          const dir = explicitDir ?? defaultArtifactsDir(store.dir, store.config);
          if (!dir) throw new ClError("E_VALIDATE", "dir 必填：知识库目录的绝对路径（或在工作区放 .continue-learning/ 标记后省略）");
          const project = resolveProjectFor(store, null, args.project) ?? "default";
          let source = typeof args.source === "string" && args.source.trim() !== "" ? path.resolve(args.source.trim()) : null;
          if (source && !fs.existsSync(source)) throw new ClError("E_VALIDATE", "source 不存在：" + source);
          fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
          const created = args.scaffold === false ? [] : scaffoldLearningDir(dir);
          store.bindWorkspace({ project, dir, source });
          const migration = explicitDir ? migrateArtifactsDir(store, previousDir) : null;
          return { project, dir, source, created, ...(migration ? { migration } : {}), panelHint: "知识库目录已绑定；面板设置里的知识库目录会显示实际路径。" };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_code_map",
      description: "代码地图（M3，只读）：对显式目录做结构梳理——目录树、语言分布、入口文件、顶层符号（可按语言过滤、带行号）；用于项目理解页与模块职责卡。不读对话、不修改仓库。需要跨文件调用链时建议搭配代码图 MCP（见 README「代码图 MCP」）。",
      parameters: {
        path: { type: "string", description: "代码目录；省略=用项目绑定的 source" },
        project: { type: "string", description: "项目名；省略=按会话/工作区解析" },
        depth: { type: "number", description: "目录树深度 1–4，默认 2" },
        symbols: { type: "boolean", description: "是否扫描顶层符号（会读文件内容，可选），默认 false" },
        lang: { type: "string", description: "只扫描该语言的符号，如 TypeScript / Python / Go / Rust / Java / js / ts / py（可选）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderCodeMap },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          assertHostPathArg("path", args.path);
          let root = typeof args.path === "string" && args.path.trim() !== "" ? args.path.trim() : null;
          if (!root) {
            const project = resolveProjectFor(store, null, args.project) ?? "default";
            root = store.workspaceEntry(project)?.source ?? null;
          }
          if (!root) throw new ClError("E_VALIDATE", "没有可分析的路径：传 path，或先用 cl_learning_home 绑定 source");
          const depth = Math.max(1, Math.min(4, Number(args.depth ?? 2) || 2));
          return codeMap(root, { depth, symbols: args.symbols === true, lang: typeof args.lang === "string" && args.lang.trim() !== "" ? args.lang : null });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_graph",
      description: "知识图谱（M5）：由页面 [[链接]] 派生 Mermaid flowchart；未解析链接画成虚线。传 dir 时另写一份 OKF `type: mindmap` 的 graph.md（C2）。",
      parameters: {
        project: { type: "string", description: "项目名；省略=全部" },
        by: { type: "string", enum: ["page", "project", "tag"], description: "粒度：page 页面级（默认）/ project 按项目分组 / tag 按标签分组" },
        dir: { type: "string", description: "可选：把图谱写成 graph.md 的目录（OKF mindmap）" },
        title: { type: "string", description: "图谱标题（导出时用）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderGraph },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const by = args.by ?? "page";
          const graph = graphMermaidBy(store, { project: args.project, by });
          if (args.dir) {
            assertHostPathArg("dir", args.dir);
            const dir = String(args.dir);
            fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
            const file = path.join(dir, "graph.md");
            fs.writeFileSync(file, pageGraphMindmap(store, { project: args.project, title: args.title ?? "知识图谱", by }), { mode: 0o600 });
            return { ...graph, file };
          }
          return graph;
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_import_obsidian",
      description: "Obsidian 闪卡导入（M5，只读）：解析显式目录里的 `问题::答案` 与 `#flashcard`，返回候选卡；确认后用 cl_add_cards 写入。不扫子目录。",
      parameters: {
        dir: { type: "string", description: "Obsidian 目录（只解析目录下 .md）" },
        limit: { type: "number", description: "最多 200 张，默认 200" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          assertHostPathArg("dir", args.dir);
          return parseObsidianFlashcards({ dir: args.dir, limit: args.limit });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_settings_set",
      description:
        "写配置的唯一入口。key 见枚举；value 传字符串：数字/布尔/JSON 会按 JSON 解析（如 \"true\"、\"4\"、{\"title\":\"…\"}、null）。readOnly=true 必须带 confirm:true。修改 project.artifactsDir 会自动把已发布页导出到新目录并清理旧目录插件产物（手改文件保留，返回 migration）。",
      parameters: {
        key: { type: "string", enum: SETTINGS_KEYS, description: "配置键" },
        value: { type: "string", description: "配置值（字符串；JSON 值按 JSON 解析）" },
        confirm: { type: "boolean", description: "敏感项确认（readOnly=true 需要）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          let parsed = args.value;
          try {
            parsed = JSON.parse(args.value);
          } catch {
            parsed = args.value;
          }
          const previousDir = store.artifactsDir;
          const result = setConfigValue(store, { key: args.key, value: parsed, confirm: args.confirm === true });
          const migration = args.key === "project.artifactsDir" ? migrateArtifactsDir(store, previousDir) : null;
          return migration ? { ...result, migration } : result;
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_add_cards",
      description:
        "建卡/改卡/删卡。create：front 必填、source 必填（kind/ref/title；无来源用 kind=self）；update：带 id；delete：带 id 且 confirm=true（留墓碑）。一次最多 10 张。注意：直接 cl_add_cards 建的卡不绑定学习路径节点、不推进章节进度；章/节内学习请先用 cl_start_session({nodeId}) 限定出卡范围，再用 cl_next_card 出题。",
      parameters: {
        cards: {
          type: "array",
          description: "卡片数组（create 时每张独立；update/delete 用 id 指定）",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              id: { type: "string", description: "update/delete 时必填" },
              front: { type: "string", description: "一句具体问题/题面" },
              back: { type: "string", description: "参考要点（可选）" },
              criteria: { type: "array", items: { type: "string" }, description: "判据要点；可用「必答：」「加分：」前缀分级" },
              evidence: {
                type: "object",
                description: "证据：{url, quote, fetchedAt}；web/skill/preset 来源强烈建议填写（缺了会被标为未验证）",
                additionalProperties: false,
                properties: {
                  url: { type: "string", description: "可打开的链接" },
                  quote: { type: "string", description: "引文原文（判分时先对照这段）" },
                  fetchedAt: { type: "string", description: "抓取时间，如 2026-12-12T10:00:00+08:00" },
                },
              },
              tags: { type: "array", items: { type: "string" }, description: "标签，如 来源/命令" },
              source: {
                type: "object",
                additionalProperties: false,
                description: "来源：{kind, ref, title, hash?}",
                properties: {
                  kind: { type: "string", enum: ["note", "loose", "problem", "node", "discussion", "page", "skill", "preset", "web", "self"] },
                  ref: { type: "string" },
                  title: { type: "string" },
                  hash: { type: "string" },
                },
              },
              form: { type: "string", enum: ["recall", "cloze", "choice", "code"] },
              answer: { type: "string" },
              answerKind: { type: "string", enum: ["text", "number", "choice", "cloze"] },
            },
          },
        },
        mode: { type: "string", enum: ["create", "update", "delete"], description: "默认 create" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
        sessionId: { type: "string", description: "建卡时所在会话（可选）" },
        confirm: { type: "boolean", description: "删除时必须为 true" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args, exec) {
        try {
          const { store } = await service.ready(exec);
          const project = resolveProjectFor(store, exec, args.project);
          const result = addCards(store, {
            cards: args.cards,
            mode: args.mode ?? "create",
            project,
            sessionId: args.sessionId,
            confirm: args.confirm === true,
          });
          if (args.project !== undefined && args.project !== null && args.project !== "") {
            bindSessionProject(store, exec, args.project);
          }
          return result;
        } catch (error) {
          throw toolError(error);
        }
      },
    });
  } catch (error) {
    for (const dispose of disposers) dispose();
    throw error;
  }

  return () => {
    for (const dispose of disposers) dispose();
  };
}

/** 协议段随开关增删：关闭时宿主会提示「continue-learning:protocol no longer apply」。 */
function registerProtocol(sctx) {
  try {
    const sp = sctx.systemPrompt;
    if (!sp || typeof sp.section !== "function") return () => {};
    const base = typeof sp.getSectionOrder === "function" ? sp.getSectionOrder("TOOLS_SDK") : 5000;
    const dispose = sp.section({ name: "continue-learning:protocol", order: base + 1, text: PROMPT_TEXT, interpolate: false });
    return () => {
      try {
        dispose?.();
      } catch {
        /* 已释放 */
      }
    };
  } catch (error) {
    sctx.logger?.warn?.(`continue-learning: prompt 注入失败：${error?.message ?? error}`);
    return () => {};
  }
}

// 开关即插件生效/失效：有任一工作区开启就注册工具与协议段，全部关闭时整包撤掉。
const runtimeGate = { sctx: null, tools: null, protocol: null, service: null };

function anyWorkspaceEnabled() {
  try {
    const workspaces = readGlobal()?.workspaces ?? {};
    return Object.values(workspaces).some((entry) => entry && entry.enabled === true);
  } catch {
    return false;
  }
}

function syncRuntimeGate(service) {
  runtimeGate.service = service ?? runtimeGate.service;
  const sctx = runtimeGate.sctx;
  if (!sctx) return;
  if (anyWorkspaceEnabled()) {
    if (!runtimeGate.tools) runtimeGate.tools = registerTools(sctx, service);
    if (!runtimeGate.protocol) runtimeGate.protocol = registerProtocol(sctx);
  } else {
    try {
      runtimeGate.tools?.();
    } catch {
      /* ignore */
    }
    try {
      runtimeGate.protocol?.();
    } catch {
      /* ignore */
    }
    runtimeGate.tools = null;
    runtimeGate.protocol = null;
  }
}

/** @param {object} ctx @param {object} [config] */

/**
 * 侧栏 UI 使用的只读状态路由（M3 UI）：POST /api/continue-learning/state。
 * 只暴露派生视图与配置快照，不返回正文全文；不写盘。
 * @param {object} sctx @param {ReturnType<typeof createService>} service
 */
const MISSING_WORKSPACE_HINT =
  "还没有可用的学习工作区：先在输入框左侧开启「学习」，或先绑定项目。";

function registerUiRoute(sctx, service) {
  const json = (value) => Response.json(value, { headers: { "cache-control": "no-store" } });
  // 面板状态是重派生视图：面板每 10s 轮询一次、切屏/刷新也会重发。
  // 短 TTL 缓存（默认 5s）配合文件指纹，命中时直接返回上一次结果；任何状态文件变化立即失效。
  const STATE_CACHE_TTL_MS = Number(process.env.CL_STATE_CACHE_TTL_MS ?? 5000);
  const STATE_CACHE_MAX = 12;
  const stateCache = new Map();
  const scopeFileCache = new Map();
  const STATE_FILE_SIGNATURES = [
    "cards.jsonl",
    "reviews.jsonl",
    "config.json",
    "candidates.json",
    "learning_notes.md",
    "pages.jsonl",
    "page-revisions.jsonl",
    "plan.json",
    "ideas.jsonl",
    "reminders.jsonl",
    "scope.jsonl",
    "workspaces.jsonl",
    "sessions.jsonl",
    "activity.json",
    "runtime/tool-trace.jsonl",
  ];
  const GLOBAL_STATE_FILES = ["global.json", "background.json", "background.bin"];
  const fileSignature = (file) => {
    try {
      const stat = fs.statSync(file, { bigint: true });
      return `${stat.mtimeNs}:${stat.size}`;
    } catch {
      return "-";
    }
  };
  const workspaceStateSignature = (dir) => {
    if (!dir) return "";
    return STATE_FILE_SIGNATURES.map((rel) => fileSignature(path.join(dir, ".continue-learning", rel))).join("|");
  };
  const globalStateSignature = () => {
    const dir = globalStateDir();
    return GLOBAL_STATE_FILES.map((rel) => fileSignature(path.join(dir, rel))).join("|");
  };
  const rememberState = (key, signature, value) => {
    stateCache.delete(key);
    stateCache.set(key, { signature, at: Date.now(), value });
    while (stateCache.size > STATE_CACHE_MAX) {
      const oldest = stateCache.keys().next().value;
      stateCache.delete(oldest);
    }
  };
    // 路由侧解析：优先客户端给的 cwd；没有 cwd 时，只在「已知绑定过该会话」的状态目录里找，
    // 绝不跨工作区兜底，避免新会话显示上一个工作区的项目。
    // 客户端可能把状态目录（…/.continue-learning）当工作区 cwd 传上来：统一还原成工作区根，
    // 否则会把状态目录登记成独立工作区，并生成嵌套的 .continue-learning。
    // 单一判定：所有「会话/工作区/启用状态」的决策都走 workspace-resolve，不在路由里各写一套。

    const readScopeFile = async (dir) => {
      const file = path.join(dir, ".continue-learning", "scope.jsonl");
      let signature;
      try {
        const stat = await fs.promises.stat(file, { bigint: true });
        signature = `${stat.mtimeNs}:${stat.size}`;
      } catch {
        return [];
      }
      const cached = scopeFileCache.get(file);
      if (cached && cached.signature === signature) return cached.rows;
      const text = await fs.promises.readFile(file, "utf8");
      const rows = [];
      for (const line of text.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          rows.push(JSON.parse(trimmed));
        } catch {
          /* 坏行跳过 */
        }
      }
      scopeFileCache.set(file, { signature, rows });
      if (scopeFileCache.size > 64) {
        const oldest = scopeFileCache.keys().next().value;
        scopeFileCache.delete(oldest);
      }
      return rows;
    };

    const findBoundCwd = async (sessionId) => {
      if (!sessionId) return null;
      for (const entry of service.stores().values()) {
        try {
          if (entry.store.scopeProject(sessionId, entry.cwd)) return path.resolve(entry.cwd ?? entry.store?.dir ?? "");
        } catch {
          /* 单个目录读失败不影响其它候选 */
        }
      }
      // 宿主重启后内存 stores 为空：先直接读各工作区的 scope.jsonl（不依赖 store 初始化，
      // 关闭着的工作区也能命中），再退回 readyWithCwd，避免「开关开了、面板却没数据」（BUG-59）。
      try {
        const registry = readGlobal().workspaces ?? {};
        for (const [dir] of Object.entries(registry)) {
          try {
            const scope = await readScopeFile(dir);
            const hit = scope.find((row) => row?.type === "scope_bound" && row?.data?.sessionId === sessionId);
            if (hit) return path.resolve(dir);
          } catch {
            /* 没有 scope.jsonl 的工作区跳过 */
          }
        }
        for (const [dir] of Object.entries(registry)) {
          // 关闭着的工作区也要能识别：否则「关了之后按钮就失效」。
          try {
            const entry = await service.readyWithCwd(dir, { init: false });
            if (entry && entry.store.scopeProject(sessionId, entry.cwd ?? dir)) return path.resolve(entry.cwd ?? entry.store?.dir ?? dir);
          } catch {
            /* 单个工作区读不到不影响其它候选 */
          }
        }
      } catch {
        /* 全局登记读失败按无绑定处理 */
      }
      return null;
    };

    /**
     * 所有 UI 路由的唯一入口：返回 { dir, enabled, reason, entry }。
     * @param {{cwd?: string|null, sessionId?: string|null, project?: string}} body
     * @param {{init?: boolean, allowActivityFallback?: boolean}} [options]
     */
    const resolveContext = async (body, { init = false, allowActivityFallback = false } = {}) => {
      let rawCwd = typeof body?.cwd === "string" && body.cwd.trim() !== "" ? body.cwd.trim() : null;
      const sessionId = typeof body?.sessionId === "string" && body.sessionId !== "" ? body.sessionId : null;
      if (!rawCwd && !sessionId && allowActivityFallback) rawCwd = recentWorkspaceByActivity();
      const boundDir = await findBoundCwd(sessionId);
      const target = resolveWorkspaceTarget({ rawCwd, boundDir, registry: readGlobal().workspaces ?? {} });
      if (!target) return { dir: null, enabled: false, reason: "none", entry: null };
      if (target.reason === "closed") return { ...target, entry: null };
      let entry = null;
      try {
        entry = await service.readyWithCwd(target.dir, { init });
      } catch {
        entry = null;
      }
      return { ...target, entry };
    };

  // 客户端拿不到 cwd/session（如右栏面板刚挂载）时，用「15 分钟内刚有学习活动」的已启用工作区兜底，避免把面板判成未初始化。
  const recentWorkspaceByActivity = () => {
    try {
      const registry = readGlobal().workspaces ?? {};
      let best = null;
      for (const [dir, meta] of Object.entries(registry)) {
        if (meta?.enabled !== true) continue;
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(dir, ".continue-learning", "activity.json"), "utf8"));
          const at = Date.parse(raw?.at);
          if (!Number.isFinite(at)) continue;
          const age = Date.now() - at;
          if (age < 0 || age > 15 * 60 * 1000) continue;
          if (!best || age < best.age) best = { dir, age };
        } catch {
          /* 单个工作区读不到不影响其它候选 */
        }
      }
      return best?.dir ?? null;
    } catch {
      return null;
    }
  };

  // 客户端会话 cwd 缺失（宿主重启后快照为空）时，按 sessionId 反查已登记工作区；
  // 只在「已启用且有状态目录」的工作区里找，不跨工作区兜底。
  const resolveBodyEntry = async (body, init = true) => {
    const context = await resolveContext(body, { init });
    return context.entry;
  };

  // 工作区未初始化时，外观/语言仍应可用：把全局配置一并返回。
  const uninitializedView = (enabled = false, learningDefault = null) => {
    const bg = readGlobalBackground();
    const global = readGlobal();
    return {
      enabled: enabled === true,
      initialized: false,
      message: INIT_HINT,
      meta: { version: PLUGIN_VERSION },
      learningDefault: typeof learningDefault === "string" && learningDefault !== "" ? learningDefault : null,
      // 未启用/未初始化时也返回全局外观，主题与背景不依赖工作区。
      ui: {
        ...global.appearance,
        debugUiLog: global.debug?.uiLog === true,
        background: Boolean(bg),
        backgroundSavedAt: bg?.savedAt ?? 0,
        language: global.language ?? null,
        lastProject: global.display?.lastProject ?? null,
      },
    };
  };

  const handler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const cwdHint = normalizeWorkspaceCwd(typeof body?.cwd === "string" ? body.cwd : null);
      let store;
      let sessions;
      let workspaceView = null;
      let workspaceDirCandidate = null;
      try {
        // 面板刚打开时可能既没有 cwd 也没有 sessionId：用刚活跃的已启用工作区兜底。
        let context = await resolveContext(body, { init: false, allowActivityFallback: true });
        appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "state-resolve", detail: JSON.stringify({ cwd: body?.cwd ?? null, sessionId: body?.sessionId ?? null, dir: context.dir, enabled: context.enabled, reason: context.reason, entry: Boolean(context.entry) }) });
        if (!context.dir) {
          const pending = typeof body?.sessionId === "string" ? getSessionToggle(body.sessionId) : undefined;
          appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "state-pending", detail: JSON.stringify({ sessionId: body?.sessionId ?? null, pending: pending ?? null }) });
          return json({ ok: true, value: { ...uninitializedView(pending === true, cwdHint), pendingToggle: pending ?? null } });
        }
        if (typeof body?.sessionId === "string") {
          const pending = getSessionToggle(body.sessionId);
          if (typeof pending === "boolean") {
            try {
              setWorkspaceEnabled(context.dir, pending);
              clearSessionToggle(body.sessionId);
              appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "toggle-materialized", detail: JSON.stringify({ dir: context.dir, enabled: pending }) });
              // 刚落地开关就要立刻按新状态取数据：否则「按钮已开、面板还是未开始」（BUG-60）。
              context = await resolveContext(body, { init: pending === true, allowActivityFallback: true });
            } catch { /* 落盘失败不影响读状态 */ }
          }
        }
        if (!context.entry || context.reason === "closed" || context.enabled !== true) {
          // 登记为「关闭」时即使状态目录还在，也必须回未启用视图，不能让面板继续显示数据。
          return json({ ok: true, value: uninitializedView(context.enabled === true, context.dir ?? cwdHint) });
        }
        workspaceView = { dir: context.dir, enabled: true, reason: context.reason };
        workspaceDirCandidate = context.dir;
        ({ store, sessions } = context.entry);
      } catch (error) {
        // 没有工作区时不要抛「参数不合法」，改成可操作的初始化提示。
        if (error?.code === ERROR_CODES.VALIDATE) {
          return json({ ok: true, value: uninitializedView(false, cwdHint) });
        }
        throw error;
      }
      const now = new Date();
      const dayStartHour = store.config.dayStartHour ?? 4;
      const explicit = typeof body?.project === "string" && body.project.trim() !== ""
        ? normalizeProject(body.project.trim())
        : null;
      const bound = typeof body?.sessionId === "string" && body.sessionId !== ""
        ? store.scopeProject(body.sessionId, workspaceView?.dir)
        : null;
      // 「跟随会话」= 跟随这个会话所属的工作区：没显式绑项目时，用工作区目录名，不再靠猜。
      const workspaceBase = workspaceView?.dir
        ? normalizeProject(path.basename(workspaceView.dir.replace(/[\\/]+$/, "")))
        : null;
      const cwdBase = typeof body?.cwd === "string" && body.cwd.trim() !== ""
        ? normalizeProject(path.basename(body.cwd.trim().replace(/[\\/]+$/, "")))
        : workspaceBase;
      // 不跨工作区兜底：不认识的会话不拿「最近项目」冒充，否则会把别的工作区的项目带过来。
      // 会话绑定只在这个会话所属工作区内有效：同名，或「工作区/主题」前缀（BUG-64）。
      const boundInWorkspace = bound && workspaceBase && (bound === workspaceBase || bound.startsWith(workspaceBase + "/"))
        ? bound
        : null;
      if (bound && !boundInWorkspace) {
        appendRuntimeLog({ ts: new Date().toISOString(), level: "warn", scope: "route", event: "scope-ignored", detail: JSON.stringify({ sessionId: body?.sessionId ?? null, bound, workspace: workspaceBase, dir: workspaceView?.dir ?? null }) });
      }
      let project = explicit ?? boundInWorkspace ?? workspaceBase ?? cwdBase ?? store.config.project?.default ?? null;
      let scopeSource = explicit ? "explicit" : boundInWorkspace ? "session" : workspaceBase ? "workspace" : "default";
      // 有会话 id 却不认这个会话时不要猜项目：猜出来的「最近活动/最近项目」会把别的工作区的项目带进来（BUG-63）。
      const hasSession = typeof body?.sessionId === "string" && body.sessionId !== "";
      if (!project && !hasSession) {
        // UI 拿不到会话 id/工作区时，允许跟随 15 分钟内刚发生的工具活动（非全局最近项目）。
        const hint = store.readActivity?.();
        const age = hint ? Date.now() - Date.parse(hint.at) : Number.POSITIVE_INFINITY;
        if (hint && age >= 0 && age <= 15 * 60 * 1000) {
          project = normalizeProject(hint.project);
          scopeSource = "activity";
        }
      }
      if (!project && !hasSession) {
        // 全局界面记忆：只用于展示兜底，不参与工具侧项目解析。
        const remembered = readLastProject();
        if (remembered) {
          project = normalizeProject(remembered);
          scopeSource = "last";
        }
      }
      appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "state-project", detail: JSON.stringify({ project, source: scopeSource, cwd: body?.cwd ?? null, sessionId: body?.sessionId ?? null, dir: workspaceView?.dir ?? null }) });
      if (!project) {
        return json({
          ok: true,
          value: {
            initialized: false,
            meta: { version: PLUGIN_VERSION },
            message: "还没确定项目。回到对话里说一句「开始学习」即可绑定当前工作区；也可以在右上角选一个项目。",
          },
        });
      }
      const cacheKey = `${workspaceView?.dir ?? ""}|${workspaceView?.reason ?? ""}|${workspaceDirCandidate ?? ""}|${cwdHint ?? ""}|${project}|${scopeSource}|${typeof body?.sessionId === "string" ? body.sessionId : ""}`;
      const stateSignature = `${workspaceStateSignature(workspaceView?.dir ?? "")}|${globalStateSignature()}`;
      const cacheNow = Date.now();
      const cachedState = stateCache.get(cacheKey);
      if (cachedState && cachedState.signature === stateSignature && cacheNow - cachedState.at < STATE_CACHE_TTL_MS) {
        return json({ ok: true, value: cachedState.value });
      }
      const queue = buildQueue(store, { now, project, limit: 20 });
      const cardDetail = (card) => ({
        back: card.back ?? "",
        criteria: Array.isArray(card.criteria) ? card.criteria : [],
        tags: card.tags ?? [],
        source: card.source ?? null,
        evidence: card.evidence ?? null,
      });
      const scopedCards = store.listCards().filter(
        (card) => project === "default" || (card.project ?? "default") === project,
      );
      const pages = listPages(store, { project, status: "published", limit: 20 });
      const drafts = listPages(store, { project, status: "draft", limit: 20 });
      const draftById = new Map(drafts.items.map((page) => [page.id, page]));
      const publishedIds = new Set(pages.items.map((page) => page.id));
      const pageRows = [
        ...pages.items.map((page) => { const draft = draftById.get(page.id); return { ...page, hasDraft: Boolean(draft), draftUpdatedAt: draft?.updatedAt ?? null }; }),
        ...drafts.items.filter((page) => !publishedIds.has(page.id)).map((page) => ({ ...page, draft: true, draftUpdatedAt: page.updatedAt })),
      ];
      const scopedProject = project === "default" ? null : project;
      const health = pageHealth(store, { project: scopedProject, now, limit: 5 });
      const errors = errorView(store, { now, project: scopedProject, limit: 50 });
      const weekly = weeklySummary(store, { now, project: scopedProject, health });
      const activeSessions = [...sessions.sessions.values()]
        .filter((session) => session.project === project && session.state === "active")
        .map((session) => ({
          sessionId: session.id,
          mode: session.mode,
          reviewed: session.reviewed.size,
          limit: session.limit,
        }));
      const todayAll = reviewsOnDay(store, now, dayStartHour);
      const today = project === "default" ? todayAll : todayAll.filter((log) => (log.project ?? "default") === project);
      const todayIds = new Set(today.map((log) => log.cardId));
      const history = (() => {
        const counts = new Map();
        for (const log of store.reviews) {
          if (project !== "default" && (log.project ?? "default") !== project) continue;
          const key = dayKey(toDate(log.reviewedAt), dayStartHour);
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const out = [];
        const start = startOfToday(now, dayStartHour);
        for (let i = 27; i >= 0; i -= 1) {
          const day = new Date(start.getTime() - i * 86400000);
          const key = dayKey(day, dayStartHour);
          out.push({ date: key, count: counts.get(key) ?? 0 });
        }
        return out;
      })();
      const future7 = (() => {
        const start = startOfToday(now, dayStartHour).getTime();
        const out = [];
        for (let i = 0; i < 7; i += 1) {
          const from = new Date(start + i * 86400000);
          out.push({ date: dayKey(from, dayStartHour), count: 0 });
        }
        const endToday = start + 86400000;
        for (const card of scopedCards) {
          if (card.state === "new") continue;
          const due = toDate(card.due ?? 0).getTime();
          if (!Number.isFinite(due)) continue;
          let bucketIndex;
          if (due <= endToday) bucketIndex = 0;
          else bucketIndex = Math.ceil((due - start) / 86400000) - 1;
          if (bucketIndex >= 0 && bucketIndex < out.length) out[bucketIndex].count += 1;
        }
        return out;
      })();
      const bg = globalUiStore.readBackground();
      const goal = goalStatus(store, { now });
      const scopedGoal = goal && (!goal.scope || goal.scope === project) ? goal : null;
      const globalState = readGlobal();
      const planSnapshot = planView(store);
      const revisionMap = pageRevisionsMap(store, pageRows.map((page) => page.id), 4);
      const value = {
          enabled: true,
          workspace: workspaceView,
          now: localIso(now),
          project,
          scope: { sessionId: typeof body?.sessionId === "string" ? body.sessionId : null, source: scopeSource },
          projects: store.listProjects({ limit: 20 }).map((entry) => entry.project ?? "default"),
          queue: {
            due: queue.due,
            newQuotaLeft: queue.new.quotaLeft,
            newAvailable: queue.new.available,
            newLearnable: queue.new.learnable,
            capped: queue.capped,
            cards: queue.items.slice(0, 50).map((card) => ({
              cardId: card.id,
              front: card.front,
              ...cardDetail(card),
              state: card.state,
              reviewedToday: todayIds.has(card.id),
            })),
          },
          stages: (() => {
            const row = (card) => ({
              cardId: card.id,
              front: card.front,
              ...cardDetail(card),
              state: card.state,
              reps: card.reps ?? 0,
              due: card.due ?? null,
              sourceTier: evidenceTier(card),
              criteriaTotal: (card.criteria ?? []).length,
              quote: typeof card.evidence?.quote === "string" && card.evidence.quote.trim() !== "" ? String(card.evidence.quote).slice(0, 140) : null,
              sourceTitle: card.source?.title ?? null,
            });
            const fresh = [];
            const learning = [];
            const dueList = [];
            const scheduled = [];
            for (const card of scopedCards) {
              const dueDate = new Date(card.due ?? 0);
              if (card.state === "new") fresh.push(card);
              else if (card.state === "learning" && dueDate > now) learning.push(card);
              else if (card.state !== "new" && dueDate <= now) dueList.push(card);
              else if (card.state !== "new" && card.state !== "learning" && dueDate > now) scheduled.push(card);
            }
            const byDue = (a, b) => new Date(a.due ?? 0) - new Date(b.due ?? 0);
            // 分类按排期是否已到优先：已到排期的卡（含学习中逾期）一律进待复习，和队列该复习同口径。
            learning.sort(byDue);
            dueList.sort(byDue);
            scheduled.sort(byDue);
            const stabilityTier = (card) => {
              const days = Number(card.stability);
              if (!Number.isFinite(days) || days <= 0) return "unknown";
              return days < 7 ? "fragile" : days < 30 ? "familiar" : "stable";
            };
            return {
              new: fresh.slice(0, 50).map(row),
              learning: learning.slice(0, 50).map((card) => ({ ...row(card), tier: stabilityTier(card) })),
              review: dueList.slice(0, 50).map((card) => ({ ...row(card), tier: stabilityTier(card) })),
              scheduled: scheduled.slice(0, 50).map((card) => ({ ...row(card), tier: stabilityTier(card) })),
              counts: { new: fresh.length, learning: learning.length, review: dueList.length, scheduled: scheduled.length },
            };
          })(),
          today: {
            reviews: today.length,
            cardCount: todayIds.size,
            cards: (() => {
              const seen = new Set();
              const rows = [];
              for (const log of [...today].reverse()) {
                if (seen.has(log.cardId)) continue;
                seen.add(log.cardId);
                const card = store.getCard(log.cardId);
                if (!card) continue;
                rows.push({
                  cardId: log.cardId,
                  front: card.front,
                  ...cardDetail(card),
                  rating: log.rating ?? null,
                  due: card.due ?? null,
                  reviewedAt: log.reviewedAt ?? null,
                  sourceTier: evidenceTier(card),
                  criteriaHit: Array.isArray(log.criteriaHit) ? log.criteriaHit : null,
                  criteriaTotal: log.criteriaTotal ?? (card.criteria ?? []).length,
                  answerSummary: log.answerSummary ?? null,
                  reviewKind: log.reviewKind ?? null,
                });
                if (rows.length >= 50) break;
              }
              return rows;
            })(),
          },
          todayPlan: buildToday(store, { project, now, cards: scopedCards }),
          history,
          future7,
          loop: (() => {
            const progress = loopProgress(store, { project, now, plan: planSnapshot });
            return { ...progress, sentence: loopSentence(progress) };
          })(),
          stageReview: (() => {
            const review = buildStageReview(store, { project, now, plan: planSnapshot });
            return { ...review, sentence: stageSentence(review) };
          })(),
          plan: planSnapshot,
          diagnosis: planSnapshot.diagnosis ?? null,
          ideas: listIdeas(store, { project, limit: 20 }),
          pages: pageRows.map((page) => ({
            id: page.id,
            slug: page.slug,
            title: page.title,
            kind: page.kind,
            draft: page.draft === true,
            hasDraft: page.hasDraft === true,
            updatedAt: page.updatedAt,
            draftUpdatedAt: page.draftUpdatedAt ?? null,
            revisions: (revisionMap.get(page.id) ?? []).map((entry) => ({ revision: entry.revision, at: entry.at, title: entry.title })),
          })),
          drafts: drafts.total,
          health: {
            totals: health.totals,
            orphanPages: health.orphanPages.slice(0, 3),
            brokenLinks: health.brokenLinks.slice(0, 3),
            stalePages: (health.stalePages ?? []).slice(0, 3),
            projection: health.projection ?? null,
          },
          graphStats: (() => {
            const scoped = [...store.publishedPages.values()].filter(
              (page) => project === "default" || project === undefined ? true : (page.project ?? null) === (project ?? null),
            );
            const slugs = new Set(scoped.map((page) => page.slug));
            const linkIndex = pageLinkIndex(store);
            let links = 0;
            const backlinks = new Map(scoped.map((page) => [page.slug, 0]));
            let unresolved = 0;
            const edges = [];
            for (const page of scoped) {
              for (const link of resolveLinks(store, page, linkIndex)) {
                if (link.slug === page.slug) continue;
                if (link.pageId || slugs.has(link.slug)) {
                  links += 1;
                  backlinks.set(link.slug, (backlinks.get(link.slug) ?? 0) + 1);
                  edges.push({ from: page.slug, to: link.slug, resolved: true });
                } else {
                  unresolved += 1;
                  edges.push({ from: page.slug, to: link.slug, resolved: false });
                }
              }
            }
            // BUG-101：孤页与 pageHealth 的「孤儿页」同口径（无反向链接且未挂卡），避免同屏两个数打架。
            const isolated = scoped.filter((page) => (backlinks.get(page.slug) ?? 0) === 0 && !(page.cardIds ?? []).length).length;
            const hubs = [...backlinks.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
              .map(([slug, n]) => ({ slug, backlinks: n }));
            const nodes = scoped.map((page) => ({
              slug: page.slug,
              title: page.title ?? page.slug,
              project: page.project ?? null,
              kind: page.kind ?? "concept",
              tags: (page.tags ?? []).slice(0, 4),
              backlinks: backlinks.get(page.slug) ?? 0,
            }));
            return { pages: scoped.length, links, isolated, unresolved, hubs, nodes, edges };
          })(),
          errors,
          toolTrace: summarizeToolTrace(readToolTrace(store.dir)),
          weekly,
          goal: scopedGoal,
          goalMeta: store.config.goals ?? null,
          sessions: activeSessions,
          ui: {
            // 外观是全局共享配置：只以 global.json 为准，不读工作区 store，也不读旧 shared.json。
            ...globalState.appearance,
            debugUiLog: globalState.debug?.uiLog === true,
            language: globalState.language ?? null,
            lastProject: globalState.display?.lastProject ?? null,
            background: Boolean(bg),
            backgroundSavedAt: bg?.savedAt ?? 0,
          },
          meta: {
            version: PLUGIN_VERSION,
            updatedAt: (() => {
              const logs = Array.isArray(store.reviews) ? store.reviews : [];
              const last = logs.length ? logs[logs.length - 1].reviewedAt ?? null : null;
              return last ?? store.config.updatedAt ?? null;
            })(),
          },
          config: {
            readOnly: store.config.readOnly === true,
            dayStartHour: store.config.dayStartHour ?? 4,
            dailyCap: store.config.dailyCap ?? 20,
            newPerDay: store.config.newPerDay ?? 5,
            reminder: store.config.reminder ?? null,
            guidance: store.config.guidance ?? "standard",
            pages: { syncFiles: store.config.pages?.syncFiles !== false },
            projectDefault: store.config.project?.default ?? null,
            artifactsDir: store.config.project?.artifactsDir ?? null,
            learningDefault: store.artifactsDir ?? null,
          },
      };
      rememberState(cacheKey, stateSignature, value);
      return json({ ok: true, value });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "状态读取失败" } });
    }
  };

  // 外观/语言等是全局共享配置：不依赖任何工作区状态目录（~/.continue-learning/shared.json + background.*）。
  const globalUiStore = {
    get config() {
      return { ui: readGlobal().appearance };
    },
    set config(_next) {},
    saveBackground: saveGlobalBackground,
    readBackground: readGlobalBackground,
    clearBackground: clearGlobalBackground,
  };

  const themeHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const store = globalUiStore;
      if (body?.clearBackground === true) store.clearBackground();
      let background = null;
      if (typeof body?.backgroundDataUrl === "string" && body.backgroundDataUrl !== "") {
        const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(body.backgroundDataUrl);
        if (!match) throw new ClError(ERROR_CODES.VALIDATE, "背景图必须是 PNG/JPEG/WebP 的 data URL");
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length > 4 * 1024 * 1024) throw new ClError(ERROR_CODES.VALIDATE, "背景图不能超过 4MB");
        background = store.saveBackground(buffer, match[1]);
      }
      if (typeof body?.theme === "string") setConfigValue(store, { key: "ui.theme", value: body.theme });
      if (typeof body?.mode === "string") setConfigValue(store, { key: "ui.mode", value: body.mode });
      if (body && "custom" in body) setConfigValue(store, { key: "ui.custom", value: body.custom ?? null });
      if (body && "veil" in body) setConfigValue(store, { key: "ui.veil", value: body.veil });
      if (typeof body?.backgroundFit === "string") setConfigValue(store, { key: "ui.backgroundFit", value: body.backgroundFit });
      if (body?.language === "zh" || body?.language === "en") updateGlobal({ language: body.language });
      if (typeof body?.debugUiLog === "boolean") updateGlobal({ debug: { uiLog: body.debugUiLog } });
      if (body?.clearDisplayMemory === true) updateGlobal({ display: { lastProject: null, lastProjectAt: null } });
      return json({
        ok: true,
        value: {
          ui: { ...store.config.ui, debugUiLog: readGlobal().debug.uiLog === true },
          background: Boolean(store.readBackground()),
          saved: background,
          debugUiLog: readGlobal().debug.uiLog === true,
          lastProject: readGlobal().display.lastProject ?? null,
        },
      });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "主题保存失败" } });
    }
  };

  // 工作区启停：开关只写全局登记；启用时惰性创建状态目录，关闭时不动学习数据。
  const toggleHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const enabled = body?.enabled === true;
      // 与状态接口共用同一套判定：关的是「解析出来的那个工作区」，不再各自推导。
      const context = await resolveContext(body, { init: false, allowActivityFallback: true });
      appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "toggle-args", detail: JSON.stringify({ rawCwd: body?.cwd ?? null, dir: context.dir, reason: context.reason, enabled }) });
      if (!context.dir) {
        // 按钮是全局项：工作区还没解析出来（刚重启、会话未绑定）时，先按会话记住，
        // 等下一次状态请求解析出目录再落进 workspaces 登记。
        if (typeof body?.sessionId === "string" && body.sessionId !== "") {
          setSessionToggle(body.sessionId, enabled);
          appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "toggle-pending", detail: JSON.stringify({ sessionId: body.sessionId, enabled }) });
          syncRuntimeGate(service);
          return json({ ok: true, value: { cwd: null, enabled, pending: true } });
        }
        appendRuntimeLog({ ts: new Date().toISOString(), level: "warn", scope: "route", event: "toggle-missing-cwd", detail: JSON.stringify({ hasCwd: !!body?.cwd, hasSession: !!body?.sessionId }) });
        return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: "缺少会话或工作区，无法启用或关闭持续学习：请在会话内点击，或先打开一个工作区" } });
      }
      if (enabled) {
        try {
          await service.readyWithCwd(context.dir, { init: true });
        } catch {
          /* 目录不可写时由 setWorkspaceEnabled 的统一错误处理兜底 */
        }
      }
      setWorkspaceEnabled(context.dir, enabled);
      syncRuntimeGate(service);
      return json({ ok: true, value: { cwd: context.dir, enabled, reason: context.reason } });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "启停状态保存失败" } });
    }
  };

  const settingsHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const key = typeof body?.key === "string" ? body.key.trim() : "";
      if (!key) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: "缺少配置键（key），无法保存设置" } });
      const entry = await resolveBodyEntry(body, false);
      if (!entry) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: MISSING_WORKSPACE_HINT } });
      // 学习主旨（起点/关注点）写在 plan.json 的 diagnosis，与 cl_diagnose 同一入口。
      if (key === "diagnosis") {
        if (entry.store.config.readOnly === true) throw new ClError(ERROR_CODES.READ_ONLY, "为什么：当前工作区在只读模式。怎么办：先在设置里把 readOnly 设为 false 再重试。");
        const diagnosis = buildDiagnosis(entry.store, body?.value ?? {});
        appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "settings-diagnosis", detail: JSON.stringify({ phase: diagnosis.phase, focus: diagnosis.focus ?? null }) });
        return json({ ok: true, value: { key, value: diagnosis, config: entry.store.config } });
      }
      const previousDir = entry.store.artifactsDir;
      const result = setConfigValue(entry.store, { key, value: body?.value, confirm: body?.confirm === true });
      const migration = key === "project.artifactsDir" ? migrateArtifactsDir(entry.store, previousDir) : null;
      appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "settings-set", detail: JSON.stringify({ key, value: result.value }) });
      return json({ ok: true, value: { key: result.key, value: result.value, config: entry.store.config, ...(migration ? { migration } : {}) } });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? ERROR_CODES.STORE, message: error?.message ?? "设置保存失败" } });
    }
  };

  const pageDetailHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const slug = typeof body?.slug === "string" && body.slug.trim() !== "" ? body.slug.trim() : null;
      if (!slug) {
        return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: "缺少页面 slug，无法读取修订" } });
      }
      const entry = await resolveBodyEntry(body, false);
      if (!entry) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: MISSING_WORKSPACE_HINT } });
      const page = getPage(entry.store, { slug });
      if (!page) throw new ClError(ERROR_CODES.NOT_FOUND, `页面 ${slug} 不存在`);
      // 面板默认给已发布正文；view=draft 时只读预览未审草稿（不改状态、不发布）。
      const draftView = entry.store.draftPages.get(page.id) ?? null;
      const shown = body?.view === "draft" && draftView ? draftView : page;
      const revisions = pageRevisions(entry.store, page.id, 10);
      // 面板要长期显示“导出到哪个文件”，落点与投影/导出统一：知识库目录下的桶目录。
      const exportFile = pageExportPath(entry.store, page) ?? path.join(entry.store.artifactsDir, "pages", `${page.slug || page.id.slice(0, 8)}.md`);
      let exported = null;
      try {
        const stat = fs.statSync(exportFile);
        exported = { path: exportFile, at: stat.mtime.toISOString(), bytes: stat.size };
      } catch {
        exported = null;
      }
      return json({
        ok: true,
        value: {
          page: {
            id: page.id,
            slug: page.slug,
            title: shown.title,
            body: shown.body ?? "",
            revision: shown.revision ?? 1,
            kind: shown.kind,
            status: shown.status ?? null,
            tags: Array.isArray(shown.tags) ? shown.tags : [],
            updatedAt: shown.updatedAt ?? null,
            backlinks: pageBacklinks(entry.store, page).map((entry2) => ({ slug: entry2.slug ?? null, title: entry2.title ?? entry2.slug, project: entry2.project ?? null })),
            hasDraft: Boolean(draftView && entry.store.publishedPages.get(page.id)),
            draftRevision: draftView?.revision ?? null,
            publishedRevision: page.status === "published" ? page.revision ?? null : null,
          },
          export: exported,
          exportPath: exportFile,
          revisions: revisions.map((row) => ({
            revision: row.revision,
            at: row.at,
            title: row.title,
            body: row.body ?? "",
            status: row.status ?? null,
          })),
        },
      });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "修订读取失败" } });
    }
  };

  const pageExportHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const id = typeof body?.id === "string" && body.id.trim() !== "" ? body.id.trim() : null;
      if (!id) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: "缺少页面 id，无法导出" } });
      const entry = await resolveBodyEntry(body, true);
      if (!entry) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: MISSING_WORKSPACE_HINT } });
      const found = getPage(entry.store, { id });
      if (!found) return json({ ok: false, error: { code: ERROR_CODES.NOT_FOUND, message: "页面不存在，无法导出" } });
      const publishedView = entry.store.publishedPages.get(found.id) ?? null;
      const draftView = entry.store.draftPages.get(found.id) ?? null;
      // 面板导出按当前视图落文件：默认已发布；view=draft 且确有草稿时导出草稿投影（仅草稿页始终导出草稿）。
      const page = body?.view === "draft" && draftView ? draftView : (publishedView ?? found);
      // 面板单页导出是知识库导出的子集：走同一 exportPage 管线（manifest/冲突备份/根 index/log/graph/.cards）。
      const result = exportPage(entry.store, page, { force: body?.force === true });
      if (result.conflict) {
        const backup = result.conflict.backup ? `；原文件已备份到 ${result.conflict.backup}` : "";
        throw new ClError(ERROR_CODES.VALIDATE, `页面投影未写入：目标文件与 manifest 不一致（疑似被手动修改）${backup}。请检查导出目录，或确认后用 force:true 覆盖`);
      }
      const file = result.file;
      if (!file || !fs.existsSync(file)) {
        throw new ClError(ERROR_CODES.VALIDATE, "页面导出未写出文件：请检查知识库目录、只读模式与磁盘状态");
      }
      const filename = path.basename(file);
      const content = fs.readFileSync(file, "utf8");
      appendRuntimeLog({ ts: new Date().toISOString(), level: "info", scope: "route", event: "page-export", detail: `${filename} ${content.length}B status=${result.status}` });
      return json({ ok: true, value: { filename, path: file, content, data: null, mime: "text/markdown", export: { dir: result.dir, status: result.status, graph: result.graph, manifest: result.manifest, noop: isExportNoop(result) } } });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "页面导出失败" } });
    }
  };

  const assetHandler = async (request) => {
    try {
      const url = new URL(request.url);
      const cwd = url.searchParams.get("cwd");
      const rel = url.searchParams.get("path");
      if (!cwd || !rel) return new Response("missing cwd/path", { status: 400 });
      if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(rel)) return new Response("unsupported image type", { status: 400 });
      const entry = await service.readyWithCwd(cwd, { init: false });
      const stateDir = entry.store.dir;
      const target = path.isAbsolute(rel) ? path.resolve(rel) : path.resolve(cwd, rel);
      const allowedRoots = [path.resolve(cwd), path.resolve(stateDir)];
      if (!allowedRoots.some((root) => target === root || target.startsWith(root + path.sep))) {
        return new Response("path outside workspace", { status: 400 });
      }
      if (!fs.existsSync(target)) return new Response("not found", { status: 404 });
      const stat = fs.statSync(target);
      if (stat.size > 8 * 1024 * 1024) return new Response("image too large", { status: 413 });
      const ext = path.extname(target).toLowerCase();
      const type = ext === ".svg" ? "image/svg+xml" : ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
      return new Response(fs.readFileSync(target), { headers: { "content-type": type, "cache-control": "no-cache" } });
    } catch (error) {
      return new Response(error?.message ?? "asset read failed", { status: 500 });
    }
  };

  const ideaStatusHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const ideaId = typeof body?.id === "string" && body.id.trim() !== "" ? body.id.trim() : null;
      if (!ideaId) {
        return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: "缺少想法 id，无法更新想法状态" } });
      }
      const entry = await resolveBodyEntry(body, true);
      if (!entry) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: MISSING_WORKSPACE_HINT } });
      if (body?.delete === true) {
        if (body?.confirm !== true) {
          return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: "删除想法需要 confirm:true（请先向用户确认）" } });
        }
        const deleted = deleteIdea(entry.store, { id: ideaId });
        return json({ ok: true, value: { deleted: true, idea: deleted, ideas: listIdeas(entry.store, { limit: 20 }) } });
      }
      const updated = updateIdea(entry.store, {
        id: ideaId,
        status: typeof body?.status === "string" ? body.status : undefined,
        body: typeof body?.body === "string" ? body.body : undefined,
      });
      return json({ ok: true, value: { idea: updated, ideas: listIdeas(entry.store, { limit: 20 }) } });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "想法状态更新失败" } });
    }
  };

  const planOrderHandler = async (request) => {
    try {
      const body = await request.json().catch(() => ({}));
      const entry = await resolveBodyEntry(body, true);
      if (!entry) return json({ ok: false, error: { code: ERROR_CODES.VALIDATE, message: MISSING_WORKSPACE_HINT } });
      const plan = reorderPlan(entry.store, body?.ids);
      return json({ ok: true, value: { plan } });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "学习路径顺序保存失败" } });
    }
  };

  const backgroundHandler = async () => {
    try {
      const store = globalUiStore;
      const image = store.readBackground();
      if (!image) return json({ ok: true, value: { data: null, savedAt: 0 } });
      return json({
        ok: true,
        value: {
          data: "data:" + image.mime + ";base64," + image.buffer.toString("base64"),
          savedAt: image.savedAt ?? 0,
        },
      });
    } catch (error) {
      return json({ ok: false, error: { code: error?.code ?? "E_INTERNAL", message: error?.message ?? "背景图读取失败" } });
    }
  };

  let dispose = null;
  try {
    const off = sctx.inject(["connection"], (scope) => {
      const connection = scope.connection ?? scope.get?.("connection");
      if (typeof connection?.fetch?.register !== "function") {
        sctx.logger?.warn?.("continue-learning: connection service unavailable; sidebar route skipped");
        return;
      }
      const registered = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/state",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("state", handler),
        }),
        "continue-learning: sidebar state route",
      );
      const logRegistered = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/ui-log",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: async (request) => {
            try {
              const body = await request.json().catch(() => ({}));
              if (readGlobal().debug?.uiLog !== true) return json({ ok: true, skipped: true });
              const level = LOG_LEVELS.has(body?.level) ? body.level : "info";
              const event = typeof body?.event === "string" ? body.event.slice(0, 120) : "event";
              const detail = body?.detail == null ? null : String(body.detail).slice(0, 2000);
              appendRuntimeLog({ ts: new Date().toISOString(), level, event, detail });
            } catch {
              // 日志写失败不影响页面
            }
            return json({ ok: true });
          },
        }),
        "continue-learning: runtime log route",
      );
      const logExportRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/log-export",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: async () => {
            const dir = globalStateDir();
            const files = [RUNTIME_LOG_FILE, RUNTIME_LOG_BACKUP].map((name) => path.join(dir, name)).filter((file) => fs.existsSync(file));
            const outDir = path.join(dir, "exports");
            fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
            const stamp = new Date().toISOString().replace(/[:.]/g, "-");
            const out = path.join(outDir, `log-${stamp}.jsonl`);
            const parts = files.map((file) => fs.readFileSync(file, "utf8")).join("");
            fs.writeFileSync(out, parts, { mode: 0o600 });
            return json({ ok: true, value: { path: out, bytes: Buffer.byteLength(parts), entries: parts.split("\n").filter(Boolean).length } });
          },
        }),
        "continue-learning: runtime log export route",
      );
      const themeRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/theme",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("theme", themeHandler),
        }),
        "continue-learning: theme route",
      );
      const backgroundRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/background",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("background", backgroundHandler),
        }),
        "continue-learning: background route",
      );
      const toggleRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/toggle",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("toggle", toggleHandler),
        }),
        "continue-learning: toggle route",
      );
      const ideaStatusRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/idea-status",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("idea-status", ideaStatusHandler),
        }),
        "continue-learning: idea status route",
      );
      const planOrderRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/plan-order",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("plan-order", planOrderHandler),
        }),
        "continue-learning: plan-order route",
      );
      const settingsRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/settings-set",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("settings-set", settingsHandler),
        }),
        "continue-learning: settings route",
      );
      const pageDetailRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/page-detail",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("page-detail", pageDetailHandler),
        }),
        "continue-learning: page-detail route",
      );
      const pageExportRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/page-export",
          methods: ["POST"],
          requestBody: "buffered",
          fetch: withRouteLog("page-export", pageExportHandler),
        }),
        "continue-learning: page-export route",
      );
      const assetRoute = scope.effect(
        () => connection.fetch.register({
          path: "/api/continue-learning/asset",
          methods: ["GET"],
          requestBody: "buffered",
          fetch: assetHandler,
        }),
        "continue-learning: asset route",
      );
      sctx.logger?.info?.("continue-learning: sidebar state route registered");
      dispose = () => {
        registered?.();
        logRegistered?.();
        themeRoute?.();
        logExportRoute?.();
        backgroundRoute?.();
        settingsRoute?.();
        toggleRoute?.();
        ideaStatusRoute?.();
        planOrderRoute?.();
        pageDetailRoute?.();
        pageExportRoute?.();
        assetRoute?.();
      };
      return () => dispose?.();
    });
    return () => {
      runDisposer(off);
      runDisposer(dispose);
    };
  } catch {
    return () => {};
  }
}

const RUNTIME_LOG_FILE = "log.jsonl";
const RUNTIME_LOG_BACKUP = "log.1.jsonl";
const RUNTIME_LOG_MAX_BYTES = 512 * 1024;
const RUNTIME_LOG_KEEP_DAYS = 7;
const LOG_LEVELS = new Set(["debug", "info", "warn", "error"]);

function rotateRuntimeLog(dir) {
  const file = path.join(dir, RUNTIME_LOG_FILE);
  const backup = path.join(dir, RUNTIME_LOG_BACKUP);
  try {
    if (!fs.existsSync(file)) return;
    if (fs.statSync(file).size < RUNTIME_LOG_MAX_BYTES) return;
    fs.rmSync(backup, { force: true });
    fs.renameSync(file, backup);
  } catch {
    /* 轮转失败不阻塞写日志 */
  }
}

function pruneRuntimeLog(dir) {
  const file = path.join(dir, RUNTIME_LOG_FILE);
  try {
    if (!fs.existsSync(file)) return;
    if (fs.statSync(file).size < 256 * 1024) return;
    const cutoff = Date.now() - RUNTIME_LOG_KEEP_DAYS * 86400000;
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    const kept = lines.filter((line) => {
      try { return new Date(JSON.parse(line).ts ?? 0).getTime() >= cutoff; } catch { return true; }
    });
    if (kept.length !== lines.length) {
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, kept.join("\n") + (kept.length ? "\n" : ""), { mode: 0o600 });
      fs.renameSync(tmp, file);
    }
  } catch {
    /* 忽略 */
  }
}

function appendRuntimeLog(entry) {
  try {
    if (readGlobal().debug?.uiLog !== true) return;
    const dir = globalStateDir();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    rotateRuntimeLog(dir);
    pruneRuntimeLog(dir);
    fs.appendFileSync(path.join(dir, RUNTIME_LOG_FILE), JSON.stringify(entry) + "\n", { mode: 0o600 });
  } catch {
    /* 日志失败不影响页面 */
  }
}

export function apply(ctx, config) {
  const service = createService(config ?? {});
  const cleanup = ctx.effect(() => {
    const off = ctx.inject(["tools"], (sctx) => {
      runtimeGate.sctx = sctx;
      syncRuntimeGate(service);
      return () => {
        runDisposer(runtimeGate.tools);
        runDisposer(runtimeGate.protocol);
        runtimeGate.tools = null;
        runtimeGate.protocol = null;
        runtimeGate.sctx = null;
      };
    });
    return () => runDisposer(off);
  }, "continue-learning: register tools");
  let routeCleanup = () => {};
  try {
    routeCleanup = registerUiRoute(ctx, service);
  } catch {
    routeCleanup = () => {};
  }
  return () => {
    cleanup?.();
    routeCleanup?.();
  };
}
