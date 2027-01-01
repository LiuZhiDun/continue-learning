(function () {
// continue-learning — 浏览器侧 UI。
// 右侧栏「学习」页 + 全屏「学习工作台」；数据来自宿主只读路由
// POST /api/continue-learning/state（见 src/hosts/dsh/index.mjs）。

function panelExportToast(value, target, t) {
  if (value?.export?.noop === true) return t("无需导出：没有需要写入的变化（{0}）", [target]);
  return t("已导出到 {0}", [target]);
}
function uiLog(event, detail, level) {
  try {
    fetch("/api/continue-learning/ui-log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ level: level ?? "info", event, detail: detail ?? null, href: location.href }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

uiLog("client-boot", "loaded " + (document?.readyState ?? "?"));

function installErrorProbe() {
  try {
    window.addEventListener("error", (event) => {
      const error = event?.error;
      try {
        uiLog("window-error", String(error?.stack || event?.message || error), "error");
      } catch {}
    });
    window.addEventListener("unhandledrejection", (event) => {
      const reason = event?.reason;
      try {
        uiLog("unhandled-rejection", String(reason?.stack || reason), "error");
      } catch {}
    });
  } catch {}
}
installErrorProbe();

uiLog("module-loaded");


// ---- 中英双语 ----
const LANG_KEY = "cl-lang";
const langListeners = new Set();
const detectLang = () => {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "zh" || saved === "en") return saved;
  } catch {}
  try {
    return String(navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
  } catch {
    return "zh";
  }
};
let LANG = detectLang();
// 面板「能力一览」展示的工具数；必须与 src/hosts/dsh/index.mjs 注册的 cl_* 数量一致（test/panel-dashboard.test.mjs 守护）。
const TOOL_COUNT = 41;

const EN = {
  "{0} 章": "{0} chapters",
  "{0} 个学习项": "{0} learning items",
  "列一下我的学习路径": "List my learning path",
  "已完成学习项": "Completed learning items",
  "全部学习项": "All learning items",
  "学习项完成度": "Learning item completion",
  "路径": "Path",
  "学习路径图": "Learning path map",
  "工作流视图": "Workflow view",
  "路径大纲": "Path outline",
  "收起子项": "Collapse sub-items",
  "展开子项": "Expand sub-items",
  "{0} 项": "{0} items",
  "全部展开": "Expand all",
  "全部收起": "Collapse all",
  "章 {0}": "Chapter {0}",
  "节 {0}": "Section {0}",
  "标签与依赖": "Tags and dependencies",
  "点击阶段标题展开或收起，点击章节查看详情": "Click a stage title to expand or collapse it; click a chapter for details",
  "点击阶段标题展开或收起，点击节点查看详情": "Click a stage title to expand or collapse it; click a node for details",
  "完成状态由 cl_plan 更新，复习不会自动标记完成；排序只影响展示顺序。": "Completion status is updated by cl_plan; reviews do not mark nodes complete automatically, and ordering only affects display.",
  "选择左侧任一节点查看详情": "Select a node on the left to see details",
  "先学这一章": "Learn this chapter first",
  "先学这一节": "Learn this section first",
  "阶段 {0}": "Stage {0}",
  "待开始": "Not started",
  "{0}/{1} 个学习项已完成": "{0}/{1} learning items done",
  "阶段按工作流从左到右推进；同一分支内可拖动或上下移节点调整顺序。": "Stages flow left to right; drag or move nodes up and down within a branch to reorder.",
  "从全局看清阶段、分支与下一步": "See the whole route: stages, branches and the next step",
  "查看路径图": "View path map",
  "拖动节点可调整同一分支内的顺序；完成状态由对话里的 cl_plan 更新。": "Drag nodes to reorder within a branch; completion status is updated by cl_plan in chat.",
  "拖动节点可调整同一分支内的顺序": "Drag nodes to reorder within a branch",
  "只能在同一个分支内调整顺序": "Nodes can only be reordered within the same branch",
  "恢复默认顺序": "Restore default order",
  "顺序已保存": "Order saved",
  "顺序保存失败": "Could not save order",
  "上移": "Move up",
  "下移": "Move down",
  "已完成": "Done",
  "实践": "Practice",
  "依赖：{0}": "Depends on {0}",
  "路径图": "Path map",
  "重新排路径": "Re-plan path",
  "还没有学习路径": "No learning path yet",
  "回到对话说「帮我排一条学习路径」，agent 会用 cl_plan 建好。": "Say “plan a learning path for me” in chat; the agent will build it with cl_plan.",
  "{0} 个工具、十屏都走对话；点一项会把对应说法放进输入框，回车就行。没在列表里的，多半是我临时讲的，不算功能。": "{0} tools; all ten screens run through chat. Click an item to put its phrasing into the input box and press Enter. Anything not listed is probably my ad-hoc teaching, not a feature.",
  "这里是固定能力说明，不是学习进度，也不是使用次数。": "This is a fixed capability catalog, not study progress or usage counts.",
  " · {0} 项": " · {0} items",
  " · {0} 草稿": " · {0} draft",
  "{0} · 已回忆 {1}/{2} 张（含再次回忆）": "{0} · {1}/{2} cards recalled (including another look)",
  "{0} 张": "{0} cards",
  "{0} 次": "{0} times",
  "{0} 条": "{0} notes",
  "{0} 张该复习": "{0} to review",
  "{0} 点": "{0}:00",
  "{0} 逾期": "{0} overdue",
  "{0} 页": "{0} pages",
  "一天开始于": "Day starts at",
  "不用复制任何指令。回到对话，直接说「开始学习」或「今天过 5 张」，agent 会一张一张带你过。": "No need to copy anything. Go back to the chat and say “start learning” or “5 cards today”; the agent will walk you through one by one.",
  "今天先不学": "Not today",
  "今天先不学，帮我推到明天": "Skip today; push it to tomorrow",
  "今天先过这些（{0}）": "Today’s cards ({0})",
  "今天该复习多少、目标到哪了": "Due today and goal progress",
  "今天没有该复习的卡": "Nothing to review today",
  "今日": "Today",
  "今日复习": "Reviews today",
  "今日已回忆": "Recalled today",
  "全部经由对话修改": "All changes go through chat",
  "关": "Off",
  "其中 {0} 张逾期，不催，回来就好。": "{0} overdue — no rush; just come back when you can.",
  "该复习 · 其中 {0} 张逾期": "{0} of these to review are overdue",
  "逾期：按你设置的一天开始时间算，复习排期早于今天、还没回忆的旧卡；只表示时间到了，不用赶。": "Overdue: this card was scheduled before today (counted from your configured day-start time) and is still waiting for a recall. It is only about timing — no need to rush.",
  "该复习的卡": "To review",
  "排期在今天或更早": "Scheduled today or earlier",
  "该复习 = 排期时间到了的卡（含逾期）；新卡在下面单独列，不算该复习。": "Due means its scheduled review time has arrived (overdue included). New cards are listed separately and are not due.",
  "刷新": "Refresh",
  "只读": "Read-only",
  "可建": "Can create",
  "否": "No",
  "四键：": "Four keys:",
  "回到对话开始": "Back to the chat",
  "在对话里一张张来；先自己想，再看判据。": "One card at a time in chat; think first, then check the criteria.",
  "在对话里一张张过": "Go through them in chat",
  "复习 {0} 次 · 新卡 {1}": "{0} reviews · {1} new cards",
  "复习发生在对话里；": "Reviews happen in the chat;",
  "复制一句起步话": "Copy a starter line",
  "复制失败，请手动输入": "Copy failed; please type it manually",
  "学习目标": "Learning goal",
  "工作台负责看节奏。": "the workbench keeps the rhythm.",
  "已发布的理解与来源": "Published notes and sources",
  "返回": "Back",
  "收起侧栏": "Collapse sidebar",
  "展开侧栏": "Expand sidebar",
  "关闭": "Close",
  "已复制，粘贴到对话里即可": "Copied — paste it into the chat",
  "复制": "Copy",
  "已复制": "Copied",
  "代码": "Code",
  "换行": "Wrap",
  "不换行": "No wrap",
  "脚注": "Footnotes",
  "帮我串讲 3 张关联的卡，然后我再逐张复述": "Walk me through 3 related cards, then I’ll retell each one",
  "帮我串起来讲": "Connect them for me",
  "帮我收尾：说清今天串起了什么，留一个 seed": "Wrap up: what did I connect today, and leave a seed",
  "开始一轮": "Start a round",
  "开始学习": "Start learning",
  "开始学习，今天过 5 张就好": "Start learning; 5 cards today is enough",
  "开（由计划任务触发）": "On (from a scheduled task)",
  "接下来可以怎么走": "Where you could go next",
  "当前项目": "Current project",
  "待复习": "To review",
  "最近常回看": "Recently revisited",
  "打开持续学习工作台": "Open the Continue Learning workbench",
  "把今天串起来": "Tie today together",
  "持续学习": "Continue Learning",
  "持续学习工作台：今天该复习、目标进度、知识页与趋势。": "Workbench: due today, goal progress, notes and trends.",
  "按自己的节奏来，三五张就够。": "At your own pace — three to five is plenty.",
  "提醒": "Reminder",
  "收尾": "Wrap up",
  "收尾时说清「今天串起了什么」，再留一个下次可以接着想的 seed。": "In the wrap-up, say what you connected today and leave a seed to pick up next time.",
  "新卡额度": "New-card allowance",
  "今日可学 / 待学总数": "Available today / total waiting",
  "今日可学：现在真正还能开始学的新卡数，取三项中最小的一个：① 新卡额度剩余（每天新卡上限减去今天已开始学的新卡）；② 待学总数（当前工作区里还没开始学的新卡，可学数不超过待学总数）；③ 每日总上限剩余（每日总上限减去今天已记录的回忆次数，包含新卡首学、旧卡回忆和想再确认后的再次回忆）。": "Available today: how many new cards you can actually start now — the smallest of three limits: ① remaining new-card allowance (the daily new-card limit minus new cards already started today); ② total waiting (new cards in the current workspace not started yet; available today can never exceed the total waiting); ③ remaining overall daily cap (the daily cap minus recall records logged today, including first learns, reviews, and another look after wanting to revisit).",
  "草稿在「知识库」里等你审": "Drafts are waiting for your review in Notes",
  "是（任何工具都不写盘）": "Yes (no tool writes to disk)",
  "最近 1 天": "The last day",
  "最近 {0} 天": "The last {0} days",
  "1 次想再确认": "1 recall to revisit",
  "{0} 次想再确认": "{0} recalls to revisit",
  "{0}有 {1}": "{0}: {1}",
  "{0}没有想再确认的记录": "{0}: nothing marked for another look",
  "最近想再确认的几张": "Cards to revisit recently",
  "未设置": "Not set",
  "次": "times",
  "每天新卡": "New cards per day",
  "每日上限": "Daily cap",
  "没想起来 / 想起了一部分 / 想起来了 / 很顺畅": "Not recalled / Partly recalled / Recalled / Recalled easily",
  "没有待复习的卡": "Nothing to review",
  "本周（含今天）涉及 {0} 张去重卡 · 已收尾轮次 {1} 轮（含主动结束）": "This week (including today): {0} distinct cards · {1} closed sessions (including ended early)",
  "状态读取失败": "Failed to load state",
  "状态读取失败：{0}": "Failed to load state: {0}",
  "目标": "Goal",
  "看看这一周": "Look at this week",
  "知识页": "Notes",
  "拖到这里": "Drop here",
  "修订历史": "Revision history",
  "还没有修订记录。": "No revisions yet.",
  "两版正文一致，没有差异。": "Both versions have the same body; no differences.",
  "查看旧正文与下一版的差异": "View the old body and its diff with the next revision",
  "收起旧正文与差异": "Hide the old body and diff",
  "正在对照修订 {0}": "Comparing with revision {0}",
  "点开看旧正文与下一版的差异": "Open the old body and diff with the next revision",
  "修订 {0} 的旧正文 · 只读": "Old body of revision {0} · read-only",
  "从修订 {0} 到修订 {1} 的变化": "Changes from revision {0} to revision {1}",
  "草稿（新）": "Draft (new)",
  "待审": "Pending review",
  "已发布": "Published",
  "复制恢复指令": "Copy restore prompt",
  "修订 {0}": "Rev {0}",
  "修订": "Rev",
  "类型": "Type",
  "状态": "Status",
  "展开子页": "Expand subpages",
  "折叠子页": "Collapse subpages",
  "按引用关系分层：基础页在上，引用它的页缩在下方；点箭头折叠，点标题查看正文。": "Layered by references: foundational pages sit on top and pages that link to them nest below. Click an arrow to collapse, click a title to read.",
  "列表为预览：最多 20 个已发布页 + 20 个纯草稿；已发布页的新修订不单独占行，部分行带「待审」标记；待审草稿总数以上方统计为准。": "The list is a preview: up to 20 published pages and 20 draft-only pages. New revisions of published pages do not take a separate row and may only show a “Draft to review” badge on some rows. Use the count above for the total number of drafts awaiting review.",
  "图谱与统计仅取已发布页，不含待审草稿。": "The graph and its stats include only published pages, not drafts awaiting review.",
  "只统计当前项目的已发布页，不含待审草稿；「草稿」单列供参考，不计入健康提醒。": "Only published pages in this project are checked, not drafts awaiting review. “Drafts” is listed separately for reference and is not counted as a health alert.",
  "健康提醒按问题项累计，同一页可能跨多类重复计入，所以不是页数。": "Health alerts count issue items: the same page may appear under several categories, so this is not a page count.",
  "第 {0} 版 · {1}": "Rev {0} · {1}",
  "已移到「{0}」": "Moved to \"{0}\"",
  "把「{0}」的第 {1} 版恢复成草稿：用 cl_capture 更新这页，标题和正文用修订里的内容。": "Restore revision {1} of \"{0}\" as a draft: update the page with cl_capture using the revised title and body.",
  "想法": "Ideas",
  "知识健康": "Knowledge health",
  "{0} 孤儿页 · {1} 断链 · {2} 久未更新 · {3} 孤儿卡 · {4} 草稿": "{0} orphan pages · {1} broken links · {2} stale · {3} cards without a page · {4} drafts",
  "复制健康检查指令": "Copy health-check prompt",
  "跑一下知识健康检查（cl_page_health），列出孤儿页、断链、久未更新页、没挂页的卡和待审草稿，先问我整理哪一类。": "Run the knowledge health check (cl_page_health): list orphan pages, broken links, stale pages, cards without a page and pending drafts, then ask me what to tidy first.",
  "空队列也很好；去聊点东西再回来。": "An empty queue is fine too; go chat about something and come back.",
  "继续": "Continue",
  "继续按自己的节奏走就好；记录会慢慢积累起来。": "Just keep your own rhythm; your records will build up over time.",
  "让 agent 带我收尾": "Let the agent wrap up for me",
  "设置": "Settings",
  "设置只经对话修改（cl_settings_set）。例如：「把一天开始时间改成 5 点」「打开只读」「这周目标改成周五前过完 40 张」。": "Settings change only through chat (cl_settings_set). e.g. “set day start to 5:00”, “turn on read-only”, “finish 40 cards by Friday”.",
  "读取中…": "Loading…",
  "趋势": "Trends",
  "跟随会话": "Following session",
  "跟随工作区": "Following workspace",
  "近 7 天": "Last 7 days",
  "还剩 {0} 天": "{0} days left",
  "还没有已发布的页面。让 agent 整理一段内容时会起草。": "No published notes yet. Ask the agent to organize something and it will draft one.",
  "还没有记录。": "No records yet.",
  "还没有页面。让 agent 整理一段内容时会先起草，你确认后再发布。": "No notes yet. Ask the agent to organize something — it drafts first, you confirm before publishing.",
  "这周怎么样？帮我看看周报": "How was this week? Show me the weekly report",
  "这周的节奏与常回看的主题": "This week’s rhythm and revisits",
  "这周还没有反复回看的主题。": "No topics have come up repeatedly this week.",
  "进行中": "In progress",
  "常回看": "Revisits",
  "未设截止时间": "No deadline",
  "队列": "Queue",
  "页面只在对话里经 cl_page_* 起草/发布；工作台只读。": "Notes are drafted/published only via cl_page_* in the chat; the workbench is read-only.",
  "知识库目录": "Learning folder",
  "卡片/页面产物写到哪里；留空按统一规则解析：工作区已有 learning/ 用 <工作区>/learning/，工作区根已是知识库用工作区根，否则默认 <工作区>/learning/。可填绝对路径，或相对工作区的 my-learning。": "Where cards/pages are written; leave blank to use the unified rule: <workspace>/learning/ when it exists, the workspace root when it already contains the knowledge layout, otherwise <workspace>/learning/. Absolute path, or a relative my-learning folder.",
  "轻度": "Light",
  "标准": "Standard",
  "深度": "Deep",
  "界面语言": "Language",
  "适配": "Fit",
  "铺满": "Fill",
  "完整": "Fit whole",
  "遮罩": "Dim",
  "加载失败": "Could not load",
  "保存失败": "Could not save",
  "已保存": "Saved",
  "操作失败": "Something went wrong",
  "外观": "Appearance",
  "全局设置": "Global settings",
  "工作区设置": "Workspace settings",
  "全局设置：外观 / 语言 / 调试，均不随工作区变化；自动模式跟随 Agent 深浅。": "Global settings: appearance / language / debug, shared across workspaces; auto mode follows Agent light-dark.",
  "工作区设置：只对当前工作区生效，换工作区不共享。": "Workspace settings: apply only to this workspace and are not shared.",
  "语言": "Language",
  "语言是全局设置，切换后整个插件界面立即生效。": "Language is global; switching applies to the whole plugin instantly.",
  "主题与背景": "Theme & background",
  "外观是全局设置（不随工作区变化）：只作用于持续学习自己的界面；自动模式跟随 Agent 深浅。": "Appearance is global (not workspace-scoped): it only affects Continue Learning's own UI; Auto follows Agent light/dark.",
  "深浅": "Light & dark",
  "自动": "Auto",
  "浅色": "Light",
  "深色": "Dark",
  "调色板": "Palette",
  "跟随 Agent": "Follows Agent",
  "Agent 适配": "Agent native",
  "中性灰 · 一点蓝": "Neutral grey · a touch of blue",
  "玻璃质感": "Glass",
  "柔光 · 毛玻璃": "Soft light · frosted glass",
  "夜色金线": "Night gold",
  "近黑 · 香槟金": "Near-black · champagne gold",
  "极简纸白": "Minimal paper",
  "细线 · 黑白": "Hairline · black & white",
  "蓝调时刻": "Blue hour",
  "日落后 · 冻住的雾": "After sunset · frozen mist",
  "雪原清晨": "Snowfield morning",
  "空旷 · 一点暖光": "Open air · a warm light",
  "秋日落叶": "Autumn leaves",
  "羊皮纸 · 赭色": "Parchment · ochre",
  "自定义": "Custom",
  "这周还没复习；从 3 张该复习的卡开始就够了。": "No reviews yet this week — start with 3 due cards.",
  "这周你常回看「{0}」；想的话，下周也可以再翻翻这些内容。": "You’ve been revisiting “{0}” a lot this week; next week you can look through these again if you’d like.",
  "这周没有特别反复回看的主题；按自己的节奏来就好。": "No themes stood out as frequent revisits this week — just go at your own pace.",
  "保存": "Save",
  "重置": "Reset",
  "背景图": "Background",
  "选择图片": "Choose image",
  "清除背景": "Clear background",
  "PNG / JPG · 建议 ≥1600px 宽": "PNG / JPG · 1600px wide or more recommended",
  "有背景图时整张图作底，可调遮罩浓度与铺满/完整。": "With a background image the whole image is the base; adjust the dim and fill/fit.",
  "背景图为空": "The image is empty",
  "这个工作区还没有开始": "This workspace has not started yet",
  "插件运行日志": "Plugin runtime log",
  "开启插件运行日志（排障用）": "Enable plugin runtime log (troubleshooting)",
  "写到 ~/.continue-learning/log.jsonl（JSONL，512KB 轮转，保留最近 7 天）；记录工具调用、接口访问与客户端事件，不含对话原文。": "Writes to ~/.continue-learning/log.jsonl (JSONL, rotates at 512KB, keeps 7 days); records tool calls, route hits and client events, never conversation text.",
  "导出运行日志": "Export runtime log",
  "开启后会把插件活动写入 log.jsonl，用于排障；不影响学习数据。": "When on, plugin activity is written to log.jsonl for troubleshooting; learning data is untouched.",
  "已导出到 {0}": "Exported to {0}",
  "无需导出：没有需要写入的变化（{0}）": "Nothing to export: no changes to write ({0})",
  "导出中…": "Exporting…",
  "写到 ~/.continue-learning/log.jsonl，只用于排障，不含对话原文。": "Writes to ~/.continue-learning/log.jsonl for troubleshooting only; never conversation text.",
  "最近项目记忆": "Last project memory",
  "清除": "Clear",
  "最近项目只用于侧栏展示兜底（保留 30 天），不影响学习数据。": "Last-project memory only backs the sidebar display (kept 30 days); it never affects learning data.",
  "无": "None",
  "回到对话说「开始学习」，第一次使用时会自动创建知识库目录（只建一次）。": "Say “start learning” in the chat — the first use creates the learning folder (once).",
  "打开对话开始": "Back to chat",
  "背景图读取失败": "Could not load the image",
  "today · {0}": "today · {0}",
  "{0} · {1}": "{0} · {1}",
  "{0} 分钟": "{0} min",
  "{0} 天": "{0} days",
  "{0} 天前": "{0} days ago",
  "{0} 张卡在等你": "{0} cards are waiting",
  "{0} 张逾期，不催，回来就好。": "{0} overdue — no rush; come back whenever you're ready.",
  "{0} 条待验证 · 共 {1} 条": "{0} to verify · {1} total",
  "{0} 次调用 · 错误 {1} · 错误率 {2}% · p50 {3}ms · p95 {4}ms": "{0} calls · {1} errors · {2}% error rate · p50 {3}ms · p95 {4}ms",
  "{0} 页 · {1} 条链接 · {2} 个孤页": "{0} pages · {1} links · {2} orphan pages",
  "{0} 页 · {1} 条链接 · {2} 个孤页 · {3} 条未解析": "{0} pages · {1} links · {2} orphan pages · {3} unresolved",
  "{0}/{1} 个学习项": "{0}/{1} learning items",
  "{0}。我想学：": "{0}. I want to learn:",
  "×{0} · 上次 {1}": "×{0} · last {1}",
  "「只读」是敏感项：打开需要再点一次确认。数字框回车或失焦即保存；其余设置也可继续用对话修改。": "“Read-only” is a sensitive setting: turning it on asks for one more confirmation. Number fields save on Enter or blur; other settings can also be changed through chat.",
  "一天开始于（点）": "Day starts at (hour)",
  "每天最多记录多少次回忆（含新卡首学、旧卡回忆、想再确认后的再次回忆）；每次记录都计入，不按卡片去重。总上限的剩余次数还会限制旧卡复习和今天可开始的新卡；{0}–{1}。": "Maximum recall records per day (including first learns of new cards, reviews of old cards, and another look after a partial recall). Every record counts; cards are not deduplicated. The remaining overall allowance also limits due-card reviews and new cards you can start today; {0}–{1}.",
  "一天结束，留下次的第一件事": "End the day and leave a first thing for next time",
  "一页一个概念，发布前你确认": "One concept per page, you confirm before publishing",
  "三五张就够，按自己的节奏来。": "Three to five is plenty — go at your own pace.",
  "下一步：{0}": "Next: {0}",
  "中": "中",
  "中文": "中文",
  "串讲": "Connect cards",
  "主动": "Proactive",
  "久未更新": "Stale",
  "久未更新：": "Stale: ",
  "今天": "Today",
  "今天串起来的": "Connected today",
  "今天先到这里，帮我收个尾": "That's it for today — wrap up for me",
  "今天先过这些 · {0}": "Today's cards · {0}",
  "还在短间隔巩固，已排好下一次回忆；不只限今天开始学的卡。": "Still being consolidated at a short interval, with the next recall already scheduled; this is not limited to cards first studied today.",
  "今天只复习，不加新卡": "Review only today, no new cards",
  "今天学不动，把卡推后不惩罚": "Can't study today? Pushing cards back carries no penalty",
  "今天已回忆 · {0} 张": "Recalled today · {0} cards",
  "今日进展": "Today's progress",
  "新建 {0} 张卡 · 复习 {1} 次 · 新页 {2} 张": "Added {0} cards · Reviewed {1} times · {2} new pages",
  "新建卡": "Cards added",
  "新建知识页": "New knowledge pages",
  "今天已回忆": "Recalled today",
  "圆环只作装饰，不表示完成比例；这里显示今天已记录的回忆次数（含新卡首学、想再确认与重学记录）。": "The ring is decorative only and does not show a completion ratio; the number is how many recall records were logged today (including first recalls of new cards, another look, and relearning).",
  "编码固化 · 建卡：今天新收进卡库的卡片张数（含从复盘要点整理出的卡），还没学也算。": "Encoding · cards: cards newly added to the library today (including cards built from review takeaways), even before first study.",
  "编码固化 · 沉淀：今天首次新建的知识页数（草稿和已发布都算；同一页继续修改、再次发布只算一次；只修订旧页不计；按学习的逻辑日统计）。": "Encoding · creating pages: knowledge pages first created today (drafts and published pages both count); further edits or republishing the same page count once; edits to an existing page from before today don’t count. Counted by the study-day boundary.",
  "间隔提取 · 回忆：今天在对话里记下的回忆次数（包括新卡首次回忆、旧卡回忆和想再确认后的再次回忆）；只看页面不记录的不计入。": "Spaced retrieval · recall: times logged today when you recalled in chat (first recalls of new cards, due-card reviews, and another look); viewing without recording doesn’t count.",
  "今天想学点新的也行，新卡额度在下面。": "Feel like something new? New-card allowance is below.",
  "今天待回忆": "Due today",
  "今天轻一点，只出 3 张": "Lighter today — just 3 cards",
  "今天，从一张卡开始": "Start today with one card",
  "今日安排": "Today's plan",
  "今日建议": "Suggested today",
  "今日建议 {0} 张": "{0} suggested today",
  "从未导出过": "Never exported",
  "从未导出过（将写入 {0}）": "Never exported (will write to {0})",
  "从零开始": "From scratch",
  "代码地图 / Obsidian 导入": "Code map / Obsidian import",
  "你会用到": "You'll use these",
  "你可能会用到": "You may also need",
  "你在哪个阶段？起点不同，路径不同": "Where are you now? Different starts, different paths",
  "保存失败，可重试": "Save failed; you can try again",
  "保存失败，请检查连接后重试": "Save failed; check your connection and try again",
  "{0}不能为空，请输入 {1}–{2} 的整数。": "{0} cannot be empty. Enter a whole number from {1} to {2}.",
  "{0}必须是整数，请输入 {1}–{2} 的整数。": "{0} must be a whole number from {1} to {2}.",
  "{0}超出范围，请输入 {1}–{2} 的整数。": "{0} is out of range. Enter a whole number from {1} to {2}.",
  "先帮我诊断一下：我已经会一些，想直接测": "Diagnose me first: I know some of it and want to test directly",
  "先帮我诊断一下：我想从零开始学": "Diagnose me first: I'm starting from scratch",
  "先帮我诊断一下：我有点基础，跳过入门": "Diagnose me first: I have some basics and can skip the intro",
  "先按自己的节奏调一下，之后随时能改": "Tune your pace first; you can change it anytime",
  "先自己答，再对照判据": "Answer first, then check the criteria",
  "先记下假设，后面标已证实/已证伪": "Jot down hypotheses now, verify or refute later",
  "先验证": "Test first",
  "关注：{0}": "Focus: {0}",
  "关闭本工作区的持续学习（数据保留）": "Turn off Continue Learning in this workspace (data kept)",
  "再点一次确认": "Click again to confirm",
  "几点算「新的一天」：影响该复习的卡与今日额度的切分，{0}–{1} 点。": "When a new day starts: it sets how due cards and today's allowances are split; {0}–{1} hours.",
  "出一张按标签分组的知识图谱（cl_graph by=tag）。": "Build a knowledge graph grouped by tag (cl_graph by=tag).",
  "出一张按项目分组的知识图谱（cl_graph by=project）。": "Build a knowledge graph grouped by project (cl_graph by=project).",
  "出一张知识图谱": "Build a knowledge graph",
  "出一张知识图谱（cl_graph by=page）并说明有哪些孤页和未解析链接。": "Build a knowledge graph (cl_graph by=page) and list orphan pages and unresolved links.",
  "出了点问题": "Something went wrong",
  "切换到中文": "Switch to Chinese",
  "列一下知识页": "List the knowledge pages",
  "判据 {0} 条": "{0} criteria",
  "判据 {0}/{1}": "Criteria {0}/{1}",
  "题面": "Prompt",
  "参考答案": "Reference answer",
  "判据（{0} 条）": "Criteria ({0})",
  "对照说明": "Comparison notes",
  "来源信息": "Source",
  "引文": "Quote",
  "链接": "Link",
  "标签": "Tags",
  "已命中": "Hit",
  "点一行看完整内容": "Click a row to see full content",
  "去设置": "Go to settings",
  "参数不合法": "Invalid value",
  "只对当前工作区生效，换工作区不共享；改动立即写入本工作区。全局项在右上「全局设置」。": "Applies to this workspace only; changes save immediately. Global items are under “Global settings” at the top right.",
  "只看该复习": "Due cards only",
  "只读模式": "Read-only mode",
  "启动": "Start",
  "启动 · {0}": "Start · {0}",
  "启动前看一眼：目标、路径、今天从哪开始。": "A quick look before starting: goal, path, and where today begins.",
  "图谱": "Graph",
  "在本工作区启用": "Enable in this workspace",
  "在本工作区启用持续学习": "Enable Continue Learning in this workspace",
  "地图": "Map",
  "填完整目录路径（绝对路径，如 E:\\projects\\demo-project\\my-learning 或 /home/me/learning）。留空 = 按统一规则解析（当前默认显示在下方）。": "Enter a full directory path (absolute, e.g. E:\\\\projects\\\\demo-project\\\\my-learning or /home/me/learning). Leave blank to use the unified rule (the current default is shown below).",
  "增量阅读": "Incremental reading",
  "复制收尾摘要": "Copy wrap-up summary",
  "复制路径": "Copy path",
  "复盘": "Review",
  "很顺畅": "Recalled easily",
  "孤儿卡": "Cards without a page",
  "孤儿页": "Orphan pages",
  "跑一下知识健康检查（cl_page_health），列出孤儿页、断链、久未更新页、没挂页的卡、待审草稿和磁盘投影（缺失/过期/已删残留/根脚手架），先问我整理哪一类；清理前先给我看清单和确认。": "Run the knowledge health check (cl_page_health): list orphan pages, broken links, stale pages, cards without a page, drafts and disk projections (missing/outdated/stale/root scaffolding). Ask which category to tidy first, and show me the list before cleanup.",
  "页面「{0}」还不存在（可能未发布或未解析）。": "Page \"{0}\" does not exist yet (not published or unresolved).",
  "还没有已发布页面，暂无图谱。": "No published pages yet; no graph to show.",
  "知识图谱：点击节点打开页面": "Knowledge graph: click a node to open the page",
  "知识关系": "Knowledge relations",
  "页面关系": "Page relations",
  "出链 {0} 条": "{0} outgoing links",
  "未解析 {0}": "{0} unresolved",
  "未解析链接": "Unresolved links",
  "需要图谱视图？先点上方「导出知识包」，再用 Obsidian 打开知识库目录查看关系图谱。": "Need a graph view? Click “Export bundle” above, then open the knowledge folder in Obsidian to view the relation graph.",
  "导出目录里含 graph.md 与 [[slug]] 双链，Obsidian 会据此生成关系图谱。": "The export folder contains graph.md and [[slug]] wikilinks; Obsidian builds the relation graph from them.",
  "点击页面行可打开该页；正文里的 [[双链]] 与页面详情反链也可点击跳转。": "Click a page row to open it; [[wikilinks]] in the body and backlinks in page details are also clickable.",
  "被引用 {0} 次": "{0} backlinks",
  "点击节点或正文里的 [[双链]]、下方反链可跳转；虚线是尚未创建的链接。": "Click a node, a [[wikilink]] in the body, or a backlink below to open a page; dashed edges point to pages not created yet.",
  "投影缺失": "Missing projection",
  "投影缺失：": "Missing projections: ",
  "投影过期/被改：": "Outdated/hand-edited projections: ",
  "投影残留：": "Stale projections: ",
  "投影过期": "Outdated projection",
  "投影残留": "Stale projection",
  "根脚手架缺失：": "Missing root scaffolding: ",
  "孤页：": "Orphans: ",
  "学习中": "Learning",
  "学习主旨": "Learning goal",
  "学习路径": "Learning path",
  "学代码仓或把闪卡搬进来": "Study a codebase or bring in flashcards",
  "安静": "Quiet",
  "安静=只在被问时答；标准=每次会话最多一条自然提示；主动=最多两条，可随时叫停。": "Quiet = answer only when asked; Standard = at most one natural hint per session; Proactive = up to two, stop anytime.",
  "对话里冒出的假设、灵感、待验证的判断，先记一笔；把卡片拖到对应列即可改状态，悬停或聚焦卡片可查看完整内容。": "Capture hypotheses, sparks and open judgments from the chat; drag a card to a column to change its status. Hover or focus a card to read its full content.",
  "导出": "Export",
  "导出 / 导入": "Export / Import",
  "导出失败": "Export failed",
  "导出数据": "Export data",
  "导出知识包": "Export knowledge pack",
  "已到约定时间或已逾期，现在可以回忆。": "The scheduled time has arrived or passed; you can recall it now.",
  "已导出：{0}": "Exported: {0}",
  "已归档": "Archived",
  "已排期": "Scheduled",
  "已核验": "Verified",
  "已证伪": "Refuted",
  "已证实": "Verified",
  "已回忆": "Recalled",
  "帮我串讲 3 张关联的卡": "Walk me through 3 related cards",
  "帮我把刚才这段记成一条想法": "Capture that last bit as an idea",
  "帮我调整学习主旨：现在目标「{0}」，起点「{1}」，想达到「{2}」。我想改成：": "Help me adjust my learning goal: current title “{0}”, starting point “{1}”, target “{2}”. I want to change it to:",
  "帮我调整学习目标": "Help me adjust my learning goal",
  "帮我重新排一下学习路径": "Re-plan my learning path",
  "建卡": "Make cards",
  "开": "On",
  "开一轮": "Start a round",
  "开启只读模式": "Turn on read-only mode",
  "开启后才会记录卡片、复习与产物（第一次真正开始学习时也会自动启用），只保存在这个工作区；随时关掉不会删数据。": "Cards, reviews and outputs are recorded only when enabled (auto-enabled the first time you really start learning) and kept in this workspace; turning it off never deletes data.",
  "开始": "Start",
  "开始学习，今天过 5 张": "Start learning; 5 cards today is enough",
  "开始学习，今天过几张你定": "Start learning — you decide how many today",
  "开始学习，先学「{0}」这一章": "Start learning with the chapter “{0}”",
  "开始学习，先学「{0}」这一节": "Start learning with the section “{0}”",
  "开始这一张": "Start this card",
  "开课向导": "Kickoff guide",
  "开（任何工具都不写盘）": "On (no tool writes to disk)",
  "常回看的主题": "Most revisited",
  "当前写入：": "Currently writing to: ",
  "当前是只读模式": "Read-only mode",
  "当前没有进行中的章": "No chapter in progress",
  "待学": "To learn",
  "已复习": "Reviewed",
  "待学习": "To learn",
  "待验证": "To verify",
  "想法板": "Ideas board",
  "想法状态更新失败": "Failed to update idea status",
  "想起来了": "Got it",
  "我想回看最近常想起来的内容": "I’d like to revisit what keeps coming to mind",
  "一起对照来源、判据与参考要点，看看哪些想到了、哪些还可以补充；回忆感受由你记下": "Compare sources, criteria, and reference points together to see what came to mind and what you might add; you record how the recall felt.",
  "打开后所有工具都不写盘：不建卡、不记复习、不改页面；只能再把它关掉。": "When on, no tool writes to disk: no new cards, no reviews, no page edits; you can only turn it off again.",
  "扩写": "Expand",
  "把 3–5 张卡串成一条线再复述": "Connect 3–5 cards into one thread, then retell",
  "把一段理解变成知识页草稿": "Turn one piece of understanding into a knowledge page draft",
  "把今天最值得记住的一件事沉淀成页": "Turn today's most memorable point into a page",
  "把刚才这段整理成 3 张卡": "Turn that into 3 cards",
  "把刚才这段沉淀成知识页": "Turn that into a knowledge page",
  "把学习数据导出": "Export my learning data",
  "把刚才想再看一遍的内容做成卡": "Turn what you want to revisit into cards",
  "把每天新卡改成 8 张": "Set new cards per day to 8",
  "把知识页《{0}》（slug：{1}，id：{2}）扩写成图文并茂、更好懂也更好记的一页：保留现有结构与观点，补充定义、关键机制、一个具体例子或生活化类比、适用边界与常见误区；每个小点尽可能配一张小图示（优先手写 SVG，存到状态目录的 assets/ 如 .continue-learning/assets/<slug>-图示.svg，正文用相对工作区路径 ![](路径.svg) 引用；也可用 PNG；必要时可加 GIF 动图）；必要时，例如软件类的知识可以加上 Python 伪代码（用 Python 代码块写清输入、步骤与判定，不混用其他语言；纯定义/清单类小点可用表格或分步示意），再加一张对比表或分步示意和一句「记忆钩子」（口诀 / 画面 / 锚点）；图要准确清晰、不堆装饰，不用 mermaid。写回时用 cl_page_upsert 传 id={2}（只写草稿，等我确认再发布），完成前先说明改动分成哪几块。": "Expand the knowledge page “{0}” (slug: {1}, id: {2}) into an illustrated, clearer and more memorable page: keep the existing structure and points, add definitions, key mechanisms, a concrete example or everyday analogy, boundaries and common pitfalls; for each key point include a small diagram when possible (hand-written SVG preferred, saved under the state directory such as .continue-learning/assets/<slug>-diagram.svg, referenced with a workspace-relative path ![](path.svg); PNG also works; an animated GIF may be added when helpful); when needed, for example for software-related knowledge, add a short Python pseudocode snippet (a Python code block with inputs, steps and checks; do not mix other languages; a table or step-by-step sketch is fine for pure definitions/lists), plus a comparison table or step-by-step visual, and end with a memory hook (mnemonic / image / anchor); keep diagrams accurate and clean, no decorative clutter, no mermaid. When writing back, call cl_page_upsert with id={2} (draft only; wait for my confirmation before publishing) and first explain which parts you'll change.",
  "把知识页导出成知识包（cl_page_export），写进设置里的知识库目录，并告诉我导出到哪里。": "Export the knowledge pages as a knowledge pack (cl_page_export) into the learning folder set in Settings, and tell me where it was exported.",
  "把这 2 张卡推到明天": "Push these 2 cards to tomorrow",
  "把这 3 张卡推到明天": "Push these 3 cards to tomorrow",
  "把这条想法标成已证伪": "Mark this idea as refuted",
  "把这条想法标成已证实": "Mark this idea as verified",
  "把这段整理成一页知识页草稿": "Turn this passage into a knowledge page draft",
  "把页面导出成 Markdown": "Export pages as Markdown",
  "按天看节奏：柱高代表当天复习张数，空白是休息日。": "Rhythm by day: bar height is reviews that day; blanks are rest days.",
  "按天看节奏：每组左柱是当天学习去重张数，右柱是当天复习去重张数；同一张卡两组可各计一次，不能相加当总数；空白是休息日。": "Daily rhythm: the left bar is the number of distinct cards learned that day, the right bar the distinct cards reviewed; a card may count once in each group, so don't add the bars into one total; blanks are rest days.",
  "学习": "Learned",
  "复习": "Reviews",
  "学习 {0} 次 · 复习 {1} 次 · 新卡 {2} 张": "{0} learning events · {1} review events · {2} new cards",
  "学习 {0} 张（当天去重）": "{0} distinct cards learned that day",
  "复习 {0} 张（当天去重）": "{0} distinct cards reviewed that day",
  "按工具：": "By tool: ",
  "从最近常回看的内容里取 5 张": "Give me 5 cards from what I’ve been revisiting",
  "按排期": "By schedule",
  "按排期 · {0}": "By schedule · {0}",
  "按标签": "By tag",
  "按模式出卡（轻 3 / 标准 8 / 深聊 1 / 新卡 1）": "Cards by mode (Light 3 / Standard 8 / Deep 1 / New 1)",
  "按阶段": "By stage",
  "按时间": "By time",
  "按时间 · {0}": "By time · {0}",
  "仅显示 {0} / 共 {1} 张": "Showing {0} of {1} cards",
  "仅显示 {0} / 共 {1} 条": "Showing {0} of {1} items",
  "仅显示 {0} / 共 {1} 项": "Showing {0} of {1} items",
  "仅显示 {0} / 共 {1} 页": "Showing {0} of {1} pages",
  "按项目": "By project",
  "换主题、换节奏时用": "When changing topic or pace",
  "换主题、整理知识、维护数据时用": "For switching topics, organizing notes and maintaining data",
  "换机器或备份，状态可重放": "New machine or backup; state can be replayed",
  "换模式": "Switch mode",
  "排序方式": "Sort by",
  "提示模式": "Hint mode",
  "提示模式：{0}": "Hint mode: {0}",
  "提示词已填入输入框，按 Enter 发送": "Prompt filled into the input box — press Enter to send",
  "收尾时挑一条串成一句话，比逐条复述更记得住。": "In the wrap-up, pick one thread and tie it into a sentence — it sticks better than reciting each card.",
  "改期": "Reschedule",
  "改期 / 跳过 / 重出": "Reschedule / Skip / Redraw",
  "放进输入框": "Put into input box",
  "数据有冲突": "Data conflict",
  "整理知识库时用": "When organizing your knowledge base",
  "断链": "Broken links",
  "断链：": "Broken links: ",
  "新卡": "New card",
  "明天": "Tomorrow",
  "想再熟悉一下": "Worth another look",
  "昨天": "Yesterday",
  "是否允许每日提醒：每天至多一条，命中该复习的卡或新卡才说，可随时关掉。": "Allow a daily reminder: at most one a day, only when due or new cards exist; turn it off anytime.",
  "暂不支持": "Not supported",
  "最近 28 天 · 颜色越深复习越多": "Last 28 days · darker means more reviews",
  "想起了一部分": "Partly recalled",
  "有点基础": "Some basics",
  "未开启持续学习": "Continue Learning is not enabled",
  "未来 7 天": "Next 7 days",
  "未来 6 天": "Next 6 days",
  "逾期 {0} 天": "{0} days overdue",
  "{0} 天后": "In {0} days",
  "未绑定项目": "No project bound",
  "未设目标": "No goal yet",
  "未验证": "Unverified",
  "本会话进行中 · 已回忆 {0} 张（含再次回忆）": "Session in progress · {0} cards recalled (including another look)",
  "近 7 天学习（次）": "Learning events (7d)",
  "近 7 天复习（次）": "Review events (7d)",
  "近 7 天新增（张）": "New cards added (7d)",
  "近 7 天涉及卡片（张）": "Cards involved (7d)",
  "本地": "Local",
  "来源": "Sources",
  "来源检查 / 参数拟合": "Source check / Parameter fit",
  "构成": "Breakdown",
  "标已证伪": "Refute",
  "标已证实": "Verify",
  "梳理一下这个代码仓的结构": "Map the structure of this codebase",
  "检查一下卡片来源还在不在": "Check whether card sources still exist",
  "检查一下知识库健康": "Check knowledge base health",
  "概念": "Concept",
  "正文加载中…": "Loading content…",
  "正文没加载出来，点「重试」再试一次。": "Couldn't load the content; click “Retry” to try again.",
  "每两周看一次节奏，别天天算": "Check the rhythm every two weeks, not daily",
  "每周 {0} 分钟": "{0} min per week",
  "每天开场先看该复习和额度": "Open with due cards and your allowance",
  "每天新卡 {0} 张": "{0} new cards per day",
  "每天新卡、提示模式、只读都在面板里改": "New cards per day, hint mode and read-only are all set in the panel",
  "每天新卡（张）": "New cards per day",
  "每天最多开始学多少张新卡：按当天首次被回忆的去重卡片数计，不是新建卡数；额度当天有效，不结转到第二天。0 表示不开放新卡额度：标准、轻度、只出新卡时不会开始新卡。深聊在没有该复习的旧卡、每日总上限还有剩余时，仍可取 1 张新卡；{0}–{1}。": "Maximum new cards you can start each day, counted by distinct cards recalled for the first time that day — not by how many cards were created. The allowance is for that day only and does not roll over. 0 means no new-card allowance: standard, light and new-only sessions will not start new cards. A deep session may still pick 1 new card when no due card exists and the overall daily cap has room; {0}–{1}.",
  "每天都会碰到的几件事": "Things you'll do every day",
  "每日总上限 {0} 次": "Overall daily cap {0} recalls",
  "每日总上限（次）": "Overall daily cap (recalls)",
  "每次工具调用落一行 trace，存在本工作区 runtime/ 下；只读。": "One trace line per tool call, stored under this workspace's runtime/; read-only.",
  "沉淀一句": "Capture one sentence",
  "沉淀成知识页": "Save as knowledge page",
  "沉淀成页": "Save as page",
  "没想起来": "Forgot",
  "没有找到": "Not found",
  "点一行看原文与判据": "Click a row to see the source and criteria",
  "目标是「学什么、要达到什么」，起点决定从哪一层讲起。也可直接在对话里说「把起点改成有点基础」。": "A goal is “what to learn and what to achieve”; your starting point decides where to begin. You can also say in chat “change my starting point to some basics”.",
  "直接验证": "Test directly",
  "看一下今天的安排": "Show today's plan",
  "看一下我的目标和进度": "Show my goal and progress",
  "看周报": "Weekly review",
  "看目标": "View goal",
  "看知识页": "View knowledge pages",
  "回看最近常想起和想再确认的内容": "Revisit what keeps coming to mind or feels worth another look",
  "去回看": "Open revisits",
  "知识图谱": "Knowledge graph",
  "知识库": "Knowledge base",
  "知识库目录：{0}": "Learning folder: {0}",
  "最近比较顺手": "Feels comfortable lately",
  "索引": "Index",
  "再看几张": "Revisit a few cards",
  "维护用：来源失效、复习参数": "For maintenance: dead sources, review parameters",
  "能力一览": "Capabilities",
  "自评": "Self",
  "草稿": "Draft",
  "被引用最多：": "Most referenced: ",
  "记一条想法": "Capture an idea",
  "记一段阅读摘录": "Capture a reading excerpt",
  "记回忆感受": "Record how it felt",
  "设目标 / 开课诊断 / 学习路径": "Set a goal / Diagnose / Learning path",
  "该复习": "To review",
  "谁引用了我": "Referenced by",
  "调整": "Adjust",
  "调整目标": "Adjust goal",
  "起点：{0}": "Start: {0}",
  "超出数量限制": "Limit exceeded",
  "跟随会话所属工作区": "Following the conversation's workspace",
  "跟随当前目录": "Following current directory",
  "路径由 cl_plan 维护；完成状态只在 cl_plan 显式更新时变化。": "The path is maintained by cl_plan; completion changes only when cl_plan explicitly updates it.",
  "展开其余 {0} 章": "Show remaining {0} chapters",
  "收起章列表": "Collapse chapter list",
  "跳过这张": "Skip this card",
  "跳过这张，下一张": "Skip this card, next one",
  "输入框还没就绪，已复制到剪贴板，粘贴后发送": "The input box isn't ready; copied to clipboard — paste and send",
  "边读边记，先落草稿": "Note as you read; drafts first",
  "回忆 {0} 次 · 其中 {1} 次想起来了": "Recalled {0} times · {1} felt recalled",
  "回忆 {0} 次（想起来了的次数暂缺）": "Recalled {0} times (details unavailable)",
  "回忆=总次数；「想起来了」包括当时自报想起来了或很顺畅的次数。仅记录当时的回忆感受，不是对你的能力判断。": "Recalled = total recall records; “felt recalled” counts times you chose “recalled” or “recalled easily”. It only records how the recall felt at the time, not a judgment of your ability.",
  "近 7 天复习曲线": "7-day review curve",
  "还没写想达到什么": "No target written yet",
  "还没到约定时间，按 FSRS 排好的间隔，到约定时间后再回忆。": "Not due yet; recall it when it becomes due after the interval scheduled by FSRS.",
  "还没开始": "Not started",
  "还没有想法。看到一个值得记住的念头时，在对话里说「记一条想法」即可。": "No ideas yet. When a thought is worth keeping, say “capture an idea” in the chat.",
  "还能：": "Also: ",
  "这个会话最近绑定的项目；卡片、页面、目标都挂在项目名下。": "The project most recently bound to this conversation; cards, pages and goals live under the project.",
  "这个会话还没有工作区目录，无法保存设置": "This conversation has no workspace directory yet; settings can't be saved",
  "这些只影响这个工作区；换工作区不共享。": "These apply to this workspace only; other workspaces don't share them.",
  "这周过得怎么样": "How was this week?",
  "这周还没复习": "No reviews yet this week",
  "这张重出一次": "Redraw this card once",
  "这次对照覆盖的判据条数": "Number of criteria covered by this comparison",
  "这次按「想起了一部分」记": "Record this as “partly recalled”",
  "这阵子学得怎么样": "How has learning been lately?",
  "连续": "Streak",
  "选完把指令粘贴给 agent，它会用 cl_diagnose 给出一条路径。": "After choosing, paste the prompt to the agent; it will use cl_diagnose to propose a path.",
  "逾期": "Overdue",
  "重出一张": "Redraw one",
  "重试": "Retry",
  "回忆线索": "Recall note",
  "错误与延迟": "Errors & latency",
  "队列 · {0} 张": "Queue · {0} cards",
  "阶段回顾": "Stage review",
  "阶段回顾 / 周报 / 趋势": "Stage review / Weekly / Trends",
  "页面写入知识库目录": "Write pages to learning folder",
  "页面只在对话里经 cl_page_* 起草 / 发布；工作台只读，发布前先给你看草稿。": "Pages are drafted / published in chat via cl_page_*; the workbench is read-only and shows drafts before publishing.",
  "页面合并 / 健康 / 图谱": "Page merge / Health / Graph",
  "页面级": "By page",
  "页面起草/发布时同步写一份 Markdown 到知识库目录，方便 Obsidian 或 Git 管理。": "When a page is drafted/published, also write Markdown to the learning folder for Obsidian or Git.",
  "项目": "Project",
  "题目": "Problem",
  "版本与更新信息属于插件本身，不随工作区变化。": "Version info belongs to the plugin itself and does not change with workspaces.",
  "插件版本": "Plugin version",
  "关于": "About",
  "默认": "Default",
  "（错 {0}）": "({0} errors)",
  "{0} · {1} 次": "{0} · {1} reviews",
  "这个工作区还没有启用「持续学习」。点输入框下方的「学习」按钮启用，或直接说一句「开始学习」——第一次真正用到时才会在工作区创建 .continue-learning/。": "Continue Learning is not enabled in this workspace yet. Turn it on with the “学习” (Learning) toggle below the input box, or just say “start learning” — the .continue-learning/ folder is created the first time you actually use it.",
  "学习闭环": "Learning loop",
  "先学再回忆，九步走完一整轮；新内容先一起弄明白，旧卡先自己回想。": "Learn, then recall — nine steps make a full round; make sense of new material together first, and recall old cards yourself first.",
  "定目标": "Set goal",
  "想学什么、学完能做什么、周期与学习时段": "What to learn, what you can do afterward, timeframe and study time",
  "聊聊起点": "Talk through your starting point",
  "从零 / 有点基础 / 直接验证": "From zero / some basics / verify directly",
  "排路径": "Plan the path",
  "拆成一步一步的学习项和参考要点": "Break it into small learning items with reference points",
  "先学": "Learn first",
  "导读：背景→是什么/为什么→核心概念→例子→常见误区→来源": "Guide: background → what/why → core concepts → example → common mix-ups → sources",
  "示范": "Demonstrate",
  "用例子或新旧对照走一遍，展示思路与判据": "Walk through an example or old-vs-new comparison, showing the reasoning and criteria",
  "理解确认": "Check understanding",
  "1–2 个轻问题或请用户复述；听到对方的理解后再继续，想再听一遍就先补讲": "1–2 quick questions or ask the learner to restate in their own words; continue from their explanation, and if they’d like to hear it again, explain it again first.",
  "回忆对照": "Recall & compare",
  "闭卷回忆 → 作答 → 试着复述 → 一起对照来源、判据与参考要点，看看哪些还可以补充": "Closed-book recall → answer → restate in your own words → compare with sources, criteria, and reference points together to see what you might add",
  "间隔复习": "Spaced review",
  "按 FSRS 该复习时回忆；没想起来或想再听一遍，就先补讲再继续": "Recall when due by FSRS; if it doesn’t come or you want to hear it again, re-explain first and continue",
  "反思沉淀": "Reflect & sediment",
  "收尾串讲 + seed、知识页、趋势下一步": "Wrap-up thread + seed, pages, next step from trends",
  "新内容走 ④–⑦，旧卡复习走 ⑦–⑧；没想起来或想再听一遍，就先补讲再继续。": "New material follows ④–⑦; old-card review follows ⑦–⑧; if it doesn’t come or you want to hear it again, re-explain first and continue.",
  "下一步": "Next step",
  "点一下把这一步交给对话": "Click to start this step in chat",
  "设定目标": "Set goal",
  "帮我设定学习目标": "Help me set a learning goal",
  "开始诊断": "Start diagnosis",
  "帮我做一次起点诊断": "Help me check my starting point",
  "排学习路径": "Plan a path",
  "帮我排一条学习路径": "Help me plan a learning path",
  "先学这一章": "Learn this chapter first",
  "先学这一节": "Learn this section first",
  "先学一张新内容": "Learn one new item first",
  "先学一张新内容，讲清楚再一起回忆": "Learn one new item first; make it clear, then recall together",
  "开始复习": "Start reviewing",
  "开始学习，先复习 {0} 张": "Start learning; review {0} cards first",
  "复习 {0} 张旧卡": "Review {0} old cards",
  "收尾沉淀": "Wrap up & reflect",
  "这一轮走完了": "This cycle is complete",
  "今天怎么学": "How today's session works",
  "两条路：旧卡先回忆，新内容先学再一起回忆": "Two paths: recall old cards first; learn new material and then recall it together",
  "旧卡复习": "Old-card review",
  "先回忆再看判据": "Recall first, then check criteria",
  "闭卷回想 → 作答 → 一起对照来源、判据与参考要点，看看哪些还可以补充；没想起来或想再听一遍，就先补讲再继续。": "Closed-book recall → answer → compare with sources, criteria, and reference points together to see what you might add; if it doesn’t come or you want to hear it again, re-explain first and continue.",
  "今天没有该复习的旧卡，先学新内容也行。": "No old cards due today; learning something new is fine.",
  "新内容": "New material",
  "先学再回忆": "Learn first, then recall",
  "导读 → 示范 → 理解确认 → 再收成卡一起回忆；想再听一遍就先补讲，不急着收卡。": "Guide → demonstrate → check in on understanding → make cards and recall together; if you’d like to hear it again, explain again first — no rush to make cards.",
  "先学一张新内容（今日可学 {0} / 待学总数 {1}）": "Learn a new item first ({0} available today / {1} waiting in total)",
  "新卡额度还剩 {0} 张 · 每日总上限还剩 {1} 次 · 库内待学 {2} 张 → 实际可学 {3} 张": "New-card quota left: {0} · Daily overall cap left: {1} · Waiting in library: {2} → Actually learnable: {3}",
  "新卡额度用完了；想学新内容可以直接说「先学一个新主题」，我会先讲解，确认懂了再按需收卡。": "The new-card quota is used up; to learn something new, just say “learn a new topic first” — I'll explain and only make cards once it's understood.",
  "每天的新卡额度设为 0，暂未开放新卡；想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收卡。": "The daily new-card quota is set to 0, so new cards are not open yet. To hear an explanation first, just say “learn a new topic first” — no rush to make cards.",
  "卡库里暂时没有可学的新卡；想学新内容可以直接说「先学一个新主题」，我会先讲解，确认懂了再按需收卡。": "No new cards are available in the library right now; to learn something new, just say “learn a new topic first” — I'll explain and only make cards once it's understood.",
  "今天的回忆次数已经达到每日总上限，暂时不能再开始新卡；明天回来就好。想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收卡。": "Today's recall count has reached the daily cap, so no new cards can be started right now. Come back tomorrow — or say “learn a new topic first” to hear an explanation without rushing to make cards.",
  "旧卡复习 · {0}": "Old-card review · {0}",
  "新内容 · {0}": "New material · {0}",
  "先学再回忆：先一起弄明白，再自己回想": "Learn first, then recall: make sense of it together, then try to remember",
  "闭卷回想 → 作答 → 对照判据": "Closed-book recall → answer → check criteria",
  "今天，先学再回忆": "Today: learn first, then recall",
  "先学 → 示范 → 试着复述 → 一起回忆；没想起来或想再听一遍，就先补讲再继续。": "Learn → demonstrate → try restating → recall together; if it doesn’t come or you want to hear it again, re-explain first and continue",
  "旧卡待复习": "Old cards due",
  "今日可学 {0} 张新内容，待学总数 {1} 张": "{0} new items available today, {1} waiting in total",
  "今日建议": "Today's plan",
  "旧卡已回忆": "Old cards recalled",
  "旧卡在等你": "old cards waiting",
  "开始今天的学习": "Start today's learning",
  "今天先不学": "Skip today",
  "今天先学新内容": "Learn something new today",
  "今天没有待办": "Nothing scheduled today",
  "{0} 张旧卡待复习；今日可学 {1} 张新内容，待学总数 {2} 张": "{0} old cards due; {1} new items available today, {2} waiting in total",
  "{0} 张旧卡在等你": "{0} old cards waiting",
  "有 {0} 张旧卡逾期，不催，回来就好。旧卡先回忆，新内容先学再一起回忆。": "{0} old cards are overdue — no pressure, welcome back. Recall old cards first; learn new material and then recall it together.",
  "旧卡先自己回忆，再一起看参考要点；新内容先弄明白再回想，按自己的节奏来。": "Recall old cards yourself first, then look at reference points together; make sense of new material before recalling it — take your own pace.",
  "新内容先导读、再示范，等你觉得清楚再一起回忆；旧卡到时间会回到待复习。": "New material starts with a guide and demo; recall it together once it feels clear to you. Old cards return when due.",
  "今天没有该复习的卡。可以回顾旧知识、整理一张知识页，或去路径看看下一章。": "No cards due today. Review old knowledge, tend a knowledge page, or check the next chapter on the path.",
  "旧卡先回忆": "Recall old cards first",
  "新内容先学再回忆": "Learn new material, then recall together",
  "旧卡复习 · {0} 张": "Old-card review · {0}",
  "只列学过的旧卡；新内容先学再一起回忆，不在这里。": "Only learned old cards appear here; new material is learned and recalled together before it enters review.",
  "开始复习旧卡": "Start reviewing old cards",
  "开始复习": "Start review",
  "去先学新内容": "Go learn new material",
  "今天没有该复习的旧卡": "No old cards due today",
  "先学新内容，再一起回忆；学过的卡会按间隔回到这里。": "Learn new material and recall it together; learned cards return here after their interval.",
  "去今天先学": "Go learn today",
  "按排期": "By schedule",
  "按排期 · {0}": "By schedule · {0}",
  "学习和复习发生在对话里；": "Learning and review happen in the conversation;",
  "工作台负责看路径与节奏。": "the workbench tracks your path and rhythm.",
  "最近 28 天 · 回忆记录次数：颜色越深，当天回忆记录越多": "Last 28 days · recall events: darker means more recall records that day",
  "{0} · 回忆记录 {1} 次": "{0} · {1} recall events",
  "{0} 张 · {1} 分钟": "{0} cards · {1} min",
  "今天还没有学习内容": "No learning material yet today",
  "去「路径」看看下一章，或直接在对话里说「开始学习」。": "Check the next chapter on the Path screen, or just say “start learning” in the chat.",
  "查看学习路径": "View learning path",
  "还没有学过的旧卡。": "No old cards yet.",
  "把今天的理解收个尾": "Wrap up today's understanding",
  "今天串起": "Connected today",
  "连续天数": "Streak",
  "状态构成": "Status breakdown",
  "页面": "Pages",
  "健康": "Health",
  "知识库 · {0} 页": "Notes · {0} pages",
  "把刚才这段理解整理成一页知识页草稿，先给我看草稿。": "Turn what I just learned into a knowledge page draft; show me the draft first.",
  "整理成知识页": "Organize into a note",
  "待审草稿": "Drafts to review",
  "知识链接": "Links",
  "健康提醒": "Health alerts",
  "知识库视图": "Notes view",
  "还没有知识图谱数据。": "No knowledge graph yet.",
  "还没有健康检查数据。": "No health check data yet.",
  "常回看 · {0}": "Revisits · {0}",
  "近 1 天": "last day",
  "近 {0} 天": "last {0} days",
  "{0}想再确认": "{0} to revisit",
  "看看最近常回看的回忆线索与卡片，只陈述回忆次数；在对话里继续回忆会慢慢积累。": "See the recall notes and cards you’ve been revisiting, with counts only; continuing to recall in chat will build this up.",
  "再看几张": "Revisit a few cards",
  "看这周节奏": "See this week's rhythm",
  "最近 7 天": "Last 7 days",
  "前 7 天": "Previous 7 days",
  "涉及卡片": "Cards involved",
  "回忆线索与标签": "Recall notes & tags",
  "学习节奏": "Learning rhythm",
  "按天看近 7 天与最近 28 天的学习、复习节奏；近 7 天每组柱是当天各自去重卡数（左右可重叠，不相加），近 28 天色块是当天的回忆记录次数。": "Daily learning and review rhythm for the last 7 and 28 days; the 7-day bars count distinct cards in each group (they can overlap and must not be added), while the 28-day heatmap counts recall events that day.",
  "说清「今天串起了什么」，再留一个下次可以接着想的 seed。学习内容留在知识库，明天从这里继续。": "Say what connected today and leave a seed to pick up next time. Learning stays in your knowledge base.",
  "这段时间没有想再确认的记录：按自己的节奏来就好。": "Nothing marked for another look in this window — just keep your own rhythm.",
  "可以先从反复回看的卡聊起：问问用户希望怎么调整，再一起决定要不要拆小问题、补参考要点或换一种问法。": "You could start with the cards you’ve been revisiting: ask how they’d like to adjust things, then decide together whether to split a question, add reference points, or try another phrasing.",
  "最近没有让你想再听一遍的记录，按自己的节奏继续就好。": "Nothing has made you want to hear it again recently — just keep going at your own pace.",
  "可以先看看反复让你想再听一遍的卡：一起想想是哪里还没想起来，再决定要不要拆小一点或换个问法。": "You could start with the cards you’ve wanted to hear again more than once: think together about what didn’t come back yet, then decide whether to break the question down or try another phrasing.",
  "可以回头看看这阵子常让你想再听一遍的记录或标签，再决定下一轮想回看什么。": "You could look back at the records or tags that have often made you want to hear them again lately, then decide what you’d like to revisit next.",
  "可以再把定义、边界和反例各记成一张小卡，先用自己的话讲一遍，再回看原文想想还有哪些可以补充。": "You could make a small card each for the definition, boundaries and counterexamples; explain it in your own words first, then look back at the source to see what else you might add.",
  "可以把过程按顺序拆成几个小问题，一次只回想一步，慢慢来。": "You could split the process into a few questions in order and recall just one step at a time — take your time.",
  "可以给容易混的情况各加一张对照卡，先想一想它什么时候不适用。": "You could add a contrast card for each easily confused case; first think about when it doesn’t apply.",
  "可以先用自己的话讲一遍，再回看原文想想还有哪些可以补充，不用背原文。": "You could explain it in your own words first, then look back at the source to see what else you might add — no need to memorize it.",
  "回忆线索按想再确认的记录计：每条记录至多一个回忆线索，未标注的按未知处理、不推断。": "Recall notes are counted per record marked for another look: each record has at most one note; a missing note stays unknown and is not inferred.",
  "这些想再确认的记录都没有标注回忆线索，按未知处理、不推断；标签、趋势和建议仍照常统计。": "None of these records marked for another look has a recall note; they stay unknown and are not inferred. Tags, trend and suggestions are still counted as usual.",
  "标签命中率：以 {0} 条想再确认的记录为分母；同一张卡的多个标签各命中一次，合计可超过 100%，不是构成比。": "Tag hit rate: the denominator is {0} records marked for another look; each tag on the card gets a hit, so the total can exceed 100% — these are not shares.",
  "#{0} · {1}% 命中（{2} 次）": "#{0} · {1}% hit rate ({2} hits)",
  "这些想再确认的记录对应的卡片没有标签。": "The cards behind these records marked for another look have no tags.",
  "这周有 {0} 次想再确认的回忆，但这些卡没有打标签。": "{0} recalls marked for another look this week, but those cards have no tags.",
  "标签后的 × 次数是这些记录命中标签的次数：同一条记录可因多个标签各计一次，不是构成占比。": "The × count beside a tag is how many of these records hit it: one record can hit several tags, so these are not shares.",
  "近 7 天已回忆 {0} 张（{1} 次）": "Recalled in the last 7 days: {0} cards ({1} times)",
  "近 7 天每天已回忆的去重卡数（张）": "Distinct cards recalled per day over the last 7 days",
  "{0}：已回忆 {1} 张（去重）": "{0}: {1} cards recalled (distinct)",
  "柱高是每天已回忆的去重张数（张）；同一张卡跨天可再次计数，所以柱子不能相加当近 7 天总张数。": "Bar height is the number of distinct cards recalled that day. A card can count again on another day, so do not add the bars to get the 7-day card total.",
  "回忆次数（次）：学习 {0} 次 · 复习 {1} 次，两类相加为 {2} 次。": "Recall events (times): {0} learning · {1} review; together they make {2} events.",
  "第一次真正用到时才会在这个工作区创建学习数据；可以点下面的按钮打开对话开始。": "Learning data is created in this workspace only when you first use it. Use the button below to open the chat and start.",
  "当前工作区": "Current workspace",
  "卡片、页面、目标与记录都属于这个工作区；不再按项目切换或拆分。": "Cards, pages, goals and records all belong to this workspace; there is no per-project switching or splitting.",
  "现在该复习": "To review now",
  "现在及今天稍后": "Due now and later today",
  "这里列出现在及今天稍后该复习的旧卡。首柱分现在该复习和今天稍后该复习两段，后 6 天是已排期。": "Old cards to review now or later today appear here. The first bar splits cards to review now from those to review later today; the next 6 days show scheduled cards.",
  "现在该复习（含逾期）": "To review now (including overdue)",
  "今天稍后该复习": "To review later today",
  "现在该复习 {0} 张 · 今天稍后该复习 {1} 张": "{0} to review now · {1} to review later today",
  "首柱高度 = 现在该复习 {0} 张（逾期 {1} 张 + 今天已到点 {2} 张）+ 今天稍后该复习 {3} 张；后 6 天各柱仍按已排期张数计。": "First bar height = {0} to review now ({1} overdue + {2} already due today) + {3} to review later today; the next 6 bars count scheduled cards.",

  "今天 ": "Today ",
  "请继续完善知识页草稿《{0}》（slug：{1}，id：{2}）。先读草稿，再告诉我你想补什么、怎么组织，等我确认后再用 cl_page_upsert 写入；先不要发布。": "Please continue improving the knowledge-page draft “{0}” (slug: {1}, id: {2}). Read the draft first, then tell me what you would add or reorganize. Wait for my confirmation before writing with cl_page_upsert; do not publish yet.",
  "请在对话里和我一起改知识页《{0}》（slug：{1}，id：{2}）。先告诉我你建议改哪几处以及为什么，等我确认后再用 cl_page_upsert 写成新草稿；先不要发布，也不要改其他页面。": "Work with me in chat to revise the knowledge page “{0}” (slug: {1}, id: {2}). First tell me which parts you suggest changing and why. Wait for my confirmation before writing a new draft with cl_page_upsert; do not publish or change other pages yet.",
  "我把知识页《{0}》和想法「{1}」放在一起想到：{2}。请只围绕这条线索和我聊聊，看看是否值得再验证或补进页面；先不要改页面或想法状态。": "I put the knowledge page “{0}” next to the idea “{1}” and wondered: {2}. Let’s talk only about this possible connection: is it worth checking further or adding to the page? Do not change the page or the idea’s status yet.",
  "知识库视图": "Knowledge views",
  "页面": "Pages",
  "关系图": "Relations",
  "健康": "Health",
  "RELATIONS · 知识关系": "RELATIONS · Knowledge",
  "让知识，彼此照亮。": "Let knowledge illuminate each other.",
  "看清一篇知识和哪些内容真正相连。这里只呈现你在正文里亲手写下的链接——不猜测，不自动补线。": "See what a page truly connects to. Only the links you wrote in the body appear here — nothing guessed, nothing auto-completed.",
  "KNOWLEDGE HEALTH · 知识健康": "KNOWLEDGE HEALTH",
  "知道哪里需要照顾。": "Know where care is needed.",
  "只检查当前项目的已发布页，让每一篇都有来处、有回响；需要整理的地方列出来，由你决定。": "Checks only published pages in this project, so every page has a source and an echo. Anything worth tidying is listed for you to decide.",
  "KNOWLEDGE · 知识库": "KNOWLEDGE · Library",
  "把理解，留在这里。": "Leave understanding here.",
  "写下的页面在这里生长。先看还在等待确认的草稿，再读已经发布的知识，以及它们之间真实的联系。": "Pages grow as you write. Review drafts awaiting your confirmation first, then read what has been published — and the real connections between them.",
  "把刚才这段理解整理成一页知识页草稿，先给我看草稿。": "Turn that piece of understanding into a knowledge-page draft and show me the draft first.",
  "整理成知识页": "Organize as a page",
  "把知识页导出成知识包（cl_page_export），写进设置里的知识库目录，并告诉我导出到哪里。": "Export the knowledge pages as a knowledge bundle (cl_page_export) into the knowledge directory in settings, and tell me where it was written.",
  "导出知识包": "Export bundle",
  "知识库概览": "Knowledge overview",
  "已发布": "Published",
  "篇": "pages",
  "待审草稿": "Drafts to review",
  "知识链接": "Knowledge links",
  "条": "links",
  "健康提醒": "Health reminders",
  "项": "items",
  "待你过目的草稿": "Drafts awaiting your review",
  "待你过目": "Needs your review",
  "{0} 篇草稿": "{0} draft(s)",
  "发布前，先给你看草稿": "You see drafts before anything is published",
  "草稿 · 未发布": "Draft · Unpublished",
  "新草稿 · 更新于 {0} · 尚未发布": "New draft · updated {0} · not yet published",
  "页面更新草稿 · 更新于 {0} · 原页已发布": "Update draft · updated {0} · published version still live",
  "新页面": "New page",
  "查看草稿": "View draft",
  "查看全文": "Read full draft",
  "查看草稿《{0}》全文（待审新草稿）": "Read the full draft “{0}” (new draft awaiting review)",
  "查看草稿《{0}》全文（待审页面更新草稿）": "Read the full draft “{0}” (page update draft awaiting review)",
  "草稿暂时没有正文预览，可在对话里继续完善。": "No body preview for this draft yet. Continue shaping it in chat.",
  "这是一张全新页面的草稿。发布后才会进入知识库、被引用并出现在关系视图。": "This is a draft for a brand-new page. It joins the library, can be referenced, and appears in relations only after it is published.",
  "这是一张已发布页的新草稿。旧版继续在线；发布前不会替换原文，也不会改变现有关系。": "This is a new draft for a published page. The old version stays live; nothing is replaced and no current relation changes until you publish.",
  "草稿只在对话里修改与发布 · 工作台只读预览": "Drafts are edited and published only in chat · read-only preview here",
  "在对话里继续完善": "Keep refining in chat",
  "已发布的知识页": "Published pages",
  "{0} 篇": "{0} pages",
  "按最近更新排序": "Most recently updated first",
  "还没有已发布的知识页": "No published pages yet",
  "让 agent 和你一起把一段理解写成草稿，确认后再发布；它会出现在这里，也会成为知识关系的一部分。": "Ask the agent to shape a piece of understanding into a draft with you and publish it after you confirm. It will appear here and become part of your knowledge relations.",
  "查看《{0}》": "Open “{0}”",
  "这一页还没有正文摘要。": "This page has no body summary yet.",
  "更新于 {0}": "Updated {0}",
  "被其他已发布页引用": "Referenced by other published pages",
  "被引": "In",
  "正文里引用了其他已发布页": "Links from the body to other published pages",
  "出链": "Out",
  "工作台只读呈现。起草、修订与发布，都在对话里由你确认后完成。": "Read-only here. Drafting, revising and publishing all happen in chat after you confirm.",
  "还没有已发布页面，暂无关系图。": "No published pages yet, so there is no relation map.",
  "先发布一页知识，它就会在这里出现。": "Publish a knowledge page and it will appear here.",
  "局部关系图": "Local relation map",
  "从一篇出发，只看它和直接相连的一跳邻居。": "Start from one page and see only its directly linked one-hop neighbors.",
  "当前焦点": "Focus",
  "回到 {0}": "Back to {0}",
  "局部关系图，可横向滚动": "Local relation map, scrolls horizontally",
  "当前焦点：{0}。显示 {1} 个直接相连的一跳邻居。点击任一邻居可重新聚焦。": "Current focus: {0}. Showing {1} directly linked one-hop neighbors. Click any neighbor to refocus.",
  "当前焦点 {0}": "Current focus: {0}",
  "聚焦 {0}": "Focus on {0}",
  "互相引用（双向箭头）": "Mutual links (two-way arrows)",
  "单向链接（箭头指向被引用页）": "One-way link (arrow points to the referenced page)",
  "悬停高亮 · 点击任一页，以它为中心重看": "Hover to highlight · click any page to recenter",
  "另有 {0} 个直接相连的页面，见下方完整文字关系": "{0} more directly linked page(s) are listed in the full text relations below",
  "只画已发布页 · 草稿、建议、未解析链接不入图": "Published pages only · drafts, suggestions and unresolved links stay off the map",
  "知识关系统计": "Knowledge relation totals",
  "{0} 篇已发布": "{0} published",
  "{0} 条知识链接": "{0} knowledge links",
  "{0} 个孤页": "{0} isolated",
  "{0} 条未解析": "{0} unresolved",
  "{0} 项健康提醒": "{0} health notes",
  "有没有被落下的页面？": "Any page left behind?",
  "健康提醒 {0}": "Health notes {0}",
  "没有孤页，也没有未解析的链接。": "No isolated pages and no unresolved links.",
  "每一篇已发布页都至少有一条连接。需要留意的页面会单独列在这里，不混进正式关系。": "Every published page has at least one connection. Pages worth another look are listed separately, never mixed into the actual relations.",
  "有些地方值得回去看一眼；提醒只列出来，不会自动改页面。": "A few places may be worth another look. Notes are listed only; no page is changed automatically.",
  "孤页": "Isolated pages",
  "断链": "Broken links",
  "久未更新": "Not updated recently",
  "孤儿卡": "Unattached cards",
  "投影缺失": "Missing projections",
  "投影过期": "Stale projections",
  "投影残留": "Residual projections",
  "根脚手架缺失": "Missing root scaffold",
  "去健康页看看": "Look at health",
  "不用看图，也能读懂的关系": "Readable relations, even without the map",
  "完整文字版：每一条都来自正文里的显式链接，不混入未链接建议。": "Full text version: every relation comes from an explicit link in a page body; unlinked suggestions are never mixed in.",
  "互相照亮": "Mutual references",
  "{0} 组互引": "{0} mutual pair(s)",
  "两篇都在正文里提到了对方。读其中一篇时，另一篇也值得顺手打开。": "Both pages mention each other in their bodies. When you read one, the other is worth opening too.",
  "还没有两篇已发布页在正文里互相引用。": "No two published pages reference each other yet.",
  "被引用最多": "Most referenced",
  "按被引次数": "By incoming references",
  "数的是「其他已发布页的正文里有多少个链接指向它」；同一页多次提及只算一条链接。": "Counts links from other published pages’ bodies that point to the page. Mentioning it several times on one page still counts as one link.",
  "还没有页面被其他已发布页引用。": "No page is referenced by another published page yet.",
  "{0} 次": "{0}",
  "单向的提及": "One-way mentions",
  "{0} 条单向": "{0} one-way",
  "箭头从写下链接的页面指向被引用的页面。被提到一次，也已经是值得回看的线索。": "Arrows point from the page that wrote the link to the referenced page. Even one mention is a worthwhile thread to revisit.",
  "还没有单向的提及。": "No one-way mentions yet.",
  "提到了": "mentions",
  "真正的关系只来自已发布页的正文。想让两篇相连，就在正文里写下一个显式的 [[链接]]，或在对话里确认一次修订。": "Actual relations come only from published page bodies. To connect two pages, write an explicit [[link]] in the body or confirm a revision in chat.",
  "孤儿页": "Orphan pages",
  "草稿": "Drafts",
  "投影过期或被改": "Stale or hand-edited projections",
  "跑一下知识健康检查（cl_page_health），列出孤儿页、断链、久未更新页、没挂页的卡、待审草稿和磁盘投影（缺失/过期/已删残留/根脚手架），先问我整理哪一类；清理前先给我看清单和确认。": "Run the knowledge health check (cl_page_health): list orphan pages, broken links, stale pages, cards not attached to pages, pending drafts and disk projections (missing/stale/residual/root scaffold). Ask which group I want to tidy first; show me the list and get my confirmation before cleaning anything.",
  "知识健康检查": "Knowledge health check",
  "只统计当前项目的已发布页，不含待审草稿；「草稿」单列供参考，不计入健康提醒。": "Counts only published pages in this project, not pending drafts. Drafts are listed separately for reference and do not count as health reminders.",
  "健康提醒按问题项累计，同一页可能跨多类重复计入，所以不是页数。": "Health reminders add up issue items. One page may appear in several categories, so this is not a page count.",
  "共有 {0} 项需要留意": "{0} item(s) worth a look",
  "健康提醒 0 项": "No health reminders",
  "复制健康检查指令": "Copy health-check prompt",
  "{0} 次调用 · 错误 {1} · 错误率 {2}% · p50 {3}ms · p95 {4}ms": "{0} calls · {1} errors · {2}% error rate · p50 {3}ms · p95 {4}ms",
  "（错 {0}）": " ({0} errors)",
  "每次工具调用落一行 trace，存在本工作区 runtime/ 下；只读。": "Each tool call leaves one trace line under this workspace’s runtime/; read-only.",
  "还没有健康检查数据。": "No health-check data yet.",
  "刷新一下，或让我在对话里跑一次知识健康检查。": "Refresh, or ask me to run a knowledge health check in chat.",
  "返回知识库": "Back to library",
  "草稿预览": "Draft preview",
  "尚未发布": "Not published yet",
  "草稿更新于 {0}": "Draft updated {0}",
  "最近修订 {0}": "Last revised {0}",
  "有新版等待过目": "A new version awaits your review",
  "导出中…": "Exporting…",
  "导出这页": "Export this page",
  "关系图当前只收到部分已发布页，统计仍用全量值": "The graph received only some published pages; totals still use the full counts",
  "在对话里改这篇": "Revise in chat",
  "选择查看版本": "Choose version to view",
  "草稿（新）": "Draft (new)",
  "旧版继续在线；发布前不会替换原文，也不会改变现有关系。": "The old version stays live. Nothing is replaced and no current relation changes until you publish.",
  "正文没加载出来，点「重试」再试一次。": "The page body did not load. Try Retry.",
  "重试": "Retry",
  "正文加载中…": "Loading page body…",
  "修订 {0} · 当前": "Revision {0} · Current",
  "修订 1 · 首次发布": "Revision 1 · First published",
  "修订 {0} · 草稿快照": "Revision {0} · Draft snapshot",
  "修订 {0} · 未发布快照": "Revision {0} · Unpublished snapshot",
  "修订 {0} · 已发布历史": "Revision {0} · Previously published",
  "修订 {0} · 历史版本": "Revision {0} · Earlier version",
  "草稿预览，尚未发布。下面的正文是待确认的新内容；发布前请以旧版为准。": "Draft preview, not yet published. The body below is the new content awaiting confirmation; until published, the old version remains authoritative.",
  "正文引用出处": "Sources referenced in the body",
  "出处 · 正文引用": "Sources · Body links",
  "这篇从哪些内容出发": "What this page builds on",
  "正文里的显式链接": "Explicit links in the body",
  "打开《{0}》": "Open “{0}”",
  "{0} 篇都已发布": "All {0} are published",
  "关系脉络": "Relations",
  "关系脉络 · 仅已发布页": "Relations · Published pages only",
  "这篇知识，和谁相连": "What this knowledge connects to",
  "只展示正文中的显式提及": "Only explicit mentions in page bodies",
  "这篇引用了 {0} 篇 · 出链": "This page references {0} · Outgoing",
  "这篇正文还没有引用其他已发布页。": "This body does not reference other published pages yet.",
  "本篇引用了它 · 来自正文的显式链接": "Referenced by this page · Explicit body link",
  "有 {0} 篇提到了这篇 · 被引用": "{0} page(s) mention this one · Incoming",
  "还没有其他已发布页在正文里提到这篇。": "No other published page mentions this one yet.",
  "未命名页面": "Untitled page",
  "引用了本篇 · 来自正文的显式链接": "References this page · Explicit body link",
  "收起其余提及": "Show fewer mentions",
  "展开其余 {0} 条提及": "Show {0} more mention(s)",
  "也许还可以连到": "You might also connect to",
  "也许还可以连到…": "You might also connect to…",
  "仅作线索": "Clue only",
  "这些是尚未写进正文的可能关联，只是提醒你回头看看，不会自动加入页面，也不会画进关系图。": "These are possible connections not yet written into any body. They are only a reminder to look back — never added to a page or drawn on the relation map automatically.",
  "想法板里有一个还在验证的念头：": "An idea still being explored on the ideas board: ",
  "两边都提到了：{0}": "Both mention: {0}",
  "未加入知识图谱 · 不计入链接": "Not on the knowledge graph · not counted as a link",
  "在对话里聊聊这条线索": "Talk through this clue in chat",
  "修订记录": "Revision history",
  "当前是草稿第 {0} 次修订 · 草稿更新于 {1} · 修改前的内容仍然保留": "This is draft revision {0} · draft updated {1} · earlier content is still kept",
  "当前是第 {0} 次修订 · 最近修订 {1} · 修改前的内容仍然保留": "Current revision is {0} · last revised {1} · earlier content is still kept",
  "{0} 次修订": "{0} revisions",
  "收起修订历史": "Hide revision history",
  "查看修订历史": "View revision history",
  "未命名修订": "Untitled revision",
  "正文只读展示。草稿、修订建议与关系确认，都在对话里由你决定。": "The body is read-only here. Drafts, revision suggestions and relation confirmations are all decided by you in chat.",
  "正在读取这篇的检查结果…": "Reading this page’s check results…",
  "这篇还是草稿，尚未发布。草稿不参与全库健康检查，也不会进入关系图或生成磁盘投影；发布后这里会给出这篇的检查结果。": "This page is still a draft and has not been published. Drafts do not take part in the library health check, do not enter the relationship graph, and do not produce disk projections. Once published, its check results will appear here.",
  "投影已同步": "Projection is in sync",
  "未启用知识库投影": "Knowledge-base projection is not enabled",
  "已写入知识库投影：{0}": "Written to the knowledge-base projection: {0}",
  "知识库目录已启用，但还没有写入投影文件：{0}": "The knowledge-base folder is enabled, but this page has not been written to disk yet: {0}",
  "投影文件与导出记录不一致，可能被手改或过期：{0}": "The projection file no longer matches the export record; it may have been edited or expired: {0}",
  "磁盘上有这个文件，但不在导出清单里：{0}": "The file is on disk but is not in the export manifest: {0}",
  "导出记录对应的是另一版页面：{0}": "The export record belongs to a different version of this page: {0}",
  "还没有可用的知识库目录，投影检查暂未启用。": "No knowledge-base folder is available yet, so projection checks are not enabled.",
  "不是孤儿页": "Not an orphan page",
  "还没有挂卡，也没有其他已发布页在正文里引用它。": "It has no linked cards, and no other published page mentions it in its text.",
  "已挂 {0} 张卡，被 {1} 篇已发布页在正文里提到。": "{0} linked cards; mentioned in the text of {1} published pages.",
  "已挂 {0} 张卡，所以不算孤儿页；目前还没有其他已发布页引用它。": "It has {0} linked cards, so it is not an orphan; no other published page references it yet.",
  "已有 {0} 篇已发布页在正文里提到它，所以不算孤儿页。": "{0} published pages mention it in their text, so it is not an orphan.",
  "有 {0} 条未解析链接": "{0} unresolved links",
  "没有断链": "No broken links",
  "这些链接还找不到已发布页：{0}": "These links do not resolve to a published page yet: {0}",
  "正文里引用的链接都能找到已发布页。": "Every link in the text resolves to a published page.",
  "没有标记为久未更新": "Not flagged as stale",
  "上次更新于 {0}，已超过 {1} 天的检查线。": "Last updated {0}, beyond the {1}-day check threshold.",
  "上次更新于 {0}，在 {1} 天的检查线内。": "Last updated {0}, within the {1}-day check threshold.",
  "这篇没有可用的更新时间，未能按久未更新规则判断。": "This page has no usable update time, so it could not be checked for staleness.",
  "当前知识页 · 只读检查": "CURRENT PAGE · READ-ONLY CHECK",
  "《{0}》的健康": "Health of “{0}”",
  "检查的是这篇的已发布版本；结果只读，不会自动改页面或覆盖磁盘文件。": "This checks the published version of this page. Results are read-only; nothing edits the page or overwrites files on disk.",
  "这篇有 {0} 项需要留意": "{0} things to note on this page",
  "这篇没有需要留意的地方": "Nothing needs attention on this page",
  "《{0}》的逐项健康结果": "Individual health results for “{0}”",
  "正文出链 {0} · 被引 {1} · 关联卡 {2}": "Outgoing links {0} · Cited by {1} · Linked cards {2}",
  "另有新版草稿等待过目；上面的检查仍针对已发布版本。": "A newer draft is also waiting for review; the checks above still apply to the published version.",
  "回到《{0}》": "Back to “{0}”",
  "正在带着这篇知识页看": "Viewing with this page in focus",
  "《{0}》": "“{0}”",
  "焦点先落在它身上；点任一邻居可以换中心，不会改动任何关系。": "The focus starts on this page. Click any neighbor to move the center; no relationships are changed.",
  "当前中心是《{0}》；可以回到它以它为中心重看。": "The current center is “{0}”. You can return to this page and center on it again.",
  "它还没有发布，暂未进入关系图；下面先展示全库关系。": "It is not published yet, so it is not in the relationship graph. The full-library relations are shown below.",
  "下面先给出这篇的检查结果，再列全库健康概览；不会改动任何页面。": "This page’s results come first, followed by the full-library health overview. No page will be changed.",
  "退出这篇的上下文": "Leave this page context",
  "返回《{0}》详情": "Back to “{0}” details",
  "当前宿主版本暂不提供单页健康检查；下面仍保留全库健康概览。": "This host version does not provide per-page health checks yet; the full-library health overview is shown below.",
  "搜索标题、标签、slug 或正文…": "Search titles, tags, slugs, or body text…",
  "搜索知识页": "Search knowledge pages",
  "清空搜索": "Clear search",
  "搜索": "Search",
  "正在查找「{0}」…": "Searching for “{0}”…",
  "搜索没有完成": "Search did not complete",
  "找到 {0} 条匹配结果": "{0} matching results",
  "搜索「{0}」": "Search “{0}”",
  "已发布页的新草稿": "Draft update to a published page",
  "另有待审草稿": "Also has a draft to review",
  "这一页还没有可检索的正文。": "This page has no searchable body text yet.",
  "命中：{0}": "Matched in: {0}",
  "标题": "Title",
  "slug": "Slug",
  "正文": "Body",
  "已发布页 + 待审草稿 · 按字面匹配": "Published pages + drafts to review · literal matches",
  "正在查标题、标签、slug 和正文…": "Looking through titles, tags, slugs, and body text…",
  "暂时无法搜索": "Search is unavailable right now",
  "没有找到匹配的知识页": "No matching knowledge pages",
  "换个关键词或缩短一些试试；这里只查标题、标签、slug 和当前已发布、待审草稿的正文，不搜旧修订。": "Try another keyword or a shorter phrase. This searches titles, tags, slugs, and the current published and draft body text — not old revisions.",
  "已显示前 {0} 条，共 {1} 条；可以换更具体的关键词。": "Showing the first {0} of {1} results; try a more specific keyword.",
  "知识页搜索结果": "Knowledge page search results",
};

const ERROR_TEXT = {
  E_VALIDATE: { zh: "参数不合法", en: "Invalid value" },
  E_NOT_FOUND: { zh: "没有找到", en: "Not found" },
  E_CONFLICT: { zh: "数据有冲突", en: "Conflict" },
  E_READ_ONLY: { zh: "当前是只读模式", en: "Read-only mode" },
  E_LIMIT: { zh: "超出数量限制", en: "Limit exceeded" },
  E_UNSUPPORTED: { zh: "暂不支持", en: "Not supported" },
  E_INTERNAL: { zh: "出了点问题", en: "Something went wrong" },
};
function errorText(error) {
  const message = error?.message;
  const hasCjk = typeof message === "string" && /[\u4e00-\u9fff]/.test(message);
  // 服务端的 message 通常是可操作的中文原话（例如初始化提示），优先展示它。
  if (LANG === "zh" && hasCjk) return message;
  const code = error?.code;
  if (code && ERROR_TEXT[code]) return LANG === "en" ? ERROR_TEXT[code].en : ERROR_TEXT[code].zh;
  if (LANG === "en" && hasCjk) return "Something went wrong";
  if (LANG === "zh" && !hasCjk && message) return "操作失败";
  return message ?? (LANG === "en" ? "Something went wrong" : "操作失败");
}
function t(key, vars) {
  let text = LANG === "en" ? (EN[key] ?? key) : key;
  if (Array.isArray(vars)) {
    vars.forEach((value, index) => { text = text.split("{" + index + "}").join(String(value)); });
  }
  return text;
}
// 设置页数字框的共享前端校验：空值、小数与越界都不得被静默转换后提交。
function integerSettingInput(raw, label, min, max) {
  const text = String(raw ?? "").trim();
  if (!text) return { ok: false, error: t("{0}不能为空，请输入 {1}–{2} 的整数。", [label, min, max]) };
  if (!/^[+-]?\d+$/.test(text)) return { ok: false, error: t("{0}必须是整数，请输入 {1}–{2} 的整数。", [label, min, max]) };
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return { ok: false, error: t("{0}超出范围，请输入 {1}–{2} 的整数。", [label, min, max]) };
  }
  return { ok: true, value };
}
function loc() { return LANG === "en" ? "en-US" : "zh-CN"; }
function setLang(next, opts = {}) {
  if (next !== "zh" && next !== "en") return;
  LANG = next;
  try { localStorage.setItem(LANG_KEY, next); } catch {}
  if (opts.persist !== false) {
    // 语言是全局配置：写入 global.json，其他会话/浏览器保持一致。
    try {
      fetch("/api/continue-learning/theme", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ language: next }),
      }).catch(() => {});
    } catch { /* 忽略 */ }
  }
  for (const fn of langListeners) { try { fn(); } catch {} }
}

window.__ModuleLoader__.load({
  id: "continue-learning",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    // 提示条就近显示：记住最近一次按下指针的位置，提示条锚到那里（键盘触发时退回底部居中）。
    let lastPointer = null;
    try {
      if (typeof document !== "undefined") {
        document.addEventListener("pointerdown", (event) => {
          lastPointer = { x: event.clientX, y: event.clientY };
        }, true);
      }
    } catch { /* 忽略 */ }
    const toastAnchor = () => {
      if (!lastPointer) return null;
      const width = typeof window !== "undefined" ? window.innerWidth : 1200;
      const height = typeof window !== "undefined" ? window.innerHeight : 800;
      // 点在上半屏时改回底部居中，避免提示条遮住页面标题/说明（录屏验收）。
      if (lastPointer.y < height * 0.55) return null;
      const left = Math.min(Math.max(lastPointer.x, 120), Math.max(120, width - 120));
      const top = Math.min(Math.max(lastPointer.y - 10, 56), Math.max(56, height - 16));
      return { left: left + "px", top: top + "px" };
    };
    // 宿主 sessions 服务在 apply 时注入；会话 id / cwd 供状态路由做默认作用域。
    let sessionsService = null;
    let workspacesService = null;
    const MODE_LABELS = { light: "轻度", standard: "标准", deep: "深度" };
    function useLangTick() {
      const [, force] = React.useState(0);
      React.useEffect(() => {
        const fn = () => force((v) => v + 1);
        langListeners.add(fn);
        return () => { langListeners.delete(fn); };
      }, []);
      return LANG;
    }
    const readStoredSessionId = () => {
      try {
        const raw = localStorage.getItem("dsh.sessions.current");
        const parsed = raw ? JSON.parse(raw) : null;
        const id = parsed && typeof parsed.sessionId === "string" ? parsed.sessionId : null;
        return id && id !== "" ? id : null;
      } catch {
        return null;
      }
    };
    // 输入框预填的唯一入口。
    // 宿主能力：conversation.input.overlay / conversation.view 的 props.inputActions
    // （官方槽位 standardProps，含 insertText / captureInsertion / setDraft / focus）。
    // 宿主拿不到时退回 DOM：Agent 输入区是 Lexical contenteditable，不是 textarea。
    let composerActions = null;
    const rememberComposerActions = (props) => {
      if (props && props.inputActions) composerActions = props.inputActions;
    };
    const composerEditable = () => {
      try {
        return (
          document.querySelector('[data-composer-card] [contenteditable="true"]') ||
          document.querySelector('[data-slot="conversation.composer"] [contenteditable="true"]') ||
          document.querySelector('[contenteditable="true"]')
        );
      } catch {
        return null;
      }
    };
    const prefillComposer = (text) => {
      if (!text) return false;
      // 预填语义是「替换草稿」，不是「插到光标处」：先整段替换，失败再退到插入。
      try {
        if (composerActions && typeof composerActions.setDraft === "function") {
          composerActions.setDraft(text);
          composerActions.focus?.();
          return true;
        }
      } catch { /* 继续尝试其他通道 */ }
      try {
        if (composerActions && typeof composerActions.insertText === "function") {
          const span = typeof composerActions.captureInsertion === "function"
            ? composerActions.captureInsertion()
            : undefined;
          if (composerActions.insertText(text, span)) {
            composerActions.focus?.();
            return true;
          }
        }
      } catch { /* 继续尝试其他通道 */ }
      try {
        const editor = composerEditable();
        if (!editor) return false;
        editor.focus();
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(editor);
        selection?.removeAllRanges();
        selection?.addRange(range);
        // 先清空原草稿，保证「预填」= 替换而不是追加。
        document.execCommand("delete", false);
        const caret = document.createRange();
        caret.selectNodeContents(editor);
        caret.collapse(false);
        selection?.removeAllRanges();
        selection?.addRange(caret);
        const inserted = document.execCommand("insertText", false, text);
        if (!inserted) {
          const data = new DataTransfer();
          data.setData("text/plain", text);
          editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
        }
        editor.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      } catch {
        return false;
      }
    };

    // explicitSessionId / sessionsSnapshot 来自宿主槽位 props；显式会话只认它自己的快照，
    // 只有旧宿主（无 props）才读全局 current / localStorage。具体宿主实现不属于本插件契约。
    const readSession = (explicitSessionId = null, sessionsSnapshot = null) => {
      const explicitId = typeof explicitSessionId === "string" && explicitSessionId.trim() !== ""
        ? explicitSessionId.trim()
        : null;
      try {
        let snapshot = sessionsSnapshot;
        if (!snapshot) {
          try { snapshot = sessionsService?.list?.getSnapshot?.(); } catch { snapshot = null; }
        }
        const byId = snapshot?.byId;
        const snapshotCurrent = typeof snapshot?.current === "string" && snapshot.current !== "" ? snapshot.current : null;
        const serviceCurrent = typeof sessionsService?.current === "string" && sessionsService.current !== "" ? sessionsService.current : null;
        const liveId = explicitId === null ? (snapshotCurrent ?? serviceCurrent) : null;
        // 当前会话未知（sessions 服务还没就绪）时才读存储 id；若会话已知但缺 cwd，
        // 下面的 entry 分支会返回 null，不会串到别的会话。
        const id = explicitId ?? liveId ?? readStoredSessionId();
        const entry = id && byId && typeof byId === "object"
          ? (typeof byId.get === "function" ? byId.get(id) : byId[id]) ?? null
          : null;
        const cwd = entry?.cwd ?? entry?.header?.cwd ?? entry?.workspace?.cwd ?? null;
        // 会话存在但拿不到 cwd 时，不能退回到「上次记录的会话」——那是另一个会话的工作区。
        const resolved = {
          sessionId: id,
          cwd: typeof cwd === "string" && cwd !== "" ? cwd : null,
        };
        if (!resolved.cwd) {
          // 宿主把「会话属于哪个工作区」记在 workspace registry，而不是 session header；
          // header.cwd 缺失时按 sessionId 反查工作区路径，避免开关/面板各自猜。
          try {
            const ws = workspacesService;
            const fromList = typeof ws?.workspaces === "function" ? ws.workspaces() : null;
            // 宿主 0.4 起 workspaces 服务只暴露 list.getSnapshot().items（与旧的 workspaces()/items 不同）。
            const fromSnapshot = typeof ws?.list?.getSnapshot === "function" ? ws.list.getSnapshot() : null;
            const items = Array.isArray(fromList)
              ? fromList
              : Array.isArray(ws?.items) ? ws.items : Array.isArray(fromSnapshot?.items) ? fromSnapshot.items : [];
            const mine = items.find((item) => Array.isArray(item?.sessionIds) && item.sessionIds.includes(id));
            const dir = mine?.path ?? mine?.directory ?? mine?.cwd ?? null;
            if (typeof dir === "string" && dir !== "") resolved.cwd = dir;
            uiLog("session-workspace-lookup", JSON.stringify({ id, hit: Boolean(mine), keys: mine ? Object.keys(mine).join(",") : "", dir: resolved.cwd }));
          } catch (error) {
            uiLog("session-workspace-lookup-fail", String(error && error.message ? error.message : error));
          }
        }
        if (!resolved.cwd && entry) uiLog("session-cwd-missing-with-entry", JSON.stringify({ id }));
        if (!resolved.cwd) uiLog("session-cwd-missing", JSON.stringify({ id, hasBy: Boolean(byId), hasEntry: Boolean(entry) }));
        return resolved;
      } catch {
        return { sessionId: explicitId ?? readStoredSessionId(), cwd: null };
      }
    };
    // 宿主 0.4 移除了 layout.openConversationView，也没有等价的跨视图切换接口；
    // 会话页签仍是会话头里用户可见的 role=tab 按钮，因此通过当前可见页签切换，不依赖私有 store。
    const normalizeViewTabLabel = (node) => String(node?.textContent ?? "").replace(/\s+/g, " ").trim();
    // 宿主各语言里「对话」页签的显示名；用于不再假设对话固定且排在第一个可见页签。
    const CHAT_VIEW_LABELS = ["对话", "Chat", "チャット", "Discussion", "Чат"];
    const usableConversationTab = (tab) => {
      try {
        if (!tab || typeof tab.click !== "function") return false;
        if (tab.disabled === true || tab.hidden === true || tab.isConnected === false) return false;
        if (tab.getAttribute?.("aria-hidden") === "true" || tab.getAttribute?.("aria-disabled") === "true") return false;
        const rect = typeof tab.getBoundingClientRect === "function" ? tab.getBoundingClientRect() : null;
        return !(rect && rect.width <= 0 && rect.height <= 0);
      } catch {
        return false;
      }
    };
    const conversationTabs = (doc) => {
      if (!doc || typeof doc.querySelectorAll !== "function") return [];
      try { return Array.from(doc.querySelectorAll("[data-conversation-tabs] [role='tab']")).filter(usableConversationTab); } catch { return []; }
    };
    const findViewsMoreMenuButton = (doc) => {
      let tabList = null;
      try { if (typeof doc.querySelector === "function") tabList = doc.querySelector("[data-conversation-tabs]"); } catch { tabList = null; }
      // 只在页签列表所在的 .tabs 行内找 More 按钮，避免向上越界误点会话头或侧栏的其他菜单按钮。
      const row = tabList?.parentElement ?? null;
      if (!row || typeof row.querySelector !== "function") return null;
      try {
        const button = row.querySelector('[aria-haspopup="menu"]');
        if (!usableConversationTab(button)) return null;
        return button;
      } catch { return null; }
    };
    const menuItems = (doc) => {
      if (!doc || typeof doc.querySelectorAll !== "function") return [];
      try { return Array.from(doc.querySelectorAll("[role='menuitem']")).filter(usableConversationTab); } catch { return []; }
    };
    const waitForMenuItems = async (doc, initial) => {
      if (initial.length > 0) return initial;
      // React 事件批处理下菜单项可能不在 click 返回前同步挂载：有限次等待，避免一直等待。
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        const items = menuItems(doc);
        if (items.length > 0) return items;
      }
      return menuItems(doc);
    };
    const clickViewFromMoreMenu = async (doc, target, label) => {
      const button = findViewsMoreMenuButton(doc);
      if (!button) return false;
      const wasExpanded = button.getAttribute?.("aria-expanded") === "true";
      try {
        if (!wasExpanded) button.click();
      } catch {
        return false;
      }
      const items = await waitForMenuItems(doc, menuItems(doc));
      const wanted = normalizeViewTabLabel({ textContent: label ?? (target === "chat" ? "" : target) });
      const wantedLabels = target === "chat" && wanted === "" ? CHAT_VIEW_LABELS : [wanted];
      let chosen = null;
      for (const item of items) {
        if (wantedLabels.includes(normalizeViewTabLabel(item))) { chosen = item; break; }
      }
      if (chosen) {
        try {
          chosen.click();
          return true;
        } catch { /* 行点击报错时按失败处理，下面负责收起菜单 */ }
      }
      try {
        // 失败时统一收起菜单：无论是本次展开，还是用户此前已经展开过，避免半开菜单残留。
        if (wasExpanded || button.getAttribute?.("aria-expanded") === "true" || menuItems(doc).length > 0) button.click();
      } catch { /* 收起失败不影响调用方 */ }
      return false;
    };
    const clickConversationTab = async (doc, target, label) => {
      const tabs = conversationTabs(doc);
      const explicit = label ?? (target === "chat" ? null : target);
      const wanted = explicit === null ? null : normalizeViewTabLabel({ textContent: explicit });
      const candidates = wanted === null ? CHAT_VIEW_LABELS : [wanted];
      for (const tab of tabs) {
        const text = normalizeViewTabLabel(tab);
        if (!candidates.includes(text)) continue;
        try {
          tab.click();
          return true;
        } catch { /* 当前标签不可用，继续找下一个 */ }
      }
      return await clickViewFromMoreMenu(doc, target, explicit ?? undefined);
    };
    const openLearningViewFromCommand = async (layout, doc, title) => {
      try {
        if (typeof layout?.openConversationView === "function") {
          layout.openConversationView("continue-learning");
          return "layout";
        }
      } catch { /* 旧接口不可用则尝试当前宿主的页签 */ }
      if (await clickConversationTab(doc, "continue-learning", title)) return "tab";
      return "";
    };
    const { useState, useEffect, useCallback, useRef } = React;


    // 座位按钮样式独立于面板生命周巪：面板关掉时 <style> 会随 React 卸载消失，
  // 座位就退回宿主默认按钮（一块发亮的胶囊）。这组规则只注入一次到 head。
  // 尺寸/间距对齐宿主自己的「设计台」胶囊：24 高、6 圆角、无边框；
  // 关闭态只有灰字，开启态才有一层极淡的底，不用粗体，避免比宿主控件更抢眼。
  const SEAT_CSS = `
      /* overlay 槽位默认 pointer-events: none，座位必须显式接管鼠标，否则点了会穿透到输入框（BUG-58）。 */
      .cl-composer-toggle { pointer-events: auto; display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 6px; border-radius: 6px; border: 0; background: transparent; color: #7f848e; font-size: 12px; font-weight: 500; line-height: 1; cursor: pointer; transition: background .15s, color .15s; }
      .cl-composer-toggle:hover { color: #b7bcc8; background: rgba(255,255,255,.05); }
      .cl-toggle-ico { display: inline-flex; align-items: center; justify-content: center; width: 13px; height: 13px; flex: none; opacity: .8; }
      .cl-toggle-ico svg { display: block; }
      .cl-composer-toggle .cl-mark path { stroke-width: 1.75; }
      .cl-composer-toggle[data-on="1"] { background: rgba(255,255,255,.07); color: #d9dce2; }
      .cl-composer-toggle[data-on="1"]:hover { background: rgba(255,255,255,.1); }
      .cl-composer-toggle[data-on="1"] .cl-toggle-ico { color: #35c56b; opacity: 1; }
      .cl-composer-toggle[data-on="0"] .cl-toggle-ico { color: #7f848e; }
  `;
  function ensureSeatStyle() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("cl-seat-style")) return;
    const el = document.createElement("style");
    el.id = "cl-seat-style";
    el.textContent = SEAT_CSS;
    document.head.appendChild(el);
  }
  ensureSeatStyle();

  const CSS = `
      .cl-root {
        --cl-surface: var(--dsw-alias-bg-layer-1, #ffffff);
        --cl-surface2: var(--dsw-alias-bg-layer-2, #f5f6f7);
        --cl-border: var(--dsw-alias-border-l1, rgba(0, 0, 0, .08));
        --cl-fg: var(--dsw-alias-label-primary, #1f2329);
        --cl-muted: var(--dsw-alias-label-secondary, #646a73);
        --cl-faint: var(--dsw-alias-label-tertiary, #8f959e);
        --cl-accent: #1f7a53;
        --cl-accent-ink: #ffffff;
        --cl-accent-dim: rgba(31, 122, 83, .10);
        --cl-warm: #a8721c;
        --cl-danger: #e5484d;
        --cl-track: rgba(16, 24, 22, .08);
        --cl-bg: var(--dsw-alias-bg-base, transparent);
        color: var(--cl-fg);
        font-family: "SF Pro Text", "PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif;
        font-size: var(--dsh-content-font-size, 13px);
        line-height: 1.55;
        -webkit-font-smoothing: antialiased;
      }
      /* 宿主主题写在 body[data-ds-dark-theme] 上；浅色/深色/跟随系统都会落到这个属性。 */
      body[data-ds-dark-theme] .cl-root {
        --cl-accent: #6fd6ab;
        --cl-accent-ink: #06231a;
        --cl-accent-dim: rgba(111, 214, 171, .14);
        --cl-warm: #f2c777;
        --cl-danger: #ff7b72;
        --cl-track: rgba(255, 255, 255, .08);
      }
      /* ---- 主题：8 套内置 + 自定义。变量只落在 .cl-root 上，不碰宿主全局。 ---- */
      .cl-root[data-cl-theme] {
        background-color: var(--cl-bg, transparent);
        background-image: var(--cl-bg-layers, none);
        background-size: var(--cl-bg-size, cover); background-position: center; background-attachment: local;
      }
      .cl-root[data-cl-theme="dsh"][data-cl-mode="light"] {
        --cl-bg:#f6f8fb; --cl-surface:#ffffff; --cl-surface2:#eef2f7;
        --cl-border:rgba(24,48,84,.10); --cl-fg:#1b2433; --cl-muted:#55637a; --cl-faint:#78859a;
        --cl-accent:#2f6fd0; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(47,111,208,.10); --cl-track:rgba(16,32,64,.08);
      }
      .cl-root[data-cl-theme="dsh"][data-cl-mode="dark"] {
        --cl-bg:#14181f; --cl-surface:#1c2129; --cl-surface2:#252b34;
        --cl-border:rgba(255,255,255,.09); --cl-fg:#e8edf5; --cl-muted:#9aa6b6; --cl-faint:#77839a;
        --cl-accent:#6fa8f5; --cl-accent-ink:#0a1626; --cl-accent-dim:rgba(111,168,245,.12); --cl-track:rgba(255,255,255,.08);
      }
      .cl-root[data-cl-theme="glass"][data-cl-mode="light"] {
        --cl-bg:#eaf0f6; --cl-surface:rgba(255,255,255,.78); --cl-surface2:rgba(255,255,255,.55);
        --cl-border:rgba(90,110,140,.18); --cl-fg:#23303f; --cl-muted:#586a80; --cl-faint:#71839a;
        --cl-accent:#cc4520; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(204,69,32,.10); --cl-track:rgba(35,48,63,.10);
      }
      .cl-root[data-cl-theme="glass"][data-cl-mode="dark"] {
        --cl-bg:#101826; --cl-surface:rgba(255,255,255,.08); --cl-surface2:rgba(255,255,255,.05);
        --cl-border:rgba(255,255,255,.14); --cl-fg:#eaf2fb; --cl-muted:#a9b8ca; --cl-faint:#8596ab;
        --cl-accent:#e86b45; --cl-accent-ink:#1c0d07; --cl-accent-dim:rgba(232,107,69,.14); --cl-track:rgba(255,255,255,.10);
      }
      .cl-root[data-cl-theme="nightgold"][data-cl-mode="light"] {
        --cl-bg:#f5f1e8; --cl-surface:#ffffff; --cl-surface2:#efe8da;
        --cl-border:rgba(138,107,47,.20); --cl-fg:#201a10; --cl-muted:#5f5645; --cl-faint:#7d725d;
        --cl-accent:#8a6b2f; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(138,107,47,.10); --cl-track:rgba(32,26,16,.08);
      }
      .cl-root[data-cl-theme="nightgold"][data-cl-mode="dark"] {
        --cl-bg:#0e0e10; --cl-surface:#17171a; --cl-surface2:#1f1f23;
        --cl-border:rgba(201,168,106,.22); --cl-fg:#efe6d6; --cl-muted:#a99f8c; --cl-faint:#8a8070;
        --cl-accent:#c9a86a; --cl-accent-ink:#161208; --cl-accent-dim:rgba(201,168,106,.14); --cl-track:rgba(255,255,255,.08);
      }
      .cl-root[data-cl-theme="nightgold"] .cl-h1, .cl-root[data-cl-theme="autumn"] .cl-h1 {
        font-family:"Songti SC","Noto Serif SC","Source Han Serif SC",serif; font-weight:500;
      }
      .cl-root[data-cl-theme="paper"][data-cl-mode="light"] {
        --cl-bg:#fafaf9; --cl-surface:#ffffff; --cl-surface2:#f4f4f2;
        --cl-border:rgba(24,24,27,.10); --cl-fg:#18181b; --cl-muted:#5a5a63; --cl-faint:#8a8a93;
        --cl-accent:#18181b; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(24,24,27,.06); --cl-track:rgba(24,24,27,.08);
      }
      .cl-root[data-cl-theme="paper"][data-cl-mode="dark"] {
        --cl-bg:#121214; --cl-surface:#1b1b1e; --cl-surface2:#232327;
        --cl-border:rgba(255,255,255,.09); --cl-fg:#ececef; --cl-muted:#a0a0a8; --cl-faint:#7b7b84;
        --cl-accent:#f2f2f5; --cl-accent-ink:#101014; --cl-accent-dim:rgba(255,255,255,.08); --cl-track:rgba(255,255,255,.08);
      }
      .cl-root[data-cl-theme="bluehour"][data-cl-mode="light"] {
        --cl-bg:linear-gradient(180deg,#f5f8fc 0%,#eef3f9 62%,#e4ebf3 100%);
        --cl-surface:rgba(255,255,255,.86); --cl-surface2:#eef3f9;
        --cl-border:rgba(110,135,160,.22); --cl-fg:#1f2b3d; --cl-muted:#5e6e84; --cl-faint:#7c8ba0;
        --cl-accent:#a9521f; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(169,82,31,.10); --cl-track:rgba(31,43,61,.08);
        --cl-warm:#3e6e9e;
      }
      .cl-root[data-cl-theme="bluehour"][data-cl-mode="dark"] {
        --cl-bg:linear-gradient(180deg,#070e20 0%,#0d1a34 38%,#1a2c4e 68%,#324660 88%,#4b3d34 100%);
        --cl-surface:rgba(255,255,255,.08); --cl-surface2:rgba(255,255,255,.05);
        --cl-border:rgba(255,255,255,.14); --cl-fg:#eaf0fa; --cl-muted:#9fb2cc; --cl-faint:#7c8fa8;
        --cl-accent:#f0a96b; --cl-accent-ink:#24160a; --cl-accent-dim:rgba(240,169,107,.14); --cl-track:rgba(255,255,255,.10);
        --cl-warm:#9fc3e8;
      }
      .cl-root[data-cl-theme="snow"][data-cl-mode="light"] {
        --cl-bg:linear-gradient(180deg,#f0f6fb 0%,#e0eaf4 55%,#cfe0ee 100%);
        --cl-surface:#ffffff; --cl-surface2:#f1f6fb;
        --cl-border:rgba(110,140,170,.18); --cl-fg:#22303f; --cl-muted:#5f7288; --cl-faint:#7f92a8;
        --cl-accent:#3e6e9e; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(62,110,158,.10); --cl-track:rgba(34,48,63,.08);
      }
      .cl-root[data-cl-theme="snow"][data-cl-mode="dark"] {
        --cl-bg:linear-gradient(180deg,#0b1420 0%,#12233a 55%,#1b3452 100%); --cl-surface:rgba(255,255,255,.07); --cl-surface2:rgba(255,255,255,.05);
        --cl-border:rgba(255,255,255,.12); --cl-fg:#eaf2fb; --cl-muted:#a3b4c8; --cl-faint:#7f92a8;
        --cl-accent:#7fb2de; --cl-accent-ink:#0a1626; --cl-accent-dim:rgba(127,178,222,.14); --cl-track:rgba(255,255,255,.09);
      }
      .cl-root[data-cl-theme="autumn"][data-cl-mode="light"] {
        --cl-bg:#f8f2e8; --cl-surface:#fffdf8; --cl-surface2:#f2e9db;
        --cl-border:rgba(180,86,46,.16); --cl-fg:#2a2018; --cl-muted:#6a5a4a; --cl-faint:#8a7866;
        --cl-accent:#b4562e; --cl-accent-ink:#ffffff; --cl-accent-dim:rgba(180,86,46,.10); --cl-track:rgba(42,32,24,.08);
      }
      .cl-root[data-cl-theme="autumn"][data-cl-mode="dark"] {
        --cl-bg:#1a1410; --cl-surface:#241b16; --cl-surface2:#2c221b;
        --cl-border:rgba(208,122,78,.20); --cl-fg:#f1e5d8; --cl-muted:#bda895; --cl-faint:#9a8774;
        --cl-accent:#d07a4e; --cl-accent-ink:#1f130c; --cl-accent-dim:rgba(208,122,78,.14); --cl-track:rgba(255,255,255,.08);
      }
      .cl-root * { box-sizing: border-box; }
      .cl-root ::selection { background: var(--cl-accent-dim); }
      .cl-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
      .cl-logo {
        width: 26px; height: 26px; flex: none; border-radius: 8px;
        background: linear-gradient(140deg, var(--cl-accent), #2f8f68);
        color: var(--cl-accent-ink); display: grid; place-items: center;
        font-weight: 800; font-size: 10px; letter-spacing: -.03em;
        box-shadow: 0 2px 10px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.28);
      }
      .cl-logo.big { width: 34px; height: 34px; border-radius: 10px; font-size: 12px; }
      .cl-name { font-size: 14px; font-weight: 680; letter-spacing: .01em; line-height: 1.2; }
      .cl-caption {
        font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase;
        color: var(--cl-faint); font-weight: 600; margin-top: 1px;
      }
      .cl-muted { color: var(--cl-muted); }
      .cl-faint { color: var(--cl-faint); }
      .cl-mono { font-variant-numeric: tabular-nums; }
      .cl-h1 { font-size: 21px; font-weight: 700; letter-spacing: -.015em; line-height: 1.25; }
      .cl-h2 { font-size: 13px; font-weight: 650; }
      .cl-kicker {
        display: flex; align-items: baseline; justify-content: space-between; gap: 10px;
        font-size: 10px; font-weight: 700; letter-spacing: .13em;
        text-transform: uppercase; color: var(--cl-faint);
      }
      .cl-kicker > span { min-width: 0; }
      .cl-stat-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
      .cl-stat {
        background: var(--cl-surface); border: 1px solid var(--cl-border);
        border-radius: 12px; padding: 8px 10px 7px; min-width: 0;
      }
      .cl-stat b { display: block; font-size: 19px; font-weight: 720; letter-spacing: -.02em; line-height: 1.15; }
      .cl-stat span { display: block; font-size: 10.5px; color: var(--cl-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cl-card {
        background: var(--cl-surface); border: 1px solid var(--cl-border);
        border-radius: 14px; padding: 13px 15px; margin-bottom: 10px;
      }
      .cl-card.quiet { background: transparent; border-color: color-mix(in srgb, var(--cl-border) 55%, transparent); }
      .cl-seg {
        display: flex; gap: 2px; background: var(--cl-surface2);
        border: 1px solid var(--cl-border); border-radius: 10px; padding: 2px;
      }
      .cl-seg button {
        flex: 1; border: 0; background: transparent; color: var(--cl-muted);
        border-radius: 8px; padding: 4px 8px; font: inherit; font-size: 12px;
        font-weight: 550; cursor: pointer; white-space: nowrap;
      }
      .cl-seg button:hover { color: var(--cl-fg); }
      .cl-seg button[data-on="1"] {
        background: var(--cl-surface); color: var(--cl-fg);
        box-shadow: 0 1px 3px rgba(0,0,0,.22);
      }
      .cl-seg.cl-seg-tabs { max-width: 280px; margin: 0 0 12px; }
      .cl-seg.cl-seg-tabs button[role="tab"] { padding: 5px 10px; }
      .cl-btn {
        display: inline-flex; align-items: center; gap: 6px;
        border: 1px solid var(--cl-border); background: var(--cl-surface2);
        color: var(--cl-fg); border-radius: 9px; padding: 5px 11px;
        font: inherit; font-size: 12px; font-weight: 550; cursor: pointer;
        transition: border-color .12s ease, background .12s ease, transform .06s ease;
      }
      .cl-btn:hover { border-color: var(--cl-accent); }
      .cl-btn:active { transform: translateY(1px); }
      .cl-btn.primary {
        background: var(--cl-accent); border-color: transparent;
        color: var(--cl-accent-ink); font-weight: 680;
      }
      .cl-btn.primary:hover { filter: brightness(1.06); }
      .cl-btn.ghost { background: transparent; color: var(--cl-muted); }
      .cl-btn.ghost:hover { color: var(--cl-fg); }
      .cl-btn.wide { width: 100%; justify-content: center; }
      .cl-switch {
        display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
        border: 1px solid var(--cl-border); background: var(--cl-surface2);
        color: var(--cl-muted); border-radius: 999px; padding: 3px 10px 3px 4px;
        font: inherit; font-size: 11.5px; font-weight: 550;
      }
      .cl-switch > i { width: 26px; height: 15px; border-radius: 999px; background: var(--cl-track); position: relative; flex: none; }
      .cl-switch > i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 11px; height: 11px; border-radius: 50%; background: var(--cl-muted); transition: left .12s ease, background .12s ease; }
      .cl-switch.on { color: var(--cl-fg); border-color: var(--cl-accent); }
      .cl-switch.on > i { background: var(--cl-accent-dim); }
      .cl-switch.on > i::after { left: 13px; background: var(--cl-accent); }
      .cl-switch:disabled { opacity: .6; cursor: default; }
      .cl-chip {
        display: inline-flex; align-items: center; gap: 3px;
        border-radius: 6px; padding: 1.5px 7px; font-size: 10.5px;
        background: var(--cl-surface2); color: var(--cl-muted);
        border: 1px solid var(--cl-border); white-space: nowrap;
      }
      .cl-chip.accent { background: var(--cl-accent-dim); color: var(--cl-accent); border-color: transparent; }
      .cl-chip.warm { background: rgba(242,199,119,.12); color: var(--cl-warm); border-color: transparent; }
      .cl-bar { height: 6px; border-radius: 999px; background: var(--cl-track); overflow: hidden; }
      .cl-bar > i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--cl-accent), #a9ecd0); }
      .cl-start-details { margin-top: 14px; border-top: 1px solid var(--cl-border); padding-top: 12px; }
      .cl-start-details > summary { cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; color: var(--cl-fg); }
      .cl-start-details > summary::-webkit-details-marker { display: none; }
      .cl-start-details > summary::after { content: "▸"; color: var(--cl-faint); font-size: 11px; }
      .cl-start-details[open] > summary::after { content: "▾"; }
      .cl-start-details > *:not(summary) { margin-top: 10px; }
      .cl-start-foot { margin-top: 16px; display: grid; gap: 8px; border-top: 1px solid var(--cl-border); padding-top: 12px; }
      .cl-start-foot .cl-link { font-size: 11.5px; }
      .cl-plan-list { display: grid; gap: 6px; margin-top: 10px; }
      .cl-plan-list.cl-collapsed { max-height: 136px; overflow: hidden; }
      .cl-plan-list.cl-open { max-height: 192px; overflow-y: auto; padding-right: 4px; }
      .cl-plan-list.cl-open::-webkit-scrollbar { width: 6px; }
      .cl-plan-list.cl-open::-webkit-scrollbar-thumb { background: var(--cl-line); border-radius: 999px; }
      .cl-wf-wrap { container-type: inline-size; margin-top: 14px; }
      .cl-path-b { display: grid; grid-template-columns: minmax(0, 1.09fr) minmax(0, 0.91fr); gap: 16px; align-items: start; }
      .cl-path-outline { display: grid; gap: 10px; min-width: 0; }
      .cl-path-stage { border: 1px solid var(--cl-border); border-radius: 14px; background: var(--cl-surface); overflow: hidden; }
      .cl-path-stage-head { display: flex; align-items: flex-start; gap: 10px; padding: 12px 12px 11px; cursor: pointer; transition: background .15s, border-color .15s; }
      .cl-path-stage-head:hover { background: color-mix(in srgb, var(--cl-accent) 4%, transparent); }
      .cl-path-stage-head.is-over { outline: 2px dashed var(--cl-accent); outline-offset: -2px; }
      .cl-path-stage-head.is-dragging { opacity: .45; }
      .cl-path-stage-head:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: -2px; }
      .cl-path-stage-badge { flex: none; min-width: 28px; height: 24px; padding: 0 5px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; background: var(--cl-accent-dim); color: var(--cl-accent); font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
      .cl-path-stage-main { flex: 1; min-width: 0; display: grid; gap: 7px; }
      .cl-path-stage-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .cl-wf-stage-label { display: inline-flex; padding: 1px 7px; border-radius: 999px; background: var(--cl-accent-dim); color: var(--cl-accent); font-size: 10px; font-weight: 600; letter-spacing: .02em; }
      .cl-path-stage-title { flex-basis: 100%; font-size: 13px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .cl-path-stage-progress { display: flex; align-items: center; gap: 8px; }
      .cl-path-stage-chevron { flex: none; align-self: center; color: var(--cl-faint); font-size: 11px; line-height: 1; }
      .cl-path-children { display: grid; gap: 6px; padding: 0 8px 10px 10px; }
      .cl-path-node { min-width: 0; display: grid; gap: 4px; }
      .cl-path-tree-children { display: grid; gap: 4px; margin-left: 11px; padding-left: 10px; border-left: 1px dashed color-mix(in srgb, var(--cl-border) 68%, var(--cl-accent) 32%); }
      .cl-path-tree-children > .cl-path-node { position: relative; }
      .cl-path-tree-children > .cl-path-node::before { content: ""; position: absolute; left: -10px; top: 17px; width: 9px; height: 1px; background: color-mix(in srgb, var(--cl-border) 68%, var(--cl-accent) 32%); }
      .cl-path-children > .cl-path-node > .cl-path-row { padding: 9px 9px; }
      .cl-path-children > .cl-path-node > .cl-path-row .cl-path-row-title { font-size: 13px; font-weight: 600; }
      .cl-path-row { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px 9px; border: 1px solid transparent; border-radius: 9px; background: transparent; cursor: grab; transition: border-color .15s, background .15s, opacity .15s; }
      .cl-path-row:hover { background: color-mix(in srgb, var(--cl-accent) 5%, transparent); }
      .cl-path-row:active { cursor: grabbing; }
      .cl-path-row.is-selected { background: color-mix(in srgb, var(--cl-accent) 10%, transparent); border-color: color-mix(in srgb, var(--cl-accent) 34%, var(--cl-border)); }
      .cl-path-row.is-branch { background: color-mix(in srgb, var(--cl-accent) 3%, transparent); }
      .cl-path-row.is-branch .cl-path-row-title { font-weight: 650; }
      .cl-path-row.is-done { opacity: .66; }
      .cl-path-row.is-over { outline: 2px dashed var(--cl-accent); outline-offset: -1px; }
      .cl-path-row.is-dragging { opacity: .4; }
      .cl-path-row:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 1px; }
      .cl-path-caret { flex: none; width: 16px; height: 18px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border: none; background: transparent; color: var(--cl-faint); font: inherit; font-size: 11px; line-height: 1; cursor: pointer; border-radius: 4px; }
      .cl-path-caret:hover { color: var(--cl-fg); background: color-mix(in srgb, var(--cl-accent) 8%, transparent); }
      .cl-path-caret:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 1px; }
      .cl-path-caret.is-leaf { pointer-events: none; opacity: 0; }
      .cl-path-row-id { flex: none; min-width: 26px; font-size: 10.5px; color: var(--cl-faint); font-variant-numeric: tabular-nums; }
      .cl-path-row-title { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cl-path-row-count { flex: none; font-size: 10px; color: var(--cl-faint); white-space: nowrap; }
      .cl-path-row-status { flex: none; }
      .cl-path-tree-children .cl-path-row { padding: 6px 8px; border-radius: 8px; }
      .cl-path-tree-children .cl-path-row-title { font-size: 12px; font-weight: 450; color: var(--cl-muted); }
      .cl-path-tree-children .cl-path-row.is-selected .cl-path-row-title { color: var(--cl-fg); }
      .cl-path-tree-children .cl-path-row-id { min-width: 30px; font-size: 10px; }
      .cl-path-tree-children .cl-path-row.is-branch .cl-path-row-title { font-weight: 600; color: var(--cl-fg); }
      .cl-path-grip { flex: none; color: var(--cl-faint); font-size: 11px; line-height: 1.2; letter-spacing: -2px; user-select: none; opacity: .55; }
      .cl-path-row:hover .cl-path-grip, .cl-path-row.is-selected .cl-path-grip { opacity: 1; }
      .cl-path-detail { position: sticky; top: 8px; min-width: 0; display: grid; gap: 10px; padding: 14px 14px 13px; border: 1px solid color-mix(in srgb, var(--cl-accent) 22%, var(--cl-border)); border-radius: 14px; background: linear-gradient(180deg, color-mix(in srgb, var(--cl-accent) 5%, var(--cl-surface)), var(--cl-surface) 42%); }
      .cl-path-detail-kicker { font-size: 10.5px; color: var(--cl-faint); font-weight: 600; letter-spacing: .02em; }
      .cl-path-detail-title { font-size: 15px; font-weight: 700; line-height: 1.45; overflow-wrap: anywhere; }
      .cl-path-detail-chips { display: flex; gap: 5px; flex-wrap: wrap; }
      .cl-path-detail-summary { font-size: 12px; color: var(--cl-muted); line-height: 1.65; }
      .cl-path-detail-section { display: grid; gap: 6px; padding-top: 10px; border-top: 1px solid var(--cl-border); }
      .cl-path-detail-label { font-size: 10px; color: var(--cl-faint); }
      .cl-path-detail-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .cl-path-detail-hint { font-size: 11px; color: var(--cl-faint); line-height: 1.55; }
      .cl-wf-legend { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 7px; font-size: 11px; color: var(--cl-faint); }
      .cl-wf-legend-item { display: inline-flex; align-items: center; gap: 5px; }
      .cl-wf-legend-item i { width: 8px; height: 8px; border-radius: 999px; background: var(--cl-faint); display: inline-block; }
      .cl-wf-legend-item i.is-active { background: var(--cl-accent-2); box-shadow: 0 0 0 3px var(--cl-accent-dim); }
      .cl-wf-legend-item i.is-done { background: var(--cl-accent); }
      .cl-wf-legend-hint { margin-left: auto; }
      .cl-wf-progress { display: flex; align-items: center; gap: 8px; }
      .cl-wf-progress .cl-bar { flex: 1; min-width: 56px; height: 5px; }
      .cl-wf-progress span { font-size: 10px; color: var(--cl-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .cl-path-move { height: 26px; padding: 0 9px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--cl-border); border-radius: 7px; background: transparent; color: var(--cl-muted); font: inherit; font-size: 11px; cursor: pointer; }
      .cl-path-move:hover:not(:disabled) { color: var(--cl-fg); border-color: var(--cl-accent); }
      .cl-path-move:disabled { opacity: .4; cursor: default; }
      @container (max-width: 640px) {
        .cl-wf-wrap .cl-path-b { grid-template-columns: 1fr; }
        .cl-wf-wrap .cl-path-detail { position: static; }
        .cl-wf-legend-hint { margin-left: 0; width: 100%; }
      }
      .cl-page-tree { margin-top: 2px; }
      .cl-page-tree-head, .cl-page-row { display: grid; grid-template-columns: 18px minmax(0, 1fr) 58px 48px 68px; align-items: center; column-gap: 8px; }
      .cl-page-tree-head { padding: 0 10px 6px; font-size: 10.5px; font-weight: 600; letter-spacing: .02em; color: var(--cl-faint); }
      .cl-page-tree-head > span:nth-child(n+3) { text-align: right; }
      .cl-page-tree-hint { margin: 0 10px 8px; font-size: 11px; line-height: 1.5; color: var(--cl-faint); }
      .cl-page-tree-root, .cl-page-tree-children { list-style: none; margin: 0; padding: 0; }
      .cl-page-tree-root { display: grid; gap: 4px; }
      .cl-page-node { min-width: 0; display: grid; gap: 4px; }
      .cl-page-row { padding: 7px 10px; border: 1px solid transparent; border-radius: 10px; cursor: pointer; transition: background .15s, border-color .15s; }
      .cl-page-row:hover { background: color-mix(in srgb, var(--cl-accent) 5%, transparent); }
      .cl-page-row:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 1px; }
      .cl-page-row.is-open { background: color-mix(in srgb, var(--cl-accent) 7%, transparent); border-color: color-mix(in srgb, var(--cl-accent) 22%, var(--cl-border)); }
      .cl-page-caret { width: 18px; height: 18px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border: none; border-radius: 4px; background: transparent; color: var(--cl-faint); font: inherit; font-size: 11px; line-height: 1; cursor: pointer; }
      .cl-page-caret:hover { color: var(--cl-fg); background: color-mix(in srgb, var(--cl-accent) 10%, transparent); }
      .cl-page-caret:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 1px; }
      .cl-page-caret.is-leaf { pointer-events: none; opacity: .45; font-size: 8px; }
      .cl-page-row-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .cl-page-row-title { font-size: 13px; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cl-page-row-meta { font-size: 10.5px; color: var(--cl-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cl-page-row-rev, .cl-page-row-kind, .cl-page-row-status { justify-self: end; display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; white-space: nowrap; }
      .cl-page-row-rev { font-size: 10.5px; }
      .cl-page-tree-children { display: grid; gap: 4px; margin-left: 18px; padding-left: 12px; border-left: 1px dashed color-mix(in srgb, var(--cl-border) 68%, var(--cl-accent) 32%); }
      .cl-page-tree-children > .cl-page-node { position: relative; }
      .cl-page-tree-children > .cl-page-node::before { content: ""; position: absolute; left: -12px; top: 22px; width: 10px; height: 1px; background: color-mix(in srgb, var(--cl-border) 68%, var(--cl-accent) 32%); }
      .cl-page-node > .cl-inset { margin-left: 18px; }
      .cl-list { list-style: none; margin: 0; padding: 0; }
      .cl-list > li { padding: 9px 0; border-top: 1px solid var(--cl-border); }
      .cl-list > li:first-child { border-top: 0; }
      .cl-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-top: 1px solid var(--cl-border); font-size: 12px; }
      .cl-help { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; margin-left: 5px; font-size: 10.5px; line-height: 1; color: var(--cl-faint); border: 1px solid var(--cl-border); border-radius: 50%; cursor: help; vertical-align: 1px; }
      .cl-help:hover { color: var(--cl-text); border-color: var(--cl-accent, #35c56b); }
      .cl-num { width: 86px; padding: 4px 8px; font: inherit; font-size: 12px; color: inherit; text-align: right; background: transparent; border: 1px solid var(--cl-border); border-radius: 7px; }
      .cl-num:focus { outline: none; border-color: var(--cl-accent, #35c56b); }
      .cl-num:disabled { opacity: 0.55; }
      .cl-path-input { flex: 1 1 240px; min-width: 0; width: auto; padding: 4px 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: inherit; text-align: left; background: transparent; border: 1px solid var(--cl-border); border-radius: 7px; }
      .cl-path-input:focus { outline: none; border-color: var(--cl-accent, #35c56b); }
      .cl-path-input:disabled { opacity: 0.55; }
      .cl-row:first-child { border-top: 0; }
      .cl-rail {
        width: 204px; flex: none; display: flex; flex-direction: column;
        padding: 16px 12px 12px; border-right: 1px solid var(--cl-border);
        background: transparent;
      }
      .cl-nav { display: flex; flex-direction: column; gap: 1px; margin-top: 20px; }
      .cl-nav button {
        position: relative; display: flex; align-items: center; gap: 9px;
        border: 0; background: transparent; color: var(--cl-muted);
        border-radius: 9px; padding: 7px 10px; font: inherit; font-size: 12.5px;
        cursor: pointer; text-align: left;
      }
      .cl-nav button:hover { background: var(--cl-surface2); color: var(--cl-fg); }
      .cl-nav button.is-group { margin-top: 10px; border-top: 1px solid var(--cl-border); padding-top: 12px; }
      .cl-wb-nav button.is-group { margin-left: 8px; padding-left: 12px; border-left: 1px solid var(--cl-border); border-radius: 0; }
      .cl-nav button[data-on="1"] { background: var(--cl-surface); color: var(--cl-fg); font-weight: 650; }
      .cl-nav button[data-on="1"]::before {
        content: ""; position: absolute; left: -12px; top: 8px; bottom: 8px;
        width: 3px; border-radius: 0 3px 3px 0; background: var(--cl-accent);
      }
      .cl-nav .cl-faint { margin-left: auto; font-size: 10px; }
      .cl-workbench { display: flex; height: 100%; min-height: 0; }
      .cl-wb-narrow { flex-direction: column; }
      .cl-wb-top { display: flex; flex-direction: column; gap: 8px; padding: 12px 12px 9px; border-bottom: 1px solid var(--cl-border); flex: none; }
      .cl-wb-nav { display: flex; flex-wrap: wrap; gap: 4px; }
      .cl-wb-nav button { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: var(--cl-muted); font: inherit; font-size: 11.5px; line-height: 1.4; padding: 4px 8px; border-radius: 6px; cursor: pointer; }
      .cl-wb-nav button:hover { background: var(--cl-surface2); }
      .cl-wb-nav button[data-on="1"] { background: var(--cl-accent-dim); color: var(--cl-accent); font-weight: 600; }
      .cl-wb-narrow .cl-main { flex: 1; min-height: 0; overflow: auto; padding: 0; }
      .cl-wb-narrow .cl-main-inner { max-width: none; padding: 14px 14px 24px; }
      .cl-main { flex: 1; min-width: 0; overflow-y: auto; padding: 22px 30px 40px; }
      .cl-main-inner { max-width: 760px; }
      /* 会话顶部 tab 里占满整块会话区（与 对话/编队 等原生视图一致）。 */
      .cl-wb-wide { height: 100%; }
      body[data-cl-view="1"] [data-composer-seat] { display: none !important; }
      body[data-cl-view="1"] [data-cl-hide-composer] { display: none !important; }
      body[data-cl-view="1"] [data-conversation-scroll] { padding-bottom: 0 !important; }
      body[data-cl-view="1"] .cl-wb { min-height: 100%; }
      .cl-wb-wide .cl-main { padding: 26px 38px 48px; }
      .cl-wb-wide .cl-main-inner { max-width: none; }
      .cl-wb-wide .cl-hero { max-width: none; }
      .cl-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
      .cl-header .cl-sub { font-size: 12px; color: var(--cl-muted); margin-top: 4px; }
      .cl-controls { display: flex; align-items: center; gap: 8px; flex: none; }
      .cl-workspace-id { display: inline-block; min-width: 0; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 550; line-height: 1.5; color: var(--cl-muted); }
      .cl-select {
        appearance: none; font: inherit; font-size: 11.5px; font-weight: 550;
        color: var(--cl-fg); background: var(--cl-surface);
        border: 1px solid var(--cl-border); border-radius: 8px;
        padding: 4px 24px 4px 9px; max-width: 190px; cursor: pointer;
        background-image: linear-gradient(45deg, transparent 50%, var(--cl-muted) 50%), linear-gradient(135deg, var(--cl-muted) 50%, transparent 50%);
        background-position: calc(100% - 12px) 50%, calc(100% - 8px) 50%;
        background-size: 4px 4px; background-repeat: no-repeat;
      }
      .cl-toast {
        position: fixed; z-index: 80; left: 50%; bottom: 26px; transform: translateX(-50%);
        display: inline-flex; align-items: center; gap: 6px; max-width: min(520px, 88vw);
        background: var(--cl-surface); border: 1px solid var(--cl-border);
        border-radius: 999px; padding: 6px 14px; font-size: 11.5px; color: var(--cl-fg);
        box-shadow: 0 8px 24px rgba(0,0,0,.35); pointer-events: none;
      }
      .cl-toast.is-anchored { transform: translate(-50%, -100%); bottom: auto; }
      .cl-kanban { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
      .cl-lane { background: var(--cl-surface2); border: 1px solid var(--cl-border); border-radius: 12px; padding: 10px; min-height: 140px; display: flex; flex-direction: column; gap: 8px; }
      .cl-lane.is-over { border-color: var(--cl-accent); background: var(--cl-surface); }
      .cl-lane-h { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: var(--cl-muted); }
      .cl-idea { background: var(--cl-surface); border: 1px solid var(--cl-border); border-radius: 10px; padding: 8px 9px; cursor: grab; outline: none; }
      .cl-idea:active { cursor: grabbing; }
      .cl-idea.dragging { opacity: .5; }
      .cl-idea.is-previewing, .cl-idea:focus-visible { border-color: color-mix(in srgb, var(--cl-accent) 55%, var(--cl-border)); box-shadow: 0 0 0 2px color-mix(in srgb, var(--cl-accent) 18%, transparent); }
      .cl-idea-t { font-size: 12.5px; font-weight: 560; line-height: 1.45; }
      .cl-idea-b { font-size: 11.5px; color: var(--cl-muted); margin-top: 3px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      .cl-idea-pop { position: fixed; z-index: 90; box-sizing: border-box; display: flex; flex-direction: column; gap: 6px; padding: 11px 12px; border-radius: 11px; background: var(--cl-surface); border: 1px solid color-mix(in srgb, var(--cl-accent) 38%, var(--cl-border)); box-shadow: 0 14px 38px rgba(0,0,0,.42); overflow: auto; pointer-events: none; }
      .cl-idea-pop-t { font-size: 13px; font-weight: 600; line-height: 1.5; color: var(--cl-fg); white-space: pre-wrap; overflow-wrap: anywhere; }
      .cl-idea-pop-b { font-size: 12.5px; line-height: 1.65; color: var(--cl-muted); white-space: pre-wrap; overflow-wrap: anywhere; }
      .cl-lane-empty { border: 1px dashed var(--cl-border); border-radius: 9px; padding: 8px; font-size: 11px; color: var(--cl-faint); text-align: center; }
      .cl-diff { margin-top: 8px; border: 1px solid var(--cl-border); border-radius: 9px; padding: 6px 0; max-height: 240px; overflow: auto; background: var(--cl-surface); }
      .cl-diff-line { display: flex; gap: 8px; font: 11px/1.6 var(--cl-mono, ui-monospace, monospace); padding: 0 9px; white-space: pre-wrap; word-break: break-word; }
      .cl-diff-line.add { background: color-mix(in srgb, var(--cl-accent) 16%, transparent); }
      .cl-diff-line.del { background: color-mix(in srgb, var(--cl-warm, #e9a86b) 14%, transparent); color: var(--cl-muted); }
      .cl-btn.sm { padding: 5px 11px; font-size: 12px; border-radius: 8px; }
      .cl-md { font-size: 13.5px; line-height: 1.75; color: var(--cl-ink); overflow-wrap: anywhere; }
      .cl-md { color-scheme: dark; }
      .cl-md img { max-width: 100%; border-radius: 10px; display: block; margin: 10px 0; }
      .cl-rev-editor { width: 100%; box-sizing: border-box; margin-top: 8px; background: var(--cl-inset); color: var(--cl-ink); border: 1px solid var(--cl-line); border-radius: 10px; padding: 10px 12px; font: 12.5px/1.7 ui-monospace, SFMono-Regular, Menlo, monospace; resize: vertical; }
      .cl-diff-mark { width: 10px; flex: none; opacity: .65; }
      .cl-rev-row { cursor: pointer; border-radius: 6px; padding: 3px 6px; }
      .cl-rev-row:hover { background: var(--cl-surface2); }
      .cl-rev-row.is-on { background: var(--cl-surface2); }
      .cl-page-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; margin-top: 8px; align-items: start; }
      .cl-page-split .cl-rev-editor { min-height: 320px; }
      .cl-page-preview { max-height: 420px; overflow: auto; margin: 0; }
      .cl-wb-mid .cl-rail { width: 178px; padding: 14px 10px 10px; }
      .cl-wb-mid .cl-main { padding: 22px 24px 40px; }
      .cl-wb-mid .cl-main-inner { max-width: none; }
      .cl-wb-mid .cl-nav button { font-size: 12px; padding: 6px 8px; }
      .cl-wb-mid .cl-header { flex-wrap: wrap; }
      .cl-wb-wide .cl-header { flex-wrap: wrap; }
      @media (max-width: 940px) { .cl-kanban { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      @media (max-width: 760px) { .cl-page-split { grid-template-columns: minmax(0, 1fr); } .cl-workspace-id { max-width: 150px; } }
      .cl-bars { display: flex; align-items: flex-end; gap: 10px; min-height: 108px; margin: 6px 0 2px; }
      .cl-bars > div { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; min-width: 0; }
      .cl-bars i {
        width: 100%; max-width: 26px; border-radius: 4px 4px 2px 2px;
        background: linear-gradient(180deg, var(--cl-accent), color-mix(in srgb, var(--cl-accent) 45%, transparent));
      }
      .cl-bars i.is-pending { background: linear-gradient(180deg, var(--cl-warm), color-mix(in srgb, var(--cl-warm) 45%, transparent)); }
      .cl-bars i.is-empty { background: color-mix(in srgb, var(--cl-fg) 22%, transparent); }
      .cl-bars.cl-bars-split > div { justify-content: flex-end; }
      .cl-bar-pair { display: flex; align-items: flex-end; justify-content: center; gap: 3px; height: 76px; width: 100%; }
      .cl-bars.cl-bars-split i { width: 10px; max-width: 12px; }
      .cl-bars i.is-learn { background: linear-gradient(180deg, var(--cl-accent), color-mix(in srgb, var(--cl-accent) 45%, transparent)); }
      .cl-bars i.is-review { background: linear-gradient(180deg, var(--cl-warm), color-mix(in srgb, var(--cl-warm) 45%, transparent)); }
      .cl-bars.cl-goal-week-bars { min-height: 68px; gap: 8px; margin-top: 6px; }
      .cl-bars.cl-goal-week-bars i { max-width: 22px; }
      .cl-bars i.is-due-split { display: flex; flex-direction: column; gap: 1px; overflow: hidden; background: transparent; }
      .cl-bars i.is-due-split > span { display: block; width: 100%; min-height: 3px; }
      .cl-bars i.is-due-split > span.is-due-now { background: var(--cl-warm); }
      .cl-bars i.is-due-split > span.is-due-later { background: repeating-linear-gradient(135deg, var(--cl-warm) 0 3px, color-mix(in srgb, var(--cl-warm) 38%, var(--cl-bg)) 3px 7px); }
      .cl-bar-dot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
      .cl-bar-dot.is-learn { background: var(--cl-accent); }
      .cl-bar-dot.is-review { background: var(--cl-warm); }
      .cl-bar-dot.is-due-now { background: var(--cl-warm); }
      .cl-bar-dot.is-due-later { background: repeating-linear-gradient(135deg, var(--cl-warm) 0 2px, color-mix(in srgb, var(--cl-warm) 38%, var(--cl-bg)) 2px 5px); }
      .cl-heat { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin: 10px auto 0; width: 100%; max-width: 336px; }
      .cl-heat i { display: block; aspect-ratio: 1 / 1; border-radius: 3px; background: color-mix(in srgb, var(--cl-accent) calc(var(--d, .1) * 100%), transparent); cursor: default; }
      .cl-heat i:hover, .cl-heat i:focus-visible { outline: 1px solid var(--cl-accent); outline-offset: 1px; }
      /* 会话视图侧栏可收起：收起后留一条窄条，点箭头展开。 */
      .cl-rail { position: relative; }
      .cl-rail-toggle {
        display: inline-flex; align-items: center; justify-content: center;
        border: 1px solid transparent; border-radius: 6px; background: transparent;
        color: var(--cl-faint); cursor: pointer; padding: 0;
      }
      .cl-rail-toggle:hover { background: var(--cl-surface2); color: var(--cl-muted); }
      .cl-rail > .cl-rail-toggle { position: absolute; top: 13px; right: 7px; width: 22px; height: 22px; }
      .cl-rail-mini { width: 38px; align-items: center; padding: 10px 0; flex: none; }
      /* 收起后的窄条要压过中/窄宽版的侧栏宽度：.cl-wb-mid .cl-rail 是 (0,2,0)，会盖住单类选择器。 */
      .cl-rail.cl-rail-mini { width: 38px; padding: 10px 0; box-sizing: border-box; }
      .cl-rail-mini .cl-rail-toggle { width: 26px; height: 26px; }
      /* 独立编辑窗口：覆盖整个面板的浮层，编辑区不被侧栏挤窄。 */
      /* 编辑页嵌在会话视图里：占满工作台宽度与高度，列表仍可返回。 */
      .cl-editor-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .cl-editor-title { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
      .cl-editor-name { font-size: 15px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cl-pane { padding: 12px 14px 14px; height: 100%; overflow-y: auto; background: transparent; }
      .cl-pane ::-webkit-scrollbar, .cl-main ::-webkit-scrollbar { width: 8px; }
      .cl-pane ::-webkit-scrollbar-thumb, .cl-main ::-webkit-scrollbar-thumb { background: var(--cl-surface2); border-radius: 4px; }
      .cl-empty { padding: 18px 4px; text-align: center; color: var(--cl-faint); font-size: 12px; }
      .cl-link {
        border: 0; background: transparent; color: var(--cl-accent);
        font: inherit; font-size: 12px; cursor: pointer; padding: 0;
        display: inline-flex; align-items: center; gap: 4px;
      }
      .cl-link:hover { text-decoration: underline; text-underline-offset: 3px; }
      .cl-tabpane-title { display: inline-flex; align-items: center; gap: 5px; }
      /* ===== v3 视觉：环形 / 指标块 / 堆叠条 / 健康横条 ===== */
      .cl-h1 { font-size: 26px; letter-spacing: -.02em; font-weight: 650; }
      .cl-sub { color: var(--cl-faint); font-size: 11.5px; }
      .cl-card { background: transparent; border: 1px solid color-mix(in srgb, var(--cl-border) 70%, transparent); border-radius: 12px; }
      .cl-btn.primary { background: var(--cl-accent); border-color: transparent; box-shadow: none; }
      .cl-btn:active { transform: scale(.97); }
      .cl-btn:focus-visible, .cl-nav button:focus-visible, .cl-seg button:focus-visible, .cl-switch:focus-visible, .cl-link:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 2px; }
      .cl-btn.ghost { border: 1px solid var(--cl-border); }
      .cl-nav button { border-radius: 0; padding: 9px 8px; }
      .cl-nav button[data-on="1"] { background: linear-gradient(to top, var(--cl-accent-dim), transparent 78%); box-shadow: inset 0 -2px 0 var(--cl-accent); }
      .cl-chip.good { background: color-mix(in srgb, var(--cl-accent) 12%, transparent); border-color: color-mix(in srgb, var(--cl-accent) 30%, transparent); color: var(--cl-accent); }
      .cl-chip.warm { background: color-mix(in srgb, var(--cl-warm) 12%, transparent); border-color: color-mix(in srgb, var(--cl-warm) 30%, transparent); color: var(--cl-warm); }
      .cl-dash { display: flex; gap: 14px; align-items: stretch; margin: 14px 0 4px; flex-wrap: wrap; }
      .cl-ring { --p: 0; width: 124px; height: 124px; border-radius: 50%; flex: 0 0 auto;
        background: conic-gradient(from -90deg, var(--cl-accent) calc(var(--p) * 1turn), color-mix(in srgb, var(--cl-fg) 8%, transparent) 0);
        display: grid; place-items: center; }
      .cl-ring.is-neutral { background: transparent; box-shadow: inset 0 0 0 1px var(--cl-border); }
      .cl-ring-in { width: 102px; height: 102px; }
      .cl-ring-in { width: 106px; height: 106px; border-radius: 50%; background: var(--cl-surface); display: grid; place-items: center; text-align: center; border: 1px solid var(--cl-border); }
      .cl-ring-in b { font-size: 26px; letter-spacing: -.03em; line-height: 1.1; font-variant-numeric: tabular-nums; }
      .cl-ring-in span { font-size: 10.5px; color: var(--cl-faint); margin-top: 2px; }
      .cl-tiles { flex: 1; min-width: 220px; display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: var(--cl-border); border: 1px solid var(--cl-border); border-radius: 12px; overflow: hidden; }
      .cl-tile { background: transparent; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
      .cl-tile b { font-size: 20px; letter-spacing: -.02em; line-height: 1.2; font-variant-numeric: tabular-nums; }
      .cl-tile span { font-size: 10.5px; color: var(--cl-muted); }
      .cl-tile em { font-style: normal; font-size: 10px; color: var(--cl-faint); }
      .cl-stack { margin-top: 8px; }
      .cl-stack-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--cl-fg) 8%, transparent); }
      .cl-stack-bar i { display: block; height: 100%; }
      .cl-stack-legend { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 8px; font-size: 11px; color: var(--cl-muted); }
      .cl-stack-legend i { display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 5px; }
      .cl-hbars { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
      .cl-hbar { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--cl-muted); }
      .cl-hbar span { width: 64px; flex: none; }
      .cl-hbar i { flex: 1; height: 3px; border-radius: 999px; background: color-mix(in srgb, var(--cl-fg) 8%, transparent); position: relative; overflow: hidden; }
      .cl-hbar i::after { content: ""; position: absolute; inset: 0 auto 0 0; width: var(--p); background: linear-gradient(90deg, color-mix(in srgb, var(--cl-accent) 70%, transparent), var(--cl-accent)); border-radius: 999px; }
      .cl-hbar b { width: 22px; text-align: right; font-weight: 600; color: var(--cl-fg); font-variant-numeric: tabular-nums; }

      /* ===== v4 克制层：苹果式「内容优先、UI 退场」 ===== */
      .cl-hero { padding: 20px 0 16px; }
      .cl-hero-top { display: flex; justify-content: space-between; gap: 14px; align-items: flex-start; flex-wrap: wrap; }
      .cl-spark { width: 100%; height: 34px; display: block; margin-top: 6px; }
      .cl-spark-line { stroke: var(--cl-accent); stroke-width: 1.4; }
      .cl-spark-area { fill: color-mix(in srgb, var(--cl-accent) 10%, transparent); }
      .cl-spark-dot { fill: var(--cl-accent); }
      .cl-main > div > .cl-card:first-child .cl-h2 { font-size: 23px; font-weight: 600; letter-spacing: -.025em; }
      .cl-hero .cl-h1 { font-size: 27px; font-weight: 600; letter-spacing: -.03em; line-height: 1.15; }
      .cl-hero .cl-sub { margin-top: 6px; font-size: 12px; line-height: 1.5; }
      .cl-sect { border-top: 1px solid var(--cl-border); padding: 14px 0 4px; }
      .cl-sect:first-of-type { border-top: 0; padding-top: 6px; }
      .cl-statflat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; border-top: 1px solid var(--cl-border); border-bottom: 1px solid var(--cl-border); }
      .cl-statflat > div { padding: 10px 10px 9px; border-left: 1px solid var(--cl-border); min-width: 0; }
      .cl-statflat > div:first-child { border-left: 0; padding-left: 0; }
      .cl-statflat b { display: block; font-size: 21px; font-weight: 600; letter-spacing: -.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }
      .cl-statflat span:not(.cl-help) { display: block; font-size: 10.5px; color: var(--cl-muted); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cl-statflat > div.cl-statwrap span:not(.cl-help) { white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; line-height: 1.35; }
      .cl-statflat .cl-help { display: inline-flex; vertical-align: middle; }
      .cl-newcard-ledger { margin-top: 8px; color: var(--cl-muted); font-size: 11.5px; line-height: 1.55; font-variant-numeric: tabular-nums; }
      .cl-progress { margin-top: 14px; padding: 12px 14px; border: 1px solid var(--cl-border); border-radius: 10px; background: color-mix(in srgb, var(--cl-accent) 5%, var(--cl-surface)); }
      .cl-progress .cl-kicker { margin-bottom: 8px; }
      .cl-progress-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .cl-progress-grid > div { min-width: 0; }
      .cl-progress-grid b { display: block; font-size: 23px; font-weight: 600; line-height: 1.1; letter-spacing: -.02em; font-variant-numeric: tabular-nums; color: var(--cl-muted); }
      .cl-progress-grid > div.is-on b { color: var(--cl-accent); }
      .cl-progress-grid > div > span:not(.cl-help) { display: block; margin-top: 3px; font-size: 11px; color: var(--cl-muted); }
      .cl-progress-grid .cl-help { display: inline-flex; vertical-align: middle; }
      .cl-flow { margin-top: 14px; padding: 12px 14px; border: 1px solid var(--cl-border); border-radius: 10px; background: color-mix(in srgb, var(--cl-accent) 5%, var(--cl-surface)); }
      .cl-flow .cl-kicker { margin-bottom: 8px; }
      .cl-flow-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
      .cl-flow-step { min-width: 0; padding: 8px 9px; border: 1px solid var(--cl-border); border-radius: 8px; background: var(--cl-surface); text-align: left; color: inherit; font: inherit; cursor: pointer; width: 100%; }
      .cl-flow-step:hover { border-color: color-mix(in srgb, var(--cl-accent) 55%, var(--cl-border)); }
      .cl-flow-step:focus-visible, .cl-flow-branch:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 2px; }
      .cl-flow-step.is-done { opacity: .72; }
      .cl-flow-step.is-now { border-color: var(--cl-accent); background: color-mix(in srgb, var(--cl-accent) 10%, var(--cl-surface)); }
      .cl-flow-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
      .cl-flow-num { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; flex: none; border-radius: 999px; border: 1px solid var(--cl-line); font-size: 10.5px; font-variant-numeric: tabular-nums; color: var(--cl-muted); }
      .cl-flow-step.is-done .cl-flow-num { color: var(--cl-good); border-color: var(--cl-good); }
      .cl-flow-step.is-now .cl-flow-num { color: var(--cl-accent); border-color: var(--cl-accent); }
      .cl-flow-name { font-size: 11.5px; font-weight: 600; color: var(--cl-ink); overflow-wrap: anywhere; }
      .cl-flow-hint { margin-top: 4px; font-size: 10.5px; line-height: 1.45; color: var(--cl-muted); overflow-wrap: anywhere; }
      .cl-flow-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; }
      .cl-flow-action { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .cl-today-flow .cl-kicker { margin-bottom: 8px; }
      .cl-flow-branches { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; }
      .cl-flow-branch { min-width: 0; padding: 10px 11px; border: 1px solid var(--cl-border); border-radius: 8px; background: var(--cl-surface); display: flex; flex-direction: column; gap: 6px; text-align: left; color: inherit; font: inherit; cursor: pointer; width: 100%; }
      .cl-flow-branch:hover { border-color: color-mix(in srgb, var(--cl-accent) 55%, var(--cl-border)); }
      .cl-flow-branch:disabled { cursor: default; }
      .cl-flow-branch-head { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 12px; }
      .cl-flow-branch .cl-flow-hint { margin-top: 0; }
      .cl-sub { margin-top: 6px; font-size: 12.5px; line-height: 1.55; color: var(--cl-muted); max-width: 42em; }
      .cl-rowflat { display: flex; align-items: baseline; gap: 10px; padding: 11px 0; border-top: 1px solid var(--cl-border); }
      .cl-rowflat:first-child { border-top: 0; }
      .cl-rowflat.is-pending { box-shadow: inset 2px 0 0 var(--cl-warm); padding-left: 8px; }
      .cl-rowflat.is-done { box-shadow: inset 2px 0 0 var(--cl-accent); padding-left: 8px; }
      .cl-rowflat.cl-expandable { display: block; padding-top: 0; padding-bottom: 0; }
      .cl-rowflat.cl-expandable.is-pending, .cl-rowflat.cl-expandable.is-done { padding-left: 8px; }
      .cl-rowflat-head { display: flex; align-items: baseline; gap: 10px; padding: 11px 0; cursor: pointer; }
      .cl-list > li.cl-expandable { padding-top: 0; padding-bottom: 0; }
      .cl-list > li.cl-expandable.is-pending, .cl-list > li.cl-expandable.is-reviewed { padding-left: 8px; }
      .cl-list-head { display: flex; gap: 8px; align-items: baseline; padding: 9px 0; cursor: pointer; }
      .cl-rowflat-head:focus-visible, .cl-list-head:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 2px; border-radius: 6px; }
      .cl-caret { flex: none; width: 12px; font-size: 10px; color: var(--cl-faint); line-height: 1.6; }
      .cl-detail { margin-top: 2px; padding: 10px 0 12px 18px; border-top: 1px dashed var(--cl-border); display: grid; gap: 7px; font-size: 12px; line-height: 1.55; }
      .cl-detail-k { font-size: 10.5px; color: var(--cl-faint); letter-spacing: .02em; }
      .cl-detail-v { color: var(--cl-fg); white-space: pre-wrap; overflow-wrap: anywhere; }
      .cl-detail-list { margin: 4px 0 0; padding-left: 18px; display: grid; gap: 3px; }
      .cl-detail-list li { padding: 0; border: 0; }
      .cl-detail-src { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--cl-muted); overflow-wrap: anywhere; }
      .cl-list > li.is-pending { box-shadow: inset 2px 0 0 var(--cl-warm); padding-left: 8px; }
      .cl-list > li.is-reviewed { box-shadow: inset 2px 0 0 var(--cl-accent); padding-left: 8px; }
      .cl-rowflat .cl-mono { width: 20px; flex: none; font-size: 10.5px; color: var(--cl-faint); }
      .cl-rowflat .cl-what { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.45; }
      .cl-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
      .cl-actions .cl-btn { padding: 7px 14px; }
      .cl-main > div > .cl-card:first-child { border: 0; border-bottom: 1px solid var(--cl-border); border-radius: 0; padding: 20px 0 16px; }
      .cl-main > div > .cl-card:first-child .cl-h1 { font-size: 26px; font-weight: 600; letter-spacing: -.028em; }
      @container (min-width: 620px) {
        .cl-hero .cl-h1 { font-size: 32px; }
        .cl-hero { padding: 26px 0 20px; }
        .cl-statflat b { font-size: 24px; }
      }
      @container (max-width: 380px) {
        .cl-statflat { grid-template-columns: repeat(2, 1fr); }
        .cl-statflat > div:nth-child(3) { border-left: 0; padding-left: 0; }
      }

      /* ---- P10 知识库：把理解留在这里（页面 / 关系 / 健康） ---- */
      .clp-root { --clp-line: color-mix(in srgb, var(--cl-border) 82%, var(--cl-accent) 18%); --clp-soft: color-mix(in srgb, var(--cl-surface2) 76%, transparent); --clp-blue: color-mix(in srgb, var(--cl-accent) 36%, var(--cl-muted)); width: 100%; max-width: 1180px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; color: var(--cl-fg); font-size: 13px; line-height: 1.6; }
      .clp-root * { box-sizing: border-box; }
      .clp-root button { font-family: inherit; }
      .clp-eyebrow { color: var(--cl-accent); font-size: 11.5px; font-weight: 680; letter-spacing: .16em; text-transform: uppercase; }
      .clp-hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 28px; padding-top: 8px; }
      .clp-hero-copy { min-width: 0; }
      .clp-hero h1 { margin: 8px 0 8px; color: var(--cl-fg); font-size: clamp(26px, 2.5vw, 32px); line-height: 1.22; font-weight: 650; letter-spacing: -.03em; }
      .clp-lead { margin: 0; max-width: 680px; color: var(--cl-muted); font-size: 12.5px; line-height: 1.8; }
      .clp-hero-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; padding-bottom: 2px; }
      .clp-btn { min-height: 38px; padding: 0 17px; border: 1px solid var(--cl-border); border-radius: 12px; background: color-mix(in srgb, var(--cl-surface) 72%, transparent); color: var(--cl-fg); display: inline-flex; align-items: center; justify-content: center; gap: 8px; font: inherit; font-size: 12.5px; font-weight: 650; line-height: 1.2; white-space: nowrap; cursor: pointer; transition: border-color .16s, background .16s, transform .16s; }
      .clp-btn:hover { border-color: color-mix(in srgb, var(--cl-accent) 56%, var(--cl-border)); background: color-mix(in srgb, var(--cl-accent) 7%, var(--cl-surface)); }
      .clp-btn:active { transform: translateY(1px); }
      .clp-btn:focus-visible, .clp-tabs button:focus-visible, .clp-draft-head:focus-visible, .clp-page-row:focus-visible, .clp-linkbtn:focus-visible, .clp-map-node:focus-visible, .clp-ctx-item:focus-visible, .clp-back:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 2px; }
      .clp-btn:disabled { opacity: .55; cursor: default; transform: none; }
      .clp-btn-primary { background: var(--cl-accent); border-color: transparent; color: var(--cl-accent-ink); box-shadow: 0 8px 24px color-mix(in srgb, var(--cl-accent) 18%, transparent); }
      .clp-btn-primary:hover { background: color-mix(in srgb, var(--cl-accent) 88%, white); border-color: transparent; }
      .clp-btn-sm { min-height: 32px; padding: 0 12px; border-radius: 9px; font-size: 11.5px; }
      .clp-btn-quiet { min-height: 26px; padding: 2px 0; border-color: transparent; background: none; color: var(--cl-accent); font-weight: 570; box-shadow: none; }
      .clp-btn-quiet:hover { background: none; border-color: transparent; color: var(--cl-fg); }
      .clp-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--cl-border); border-radius: 18px; background: linear-gradient(120deg, color-mix(in srgb, var(--cl-surface2) 65%, var(--cl-surface)), var(--cl-surface) 72%); overflow: hidden; }
      .clp-sum-item { min-width: 0; padding: 17px 24px 15px; display: flex; flex-direction: column; gap: 1px; }
      .clp-sum-item + .clp-sum-item { border-left: 1px solid var(--cl-border); }
      .clp-sum-label { display: flex; align-items: center; gap: 7px; color: var(--cl-muted); font-size: 11.5px; }
      .clp-sum-label::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--cl-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--cl-accent) 13%, transparent); flex: none; }
      .clp-sum-item:nth-child(2) .clp-sum-label::before { background: var(--cl-warm); box-shadow: 0 0 0 3px color-mix(in srgb, var(--cl-warm) 13%, transparent); }
      .clp-sum-value { display: flex; align-items: baseline; gap: 5px; color: var(--cl-fg); font-size: 22px; font-weight: 650; line-height: 1.35; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
      .clp-sum-value small { color: var(--cl-muted); font-size: 11.5px; font-weight: 450; letter-spacing: 0; }
      .clp-tabs { align-self: flex-start; display: inline-flex; align-items: center; gap: 3px; padding: 4px; border: 1px solid var(--cl-border); border-radius: 12px; background: var(--cl-surface2); }
      .clp-tabs button { min-height: 32px; padding: 0 15px; border: 0; border-radius: 8px; background: transparent; color: var(--cl-muted); display: inline-flex; align-items: center; gap: 7px; font: inherit; font-size: 12.5px; font-weight: 560; cursor: pointer; transition: background .15s, color .15s; }
      .clp-tabs button:hover { color: var(--cl-fg); }
      .clp-tabs button[data-on="1"] { background: color-mix(in srgb, var(--cl-accent) 14%, var(--cl-surface)); color: var(--cl-fg); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cl-accent) 24%, var(--cl-border)); }
      .clp-tab-count { min-width: 19px; height: 18px; padding: 0 5px; border-radius: 5px; background: color-mix(in srgb, var(--cl-accent) 17%, transparent); color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 680; line-height: 1; font-variant-numeric: tabular-nums; }
      .clp-section-head { display: flex; align-items: center; gap: 10px; margin: 4px 0 -4px; }
      .clp-section-head h2 { margin: 0; color: var(--cl-fg); font-size: 16px; font-weight: 650; letter-spacing: -.015em; }
      .clp-section-note { margin-left: auto; color: var(--cl-faint); font-size: 11.5px; }
      .clp-count-badge { padding: 2px 9px; border: 1px solid color-mix(in srgb, var(--cl-accent) 20%, var(--cl-border)); border-radius: 999px; background: color-mix(in srgb, var(--cl-accent) 9%, transparent); color: var(--cl-accent); font-size: 11px; font-weight: 620; white-space: nowrap; }
      .clp-count-badge.is-warm { border-color: color-mix(in srgb, var(--cl-warm) 25%, var(--cl-border)); background: color-mix(in srgb, var(--cl-warm) 9%, transparent); color: var(--cl-warm); }
      .clp-drafts { display: flex; flex-direction: column; gap: 12px; }
      .clp-draft { border: 1px solid color-mix(in srgb, var(--cl-warm) 22%, var(--cl-border)); border-radius: 17px; background: linear-gradient(135deg, color-mix(in srgb, var(--cl-warm) 6%, var(--cl-surface)), var(--cl-surface) 66%); overflow: hidden; transition: border-color .18s; }
      .clp-draft.is-open { border-color: color-mix(in srgb, var(--cl-warm) 34%, var(--cl-border)); }
      .clp-draft-head { width: 100%; display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 15px; padding: 17px 20px; border: 0; border-bottom: 1px solid transparent; background: transparent; color: inherit; text-align: left; cursor: pointer; transition: background .16s; }
      .clp-draft-head:hover { background: color-mix(in srgb, var(--cl-warm) 5%, transparent); }
      .clp-draft.is-open .clp-draft-head { border-bottom-color: color-mix(in srgb, var(--cl-warm) 14%, var(--cl-border)); }
      .clp-draft-glyph { width: 36px; height: 36px; border: 1px solid color-mix(in srgb, var(--cl-warm) 22%, var(--cl-border)); border-radius: 10px; background: color-mix(in srgb, var(--cl-warm) 8%, var(--cl-surface2)); color: var(--cl-warm); display: inline-flex; align-items: center; justify-content: center; }
      .clp-draft-copy { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .clp-draft-topline { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
      .clp-pill { display: inline-flex; align-items: center; min-height: 21px; padding: 1px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 620; line-height: 1.25; white-space: nowrap; }
      .clp-pill-warm { background: color-mix(in srgb, var(--cl-warm) 11%, transparent); color: var(--cl-warm); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cl-warm) 18%, transparent); }
      .clp-pill-neutral { background: color-mix(in srgb, var(--cl-surface2) 72%, transparent); color: var(--cl-muted); box-shadow: inset 0 0 0 1px var(--cl-border); }
      .clp-pill-mint { background: color-mix(in srgb, var(--cl-accent) 12%, transparent); color: var(--cl-accent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cl-accent) 16%, transparent); }
      .clp-draft-title { color: var(--cl-fg); font-size: 15px; font-weight: 650; line-height: 1.45; letter-spacing: -.01em; }
      .clp-draft-meta { color: var(--cl-faint); font-size: 11px; line-height: 1.5; }
      .clp-draft-side { display: inline-flex; align-items: center; gap: 12px; color: var(--cl-faint); }
      .clp-diff-badge { padding: 3px 9px; border: 1px solid var(--cl-border); border-radius: 7px; background: color-mix(in srgb, var(--cl-surface2) 55%, transparent); color: var(--cl-muted); font-size: 10.5px; white-space: nowrap; }
      .clp-chev { display: inline-flex; align-items: center; justify-content: center; color: var(--cl-faint); transition: transform .18s ease; }
      .clp-chev.is-open { transform: rotate(90deg); }
      .clp-draft-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .22s ease; }
      .clp-draft.is-open .clp-draft-body { grid-template-rows: 1fr; }
      .clp-draft-inner { min-height: 0; overflow: hidden; padding: 0 22px; }
      .clp-draft.is-open .clp-draft-inner { padding-bottom: 18px; }
      .clp-draft-excerpt { max-width: 880px; margin: 5px 0 0 55px; padding-left: 17px; border-left: 2px solid color-mix(in srgb, var(--cl-accent) 55%, var(--cl-border)); color: var(--cl-muted); font-size: 12.5px; line-height: 1.9; }
      .clp-draft-notice { max-width: max-content; margin: 13px 0 0 74px; padding: 8px 12px; border-radius: 9px; background: color-mix(in srgb, var(--cl-surface2) 56%, transparent); color: var(--cl-muted); display: flex; align-items: flex-start; gap: 8px; font-size: 11.5px; line-height: 1.65; }
      .clp-notice-mark { flex: none; width: 15px; height: 15px; margin-top: 1px; border: 1px solid color-mix(in srgb, var(--cl-accent) 55%, var(--cl-border)); border-radius: 50%; color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 700; line-height: 1; }
      .clp-draft-foot { margin: 15px 0 0 74px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
      .clp-source-tag { color: var(--cl-faint); display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; }
      .clp-pages-card { border: 1px solid var(--cl-border); border-radius: 18px; background: color-mix(in srgb, var(--cl-surface) 90%, transparent); overflow: hidden; }
      .clp-page-item + .clp-page-item { border-top: 1px solid color-mix(in srgb, var(--cl-border) 82%, transparent); }
      .clp-page-row { width: 100%; min-height: 88px; padding: 14px 21px; display: grid; grid-template-columns: 40px minmax(0, 1fr) auto 18px; align-items: center; gap: 15px; border: 0; border-radius: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; transition: background .16s; }
      .clp-page-row:hover { background: color-mix(in srgb, var(--cl-accent) 5%, transparent); }
      .clp-glyph { width: 40px; height: 40px; border: 1px solid color-mix(in srgb, var(--cl-accent) 18%, var(--cl-border)); border-radius: 12px; background: color-mix(in srgb, var(--cl-accent) 8%, var(--cl-surface2)); color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 650; flex: none; }
      .clp-page-main { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .clp-page-heading { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .clp-page-title { min-width: 0; color: var(--cl-fg); font-size: 14px; font-weight: 650; line-height: 1.45; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .clp-page-preview { margin: 0; color: var(--cl-muted); font-size: 12.5px; line-height: 1.55; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .clp-page-sub { display: flex; align-items: center; gap: 8px; color: var(--cl-faint); font-size: 10.5px; line-height: 1.4; white-space: nowrap; overflow: hidden; }
      .clp-slug { color: color-mix(in srgb, var(--cl-accent) 76%, var(--cl-faint)); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: -.02em; overflow: hidden; text-overflow: ellipsis; }
      .clp-meta-sep { width: 3px; height: 3px; border-radius: 50%; background: currentColor; flex: none; opacity: .7; }
      .clp-page-rel { display: flex; align-items: center; gap: 7px; }
      .clp-rel-chip { min-height: 25px; padding: 2px 8px; border: 1px solid var(--cl-border); border-radius: 7px; background: color-mix(in srgb, var(--cl-surface2) 42%, transparent); color: var(--cl-faint); display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; white-space: nowrap; }
      .clp-rel-chip strong { color: var(--cl-muted); font-weight: 620; font-variant-numeric: tabular-nums; }
      .clp-page-chev { color: var(--cl-faint); display: inline-flex; align-items: center; justify-content: center; }
      .clp-empty { padding: 38px 24px; color: var(--cl-muted); text-align: center; font-size: 13px; }
      .clp-empty strong { display: block; margin-bottom: 5px; color: var(--cl-fg); font-size: 14px; font-weight: 650; }
      .clp-pages-foot { margin: 0; padding: 15px 4px 0; color: var(--cl-faint); display: flex; align-items: flex-start; gap: 7px; font-size: 11px; line-height: 1.65; }
      .clp-foot-icon { flex: none; width: 14px; height: 14px; margin-top: 1px; border: 1px solid currentColor; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 680; line-height: 1; opacity: .85; }

      /* search：本地只读检索 */
      .clp-search { display: flex; align-items: center; gap: 9px; }
      .clp-search-field { flex: 1; min-width: 0; height: 42px; padding: 0 7px 0 13px; display: flex; align-items: center; gap: 8px; border: 1px solid var(--cl-border); border-radius: 12px; background: color-mix(in srgb, var(--cl-surface) 86%, transparent); transition: border-color .16s, box-shadow .16s; }
      .clp-search-field:focus-within { border-color: color-mix(in srgb, var(--cl-accent) 56%, var(--cl-border)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--cl-accent) 12%, transparent); }
      .clp-search-icon { color: var(--cl-muted); display: inline-flex; align-items: center; justify-content: center; flex: none; }
      .clp-search-input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: 0; background: transparent; color: var(--cl-fg); font: inherit; font-size: 13px; line-height: 1.5; }
      .clp-search-input::placeholder { color: var(--cl-faint); opacity: 1; }
      .clp-search-input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
      .clp-search-clear { width: 26px; height: 26px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--cl-faint); display: inline-flex; align-items: center; justify-content: center; font: inherit; font-size: 17px; line-height: 1; cursor: pointer; flex: none; }
      .clp-search-clear:hover { color: var(--cl-fg); background: var(--cl-surface2); }
      .clp-search-submit { min-height: 42px; padding: 0 18px; }
      .clp-search-clear:focus-visible, .clp-search-row:focus-visible { outline: 2px solid var(--cl-accent); outline-offset: 2px; }
      .clp-search-results { display: flex; flex-direction: column; gap: 11px; }
      .clp-search-results-head { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; min-height: 24px; }
      .clp-search-results-head strong { color: var(--cl-fg); font-size: 14px; font-weight: 650; line-height: 1.5; }
      .clp-search-scope { color: var(--cl-faint); font-size: 11.5px; line-height: 1.6; }
      .clp-search-card { border: 1px solid var(--cl-border); border-radius: 18px; background: color-mix(in srgb, var(--cl-surface) 90%, transparent); overflow: hidden; }
      .clp-search-item + .clp-search-item { border-top: 1px solid color-mix(in srgb, var(--cl-border) 82%, transparent); }
      .clp-search-row { width: 100%; padding: 14px 20px; border: 0; border-radius: 0; background: transparent; color: inherit; display: grid; grid-template-columns: 38px minmax(0, 1fr) 16px; align-items: start; gap: 14px; text-align: left; cursor: pointer; transition: background .16s; }
      .clp-search-row:hover { background: color-mix(in srgb, var(--cl-accent) 5%, transparent); }
      .clp-search-glyph { width: 38px; height: 38px; border-radius: 11px; }
      .clp-search-main { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
      .clp-search-titleline { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; }
      .clp-search-title { min-width: 0; color: var(--cl-fg); font-size: 15px; font-weight: 650; line-height: 1.45; letter-spacing: -.01em; overflow-wrap: anywhere; }
      .clp-search-snippet { color: var(--cl-muted); font-size: 12.5px; line-height: 1.75; overflow-wrap: anywhere; }
      .clp-search-tags { display: flex; flex-wrap: wrap; gap: 5px; }
      .clp-search-tag { padding: 1px 6px; border-radius: 6px; background: color-mix(in srgb, var(--cl-surface2) 74%, transparent); color: var(--cl-muted); font-size: 11px; line-height: 1.65; }
      .clp-search-sub { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; color: var(--cl-faint); font-size: 11px; line-height: 1.55; }
      .clp-search-fields { color: var(--cl-faint); }
      .clp-search-chev { color: var(--cl-faint); display: inline-flex; align-items: center; justify-content: center; align-self: center; }
      .clp-search-hit { padding: 0 1px; border-radius: 3px; background: color-mix(in srgb, var(--cl-warm) 24%, transparent); color: var(--cl-fg); font-weight: 650; box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--cl-warm) 52%, transparent); }
      .clp-search-empty, .clp-search-state { padding: 28px 24px; border: 1px dashed var(--cl-border); border-radius: 16px; background: color-mix(in srgb, var(--cl-surface) 68%, transparent); color: var(--cl-muted); text-align: center; font-size: 12.5px; line-height: 1.75; }
      .clp-search-empty strong, .clp-search-state strong { display: block; margin-bottom: 4px; color: var(--cl-fg); font-size: 14px; font-weight: 650; }
      .clp-search-empty p { max-width: 560px; margin: 0 auto; }
      .clp-search-state.is-error strong { color: var(--cl-warm); }
      .clp-search-state .clp-btn { margin-top: 11px; }
      .clp-search-more { margin: 0; padding: 0 4px; color: var(--cl-faint); font-size: 11.5px; line-height: 1.65; }

      /* detail */
      .clp-detail-head { display: flex; flex-direction: column; gap: 13px; padding-top: 8px; }
      .clp-back { align-self: flex-start; padding: 3px 0; border: 0; background: transparent; color: var(--cl-muted); display: inline-flex; align-items: center; gap: 5px; font: inherit; font-size: 12px; cursor: pointer; }
      .clp-back:hover { color: var(--cl-accent); }
      .clp-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; flex-wrap: wrap; }
      .clp-title-wrap { min-width: 0; flex: 1 1 420px; display: flex; align-items: flex-start; gap: 16px; }
      .clp-detail-glyph { width: 44px; height: 44px; margin-top: 3px; border-radius: 13px; font-size: 16px; }
      .clp-detail-titlebox { min-width: 0; }
      .clp-detail-titlebox h1 { margin: 0; color: var(--cl-fg); font-size: clamp(24px, 2.2vw, 28px); font-weight: 650; line-height: 1.32; letter-spacing: -.027em; overflow-wrap: anywhere; }
      .clp-detail-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 11px; margin-top: 9px; color: var(--cl-faint); font-size: 11.5px; line-height: 1.55; }
      .clp-detail-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 9px; }
      .clp-article { border: 1px solid var(--cl-border); border-radius: 20px; background: linear-gradient(155deg, color-mix(in srgb, var(--cl-surface) 92%, var(--cl-accent) 8%), var(--cl-surface) 44%); box-shadow: 0 22px 54px color-mix(in srgb, var(--cl-accent) 11%, transparent); overflow: hidden; }
      .clp-article-inner { padding: 32px clamp(22px, 4vw, 46px) 24px; }
      .clp-reading { color: color-mix(in srgb, var(--cl-fg) 93%, var(--cl-muted)); font-size: 13.5px; line-height: 1.9; overflow-wrap: anywhere; }
      .clp-reading h1, .clp-reading h2, .clp-reading h3 { color: var(--cl-fg); font-weight: 650; letter-spacing: -.015em; line-height: 1.45; }
      .clp-reading h2, .clp-reading h3 { margin-top: 1.35em; }
      .clp-reading p { margin: .72em 0; }
      .clp-reading a { color: var(--cl-accent); text-underline-offset: 3px; }
      .clp-reading :not(pre) > code { border: 1px solid var(--cl-border); border-radius: 5px; background: var(--cl-surface2); padding: 1px 5px; color: var(--cl-fg); font-size: .9em; }
      .clp-reading pre { max-width: 100%; overflow-x: auto; border: 1px solid var(--cl-border); border-radius: 11px; background: color-mix(in srgb, var(--cl-surface2) 84%, var(--cl-bg)); padding: 14px 16px; color: var(--cl-fg); }
      .clp-reading blockquote { margin: 1em 0; padding: .1em 0 .1em 17px; border-left: 2px solid var(--cl-accent); color: var(--cl-muted); }
      .clp-reading img, .clp-reading svg { max-width: 100%; height: auto; border-radius: 10px; }
      .clp-reading table { border-collapse: collapse; max-width: 100%; }
      .clp-reading th, .clp-reading td { border: 1px solid var(--cl-border); padding: 7px 10px; }
      .clp-draft-banner { max-width: max-content; margin: 0 0 20px; padding: 7px 12px; border: 1px solid color-mix(in srgb, var(--cl-warm) 23%, var(--cl-border)); border-radius: 9px; background: color-mix(in srgb, var(--cl-warm) 7%, transparent); color: var(--cl-warm); display: flex; align-items: center; gap: 8px; font-size: 11.5px; line-height: 1.6; }
      .clp-reading-loading { padding: 48px 5px; color: var(--cl-muted); text-align: center; font-size: 13px; }
      .clp-article-segment { margin-top: 26px; padding-top: 22px; border-top: 1px solid color-mix(in srgb, var(--cl-border) 84%, transparent); }
      .clp-seg-kicker { color: var(--cl-accent); font-size: 10.5px; font-weight: 620; letter-spacing: .1em; }
      .clp-seg-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin: 4px 0 12px; }
      .clp-seg-head h2 { margin: 0; color: var(--cl-fg); font-size: 16px; font-weight: 650; line-height: 1.4; letter-spacing: -.015em; }
      .clp-scope-note { color: var(--cl-faint); display: inline-flex; align-items: center; gap: 6px; font-size: 11px; white-space: nowrap; }
      .clp-sourcechips { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .clp-sourcechip { min-height: 29px; padding: 3px 10px; border: 1px solid color-mix(in srgb, var(--cl-accent) 14%, var(--cl-border)); border-radius: 8px; background: color-mix(in srgb, var(--cl-surface2) 42%, transparent); color: var(--cl-muted); display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 11.5px; cursor: pointer; }
      .clp-sourcechip:hover { color: var(--cl-fg); border-color: color-mix(in srgb, var(--cl-accent) 42%, var(--cl-border)); }
      .clp-source-count { margin-left: 2px; color: var(--cl-faint); font-size: 11px; }
      .clp-context-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 30px; align-items: start; }
      .clp-context-col { min-width: 0; }
      .clp-context-label { margin: 0 0 8px; display: flex; align-items: center; gap: 7px; color: var(--cl-muted); font-size: 12px; font-weight: 560; }
      .clp-dir-mark { flex: none; width: 18px; height: 18px; border-radius: 5px; background: color-mix(in srgb, var(--cl-accent) 10%, transparent); color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 650; line-height: 1; }
      .clp-dir-mark.is-blue { background: color-mix(in srgb, var(--clp-blue) 14%, transparent); color: var(--clp-blue); }
      .clp-ctx-list { display: flex; flex-direction: column; gap: 3px; }
      .clp-ctx-item { width: 100%; padding: 9px 10px 10px; border: 0; border-radius: 9px; background: transparent; color: inherit; display: flex; align-items: flex-start; gap: 9px; text-align: left; cursor: pointer; transition: background .15s; }
      .clp-ctx-item:hover { background: color-mix(in srgb, var(--cl-accent) 6%, transparent); }
      .clp-ctx-copy { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
      .clp-ctx-title { color: var(--cl-fg); font-size: 12.5px; font-weight: 620; line-height: 1.5; }
      .clp-ctx-snippet { margin: 0; color: var(--cl-muted); font-size: 12px; line-height: 1.75; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
      .clp-ctx-source { color: var(--cl-faint); display: flex; align-items: center; flex-wrap: wrap; gap: 3px; font-size: 10.5px; line-height: 1.55; }
      .clp-ctx-source .clp-chev { font-size: 8px; opacity: .8; }
      .clp-ctx-empty { margin: 0; padding: 9px 10px; color: var(--cl-faint); font-size: 11.5px; line-height: 1.7; }
      .clp-more-context { margin: 7px 0 0 19px; padding: 3px 0; border: 0; background: transparent; color: var(--cl-accent); display: inline-flex; align-items: center; gap: 4px; font: inherit; font-size: 11.5px; font-weight: 570; cursor: pointer; }
      .clp-more-context:hover { color: var(--cl-fg); }
      .clp-suggestions { margin-top: 25px; padding: 19px 21px 17px; border: 1px solid color-mix(in srgb, var(--cl-warm) 17%, var(--cl-border)); border-radius: 15px; background: color-mix(in srgb, var(--cl-surface2) 30%, transparent); }
      .clp-suggestion-lead { display: flex; align-items: flex-start; gap: 11px; margin-bottom: 13px; }
      .clp-suggestion-bulb { width: 25px; height: 25px; border: 1px solid color-mix(in srgb, var(--cl-warm) 25%, var(--cl-border)); border-radius: 7px; background: color-mix(in srgb, var(--cl-warm) 8%, transparent); color: var(--cl-warm); display: inline-flex; align-items: center; justify-content: center; flex: none; }
      .clp-suggestion-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: var(--cl-fg); font-size: 14px; font-weight: 650; line-height: 1.4; }
      .clp-suggestion-sub { margin: 2px 0 0; color: var(--cl-muted); font-size: 11px; line-height: 1.65; }
      .clp-suggestion-list { display: flex; flex-direction: column; gap: 9px; }
      .clp-suggestion-item { padding: 12px 14px 10px; border: 1px solid var(--cl-border); border-radius: 10px; background: color-mix(in srgb, var(--cl-surface) 42%, transparent); }
      .clp-suggestion-title { margin: 0; color: var(--cl-fg); font-size: 12px; line-height: 1.7; }
      .clp-suggestion-quote { margin: 3px 0 8px 10px; padding-left: 11px; border-left: 1px solid var(--cl-border); color: var(--cl-muted); font-size: 11.5px; line-height: 1.8; }
      .clp-suggestion-quote mark { padding: 1px 4px; border-radius: 4px; background: color-mix(in srgb, var(--cl-warm) 14%, transparent); color: color-mix(in srgb, var(--cl-warm) 82%, var(--cl-fg)); }
      .clp-suggestion-why { margin: 0 0 7px 10px; color: var(--cl-accent); font-size: 11px; line-height: 1.7; }
      .clp-suggestion-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 3px; }
      .clp-not-relation { color: var(--cl-faint); display: inline-flex; align-items: center; gap: 5px; font-size: 10px; line-height: 1.5; }
      .clp-suggestion-foot .clp-btn-quiet { font-size: 11px; }
      .clp-revisions { margin-top: 25px; border-top: 1px solid color-mix(in srgb, var(--cl-border) 84%, transparent); padding-top: 16px; }
      .clp-rev-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .clp-rev-mark { width: 28px; height: 28px; border: 1px solid var(--cl-border); border-radius: 8px; background: color-mix(in srgb, var(--cl-surface2) 42%, transparent); color: var(--cl-muted); display: inline-flex; align-items: center; justify-content: center; flex: none; font-size: 14px; }
      .clp-rev-copy { min-width: 0; flex: 1 1 220px; }
      .clp-rev-title { color: var(--cl-fg); font-size: 12.5px; font-weight: 650; line-height: 1.5; }
      .clp-rev-desc { margin-top: 1px; color: var(--cl-faint); font-size: 10.5px; line-height: 1.6; }
      .clp-rev-count { color: var(--cl-faint); font-size: 10.5px; white-space: nowrap; }
      .clp-rev-toggle { min-height: 31px; padding: 0 11px; }
      .clp-rev-toggle .clp-chev { color: currentColor; font-size: 10px; }
      .clp-rev-toggle .clp-chev.is-open { transform: rotate(90deg); }
      .clp-rev-history { margin-top: 12px; padding-top: 5px; border-top: 1px dashed var(--cl-border); }
      .clp-rev-entry + .clp-rev-entry { border-top: 1px solid color-mix(in srgb, var(--cl-border) 68%, transparent); }
      .clp-rev-item { width: 100%; display: grid; grid-template-columns: 128px minmax(0, 1fr) auto; gap: 12px; align-items: baseline; padding: 10px 3px; border: 0; border-radius: 0; background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer; }
      .clp-rev-item:disabled { cursor: default; opacity: 1; }
      .clp-rev-item:not(:disabled):hover { background: color-mix(in srgb, var(--cl-surface2) 70%, transparent); }
      .clp-rev-item.is-picked { background: color-mix(in srgb, var(--cl-accent) 7%, transparent); }
      .clp-rev-cmp-hint { color: var(--cl-muted); font-size: 10.5px; font-weight: 400; transition: color .15s ease; }
      .clp-rev-item:not(:disabled):hover .clp-rev-cmp-hint, .clp-rev-item.is-picked .clp-rev-cmp-hint { color: var(--cl-accent); }
      .clp-rev-detail { margin: 0 3px 13px; }
      .clp-rev-detail-label { margin: 4px 0 6px; color: var(--cl-faint); font-size: 10.5px; line-height: 1.6; }
      .clp-rev-oldbody { margin: 0 0 12px; padding: 11px 13px; max-height: 240px; overflow: auto; border: 1px solid var(--cl-border); border-radius: 9px; background: color-mix(in srgb, var(--cl-surface) 86%, transparent); color: var(--cl-fg); font-family: inherit; font-size: 11.5px; line-height: 1.85; white-space: pre-wrap; overflow-wrap: anywhere; }
      .clp-rev-diff { margin: 0; max-height: 290px; }
      .clp-diff-same { margin: 0 3px 12px; padding: 7px 11px; border: 1px dashed var(--cl-border); border-radius: 8px; color: var(--cl-muted); font-size: 11px; }
      .clp-rev-version { color: var(--cl-accent); font-size: 11px; font-weight: 610; white-space: nowrap; }
      .clp-rev-summary { min-width: 0; color: var(--cl-fg); font-size: 12px; line-height: 1.65; overflow-wrap: anywhere; }
      .clp-rev-summary small { display: block; color: var(--cl-faint); font-size: 10.5px; }
      .clp-rev-when { color: var(--cl-faint); font-size: 10.5px; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .clp-reading-note { padding: 13px 4px 0; color: var(--cl-faint); display: flex; align-items: flex-start; gap: 7px; font-size: 10.5px; line-height: 1.65; }

      /* relations */
      .clp-fact-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
      .clp-fact-pill { min-height: 26px; padding: 2px 10px; border: 1px solid var(--cl-border); border-radius: 8px; background: color-mix(in srgb, var(--cl-surface2) 34%, transparent); color: var(--cl-muted); display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; line-height: 1.4; white-space: nowrap; }
      .clp-fact-pill b { color: var(--cl-fg); font-weight: 650; font-variant-numeric: tabular-nums; }
      .clp-fact-pill.is-warm { border-style: dashed; color: var(--cl-warm); background: color-mix(in srgb, var(--cl-warm) 7%, transparent); }
      .clp-map-card { border: 1px solid var(--cl-border); border-radius: 18px; background: color-mix(in srgb, var(--cl-surface) 88%, transparent); overflow: hidden; }
      .clp-map-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 19px 22px 5px; }
      .clp-map-head h2 { margin: 0; color: var(--cl-fg); display: flex; align-items: center; gap: 7px; font-size: 15px; font-weight: 650; line-height: 1.45; }
      .clp-map-head h2 span { color: var(--cl-accent); display: inline-flex; }
      .clp-map-sub { margin: 3px 0 0; color: var(--cl-muted); font-size: 11.5px; line-height: 1.6; }
      .clp-map-focusline { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 9px; color: var(--cl-faint); font-size: 10.5px; line-height: 1.6; }
      .clp-map-focusline strong { color: var(--cl-fg); font-weight: 560; }
      .clp-map-reset { min-height: 26px; padding: 0 9px; border: 1px solid var(--cl-border); border-radius: 8px; background: color-mix(in srgb, var(--cl-surface2) 36%, transparent); color: var(--cl-muted); display: inline-flex; align-items: center; gap: 4px; font: inherit; font-size: 10.5px; cursor: pointer; }
      .clp-map-reset:hover { border-color: color-mix(in srgb, var(--cl-accent) 42%, var(--cl-border)); color: var(--cl-fg); }
      .clp-map-scroll { width: 100%; overflow-x: auto; padding: 0 10px; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--cl-accent) 25%, transparent) transparent; }
      .clp-map-stage { position: relative; width: 1040px; height: 416px; margin: 0 auto; }
      .clp-map-stage::before { content: ""; position: absolute; inset: 22px 32px 32px; border-radius: 42%; background: radial-gradient(ellipse at center, color-mix(in srgb, var(--cl-accent) 9%, transparent) 0%, transparent 64%); pointer-events: none; }
      .clp-map-aura { position: absolute; left: 360px; top: 162px; width: 320px; height: 96px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--cl-accent) 9%, transparent); background: radial-gradient(ellipse, color-mix(in srgb, var(--cl-accent) 9%, transparent), transparent 68%); pointer-events: none; }
      .clp-map-aura.is-outer { left: 317px; top: 138px; width: 406px; height: 144px; border-color: color-mix(in srgb, var(--cl-accent) 6%, transparent); background: transparent; }
      .clp-map-edges { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
      .clp-map-edges .is-mutual { stroke: color-mix(in srgb, var(--cl-accent) 86%, transparent); stroke-width: 1.35; fill: none; }
      .clp-map-edges .is-single { stroke: var(--clp-blue); stroke-width: 1.2; opacity: .7; fill: none; }
      .clp-map-node { position: absolute; padding: 0 13px; border: 1px solid color-mix(in srgb, var(--cl-border) 86%, var(--cl-accent) 14%); border-radius: 13px; background: color-mix(in srgb, var(--cl-surface) 88%, var(--cl-accent) 12%); color: inherit; display: flex; align-items: center; gap: 10px; text-align: left; cursor: pointer; font: inherit; z-index: 2; box-shadow: 0 8px 22px color-mix(in srgb, var(--cl-accent) 9%, transparent); transition: border-color .18s, background .18s, transform .18s; }
      .clp-map-node:hover { border-color: color-mix(in srgb, var(--cl-accent) 55%, var(--cl-border)); background: color-mix(in srgb, var(--cl-surface) 82%, var(--cl-accent) 18%); transform: translateY(-1px); }
      .clp-map-node .clp-node-glyph { width: 27px; height: 27px; border-radius: 7px; background: color-mix(in srgb, var(--cl-accent) 12%, transparent); color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 690; flex: none; }
      .clp-node-copy { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .clp-node-title { color: var(--cl-fg); font-size: 12px; font-weight: 610; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .clp-node-sub { color: var(--cl-faint); font-size: 10px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 214px; }
      .clp-map-center { position: absolute; left: 370px; top: 173px; width: 300px; height: 74px; border: 1px solid color-mix(in srgb, var(--cl-accent) 56%, var(--cl-border)); border-radius: 15px; background: linear-gradient(135deg, color-mix(in srgb, var(--cl-accent) 15%, var(--cl-surface)), color-mix(in srgb, var(--cl-accent) 7%, var(--cl-surface))); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; z-index: 3; box-shadow: 0 0 0 6px color-mix(in srgb, var(--cl-accent) 4%, transparent), 0 12px 30px color-mix(in srgb, var(--cl-accent) 13%, transparent); }
      .clp-map-center .clp-node-title { color: var(--cl-fg); font-size: 15px; font-weight: 650; letter-spacing: -.015em; max-width: 264px; }
      .clp-map-center .clp-node-sub { max-width: 260px; font-size: 10.5px; }
      .clp-map-legend { display: flex; align-items: center; flex-wrap: wrap; gap: 9px 22px; padding: 6px 22px 18px; color: var(--cl-faint); font-size: 10px; line-height: 1.6; }
      .clp-legend-item { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
      .clp-legend-line { width: 26px; height: 0; border-top: 1.5px solid var(--cl-accent); position: relative; display: inline-block; }
      .clp-legend-line.is-mutual::before, .clp-legend-line.is-mutual::after { content: ""; position: absolute; top: -4px; width: 5px; height: 5px; border-top: 1.3px solid var(--cl-accent); border-left: 1.3px solid var(--cl-accent); }
      .clp-legend-line.is-mutual::before { left: 0; transform: rotate(-45deg); }
      .clp-legend-line.is-mutual::after { right: 0; transform: rotate(135deg); }
      .clp-legend-line.is-single { border-color: var(--clp-blue); opacity: .9; }
      .clp-legend-line.is-single::after { content: ""; position: absolute; right: 0; top: -4px; width: 5px; height: 5px; border-top: 1.3px solid var(--clp-blue); border-left: 1.3px solid var(--clp-blue); transform: rotate(135deg); }
      .clp-legend-spacer { margin-left: auto; }
      .clp-related-title { margin: 3px 4px -3px; }
      .clp-related-title h2 { margin: 0; color: var(--cl-fg); font-size: 16px; font-weight: 650; letter-spacing: -.018em; line-height: 1.45; }
      .clp-related-title p { margin: 4px 0 0; color: var(--cl-muted); font-size: 11.5px; line-height: 1.65; }
      .clp-related-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
      .clp-related-stack { min-width: 0; display: flex; flex-direction: column; gap: 16px; }
      .clp-related-card { border: 1px solid var(--cl-border); border-radius: 16px; background: color-mix(in srgb, var(--cl-surface) 78%, transparent); padding: 17px 19px 16px; min-width: 0; }
      .clp-related-head { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; margin-bottom: 8px; }
      .clp-related-icon { width: 26px; height: 26px; border: 1px solid color-mix(in srgb, var(--cl-accent) 16%, var(--cl-border)); border-radius: 8px; background: color-mix(in srgb, var(--cl-accent) 7%, transparent); color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; flex: none; font-size: 13px; }
      .clp-related-card h3 { margin: 0; color: var(--cl-fg); font-size: 13px; font-weight: 650; line-height: 1.45; }
      .clp-related-count { margin-left: auto; color: var(--cl-faint); font-size: 10.5px; white-space: nowrap; }
      .clp-related-desc { margin: 0 0 10px; color: var(--cl-muted); font-size: 10.5px; line-height: 1.75; }
      .clp-pair-list, .clp-single-list { display: flex; flex-direction: column; }
      .clp-pair-row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; padding: 9px 0; border-top: 1px solid color-mix(in srgb, var(--cl-border) 70%, transparent); color: var(--cl-muted); font-size: 11px; line-height: 1.65; }
      .clp-pair-mark { color: var(--cl-accent); font-size: 12px; line-height: 1; }
      .clp-linkbtn { padding: 0; border: 0; background: transparent; color: var(--cl-fg); font: inherit; font-size: inherit; font-weight: 540; text-align: left; cursor: pointer; }
      .clp-linkbtn:hover { color: var(--cl-accent); text-decoration: underline; text-underline-offset: 3px; }
      .clp-linkbtn.is-accent { color: var(--cl-accent); }
      .clp-pair-dot { color: var(--cl-faint); }
      .clp-single-row { display: flex; align-items: flex-start; gap: 8px; padding: 8px 0; border-top: 1px solid color-mix(in srgb, var(--cl-border) 70%, transparent); color: var(--cl-faint); font-size: 11px; line-height: 1.65; }
      .clp-single-arrow { color: var(--clp-blue); flex: none; width: 13px; line-height: 1.65; }
      .clp-single-copy { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .clp-single-copy .clp-linkbtn.is-accent { font-weight: 450; }
      .clp-single-target { color: var(--cl-faint); font-size: 10.5px; }
      .clp-hub-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; align-items: center; padding: 8px 0 7px; }
      .clp-hub-row + .clp-hub-row { border-top: 1px solid color-mix(in srgb, var(--cl-border) 55%, transparent); }
      .clp-hub-row .clp-linkbtn { font-size: 11px; font-weight: 520; }
      .clp-hub-count { color: var(--cl-muted); font-size: 11px; font-weight: 650; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .clp-hub-bar { grid-column: 1 / -1; height: 3px; border-radius: 999px; background: color-mix(in srgb, var(--cl-surface2) 68%, var(--cl-border)); overflow: hidden; }
      .clp-hub-bar i { display: block; height: 100%; border-radius: inherit; background: var(--cl-accent); opacity: .85; }
      .clp-health-ok { display: flex; align-items: flex-start; gap: 10px; padding-top: 4px; color: var(--cl-muted); font-size: 11px; line-height: 1.8; }
      .clp-health-check { width: 25px; height: 25px; border: 1px solid color-mix(in srgb, var(--cl-accent) 28%, var(--cl-border)); border-radius: 50%; background: color-mix(in srgb, var(--cl-accent) 7%, transparent); color: var(--cl-accent); display: inline-flex; align-items: center; justify-content: center; flex: none; font-weight: 720; font-size: 12px; }
      .clp-health-issue-list { margin: 9px 0 0; padding-left: 17px; color: var(--cl-muted); font-size: 11px; line-height: 1.8; }
      .clp-related-foot { margin: 0; padding: 3px 4px 0; color: var(--cl-faint); display: flex; align-items: flex-start; gap: 7px; font-size: 10.5px; line-height: 1.65; }

      /* health */
      .clp-health-card { border: 1px solid var(--cl-border); border-radius: 18px; background: color-mix(in srgb, var(--cl-surface) 86%, transparent); padding: 22px 24px; }
      .clp-health-card h2 { margin: 0 0 4px; color: var(--cl-fg); font-size: 16px; font-weight: 650; letter-spacing: -.01em; }
      .clp-health-card p { margin: 0; color: var(--cl-muted); font-size: 12px; line-height: 1.8; }
      .clp-hbars { margin: 15px 0 4px; display: flex; flex-direction: column; gap: 7px; }
      .clp-hbar-row { display: grid; grid-template-columns: minmax(86px, 140px) minmax(0, 1fr) 30px; align-items: center; gap: 12px; color: var(--cl-muted); font-size: 11.5px; line-height: 1.75; }
      .clp-hbar-track { height: 3px; border-radius: 999px; background: color-mix(in srgb, var(--cl-surface2) 76%, var(--cl-border)); overflow: hidden; }
      .clp-hbar-track i { display: block; height: 100%; border-radius: inherit; background: var(--cl-accent); opacity: .82; }
      .clp-hbar-row b { color: var(--cl-fg); font-weight: 650; text-align: right; font-variant-numeric: tabular-nums; }
      .clp-hbar-row.is-warm .clp-hbar-track i { background: var(--cl-warm); }
      .clp-health-details { margin-top: 13px; display: flex; flex-direction: column; gap: 7px; }
      .clp-health-detail { color: var(--cl-muted); font-size: 11.5px; line-height: 1.75; overflow-wrap: anywhere; }
      .clp-health-detail b { color: var(--cl-fg); font-weight: 620; margin-right: 6px; }
      .clp-health-subset { margin-left: 8px; color: var(--cl-warm); font-variant-numeric: tabular-nums; }
      .clp-health-prompt { margin-top: 15px; }
      .clp-health-debug { margin-top: 16px; padding-top: 13px; border-top: 1px dashed var(--cl-border); color: var(--cl-faint); font-size: 10.5px; line-height: 1.8; overflow-wrap: anywhere; }
      .clp-context-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px 18px; padding: 11px 13px 11px 16px; border: 1px solid color-mix(in srgb, var(--cl-accent) 27%, var(--cl-border)); border-radius: 13px; background: linear-gradient(90deg, color-mix(in srgb, var(--cl-accent) 8%, transparent), color-mix(in srgb, var(--cl-surface) 72%, transparent) 68%); box-shadow: inset 3px 0 0 color-mix(in srgb, var(--cl-accent) 74%, transparent); }
      .clp-context-bar-copy { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; min-width: 0; }
      .clp-context-bar-kicker { display: inline-flex; align-items: center; gap: 7px; color: var(--cl-accent); font-size: 10.5px; font-weight: 680; letter-spacing: .025em; white-space: nowrap; }
      .clp-context-bar-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--cl-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--cl-accent) 14%, transparent); flex: none; }
      .clp-context-bar-copy strong { color: var(--cl-fg); font-size: 12px; font-weight: 650; }
      .clp-context-bar-note { color: var(--cl-muted); font-size: 10.5px; line-height: 1.65; }
      .clp-context-bar-actions { display: flex; align-items: center; gap: 6px; flex: none; flex-wrap: wrap; }
      .clp-context-btn { border: 1px solid var(--cl-border); border-radius: 8px; background: color-mix(in srgb, var(--cl-surface2) 52%, transparent); color: var(--cl-muted); padding: 6px 9px; font: inherit; font-size: 10.5px; line-height: 1.4; white-space: nowrap; cursor: pointer; transition: color .16s ease, border-color .16s ease, background .16s ease; }
      .clp-context-btn:hover { color: var(--cl-accent); border-color: color-mix(in srgb, var(--cl-accent) 35%, var(--cl-border)); background: color-mix(in srgb, var(--cl-accent) 7%, transparent); }
      .clp-page-health-card { border-color: color-mix(in srgb, var(--cl-accent) 24%, var(--cl-border)); background: linear-gradient(135deg, color-mix(in srgb, var(--cl-accent) 4%, var(--cl-surface)) 0%, color-mix(in srgb, var(--cl-surface) 90%, transparent) 56%); }
      .clp-page-health-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; }
      .clp-page-health-copy { min-width: 0; flex: 1 1 300px; }
      .clp-page-health-kicker { margin-bottom: 5px; color: var(--cl-accent); font-size: 10px; font-weight: 690; letter-spacing: .1em; }
      .clp-page-health-card h2 { font-size: 16px; line-height: 1.45; letter-spacing: -.015em; overflow-wrap: anywhere; }
      .clp-page-health-verdict { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--cl-border); border-radius: 999px; font-size: 10.5px; font-weight: 620; line-height: 1.45; white-space: nowrap; }
      .clp-page-health-verdict::before { content: ""; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
      .clp-page-health-verdict.is-ok { color: var(--cl-accent); border-color: color-mix(in srgb, var(--cl-accent) 25%, var(--cl-border)); background: color-mix(in srgb, var(--cl-accent) 7%, transparent); }
      .clp-page-health-verdict.is-warn { color: var(--cl-warm); border-color: color-mix(in srgb, var(--cl-warm) 26%, var(--cl-border)); background: color-mix(in srgb, var(--cl-warm) 7%, transparent); }
      .clp-page-health-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
      .clp-page-health-fact { display: flex; align-items: flex-start; gap: 9px; min-width: 0; padding: 11px 12px; border: 1px solid color-mix(in srgb, var(--cl-border) 78%, transparent); border-radius: 11px; background: color-mix(in srgb, var(--cl-bg) 34%, transparent); }
      .clp-page-health-mark { width: 20px; height: 20px; flex: none; display: inline-flex; align-items: center; justify-content: center; border: 1px solid currentColor; border-radius: 50%; font-size: 10px; font-weight: 740; line-height: 1; margin-top: 1px; }
      .clp-page-health-fact.is-ok .clp-page-health-mark { color: var(--cl-accent); background: color-mix(in srgb, var(--cl-accent) 7%, transparent); }
      .clp-page-health-fact.is-warn .clp-page-health-mark { color: var(--cl-warm); background: color-mix(in srgb, var(--cl-warm) 8%, transparent); }
      .clp-page-health-fact.is-neutral .clp-page-health-mark { color: var(--cl-faint); }
      .clp-page-health-fact > div { min-width: 0; }
      .clp-page-health-fact strong { display: block; color: var(--cl-fg); font-size: 11.5px; font-weight: 650; line-height: 1.55; }
      .clp-page-health-card .clp-page-health-fact p { margin-top: 2px; color: var(--cl-muted); font-size: 10.5px; line-height: 1.7; overflow-wrap: anywhere; }
      .clp-page-health-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; margin-top: 13px; padding-top: 12px; border-top: 1px solid color-mix(in srgb, var(--cl-border) 65%, transparent); color: var(--cl-faint); font-size: 10.5px; line-height: 1.65; }
      .clp-page-health-foot .clp-btn { margin-left: auto; }
      .clp-page-health-draft { color: var(--cl-warm); }
      .clp-page-health-loading { padding: 8px 0 3px; color: var(--cl-muted); font-size: 11.5px; }
      .clp-page-health-unpublished { display: flex; align-items: center; justify-content: space-between; gap: 12px 18px; flex-wrap: wrap; }
      .clp-page-health-unpublished p { flex: 1 1 320px; margin: 0; color: var(--cl-muted); font-size: 11.5px; line-height: 1.8; }

      @media (max-width: 860px) {
        .clp-hero { align-items: flex-start; flex-direction: column; gap: 15px; }
        .clp-hero-actions { flex-wrap: wrap; }
        .clp-sum-item { padding: 14px 17px 13px; }
        .clp-context-cols { gap: 16px; }
      }
      @media (max-width: 680px) {
        .clp-root { gap: 16px; }
        .clp-search { flex-wrap: wrap; }
        .clp-search-field { flex-basis: 220px; }
        .clp-search-submit { flex: none; }
        .clp-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .clp-sum-item:nth-child(3) { border-left: 0; border-top: 1px solid var(--cl-border); }
        .clp-sum-item:nth-child(4) { border-top: 1px solid var(--cl-border); }
        .clp-draft-head { grid-template-columns: 34px minmax(0, 1fr) auto; gap: 10px; padding: 14px 14px; }
        .clp-draft-glyph { width: 32px; height: 32px; }
        .clp-draft-side .clp-diff-badge { display: none; }
        .clp-draft-excerpt { margin-left: 4px; }
        .clp-draft-notice, .clp-draft-foot { margin-left: 4px; }
        .clp-draft-inner { padding: 0 15px; }
        .clp-page-row { grid-template-columns: 38px minmax(0, 1fr) 16px; gap: 10px 12px; padding: 14px 14px; }
        .clp-page-row .clp-glyph { width: 38px; height: 38px; border-radius: 11px; }
        .clp-page-rel { grid-column: 2 / 4; grid-row: 2; justify-content: flex-start; flex-wrap: wrap; }
        .clp-page-chev { grid-column: 3; grid-row: 1; }
        .clp-page-title { font-size: 14px; }
        .clp-section-note { display: none; }
        .clp-context-cols, .clp-related-cols { grid-template-columns: minmax(0, 1fr); }
        .clp-related-cols { gap: 14px; }
        .clp-title-row { gap: 6px; }
        .clp-detail-actions { padding-top: 0; }
        .clp-article-inner { padding: 23px 18px 19px; }
        .clp-seg-head { align-items: flex-start; flex-direction: column; gap: 5px; }
        .clp-rev-item { grid-template-columns: minmax(0, 1fr) auto; gap: 3px 10px; }
        .clp-rev-version { grid-column: 1; }
        .clp-rev-summary { grid-column: 1 / -1; }
        .clp-rev-when { grid-column: 2; grid-row: 1; }
        .clp-map-head { padding: 16px 16px 4px; }
        .clp-map-legend { padding: 5px 16px 15px; }
        .clp-legend-spacer { display: none; }
        .clp-health-card { padding: 18px 16px; }
        .clp-context-bar { align-items: flex-start; flex-direction: column; padding: 11px 12px 11px 14px; }
        .clp-context-bar-actions { width: 100%; }
        .clp-page-health-grid { grid-template-columns: minmax(0, 1fr); }
        .clp-page-health-verdict { white-space: normal; }
        .clp-page-health-foot .clp-btn { margin-left: 0; }
        .clp-hbar-row { grid-template-columns: 84px minmax(0, 1fr) 26px; gap: 8px; }
      }
      @media (prefers-reduced-motion: reduce) { .clp-root *, .clp-root *::before, .clp-root *::after { transition-duration: .001ms !important; animation-duration: .001ms !important; } }

    `;

    function Icon({ name, size = 14 }) {
      const paths = {
        sun: ["M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4", "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"],
        layers: ["M12 3 3 8l9 5 9-5-9-5z", "M3 12l9 5 9-5", "M3 16l9 5 9-5"],
        tree: ["M9 3h6v4H9z", "M3 17h6v4H3z", "M15 17h6v4h-6z", "M12 7v5", "M6 15v-2h12v2", "M12 12v3"],
        book: ["M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5z", "M4 20.5A2.5 2.5 0 0 1 6.5 18H20"],
        alert: ["M12 3 2 21h20L12 3z", "M12 10v5", "M12 17.6v.4"],
        chart: ["M4 19V5", "M4 19h16", "M8 15v-4M12 15V8M16 15v-6"],
        sliders: ["M4 7h9M17 7h3M4 17h3M11 17h9", "M15 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M9 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
        flag: ["M5 21V4", "M5 4h11l-2 4 2 4H5"],
        refresh: ["M20 11a8 8 0 1 0-2.3 6.3", "M20 5v6h-6"],
        arrow: ["M5 12h14", "M13 6l6 6-6 6"],
        spark: ["M12 3v4M12 17v4M3 12h4M17 12h4", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"],
        bulb: ["M9 18h6M10 21h4", "M12 3a6 6 0 0 0-4 10.5c.8.8 1.3 1.7 1.5 2.5h5c.2-.8.7-1.7 1.5-2.5A6 6 0 0 0 12 3z"],
        collapse: ["M15 6l-6 6 6 6"],
        expand: ["M9 6l6 6-6 6"],
        search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "m16.2 16.2 4.3 4.3"],
      };
      const list = paths[name] ?? paths.spark;
      return h(
        "svg",
        { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", style: { flex: "none" } },
        list.map((d, index) => h("path", { key: index, d })),
      );
    }

    function LangToggle() {
      const next = LANG === "zh" ? "en" : "zh";
      return h("button", {
        type: "button",
        className: "cl-btn ghost",
        title: LANG === "zh" ? "Switch to English" : "切换到中文",
        onClick: () => setLang(next),
      }, LANG === "zh" ? "EN" : "中");
    }

    // logo：一浪接一浪、整体向上——单笔连续，末端实心箭头朝右上。
    function Mark({ size = 28 }) {
      return h("svg", {
        width: size, height: size, viewBox: "0 0 32 32",
        className: "cl-mark", "aria-hidden": "true", focusable: "false",
      },
        h("path", {
          d: "M4.20 24.83 L4.29 24.85 L4.39 24.87 L4.48 24.88 L4.57 24.90 L4.67 24.91 L4.76 24.92 L4.85 24.92 L4.95 24.92 L5.04 24.92 L5.13 24.91 L5.23 24.90 L5.32 24.89 L5.41 24.87 L5.51 24.84 L5.60 24.82 L5.69 24.78 L5.79 24.74 L5.88 24.70 L5.97 24.65 L6.07 24.60 L6.16 24.54 L6.25 24.47 L6.35 24.40 L6.44 24.33 L6.53 24.25 L6.63 24.16 L6.72 24.07 L6.81 23.98 L6.91 23.88 L7.00 23.77 L7.09 23.66 L7.19 23.55 L7.28 23.43 L7.37 23.31 L7.47 23.18 L7.56 23.05 L7.65 22.92 L7.75 22.79 L7.84 22.65 L7.93 22.51 L8.03 22.37 L8.12 22.22 L8.21 22.07 L8.31 21.93 L8.40 21.78 L8.49 21.63 L8.59 21.48 L8.68 21.33 L8.77 21.18 L8.87 21.03 L8.96 20.88 L9.05 20.74 L9.15 20.59 L9.24 20.45 L9.33 20.31 L9.43 20.17 L9.52 20.03 L9.61 19.90 L9.71 19.77 L9.80 19.64 L9.89 19.52 L9.99 19.40 L10.08 19.28 L10.17 19.17 L10.27 19.06 L10.36 18.96 L10.45 18.86 L10.55 18.77 L10.64 18.69 L10.73 18.60 L10.83 18.53 L10.92 18.45 L11.01 18.39 L11.11 18.33 L11.20 18.27 L11.29 18.22 L11.39 18.17 L11.48 18.13 L11.57 18.10 L11.67 18.07 L11.76 18.04 L11.85 18.02 L11.95 18.00 L12.04 17.99 L12.13 17.98 L12.23 17.98 L12.32 17.98 L12.41 17.98 L12.51 17.99 L12.60 18.00 L12.69 18.01 L12.79 18.03 L12.88 18.05 L12.97 18.06 L13.07 18.09 L13.16 18.11 L13.25 18.13 L13.35 18.16 L13.44 18.18 L13.53 18.21 L13.63 18.23 L13.72 18.25 L13.81 18.28 L13.91 18.30 L14.00 18.32 L14.09 18.34 L14.19 18.36 L14.28 18.37 L14.37 18.38 L14.47 18.39 L14.56 18.40 L14.65 18.40 L14.75 18.40 L14.84 18.39 L14.93 18.38 L15.03 18.37 L15.12 18.35 L15.21 18.33 L15.31 18.30 L15.40 18.27 L15.49 18.24 L15.59 18.19 L15.68 18.15 L15.77 18.09 L15.87 18.04 L15.96 17.97 L16.05 17.91 L16.15 17.83 L16.24 17.75 L16.33 17.67 L16.43 17.58 L16.52 17.49 L16.61 17.39 L16.71 17.29 L16.80 17.18 L16.89 17.07 L16.99 16.95 L17.08 16.83 L17.17 16.71 L17.27 16.58 L17.36 16.45 L17.45 16.31 L17.55 16.18 L17.64 16.04 L17.73 15.89 L17.83 15.75 L17.92 15.60 L18.01 15.46 L18.11 15.31 L18.20 15.16 L18.29 15.01 L18.39 14.86 L18.48 14.71 L18.57 14.56 L18.67 14.41 L18.76 14.27 L18.85 14.12 L18.95 13.98 L19.04 13.83 L19.13 13.69 L19.23 13.56 L19.32 13.42 L19.41 13.29 L19.51 13.16 L19.60 13.04 L19.69 12.92 L19.79 12.80 L19.88 12.69 L19.97 12.58 L20.07 12.48 L20.16 12.38 L20.25 12.28 L20.35 12.19 L20.44 12.11 L20.53 12.03 L20.63 11.96 L20.72 11.89 L20.81 11.83 L20.91 11.77 L21.00 11.71 L21.09 11.67 L21.19 11.62 L21.28 11.59 L21.37 11.56 L21.47 11.53 L21.56 11.51 L21.65 11.49 L21.75 11.47 L21.84 11.46 L21.93 11.46 L22.03 11.46 L22.12 11.46 L22.21 11.47 L22.31 11.47 L22.40 11.49 L22.49 11.50 L22.59 11.52 L22.68 11.54 L22.77 11.56 L22.87 11.58 L22.96 11.60 L23.05 11.63 L23.15 11.65 L23.24 11.68 L23.33 11.70 L23.43 11.72 L23.52 11.75 L23.61 11.77 L23.71 11.79 L23.80 11.81 L23.89 11.83 L23.99 11.84 L24.08 11.86 L24.17 11.87 L24.27 11.87 L24.36 11.88 L24.45 11.88 L24.55 11.87 L24.64 11.87 L24.73 11.85 L24.83 11.84 L24.92 11.82 L25.01 11.79 L25.11 11.76 L25.20 11.73 L25.29 11.69 L25.39 11.64 L25.48 11.59 L25.57 11.54 L25.67 11.47 L25.76 11.41 L25.85 11.34 L25.95 11.26 L26.04 11.18 L26.13 11.09 L26.23 11.00 L26.32 10.90 L26.41 10.80 L26.51 10.70 L26.60 10.59",
          fill: "none", stroke: "currentColor",
          strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        h("path", {
          d: "M27.18 9.90 L26.35 13.91 L23.37 11.39 Z",
          fill: "currentColor", stroke: "none",
        }));
    }

    // cl-icon:begin —— 由 scripts/sync-icon.mjs 从 icon.svg 生成，请勿手改。
    let clIconSeq = 0;
    function Mark({ size = 28 }) {
      const gid = `clfg${(clIconSeq = (clIconSeq + 1) % 100000)}`;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 16 16",
        className: "cl-mark", "aria-hidden": "true", focusable: "false",
      },
        h("path", {
          d: "M8 8.7C7.3 8.2 6.3 7.9 5 7.9H2.4v5.9H5c1.3 0 2.3.3 3 .8", fill: "none", stroke: "currentColor", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        h("path", {
          d: "M8 8.7c.7-.5 1.7-.8 3-.8h2.6v5.9H11c-1.3 0-2.3.3-3 .8", fill: "none", stroke: "currentColor", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        h("path", {
          d: "M8 8.7v5.9", fill: "none", stroke: "currentColor", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        h("path", {
          d: "M10 7.4c-1-.8-1-1.8 0-2.6 1-.8 1-1.8 0-2.6", fill: "none", stroke: "currentColor", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        h("path", {
          d: "M8.5 4.4L10 2.9l1.5 1.5", fill: "none", stroke: "currentColor", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round",
        }),
      );
    }
    // cl-icon:end

    // 15px 座位里的简化书标：同一枚 mark 去掉波浪与细书脊，避免缩到 15px 糊成一团。
    function BookMark({ size = 15 }) {
      return h("svg", {
        width: size, height: size, viewBox: "0 0 16 16",
        className: "cl-mark", "aria-hidden": "true", focusable: "false",
      },
        h("path", { d: "M8 9C7.3 8.5 6.3 8.2 5 8.2H2.4v5.4H5c1.3 0 2.3.3 3 .8", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }),
        h("path", { d: "M8 9c.7-.5 1.7-.8 3-.8h2.6v5.4H11c-1.3 0-2.3.3-3 .8", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }),
        h("path", { d: "M8 9v5.4", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }),
        h("path", { d: "M8 7.4V3.2", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }),
        h("path", { d: "M6.6 4.6L8 3.2l1.4 1.4", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" }));
    }

    function Lockup({ big }) {
      return h(
        "div",
        { className: "cl-brand" },
        h("div", { className: "cl-logo" + (big ? " big" : "") }, h(Mark, { size: big ? 21 : 17 })),
        h(
          "div",
          { style: { minWidth: 0 } },
          h("div", { className: "cl-name" }, t("持续学习")),
          h("div", { className: "cl-caption" }, "continue-learning"),
        ),
      );
    }

    function Card({ children, quiet }) {
      return h("div", { className: "cl-card" + (quiet ? " quiet" : "") }, children);
    }

    function Btn({ children, onClick, variant, wide, icon, size, disabled, title }) {
      const className = "cl-btn" + (variant ? " " + variant : "") + (wide ? " wide" : "") + (size ? " " + size : "");
      return h(
        "button",
        { type: "button", className, onClick, disabled: disabled === true, title: title ?? undefined },
        icon ? h(Icon, { name: icon }) : null,
        children,
      );
    }

    function Chip({ children, tone, title }) {
      return h("span", { className: "cl-chip" + (tone ? " " + tone : ""), title: title ?? undefined }, children);
    }

    // 相对日期：今天 / 昨天 / N 天前 / 具体日期。排期、逾期、常回看都用它，避免满屏 ISO 时间。
    function relDay(iso) {
      if (!iso) return "—";
      const then = new Date(iso);
      if (Number.isNaN(then.getTime())) return String(iso).slice(0, 10);
      const days = Math.floor((Date.now() - then.getTime()) / 86400000);
      if (days <= 0) return t("今天");
      if (days === 1) return t("昨天");
      if (days < 7) return t("{0} 天前", [days]);
      return then.toLocaleDateString(loc(), { month: "numeric", day: "numeric" });
    }

    // 按 dayStartHour 的日历天分桶：避免把逾期与未来排期都显示成「今天」。
    function dayBucketIndex(ts, dayStartHour) {
      const rule = SETTING_NUMBER_RULES.dayStartHour;
      const hour = Number.isFinite(Number(dayStartHour)) ? Math.min(rule.max, Math.max(rule.min, Number(dayStartHour))) : rule.fallback;
      const d = new Date(ts);
      if (d.getHours() < hour) d.setDate(d.getDate() - 1);
      return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    }

    function dueDiffDays(iso, nowMs, dayStartHour) {
      const due = new Date(iso);
      if (Number.isNaN(due.getTime())) return null;
      return dayBucketIndex(due.getTime(), dayStartHour) - dayBucketIndex(nowMs, dayStartHour);
    }

    function relDueDay(iso, nowMs, dayStartHour) {
      if (!iso) return "—";
      const due = new Date(iso);
      if (Number.isNaN(due.getTime())) return String(iso).slice(0, 10);
      const diff = dueDiffDays(iso, nowMs, dayStartHour);
      if (diff < 0) return t("逾期 {0} 天", [-diff]);
      if (diff === 0) return t("今天");
      if (diff === 1) return t("明天");
      if (diff < 7) return t("{0} 天后", [diff]);
      return due.toLocaleDateString(loc(), { month: "numeric", day: "numeric" });
    }

    function formatDueTime(iso) {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? undefined : d.toLocaleString(loc());
    }

    function Kicker({ children }) {
      return h("div", { className: "cl-kicker" }, children);
    }

    function Stat({ label, value, hint }) {
      return h(
        "div",
        { className: "cl-stat" },
        h("b", { className: "cl-mono" }, String(value)),
        h("span", null, label + (hint ? " · " + hint : "")),
      );
    }

    const TYPE_LABEL = { concept: "概念", moc: "地图", index: "索引", project: "项目", problem: "题目", review: "复盘" };
const RATING_TEXT_4 = ["没想起来", "没想起来", "想起了一部分", "想起来了", "很顺畅", "很顺畅"];

const TIER_LABEL = { "external-verified": "已核验", "external-unverified": "未验证", local: "本地", self: "自评" };
const PHASE_LABEL = { beginner: t("从零开始"), some: t("有点基础"), solid: t("先验证") };

    // v3 组件：比例用环、构成用堆叠条、健康用横条。
    function Ring({ value = 0, big, small, neutral = false, help = "" }) {
      const pct = Math.max(0, Math.min(1, value || 0));
      return h("div", { className: "cl-ring" + (neutral ? " is-neutral" : ""), style: neutral ? undefined : { "--p": String(pct) } },
        h("div", { className: "cl-ring-in" }, h("b", null, big), h("span", null, small, help ? h("span", { className: "cl-help", title: help, "aria-label": help }, "?") : null)));
    }
    function Tiles({ items }) {
      return h("div", { className: "cl-tiles" },
        items.map(([label, value, hint], index) =>
          h("div", { key: index, className: "cl-tile" },
            h("b", null, String(value)), h("span", null, label), hint ? h("em", null, hint) : null)));
    }
    function Spark({ days }) {
      const list = Array.isArray(days) ? days.slice(-7) : [];
      const max = Math.max(1, ...list.map((day) => day.reviewed || 0));
      const width = 100;
      const height = 32;
      const step = list.length > 1 ? width / (list.length - 1) : width;
      const pointFor = (day, index) => `${(index * step).toFixed(2)},${(height - 2 - ((day.reviewed || 0) / max) * (height - 6)).toFixed(2)}`;
      const points = list.map(pointFor).join(" ");
      const area = list.length > 1 ? `0,${height} ${points} ${width},${height}` : null;
      return h("svg", { className: "cl-spark", viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", role: "img", "aria-label": t("近 7 天复习曲线") },
        area ? h("path", { className: "cl-spark-area", d: `M ${area.replace(/ /g, " L ")} Z` }) : null,
        list.length > 1 ? h("polyline", { className: "cl-spark-line", points, fill: "none" }) : null,
        list.map((day, index) => h("circle", { key: day.date ?? index, className: "cl-spark-dot", cx: (index * step).toFixed(2), cy: pointFor(day, index).split(",")[1], r: 1.4 })));
    }

    function StackBar({ items, title }) {
      const total = items.reduce((sum, [, value]) => sum + (value || 0), 0) || 1;
      const tones = ["var(--cl-accent)", "var(--cl-warm)", "color-mix(in srgb, var(--cl-accent) 45%, var(--cl-fg))", "color-mix(in srgb, var(--cl-fg) 22%, transparent)"];
      const toneOf = (item, index) => item[2] ?? tones[index % tones.length];
      return h("div", { className: "cl-stack" },
        h("div", { className: "cl-stack-bar" },
          items.map((item, index) => {
            const [label, value] = item;
            return value > 0 ? h("i", { key: label, title: `${label} ${value}`, style: { width: `${(value / total) * 100}%`, background: toneOf(item, index) } }) : null;
          })),
        h("div", { className: "cl-stack-legend" },
          title ? h("span", null, title) : null,
          items.map((item, index) => {
            const [label, value] = item;
            return h("span", { key: label }, h("i", { style: { background: toneOf(item, index) } }), `${label} ${value}`);
          })));
    }
    function newCardCounts(queue, fallbackLearnable) {
      const learnable = queue?.newLearnable ?? fallbackLearnable ?? 0;
      const available = queue?.newAvailable ?? 0;
      const base = { learnable, available, value: String(learnable) + " / " + String(available) };
      const quotaLeft = queue?.newQuotaLeft;
      const remainingCap = queue?.remainingCap;
      const newPerDay = queue?.newPerDay;
      if (![quotaLeft, remainingCap, newPerDay].every((value) => Number.isSafeInteger(value) && value >= 0)) return base;
      return { ...base, quotaLeft, remainingCap, newPerDay };
    }

    // 不只说“实际可学 0”：把剩余额度、每日总上限和库内库存并排写出来，用户一眼看出卡在哪一项。
    function newCardLedger(display) {
      if (!display || display.quotaLeft === undefined) return null;
      return h("div", { className: "cl-newcard-ledger" },
        t("新卡额度还剩 {0} 张 · 每日总上限还剩 {1} 次 · 库内待学 {2} 张 → 实际可学 {3} 张", [display.quotaLeft, display.remainingCap, display.available, display.learnable]));
    }

    // 面板行只保留宿主给的预览子集；总数和分布一律优先用宿主全量字段，旧宿主缺字段时回退到预览行。
    function countOr(value, fallback) {
      return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
    }

    function previewSubset(shown, total, unit) {
      if (!(Number.isSafeInteger(total) && total > shown)) return "";
      if (unit === "cards") return t("仅显示 {0} / 共 {1} 张", [shown, total]);
      if (unit === "ideas") return t("仅显示 {0} / 共 {1} 条", [shown, total]);
      if (unit === "issues") return t("仅显示 {0} / 共 {1} 项", [shown, total]);
      return t("仅显示 {0} / 共 {1} 页", [shown, total]);
    }

    // 只解释统计口径；两处展示共用同一句，避免启动屏与今天屏的含义漂移。
    function newCardHelp() {
      return t("今日可学：现在真正还能开始学的新卡数，取三项中最小的一个：① 新卡额度剩余（每天新卡上限减去今天已开始学的新卡）；② 待学总数（当前工作区里还没开始学的新卡，可学数不超过待学总数）；③ 每日总上限剩余（每日总上限减去今天已记录的回忆次数，包含新卡首学、旧卡回忆和想再确认后的再次回忆）。");
    }

    // D20：设置页的显示范围、默认值与悬停帮助共用这一份事实；帮助里的范围直接由同一对象填充。
    const SETTING_NUMBER_RULES = Object.freeze({
      dayStartHour: Object.freeze({ min: 0, max: 23, fallback: 4 }),
      dailyCap: Object.freeze({ min: 1, max: 500, fallback: 20 }),
      newPerDay: Object.freeze({ min: 0, max: 100, fallback: 5 }),
    });
    const settingRange = (key) => {
      const rule = SETTING_NUMBER_RULES[key];
      return [rule.min, rule.max];
    };
    function dayStartHourHelp() {
      return t("几点算「新的一天」：影响该复习的卡与今日额度的切分，{0}–{1} 点。", settingRange("dayStartHour"));
    }
    function dailyCapHelp() {
      return t("每天最多记录多少次回忆（含新卡首学、旧卡回忆、想再确认后的再次回忆）；每次记录都计入，不按卡片去重。总上限的剩余次数还会限制旧卡复习和今天可开始的新卡；{0}–{1}。", settingRange("dailyCap"));
    }
    function newPerDayHelp() {
      return t("每天最多开始学多少张新卡：按当天首次被回忆的去重卡片数计，不是新建卡数；额度当天有效，不结转到第二天。0 表示不开放新卡额度：标准、轻度、只出新卡时不会开始新卡。深聊在没有该复习的旧卡、每日总上限还有剩余时，仍可取 1 张新卡；{0}–{1}。", settingRange("newPerDay"));
    }

    function Hero({ kicker, title, sub, actions, stats, aside }) {
      return h("div", { className: "cl-hero" },
        h("div", { className: "cl-hero-top" },
          h("div", null,
            h("div", { className: "cl-kicker" }, kicker),
            h("div", { className: "cl-h1" }, title),
            sub ? h("div", { className: "cl-sub" }, sub) : null),
          aside ?? null),
        (actions ?? []).length > 0 ? h("div", { className: "cl-actions" }, actions) : null,
        (stats ?? []).length > 0
          ? h("div", { className: "cl-statflat" },
              stats.map(([label, value, wrap, help], index) => h("div", { key: index, className: wrap ? "cl-statwrap" : undefined }, h("b", null, String(value)), h("span", null, label, help ? h("span", { className: "cl-help", title: help, "aria-label": help }, "?") : null))))
          : null);
    }

    function TodayProgress({ plan }) {
      const newCards = plan?.createdToday ?? 0;
      const reviewed = plan?.reviewedToday ?? 0;
      const newPages = plan?.pagesCreatedToday ?? 0;
      if (newCards === 0 && reviewed === 0 && newPages === 0) return null;
      const cell = (value, label, helpText, unitKey) => h("div", { className: value > 0 ? "is-on" : "" },
        h("b", null, t(unitKey, [value])),
        h("span", null, label, h("span", { className: "cl-help", title: helpText, "aria-label": helpText }, "?")));
      return h("div", { className: "cl-progress" },
        h("div", { className: "cl-kicker" },
          h("span", null, t("今日进展")),
          h("span", null, t("新建 {0} 张卡 · 复习 {1} 次 · 新页 {2} 张", [newCards, reviewed, newPages]))),
        h("div", { className: "cl-progress-grid" },
          cell(newCards, t("新建卡"), t("编码固化 · 建卡：今天新收进卡库的卡片张数（含从复盘要点整理出的卡），还没学也算。"), "{0} 张"),
          cell(reviewed, t("今天已回忆"), t("间隔提取 · 回忆：今天在对话里记下的回忆次数（包括新卡首次回忆、旧卡回忆和想再确认后的再次回忆）；只看页面不记录的不计入。"), "{0} 次"),
          cell(newPages, t("新建知识页"), t("编码固化 · 沉淀：今天首次新建的知识页数（草稿和已发布都算；同一页继续修改、再次发布只算一次；只修订旧页不计；按学习的逻辑日统计）。"), "{0} 页")));
    }

    const FLOW_STEPS = [
      { id: "goal", label: "定目标", hint: "想学什么、学完能做什么、周期与学习时段" },
      { id: "diagnose", label: "聊聊起点", hint: "从零 / 有点基础 / 直接验证" },
      { id: "plan", label: "排路径", hint: "拆成一步一步的学习项和参考要点" },
      { id: "learn", label: "先学", hint: "导读：背景→是什么/为什么→核心概念→例子→常见误区→来源" },
      { id: "demo", label: "示范", hint: "用例子或新旧对照走一遍，展示思路与判据" },
      { id: "check", label: "理解确认", hint: "1–2 个轻问题或请用户复述；听到对方的理解后再继续，想再听一遍就先补讲" },
      { id: "quiz", label: "回忆对照", hint: "闭卷回忆 → 作答 → 试着复述 → 一起对照来源、判据与参考要点，看看哪些还可以补充" },
      { id: "review", label: "间隔复习", hint: "按 FSRS 该复习时回忆；没想起来或想再听一遍，就先补讲再继续" },
      { id: "reflect", label: "反思沉淀", hint: "收尾串讲 + seed、知识页、趋势下一步" },
    ];

    function LearningFlow({ data, onFill }) {
      const goal = data.goal;
      const plan = data.plan;
      const planNodes = plan?.nodes ?? [];
      const activeNode = plan?.activeNode ?? planNodes.find((node) => node.status !== "done") ?? null;
      const dueTotal = data.queue?.due?.total ?? 0;
      const newLearnable = data.queue?.newLearnable ?? 0;
      const reviews = data.today?.reviews ?? 0;
      const todayCards = data.today?.cards ?? [];
      const pagesCount = countOr(data.pagesTotal, data.graphStats?.pages ?? (data.pages ?? []).length);
      const learnedToday = todayCards.some((item) => item.reviewKind === "learn" || item.reviewKind === "relearn");
      const reviewedToday = todayCards.some((item) => item.reviewKind === "review" || item.reviewKind === "relearn");
      const reflectDone = pagesCount > 0;
      const done = {
        goal: Boolean(goal?.title),
        diagnose: Boolean(data.diagnosis?.phase),
        plan: planNodes.length > 0,
        learn: learnedToday,
        demo: learnedToday,
        check: learnedToday,
        quiz: reviews > 0,
        review: reviewedToday,
        reflect: reflectDone,
      };
      const promptFor = (id) => {
        if (id === "goal") return "帮我设定学习目标";
        if (id === "diagnose") return "帮我做一次起点诊断";
        if (id === "plan") return "帮我排一条学习路径";
        if (id === "learn") return activeNode ? "开始学习，先学「" + activeNode.title + "」这一章" : "先学一张新内容，讲清楚再一起回忆";
        if (id === "demo") return "先示范一遍：用例子或新旧对照走一遍，让我确认理解";
        if (id === "check") return "先问我 1–2 个理解问题，听听我的想法，再一起往下走";
        if (id === "quiz") return "陪我过一遍：我先闭卷回忆，再一起对照来源、判据与参考要点，看看哪些想到了、哪些还可以补充";
        if (id === "review") return dueTotal > 0 ? "开始学习，先复习 " + dueTotal + " 张" : "开始复习该复习的卡";
        return "今天先到这里，帮我收个尾";
      };
      let current = null;
      let action = null;
      if (!done.goal) {
        current = "goal";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("帮我设定学习目标")) }, t("设定目标"));
      } else if (!done.diagnose) {
        current = "diagnose";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("帮我做一次起点诊断")) }, t("开始诊断"));
      } else if (!done.plan) {
        current = "plan";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("帮我排一条学习路径")) }, t("排学习路径"));
      } else if (dueTotal > 0) {
        current = "review";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("开始学习，先复习 {0} 张", [dueTotal])) }, t("复习 {0} 张旧卡", [dueTotal]));
      } else if (activeNode) {
        current = "learn";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("开始学习，先学「{0}」这一章", [activeNode.title])) }, t("先学这一章"));
      } else if (newLearnable > 0) {
        current = "learn";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("先学一张新内容，讲清楚再一起回忆")) }, t("先学一张新内容"));
      } else if (!reflectDone) {
        current = "reflect";
        action = h(Btn, { size: "sm", variant: "primary", onClick: () => onFill(t("今天先到这里，帮我收个尾")) }, t("收尾沉淀"));
      }
      return h("div", { className: "cl-flow" },
        h("div", { className: "cl-kicker" },
          h("span", null, t("学习闭环")),
          h("span", null, t("先学再回忆，九步走完一整轮；新内容先一起弄明白，旧卡先自己回想。"))),
        h("div", { className: "cl-flow-grid" }, FLOW_STEPS.map((step, index) => {
          const isDone = Boolean(done[step.id]);
          const isNow = current === step.id;
          return h("button", {
            type: "button",
            key: step.id,
            className: "cl-flow-step" + (isDone ? " is-done" : "") + (isNow ? " is-now" : ""),
            onClick: () => onFill(promptFor(step.id)),
            title: t("点一下把这一步交给对话"),
          },
            h("div", { className: "cl-flow-head" },
              h("span", { className: "cl-flow-num", "aria-hidden": "true" }, isDone ? "✓" : String(index + 1)),
              h("span", { className: "cl-flow-name" }, t(step.label))),
            h("div", { className: "cl-flow-hint" }, t(step.hint)));
        })),
        h("div", { className: "cl-flow-foot" },
          h("span", { className: "cl-faint" }, t("新内容走 ④–⑦，旧卡复习走 ⑦–⑧；没想起来或想再听一遍，就先补讲再继续。")),
          current && action
            ? h("div", { className: "cl-flow-action" }, action)
            : h(Chip, { tone: "good" }, t("这一轮走完了"))));
    }

    function TodayFlowGuide({ data, onFill }) {
      const dueTotal = data.queue?.due?.total ?? 0;
      const newLearnable = data.queue?.newLearnable ?? 0;
      const newQuotaLeft = data.queue?.newQuotaLeft ?? 0;
      const newAvailable = data.queue?.newAvailable ?? 0;
      const newPerDay = data.queue?.newPerDay;
      const capped = data.queue?.capped === true;
      const oldPrompt = t("开始学习，先复习 {0} 张", [dueTotal]);
      const newPrompt = t("先学一张新内容，讲清楚再一起回忆");
      return h("div", { className: "cl-flow-branches" },
        h("button", {
          type: "button",
          className: "cl-flow-branch",
          disabled: dueTotal <= 0,
          onClick: dueTotal > 0 ? () => onFill(oldPrompt) : undefined,
          title: dueTotal > 0 ? t("点一下把这一步交给对话") : undefined,
        },
          h("div", { className: "cl-flow-branch-head" }, h(Chip, { tone: "warm" }, t("旧卡复习")), h("b", null, t("先回忆再看判据"))),
          h("div", { className: "cl-flow-hint" }, t("闭卷回想 → 作答 → 一起对照来源、判据与参考要点，看看哪些还可以补充；没想起来或想再听一遍，就先补讲再继续。")),
          dueTotal > 0
            ? h("span", { className: "cl-btn sm ghost" }, t("复习 {0} 张旧卡", [dueTotal]))
            : h("span", { className: "cl-faint" }, t("今天没有该复习的旧卡，先学新内容也行。"))),
        h("button", {
          type: "button",
          className: "cl-flow-branch",
          disabled: newLearnable <= 0,
          onClick: newLearnable > 0 ? () => onFill(newPrompt) : undefined,
          title: newLearnable > 0 ? t("点一下把这一步交给对话") : undefined,
        },
          h("div", { className: "cl-flow-branch-head" }, h(Chip, { tone: "good" }, t("新内容")), h("b", null, t("先学再回忆"))),
          h("div", { className: "cl-flow-hint" }, t("导读 → 示范 → 理解确认 → 再收成卡一起回忆；想再听一遍就先补讲，不急着收卡。")),
          newLearnable > 0
            ? h("span", { className: "cl-btn sm ghost" }, t("先学一张新内容（今日可学 {0} / 待学总数 {1}）", [newLearnable, newAvailable]))
            : h("span", { className: "cl-faint" },
                capped
                  ? t("今天的回忆次数已经达到每日总上限，暂时不能再开始新卡；明天回来就好。想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收卡。")
                  : newAvailable <= 0 && newQuotaLeft > 0
                  ? t("卡库里暂时没有可学的新卡；想学新内容可以直接说「先学一个新主题」，我会先讲解，确认懂了再按需收卡。")
                  : newPerDay === 0
                  ? t("每天的新卡额度设为 0，暂未开放新卡；想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收卡。")
                  : t("新卡额度用完了；想学新内容可以直接说「先学一个新主题」，我会先讲解，确认懂了再按需收卡。"))));
    }

    function CardDetail({ item }) {
      const criteria = Array.isArray(item.criteria) ? item.criteria : [];
      const hit = Array.isArray(item.criteriaHit) ? item.criteriaHit : null;
      const tags = Array.isArray(item.tags) ? item.tags : [];
      const source = item.source ?? null;
      const evidence = item.evidence ?? null;
      const answer = [item.back, item.answer].find((value) => typeof value === "string" && value.trim() !== "") ?? "";
      const sourceBits = source ? [source.kind, source.title, source.ref].filter((value) => value !== undefined && value !== null && value !== "").map(String) : [];
      if (!item.front && !answer && !criteria.length && !item.answerSummary && !sourceBits.length && !evidence?.quote && !evidence?.url && !tags.length) return null;
      return h("div", { className: "cl-detail" },
        item.front ? h("div", null, h("div", { className: "cl-detail-k" }, t("题面")), h("div", { className: "cl-detail-v" }, item.front)) : null,
        answer ? h("div", null, h("div", { className: "cl-detail-k" }, t("参考答案")), h("div", { className: "cl-detail-v" }, answer)) : null,
        criteria.length ? h("div", null,
          h("div", { className: "cl-detail-k" }, t("判据（{0} 条）", [criteria.length])),
          h("ol", { className: "cl-detail-list" }, criteria.map((criterion, i) => h("li", { key: i },
            h("span", { className: "cl-detail-v" }, criterion),
            hit && hit.includes(i) ? h(Chip, { tone: "good" }, t("已命中")) : null)))) : null,
        item.answerSummary ? h("div", null, h("div", { className: "cl-detail-k" }, t("对照说明")), h("div", { className: "cl-detail-v" }, item.answerSummary)) : null,
        sourceBits.length ? h("div", null, h("div", { className: "cl-detail-k" }, t("来源信息")), h("div", { className: "cl-detail-src" }, sourceBits.join(" · "))) : null,
        evidence?.quote ? h("div", null, h("div", { className: "cl-detail-k" }, t("引文")), h("div", { className: "cl-detail-v" }, evidence.quote)) : null,
        evidence?.url ? h("div", null, h("div", { className: "cl-detail-k" }, t("链接")), h("div", { className: "cl-detail-src" }, evidence.url)) : null,
        tags.length ? h("div", null, h("div", { className: "cl-detail-k" }, t("标签")), h("div", { className: "cl-detail-v" }, tags.map((tag) => "#" + tag).join(" "))) : null);
    }

    function ToggleHead({ open, onToggle, className, children }) {
      return h("div", {
        className,
        role: "button",
        tabIndex: 0,
        "aria-expanded": open,
        onClick: onToggle,
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onToggle(); }
        },
      }, children);
    }

    function ExpandableFlatRow({ item, index, extra, stateClass }) {
      const [open, setOpen] = useState(false);
      const toggle = () => setOpen((value) => !value);
      return h("div", { className: "cl-rowflat cl-expandable" + (stateClass ? " " + stateClass : "") },
        h(ToggleHead, { open, onToggle: toggle, className: "cl-rowflat-head" },
          h("span", { className: "cl-caret", "aria-hidden": "true" }, open ? "▾" : "▸"),
          h("span", { className: "cl-mono" }, String(index + 1).padStart(2, "0")),
          h("div", { className: "cl-what" }, item.front),
          h("div", { style: { display: "flex", gap: 6, alignItems: "center", flex: "none", flexWrap: "wrap", justifyContent: "flex-end" } }, extra)),
        open ? h(CardDetail, { item }) : null);
    }

    function ExpandableListRow({ item, className, children }) {
      const [open, setOpen] = useState(false);
      const toggle = () => setOpen((value) => !value);
      return h("li", { className: (className ? className + " " : "") + "cl-expandable" },
        h(ToggleHead, { open, onToggle: toggle, className: "cl-list-head" },
          children,
          h("span", { className: "cl-caret", "aria-hidden": "true" }, open ? "▾" : "▸")),
        open ? h(CardDetail, { item }) : null);
    }

        function ScreenToday({ data, onCopy, onFill, onChat, go }) {
      const due = data.queue?.due ?? { total: 0, overdue: 0 };
      const plan = data.todayPlan;
      const cards = data.queue?.cards ?? [];
      const dueCards = cards.filter((item) => item.state !== "new");
      const newCards = cards.filter((item) => item.state === "new");
      const done = data.today?.cards ?? [];
      const dueCardsTotal = Math.max(countOr(data.queue?.due?.total, dueCards.length), dueCards.length);
      const newCardsTotal = Math.max(countOr(data.queue?.newLearnable, newCards.length), newCards.length);
      const doneTotal = Math.max(countOr(data.today?.cardCount, done.length), done.length);
      const doneToday = data.today?.reviews ?? 0;
      const newCardDisplay = newCardCounts(data.queue, plan?.newLearnable);
      const newLearnable = newCardDisplay.learnable;
      const newAvailable = newCardDisplay.available;
      const newCardHelpText = newCardHelp();
      const dateText = new Date().toLocaleDateString(loc(), { year: "numeric", month: "long", day: "numeric", weekday: "short" });
      const headline = due.total > 0 && newLearnable > 0
        ? t("{0} 张旧卡待复习；今日可学 {1} 张新内容，待学总数 {2} 张", [due.total, newLearnable, newAvailable])
        : due.total > 0
          ? t("{0} 张旧卡在等你", [due.total])
          : newLearnable > 0
            ? t("今日可学 {0} 张新内容，待学总数 {1} 张", [newLearnable, newAvailable])
            : t("今天没有待办");
      const dueText = due.overdue > 0
        ? t("有 {0} 张旧卡逾期，不催，回来就好。旧卡先回忆，新内容先学再一起回忆。", [due.overdue])
        : due.total > 0
          ? t("旧卡先自己回忆，再一起看参考要点；新内容先弄明白再回想，按自己的节奏来。")
          : newLearnable > 0
            ? t("新内容先导读、再示范，等你觉得清楚再一起回忆；旧卡到时间会回到待复习。")
            : t("今天没有该复习的卡。可以回顾旧知识、整理一张知识页，或去路径看看下一章。");
      const ringHelp = t("圆环只作装饰，不表示完成比例；这里显示今天已记录的回忆次数（含新卡首学、想再确认与重学记录）。");
      return h("div", null,
        h("div", { className: "cl-hero" },
          h("div", { className: "cl-hero-top" },
            h("div", null,
              h("div", { className: "cl-kicker" }, h("span", null, t("today · {0}", [dateText]))),
              h("div", { className: "cl-h1" }, headline),
              h("div", { className: "cl-sub" }, dueText)),
            h(Ring, { neutral: true, big: t("{0} 次", [doneToday]), small: t("今天已回忆"), help: ringHelp })),
          h("div", { className: "cl-actions" },
            h("button", { className: "cl-btn primary", onClick: () => onFill(t("开始学习")) }, t("开始今天的学习")),
            h("button", { className: "cl-btn ghost", onClick: () => onFill(t("今天先不学")) }, t("今天先不学"))),
          h("div", { className: "cl-statflat" },
            h("div", null, h("b", null, t("{0} 张", [due.total])), h("span", null, t("旧卡待复习"))),
            h("div", { className: "cl-statwrap" }, h("b", null, newCardDisplay.value), h("span", null, t("今日可学 / 待学总数"), h("span", { className: "cl-help", title: newCardHelpText, "aria-label": newCardHelpText }, "?"))),
            h("div", null, h("b", null, plan?.planned > 0 ? t("{0} 张 · {1} 分钟", [plan.planned, plan.minutes]) : "—"), h("span", null, t("今日建议"))),
            h("div", null, h("b", null, t("{0} 天", [plan?.streak?.current ?? 0])), h("span", null, t("连续"))))),
        newCardLedger(newCardDisplay),
        h(TodayProgress, { plan }),
        h("div", { className: "cl-sect cl-today-flow" },
          h("div", { className: "cl-kicker" }, h("span", null, t("今天怎么学")), h("span", null, t("两条路：旧卡先回忆，新内容先学再一起回忆"))),
          h(TodayFlowGuide, { data, onFill })),
        (data.weekly?.days ?? []).length > 0
          ? h("div", { className: "cl-sect" },
              h("div", { className: "cl-kicker" },
                h("span", null, t("近 7 天")),
                h("span", null, t("学习 {0} 次 · 复习 {1} 次 · 新卡 {2} 张", [data.weekly?.totals?.learnedReviews ?? 0, data.weekly?.totals?.reviews ?? 0, data.weekly?.totals?.newCards ?? 0]))),
              h(Spark, { days: data.weekly?.days ?? [] }))
          : null,
        dueCards.length > 0
          ? h("div", { className: "cl-sect" },
              h("div", { className: "cl-kicker" }, h("span", null, t("旧卡复习 · {0}", [dueCardsTotal])), h("span", null, t("先自己答，再对照判据"), dueCardsTotal > dueCards.length ? " · " + previewSubset(dueCards.length, dueCardsTotal, "cards") : null)),
              h("div", null, dueCards.map((item, index) => h(ExpandableFlatRow, {
                key: item.cardId ?? index,
                item,
                index,
                extra: h(Chip, { tone: "warm" }, t("待复习")),
                stateClass: "is-pending",
              }))))
          : null,
        newCards.length > 0
          ? h("div", { className: "cl-sect" },
              h("div", { className: "cl-kicker" }, h("span", null, t("新内容 · {0}", [newCardsTotal])), h("span", null, t("先学再回忆：先一起弄明白，再自己回想"), newCardsTotal > newCards.length ? " · " + previewSubset(newCards.length, newCardsTotal, "cards") : null)),
              h("div", null, newCards.map((item, index) => h(ExpandableFlatRow, {
                key: item.cardId ?? index,
                item,
                index,
                extra: item.reviewedToday ? h(Chip, { tone: "good" }, t("已回忆")) : h(Chip, { tone: "warm" }, t("先学再回忆")),
                stateClass: item.reviewedToday ? "is-done" : "is-pending",
              }))))
          : null,
        done.length > 0
          ? h("div", { className: "cl-sect" },
              h("div", { className: "cl-kicker" }, h("span", null, t("今天已回忆 · {0} 张", [doneTotal])), h("span", null, t("点一行看完整内容"), doneTotal > done.length ? " · " + previewSubset(done.length, doneTotal, "cards") : null)),
              h("div", null, done.map((item, index) => h(ExpandableFlatRow, {
                key: item.cardId ?? index,
                item,
                index,
                extra: h("div", { style: { display: "flex", gap: 6, alignItems: "center" } },
                  item.criteriaTotal > 0 ? h("span", { className: "cl-faint", style: { fontSize: 10.5 } }, t("判据 {0}/{1}", [Array.isArray(item.criteriaHit) ? item.criteriaHit.length : 0, item.criteriaTotal])) : null,
                  h(Chip, { tone: (item.rating ?? 0) <= 2 ? "muted" : "good" }, t(RATING_TEXT_4[item.rating ?? 3] ?? "已回忆"))),
                stateClass: "is-done",
              }))))
          : null,
        (!dueCardsTotal && !newCardsTotal && !doneTotal)
          ? h(Card, { quiet: true },
              h("div", { className: "cl-h2", style: { marginTop: 0, fontSize: 15 } }, t("今天还没有学习内容")),
              h("div", { className: "cl-muted", style: { marginTop: 4, fontSize: 12.5 } }, t("去「路径」看看下一章，或直接在对话里说「开始学习」。")),
              h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 } },
                h(Btn, { variant: "primary", icon: "tree", onClick: () => go("path") }, t("查看学习路径"))))
          : null);
    }

    // 「能力」屏：分「你会用到 / 你可能会用到」两档，每项一句「什么时候用」。
    const CAP_ITEMS = [
      ["core", "今日安排", "每天开场先看该复习和额度", "看一下今天的安排"],
      ["core", "开一轮", "按模式出卡（轻 3 / 标准 8 / 深聊 1 / 新卡 1）", "开始学习，今天过 5 张"],
      ["core", "记回忆感受", "一起对照来源、判据与参考要点，看看哪些想到了、哪些还可以补充；回忆感受由你记下", "这次按「想起了一部分」记"],
      ["core", "收尾", "一天结束，留下次的第一件事", "今天先到这里，帮我收个尾"],
      ["core", "沉淀成页", "把一段理解变成知识页草稿", "把刚才这段沉淀成知识页"],
      ["core", "建卡", "把刚才想再看一遍的内容做成卡", "把刚才这段整理成 3 张卡"],
      ["core", "常回看", "回看最近常想起和想再确认的内容", "我想回看最近常想起来的内容"],
      ["core", "工作区设置", "每天新卡、提示模式、只读都在面板里改", "把每天新卡改成 8 张"],
      ["extra", "设目标 / 开课诊断 / 学习路径", "换主题、换节奏时用", "帮我重新排一下学习路径"],
      ["extra", "阶段回顾 / 周报 / 趋势", "每两周看一次节奏，别天天算", "这阵子学得怎么样"],
      ["extra", "串讲", "把 3–5 张卡串成一条线再复述", "帮我串讲 3 张关联的卡"],
      ["extra", "改期 / 跳过 / 重出", "今天学不动，把卡推后不惩罚", "把这 3 张卡推到明天"],
      ["extra", "知识页", "一页一个概念，发布前你确认", "列一下知识页"],
      ["extra", "页面合并 / 健康 / 图谱", "整理知识库时用", "检查一下知识库健康"],
      ["extra", "增量阅读", "边读边记，先落草稿", "记一段阅读摘录"],
      ["extra", "想法板", "先记下假设，后面标已证实/已证伪", "记一条想法"],
      ["extra", "导出 / 导入", "换机器或备份，状态可重放", "把学习数据导出"],
      ["extra", "来源检查 / 参数拟合", "维护用：来源失效、复习参数", "检查一下卡片来源还在不在"],
      ["extra", "代码地图 / Obsidian 导入", "学代码仓或把闪卡搬进来", "梳理一下这个代码仓的结构"],
    ];

    // 每屏底部的「还能做什么」：只说这里能立刻做的事，点一下放进输入框。
    const SCREEN_HINTS = {
      today: [["换模式", "今天轻一点，只出 3 张"], ["看目标", "看一下我的目标和进度"]],
      path: [["阶段回顾", "这阵子学得怎么样"]],
      review: [["跳过这张", "跳过这张，下一张"], ["重出一张", "这张重出一次"], ["改期", "把这 2 张卡推到明天"]],
      ideas: [["标已证实", "把这条想法标成已证实"], ["标已证伪", "把这条想法标成已证伪"]],
      finish: [["沉淀一句", "把今天最值得记住的一件事沉淀成页"]],
      settings: [["导出数据", "把学习数据导出"]],
    };

    function startDueDisplay(due, t) {
      const total = due?.total ?? 0;
      const overdue = due?.overdue ?? 0;
      return {
        total,
        wrap: overdue > 0,
        label: overdue > 0 ? t("该复习 · 其中 {0} 张逾期", [overdue]) : t("该复习"),
        help: overdue > 0 ? t("逾期：按你设置的一天开始时间算，复习排期早于今天、还没回忆的旧卡；只表示时间到了，不用赶。") : null,
      };
    }

    // 单工作区面板只展示真正的名称/说明；内部保留键或异常文本里的控制字符一律不直接上屏。
    function safeDisplayLabel(value, fallback = "") {
      if (typeof value !== "string") return fallback;
      const text = value.trim();
      return text && !/[\u0000-\u001f\u007f-\u009f]/.test(text) ? text : fallback;
    }

    // 顶栏的工作区是固定只读标识：不恢复项目下拉，也不提供切换或新建。
    function WorkspaceIdentity({ data }) {
      const label = t("当前工作区");
      const name = safeDisplayLabel(data?.project, "");
      const text = name ? `${label} · ${name}` : label;
      return h("span", { className: "cl-workspace-id", title: text }, text);
    }

    // D12：目标卡只展示真实近 7 天回忆活动（含今天 7 个逻辑日，与 weekly.days 同源）。
    function goalWeekOf(goal, todayPlan) {
      return goal?.week ?? todayPlan?.goal?.week ?? null;
    }

    function goalRecallSummary(goal, week) {
      const totals = week?.totals ?? {};
      const nonNegative = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);
      const learned = nonNegative(totals.learnedReviews);
      const reviews = nonNegative(totals.reviews);
      const split = learned !== null && reviews !== null;
      const events = split ? learned + reviews : (nonNegative(goal?.doneWeekReviews) ?? 0);
      const cards = nonNegative(totals.allCards) ?? nonNegative(goal?.doneThisWeek) ?? 0;
      return { cards, events, learned, reviews, split };
    }

    function GoalWeekActivity({ week, goal }) {
      const days = Array.isArray(week?.days) ? week.days.slice(-7) : [];
      const summary = goalRecallSummary(goal, week);
      const counts = days.map((day) => Math.max(0, Number.isFinite(day?.reviewed) ? day.reviewed : 0));
      const max = Math.max(1, ...counts);
      return h("div", { className: "cl-goal-activity", style: { marginTop: 10 } },
        h("div", { style: { fontSize: 13, fontWeight: 600 } },
          t("近 7 天已回忆 {0} 张（{1} 次）", [summary.cards, summary.events])),
        days.length
          ? h("div", { className: "cl-bars cl-goal-week-bars", role: "img", "aria-label": t("近 7 天每天已回忆的去重卡数（张）") },
              days.map((day, index) => {
                const count = counts[index];
                const dayLabel = index === days.length - 1 ? t("今天") : String(day.date ?? "").slice(5);
                return h("div", { key: day.date ?? index },
                  h("i", {
                    className: count > 0 ? undefined : "is-empty",
                    style: { height: Math.max(3, Math.round((count / max) * 38)) },
                    title: t("{0}：已回忆 {1} 张（去重）", [dayLabel, count]),
                  }),
                  h("span", { className: "cl-faint", style: { fontSize: 9.5 } }, dayLabel),
                  h("span", { className: "cl-faint cl-mono", style: { fontSize: 10 } }, String(count)));
              }))
          : null,
        h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 5, lineHeight: 1.6 } },
          t("柱高是每天已回忆的去重张数（张）；同一张卡跨天可再次计数，所以柱子不能相加当近 7 天总张数。")),
        summary.split
          ? h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 2, lineHeight: 1.6 } },
              t("回忆次数（次）：学习 {0} 次 · 复习 {1} 次，两类相加为 {2} 次。", [summary.learned, summary.reviews, summary.events]))
          : null);
    }

    function ScreenStart({ data, onCopy, onFill, onChat, go }) {
      const goal = data.goal;
      const plan = data.plan;
      const planNodes = plan?.nodes ?? [];
      const node = nextPlanNode(plan);
      const dueDisplay = startDueDisplay(data.queue?.due, t);
      const newCardDisplay = newCardCounts(data.queue);
      const goalWeek = goalWeekOf(goal, data.todayPlan);
      const goalOutcome = data.goalMeta?.outcome ?? data.diagnosis?.target ?? null;
      const cardCanAdjust = Boolean(goal && (data.diagnosis?.phase || goalOutcome));
      const sessionNow = (data.sessions ?? []).find((session) => session.sessionId === data.scope?.sessionId);
      const nextCard = node
        ? h("div", { style: { marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--cl-border)" } },
            h("div", { className: "cl-kicker" },
              h("span", null, t("下一步")),
              h("span", null, t("{0}/{1} 个学习项", [plan.progress.done, plan.progress.total]))),
            h("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginTop: 4, flexWrap: "wrap" } },
              h("div", { style: { flex: "1 1 160px", minWidth: 0, fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, node.title),
              h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                node.status !== "done" ? h(Btn, { size: "sm", onClick: () => onFill(t("开始学习，先学「{0}」这一章", [node.title])) }, t("先学")) : null,
                h(Btn, { size: "sm", variant: "ghost", icon: "tree", onClick: () => go?.("path") }, t("查看路径图")))))
        : null;
      const summary = goal
        ? h(Card, null,
            h("div", { style: { display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" } },
              h("div", { style: { minWidth: 0 } },
                h(Kicker, null, t("目标")),
                h("div", { className: "cl-h2", style: { fontSize: 15, marginTop: 3 } }, goal.title ?? t("学习目标"))),
              h(Chip, { tone: "warm" }, goal.daysLeft !== null && goal.daysLeft !== undefined ? t("还剩 {0} 天", [goal.daysLeft]) : t("未设截止时间"))),
            goalWeek ? h(GoalWeekActivity, { week: goalWeek, goal }) : null,
            (data.diagnosis?.phase || goalOutcome)
              ? h("div", { style: { marginTop: 8, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" } },
                  h("div", { style: { minWidth: 0 } },
                    h("div", { className: "cl-faint", style: { fontSize: 11.5 } },
                      h("span", null, t("学习主旨")), "：",
                      h("span", { style: { color: "var(--cl-fg)" } }, goalOutcome ?? t("还没写想达到什么"))),
                    h("div", { className: "cl-faint", style: { marginTop: 6, fontSize: 11.5, display: "flex", gap: 6, flexWrap: "wrap" } },
                      data.diagnosis?.phase ? h(Chip, { tone: "muted" }, t("起点：{0}", [PHASE_LABEL[data.diagnosis.phase] ?? data.diagnosis.phase])) : null,
                      data.diagnosis?.focus ? h(Chip, { tone: "muted" }, t("关注：{0}", [data.diagnosis.focus])) : null,
                      data.goalMeta?.weeklyMinutes ? h(Chip, { tone: "muted" }, t("每周 {0} 分钟", [data.goalMeta.weeklyMinutes])) : null)),
                  h(Btn, {
                    size: "sm", variant: "ghost",
                    onClick: () => onFill?.(t("帮我调整学习主旨：现在目标「{0}」，起点「{1}」，想达到「{2}」。我想改成：", [data.goal?.title ?? "", PHASE_LABEL[data.diagnosis?.phase ?? ""] ?? data.diagnosis?.phase ?? "", goalOutcome ?? ""])),
                  }, t("调整")))
              : null,
            nextCard)
        : nextCard
          ? h(Card, null, nextCard)
          : null;
      return h("div", null,
        h(Hero, {
          kicker: h("span", null,
            t("启动 · {0}", [new Date().toLocaleDateString(loc(), { month: "numeric", day: "numeric" })]),
            sessionNow ? h("span", null, t("本会话进行中 · 已回忆 {0} 张（含再次回忆）", [sessionNow.reviewed ?? 0])) : null),
          title: t("今天，先学再回忆"),
          sub: t("先学 → 示范 → 试着复述 → 一起回忆；没想起来或想再听一遍，就先补讲再继续。"),
          actions: [
            h(Btn, { key: "go", variant: "primary", onClick: onChat ?? (() => onCopy(t("开始学习"), "chat")) }, t("开始学习")),
            cardCanAdjust ? null : h(Btn, { key: "goal", variant: "ghost", onClick: () => onFill(t("帮我调整学习目标")) }, t("调整目标")),
          ],
          stats: [
            [dueDisplay.label, t("{0} 张", [dueDisplay.total]), dueDisplay.wrap, dueDisplay.help],
            [t("今日可学 / 待学总数"), newCardDisplay.value, true, newCardHelp()],
            [t("连续"), t("{0} 天", [data.todayPlan?.streak?.current ?? 0])],
            [t("近 7 天复习（次）"), t("{0} 次", [data.weekly?.totals?.reviews ?? 0])],
          ],
        }),
        newCardLedger(newCardDisplay),
        h(TodayProgress, { plan: data.todayPlan }),
        summary,
        !goal && !planNodes.length && data.diagnosis?.phase
          ? h(
              Card,
              null,
              Kicker({ children: t("开课向导") }),
              h("div", { className: "cl-h2", style: { fontSize: 14, marginTop: 3 } },
                t("你在哪个阶段？起点不同，路径不同")),
              h("div", { style: { display: "grid", gap: 8, marginTop: 10 } },
                [
                  ["从零开始", "beginner", "先帮我诊断一下：我想从零开始学"],
                  ["有点基础", "some", "先帮我诊断一下：我有点基础，跳过入门"],
                  ["直接验证", "solid", "先帮我诊断一下：我已经会一些，想直接测"],
                ].map(([label, phase, text]) =>
                  h(Btn, { key: phase, size: "sm", variant: "ghost", onClick: () => onFill(t("{0}。我想学：", [text])) }, t(label)))),
              h("div", { className: "cl-faint", style: { marginTop: 8, fontSize: 11.5 } },
                t("选完把指令粘贴给 agent，它会用 cl_diagnose 给出一条路径。")))
          : null,
        h("details", { className: "cl-start-details" },
          h("summary", null, t("学习闭环")),
          h(LearningFlow, { data, onFill })),
        h("details", { className: "cl-start-details" },
          h("summary", null, t("能力一览")),
          h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 8 } },
            t("{0} 个工具、十屏都走对话；点一项会把对应说法放进输入框，回车就行。没在列表里的，多半是我临时讲的，不算功能。", [TOOL_COUNT])),
          h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 4 } },
            t("这里是固定能力说明，不是学习进度，也不是使用次数。")),
          [["core", "你会用到", "每天都会碰到的几件事"], ["extra", "你可能会用到", "换主题、整理知识、维护数据时用"]].map(([tier, title, desc]) => h(
            "details",
            { key: tier, style: { marginTop: 6 } },
            h("summary", { style: { cursor: "pointer", fontSize: 12.5, color: "var(--cl-fg)" } },
              t(title), h("span", { className: "cl-faint" }, t(" · {0} 项", [CAP_ITEMS.filter((item) => item[0] === tier).length]))),
            h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } }, t(desc)),
            h("div", { style: { display: "flex", flexDirection: "column", gap: 5, marginTop: 6 } },
              CAP_ITEMS.filter((item) => item[0] === tier).map((item) => h("div", { key: item[1], style: { display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" } },
                h("span", { style: { fontSize: 12, fontWeight: 600, minWidth: 110 } }, t(item[1])),
                h("span", { className: "cl-faint", style: { fontSize: 11, flex: 1, minWidth: 140 } }, t(item[2])),
                item[3] ? h("button", { className: "cl-link", onClick: () => onCopy(item[3], "cap") }, t("放进输入框")) : null))),
          ))),
        h("div", { className: "cl-start-foot" },
          h("div", { className: "cl-faint", style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11.5 } },
            h("span", null, t("每天新卡 {0} 张", [data.config?.newPerDay ?? SETTING_NUMBER_RULES.newPerDay.fallback])),
            "·",
            h("span", null, t("每日总上限 {0} 次", [data.config?.dailyCap ?? SETTING_NUMBER_RULES.dailyCap.fallback])),
            "·",
            h("span", null, t("提示模式：{0}", [data.config?.guidance === "quiet" ? t("安静") : data.config?.guidance === "proactive" ? t("主动") : t("标准")])),
            h("button", { className: "cl-link", onClick: () => go?.("settings") }, t("去设置"))),
          h("div", { className: "cl-faint", style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", fontSize: 11.5 } },
            h("button", { className: "cl-link", onClick: () => onCopy(t("开始学习，今天过 5 张就好"), "quick") }, t("复制一句起步话")),
            (data.graphStats?.pages ?? 0) > 0
              ? h("button", { className: "cl-link", onClick: () => go?.("pages") }, t("看知识页"))
              : null,
            h("button", { className: "cl-link", onClick: () => onFill(t("今天先不学，帮我推到明天")) }, t("今天先不学")))),
      );
    }

    function planTreeOf(nodes) {
      const list = Array.isArray(nodes) ? nodes : [];
      const byId = new Map(list.map((node) => [node.id, node]));
      const childrenOf = new Map(list.map((node) => [node.id, []]));
      const parentOf = new Map();
      const roots = [];
      for (const node of list) {
        const id = String(node.id ?? "");
        let parent = null;
        // 只有最长合法 id 前缀决定父子：n1 -> n1.1 -> n1.1a -> n1.1a1；
        // 同级无中间节点时挂到最近祖先（n2.1a1 -> n2.1）。dependsOn 只是学习前置条件，不是父节点。
        for (const candidate of byId.keys()) {
          const pid = String(candidate ?? "");
          if (!pid || pid === id || !id.startsWith(pid)) continue;
          const rest = id.slice(pid.length);
          const valid =
            /^\.[A-Za-z0-9_-]+$/.test(rest)
            || /^[A-Za-z]\d*$/.test(rest)
            || (/^\d+$/.test(rest) && /[A-Za-z]$/.test(pid));
          if (valid && (!parent || pid.length > parent.length)) parent = pid;
        }
        if (parent) {
          parentOf.set(node.id, parent);
          childrenOf.get(parent).push(node);
        } else {
          roots.push(node);
        }
      }
      const visited = new Set();
      const walk = (node) => {
        if (visited.has(node.id)) return;
        visited.add(node.id);
        for (const child of childrenOf.get(node.id) ?? []) walk(child);
      };
      for (const root of roots) walk(root);
      for (const node of list) {
        if (!visited.has(node.id)) {
          roots.push(node);
          parentOf.delete(node.id);
          walk(node);
        }
      }
      return { roots, childrenOf, parentOf };
    }

    function flattenPlanTree(tree) {
      const out = [];
      const seen = new Set();
      const walk = (node) => {
        if (!node || seen.has(node.id)) return;
        seen.add(node.id);
        out.push(node.id);
        for (const child of tree.childrenOf.get(node.id) ?? []) walk(child);
      };
      for (const root of tree.roots) walk(root);
      for (const list of tree.childrenOf.values()) for (const node of list) if (!seen.has(node.id)) walk(node);
      return out;
    }

    function nextPlanNode(plan) {
      const nodes = (plan?.nodes ?? []).filter((node) => node.status !== "archived");
      if (!nodes.length) return null;
      const active = plan?.activeNode && nodes.find((node) => node.id === plan.activeNode.id);
      if (active && active.status !== "done") return active;
      const tree = planTreeOf(nodes);
      const byId = new Map(nodes.map((node) => [node.id, node]));
      const ordered = flattenPlanTree(tree).map((id) => byId.get(id)).filter(Boolean);
      const pending = ordered.filter((node) => node.status !== "done");
      if (!pending.length) return null;
      // 优先落到可执行的叶子节点，避免「下一步」指向阶段/章节容器
      return pending.find((node) => (tree.childrenOf.get(node.id) ?? []).length === 0)
        || pending.find((node) => (tree.childrenOf.get(node.id) ?? []).every((child) => child.status === "done"))
        || pending[0];
    }

    function naturalCompareId(a, b) {
      const key = (id) => String(id ?? "").toLowerCase().replace(/(\d+)/g, (digits) => digits.padStart(12, "0"));
      const left = key(a);
      const right = key(b);
      return left < right ? -1 : left > right ? 1 : 0;
    }

    function ScreenPath({ data, onCopy, onFill, onReload, onToast, session: sessionFromParent }) {
      const plan = data.plan;
      const nodes = plan?.nodes ?? [];
      const [dragging, setDragging] = useState(null);
      const [over, setOver] = useState(null);
      const [saving, setSaving] = useState(false);
      const [selectedId, setSelectedId] = useState(null);
      const [openStages, setOpenStages] = useState(null);
      const [closedBranches, setClosedBranches] = useState(() => new Set());

      if (!plan || nodes.length === 0) {
        return h(
          "div",
          null,
          h(Card, null,
            Kicker({ children: t("学习路径") }),
            h("div", { className: "cl-h2", style: { marginTop: 4 } }, t("还没有学习路径")),
            h("div", { className: "cl-muted", style: { marginTop: 6, fontSize: 12.5, lineHeight: 1.7 } },
              t("回到对话说「帮我排一条学习路径」，agent 会用 cl_plan 建好。")),
            h("div", { className: "cl-actions" },
              h(Btn, { variant: "primary", icon: "spark", onClick: () => onFill(t("帮我重新排一下学习路径")) }, t("重新排路径")),
              h(Btn, { variant: "ghost", onClick: () => onCopy(t("列一下我的学习路径"), "path") }, t("复制一句起步话"))),
          ),
        );
      }

      const activeNodes = nodes.filter((node) => node.status !== "archived");
      const tree = planTreeOf(activeNodes);
      const byId = new Map(activeNodes.map((node) => [node.id, node]));
      const kindLabels = { concept: "概念", practice: "实践", project: "项目", review: "复习" };
      const nodeMeta = new Map();
      tree.roots.forEach((root, stageIndex) => {
        const walk = (node, depth) => {
          nodeMeta.set(node.id, { stageIndex, depth, isRoot: depth === 0 });
          for (const child of tree.childrenOf.get(node.id) ?? []) walk(child, depth + 1);
        };
        walk(root, 0);
      });
      const stageOfNode = (nodeId) => {
        let cur = byId.get(nodeId) ?? null;
        const seen = new Set();
        while (cur && tree.parentOf.has(cur.id) && !seen.has(cur.id)) {
          seen.add(cur.id);
          cur = byId.get(tree.parentOf.get(cur.id)) ?? null;
        }
        return cur?.id ?? null;
      };
      const activeNode = plan.activeNode ?? null;
      const firstRoot = tree.roots[0] ?? null;
      const nextNode = nextPlanNode(plan);
      const fallbackSelected = (activeNode && byId.get(activeNode.id)) || (nextNode && byId.get(nextNode.id)) || activeNodes[0];
      const selected = byId.get(selectedId) || fallbackSelected;
      const initialOpen = new Set();
      if (firstRoot) initialOpen.add(firstRoot.id);
      if (fallbackSelected) {
        const stageId = stageOfNode(fallbackSelected.id);
        if (stageId) initialOpen.add(stageId);
      }
      const stageOpen = openStages ?? initialOpen;
      const allOpen = tree.roots.length > 0 && tree.roots.every((root) => stageOpen.has(root.id));

      const toggleStage = (stageId) => {
        const currentlyOpen = stageOpen.has(stageId);
        setOpenStages((prev) => {
          const next = new Set(prev ?? initialOpen);
          if (next.has(stageId)) next.delete(stageId);
          else next.add(stageId);
          return next;
        });
        if (!currentlyOpen && stageOfNode(selected?.id ?? "") !== stageId) {
          const first = (tree.childrenOf.get(stageId) ?? [])[0] ?? byId.get(stageId);
          if (first) setSelectedId(first.id);
        }
      };
      const toggleBranch = (nodeId) => {
        setClosedBranches((prev) => {
          const next = new Set(prev ?? []);
          if (next.has(nodeId)) next.delete(nodeId);
          else next.add(nodeId);
          return next;
        });
      };
      const toggleAllStages = () => {
        setOpenStages(allOpen ? new Set() : new Set(tree.roots.map((root) => root.id)));
        if (!allOpen) setClosedBranches(new Set());
      };

      const cloneTree = (nextRoots, nextChildren) => ({
        roots: nextRoots,
        childrenOf: nextChildren,
        parentOf: tree.parentOf,
      });

      const saveOrder = async (ids) => {
        if (saving) return;
        setSaving(true);
        try {
          const session = sessionFromParent ?? readSession();
          const uiCwd = workspaceDirForUi(data, session);
          const archivedIds = nodes.filter((node) => node.status === "archived").map((node) => node.id);
          const fullIds = [...ids, ...archivedIds.filter((id) => !ids.includes(id))];
          const res = await fetch("/api/continue-learning/plan-order", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: uiCwd, sessionId: session.sessionId, ids: fullIds }),
          });
          const payload = await res.json().catch(() => null);
          if (!res.ok || payload?.ok !== true) throw new Error(payload?.error?.message ?? t("顺序保存失败"));
          onToast?.(t("顺序已保存"));
          onReload?.();
        } catch (error) {
          onToast?.(String(error?.message ?? error));
        } finally {
          setSaving(false);
        }
      };

      const moveWithin = (id, direction) => {
        const parent = tree.parentOf.get(id) ?? null;
        const siblings = parent ? (tree.childrenOf.get(parent) ?? []) : tree.roots;
        const index = siblings.findIndex((node) => node.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= siblings.length) return;
        const next = [...siblings];
        [next[index], next[target]] = [next[target], next[index]];
        const nextChildren = new Map(Array.from(tree.childrenOf.entries(), ([key, value]) => [key, [...value]]));
        if (parent) nextChildren.set(parent, next);
        const nextRoots = parent ? tree.roots : next;
        saveOrder(flattenPlanTree(cloneTree(nextRoots, nextChildren)));
      };

      const dropOn = (dragId, targetId) => {
        if (!dragId || dragId === targetId || saving) return;
        const dragParent = tree.parentOf.get(dragId) ?? null;
        const targetParent = tree.parentOf.get(targetId) ?? null;
        if (dragParent !== targetParent) {
          onToast?.(t("只能在同一个分支内调整顺序"));
          return;
        }
        const siblings = targetParent ? (tree.childrenOf.get(targetParent) ?? []) : tree.roots;
        const ids = siblings.map((node) => node.id);
        const from = ids.indexOf(dragId);
        const to = ids.indexOf(targetId);
        if (from < 0 || to < 0) return;
        ids.splice(from, 1);
        ids.splice(to, 0, dragId);
        const map = new Map(siblings.map((node) => [node.id, node]));
        const next = ids.map((id) => map.get(id)).filter(Boolean);
        const nextChildren = new Map(Array.from(tree.childrenOf.entries(), ([key, value]) => [key, [...value]]));
        if (targetParent) nextChildren.set(targetParent, next);
        const nextRoots = targetParent ? tree.roots : next;
        saveOrder(flattenPlanTree(cloneTree(nextRoots, nextChildren)));
      };

      const resetOrder = () => {
        const ids = [...nodes].sort((a, b) => naturalCompareId(a.id, b.id)).map((node) => node.id);
        saveOrder(ids);
      };

      const subtreeStats = (root) => {
        // 阶段进度只统计叶子学习项（单元/小节）；阶段本身和章节容器不计入分母。
        const leaves = [];
        const seen = new Set();
        const walk = (node) => {
          if (seen.has(node.id)) return;
          seen.add(node.id);
          const children = (tree.childrenOf.get(node.id) ?? []).filter((child) => !seen.has(child.id));
          if (!children.length) { leaves.push(node); return; }
          for (const child of children) walk(child);
        };
        walk(root);
        return {
          done: leaves.filter((node) => node.status === "done").length,
          total: leaves.length,
        };
      };

      const dragFromEvent = (event) => {
        try { return event.dataTransfer?.getData("text/plain") ?? ""; } catch { return ""; }
      };
      const dragProps = (node) => ({
        draggable: true,
        onDragStart: (event) => {
          setDragging(node.id);
          try {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", node.id);
          } catch {}
        },
        onDragEnd: () => { setDragging(null); setOver(null); },
        onDragOver: (event) => { event.preventDefault(); if (over !== node.id) setOver(node.id); },
        onDragLeave: () => { if (over === node.id) setOver(null); },
        onDrop: (event) => {
          event.preventDefault();
          const dragId = dragging ?? dragFromEvent(event);
          setDragging(null);
          setOver(null);
          if (dragId) dropOn(dragId, node.id);
        },
      });

      const renderRow = (node, depth, hasChildren, branchOpen) => {
        const isDone = node.status === "done";
        const isActive = node.status === "active";
        const isSelected = selected?.id === node.id;
        const kindLabel = t(kindLabels[node.kind] ?? "概念");
        const label = String(node.id ?? "").replace(/^n/i, "");
        const childCount = (tree.childrenOf.get(node.id) ?? []).length;
        const statusChip = isDone
          ? h(Chip, { tone: "good" }, t("已完成"))
          : isActive
            ? h(Chip, { tone: "accent" }, t("进行中"))
            : h(Chip, { tone: "muted" }, kindLabel);
        return h(
          "div",
          Object.assign({
            className: "cl-path-row" + (hasChildren ? " is-branch" : "") + (depth > 1 ? " is-nested" : "") + (isSelected ? " is-selected" : "") + (isDone ? " is-done" : "") + (isActive ? " is-active" : "") + (over === node.id ? " is-over" : "") + (dragging === node.id ? " is-dragging" : ""),
            tabIndex: 0,
            role: "button",
            "aria-pressed": isSelected,
            "data-depth": depth,
            onClick: () => setSelectedId(node.id),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(node.id); }
              if (event.key === "ArrowUp" && event.altKey) { event.preventDefault(); moveWithin(node.id, -1); }
              if (event.key === "ArrowDown" && event.altKey) { event.preventDefault(); moveWithin(node.id, 1); }
            },
          }, dragProps(node)),
          hasChildren
            ? h("button", {
                type: "button",
                className: "cl-path-caret",
                "aria-expanded": branchOpen,
                "aria-label": branchOpen ? t("收起子项") : t("展开子项"),
                title: branchOpen ? t("收起子项") : t("展开子项"),
                draggable: false,
                onClick: (event) => { event.stopPropagation(); toggleBranch(node.id); },
              }, branchOpen ? "▾" : "▸")
            : h("span", { className: "cl-path-caret is-leaf", "aria-hidden": true }),
          h("span", { className: "cl-path-grip", title: t("拖动节点可调整同一分支内的顺序"), "aria-hidden": true }, "⋮⋮"),
          h("span", { className: "cl-path-row-id" }, label),
          h("span", { className: "cl-path-row-title", title: node.title }, node.title),
          hasChildren ? h("span", { className: "cl-path-row-count" }, t("{0} 项", [childCount])) : null,
          h("span", { className: "cl-path-row-status" }, statusChip),
        );
      };

      const renderNode = (node, depth) => {
        const children = tree.childrenOf.get(node.id) ?? [];
        const hasChildren = children.length > 0;
        const branchOpen = !closedBranches.has(node.id);
        return h(
          "div",
          { key: node.id, className: "cl-path-node" + (depth > 1 ? " is-nested" : "") },
          renderRow(node, depth, hasChildren, branchOpen),
          hasChildren && branchOpen
            ? h("div", { className: "cl-path-tree-children", "data-depth": depth + 1 }, children.map((child) => renderNode(child, depth + 1)))
            : null,
        );
      };

      const renderStage = (root, stageIndex) => {
        const children = tree.childrenOf.get(root.id) ?? [];
        const isOpen = stageOpen.has(root.id);
        const stats = subtreeStats(root);
        const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
        const kindLabel = t(kindLabels[root.kind] ?? "概念");
        return h(
          "section",
          { key: root.id, className: "cl-path-stage" + (isOpen ? " is-open" : "") },
          h(
            "div",
            Object.assign({
              className: "cl-path-stage-head" + (over === root.id ? " is-over" : "") + (dragging === root.id ? " is-dragging" : ""),
              role: "button",
              tabIndex: 0,
              "aria-expanded": isOpen,
              onClick: () => toggleStage(root.id),
              onKeyDown: (event) => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleStage(root.id); }
                if (event.key === "ArrowUp" && event.altKey) { event.preventDefault(); moveWithin(root.id, -1); }
                if (event.key === "ArrowDown" && event.altKey) { event.preventDefault(); moveWithin(root.id, 1); }
              },
            }, dragProps(root)),
            h("span", { className: "cl-path-stage-badge" }, String(stageIndex + 1).padStart(2, "0")),
            h("div", { className: "cl-path-stage-main" },
              h("div", { className: "cl-path-stage-meta" },
                h("span", { className: "cl-wf-stage-label" }, t("阶段 {0}", [stageIndex + 1])),
                h(Chip, { tone: "muted" }, kindLabel)),
              h("span", { className: "cl-path-stage-title" }, root.title),
              h("div", { className: "cl-wf-progress" },
                h("div", { className: "cl-bar", "aria-hidden": true }, h("i", { style: { width: pct + "%" } })),
                h("span", null, t("{0}/{1} 个学习项已完成", [stats.done, stats.total])))),
            h("span", { className: "cl-path-stage-chevron", "aria-hidden": true }, isOpen ? "▾" : "▸"),
          ),
          isOpen
            ? h("div", { className: "cl-path-children" },
                children.length
                  ? children.map((node) => renderNode(node, 1))
                  : renderNode(root, 1))
            : null,
        );
      };

      const selectedMeta = selected ? nodeMeta.get(selected.id) : null;
      const selectedKind = selected ? t(kindLabels[selected.kind] ?? "概念") : "";
      const selectedDone = selected?.status === "done";
      const selectedActive = selected?.status === "active";
      const selectedLabel = selected ? String(selected.id ?? "").replace(/^n/i, "") : "";
      const selectedDeps = selected
        ? (Array.isArray(selected.dependsOn) ? selected.dependsOn : [])
            .map((id) => byId.get(id))
            .filter((dep) => dep && dep.id !== selected.id && !String(selected.id ?? "").startsWith(String(dep.id ?? "") + "."))
        : [];
      const selectedTags = selected && Array.isArray(selected.tags) ? selected.tags : [];

      const allLeaves = [];
      {
        const seen = new Set();
        const walk = (node) => {
          if (seen.has(node.id)) return;
          seen.add(node.id);
          const children = (tree.childrenOf.get(node.id) ?? []).filter((child) => !seen.has(child.id));
          if (!children.length) { allLeaves.push(node); return; }
          for (const child of children) walk(child);
        };
        for (const root of tree.roots) walk(root);
      }
      const activeDone = allLeaves.filter((node) => node.status === "done").length;
      const progress = plan.progress ?? {
        done: activeDone,
        total: allLeaves.length,
        percent: allLeaves.length === 0 ? 0 : Math.round((activeDone / allLeaves.length) * 100),
      };
      return h(
        "div",
        null,
        h(Hero, {
          kicker: t("学习路径") + " · " + t("{0} 个学习项", [progress.total]),
          title: activeNode ? activeNode.title : t("从全局看清阶段、分支与下一步"),
          sub: t("拖动节点可调整同一分支内的顺序；完成状态由对话里的 cl_plan 更新。"),
          actions: [
            h(Btn, { key: "start", variant: "primary", onClick: () => onFill(t("开始学习")) }, t("开始学习")),
            h(Btn, { key: "replan", variant: "ghost", onClick: () => onFill(t("帮我重新排一下学习路径")) }, t("重新排路径")),
          ],
          stats: [
            [t("已完成学习项"), progress.done],
            [t("全部学习项"), progress.total],
            [t("学习项完成度"), progress.percent + "%"],
          ],
        }),
        h(
          Card,
          { quiet: true },
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" } },
            h("div", null,
              Kicker({ children: t("路径大纲") }),
              h("div", { className: "cl-wf-legend" },
                h("span", { className: "cl-wf-legend-item" }, h("i", { "aria-hidden": true }), t("待开始")),
                h("span", { className: "cl-wf-legend-item" }, h("i", { className: "is-active", "aria-hidden": true }), t("进行中")),
                h("span", { className: "cl-wf-legend-item" }, h("i", { className: "is-done", "aria-hidden": true }), t("已完成")),
                h("span", { className: "cl-wf-legend-hint" }, t("点击阶段标题展开或收起，点击节点查看详情")))),
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
              h(Btn, { size: "sm", variant: "ghost", disabled: saving, onClick: toggleAllStages }, t(allOpen ? "全部收起" : "全部展开")),
              h(Btn, { size: "sm", variant: "ghost", icon: "refresh", disabled: saving, onClick: resetOrder }, t("恢复默认顺序")))),
          h("div", { className: "cl-wf-wrap" },
            h("div", { className: "cl-path-b" },
              h("div", { className: "cl-path-outline" }, tree.roots.map((root, index) => renderStage(root, index))),
              h("aside", { className: "cl-path-detail", "aria-live": "polite" },
                selected
                  ? [
                      h("div", { key: "kicker", className: "cl-path-detail-kicker" },
                        t("阶段 {0}", [(selectedMeta?.stageIndex ?? 0) + 1]) + " · " + t(selectedMeta?.depth >= 2 ? "节 {0}" : "章 {0}", [selectedLabel])),
                      h("div", { key: "title", className: "cl-path-detail-title" }, selected.title),
                      h("div", { key: "chips", className: "cl-path-detail-chips" },
                        h(Chip, { tone: "muted" }, selectedKind),
                        selectedDone
                          ? h(Chip, { tone: "good" }, t("已完成"))
                          : selectedActive
                            ? h(Chip, { tone: "accent" }, t("进行中"))
                            : h(Chip, { tone: "muted" }, t("待开始"))),
                      selected.summary ? h("div", { key: "summary", className: "cl-path-detail-summary" }, selected.summary) : null,
                      selectedTags.length || selectedDeps.length
                        ? h("div", { key: "meta", className: "cl-path-detail-section" },
                            h("div", { className: "cl-path-detail-label" }, t("标签与依赖")),
                            h("div", { className: "cl-path-meta" },
                              selectedTags.map((tag) => h(Chip, { key: "tag-" + selected.id + "-" + tag, tone: "muted" }, "#" + tag)),
                              selectedDeps.map((dep) => h(Chip, { key: "dep-" + selected.id + "-" + dep.id, tone: "muted" }, t("依赖：{0}", [dep.id])))))
                        : null,
                      h("div", { key: "actions", className: "cl-path-detail-actions" },
                        !selectedDone
                          ? h(Btn, { variant: selectedActive ? "primary" : "primary", icon: "play", onClick: () => onFill(t(selectedMeta?.depth >= 2 ? "开始学习，先学「{0}」这一节" : "开始学习，先学「{0}」这一章", [selected.title])) }, t(selectedMeta?.depth >= 2 ? "先学这一节" : "先学这一章"))
                          : null,
                        h("button", { type: "button", className: "cl-path-move", disabled: saving, onClick: () => moveWithin(selected.id, -1) }, "↑ " + t("上移")),
                        h("button", { type: "button", className: "cl-path-move", disabled: saving, onClick: () => moveWithin(selected.id, 1) }, "↓ " + t("下移"))),
                      h("div", { key: "hint", className: "cl-path-detail-hint" }, t("完成状态由 cl_plan 更新，复习不会自动标记完成；排序只影响展示顺序。")),
                    ]
                  : h("div", { className: "cl-path-detail-hint" }, t("选择左侧任一节点查看详情"))),
            ),
          ),
          h("div", { className: "cl-faint", style: { marginTop: 10, fontSize: 11.5 } },
            t("路径由 cl_plan 维护；完成状态只在 cl_plan 显式更新时变化。")),
        ),
      );
    }

    function ScreenHint({ screen, onCopy, data }) {
      const items = SCREEN_HINTS[screen];
      if (!items || items.length === 0) return null;
      if (screen === "review" && (data?.sessions ?? []).length === 0) return null;
      return h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } },
        t("还能："),
        items.map((item) => h("button", { key: item[0], className: "cl-link", onClick: () => onCopy(item[1], "hint") }, t(item[0]))));
    }

        function ScreenReview({ data, onCopy, onFill, go }) {
      const stages = data.stages ?? null;
      const oldStages = stages
        ? { learning: stages.learning ?? [], review: stages.review ?? [], scheduled: stages.scheduled ?? [] }
        : { learning: [], review: [], scheduled: [] };
      const oldCards = stages
        ? [...oldStages.learning, ...oldStages.review, ...oldStages.scheduled]
        : (data.queue?.cards ?? []).filter((item) => item.state !== "new");
      const list = data.future7 ?? [];
      const futureTotal = list.slice(1).reduce((sum, day) => sum + (day.count ?? 0), 0);
      const dueTotal = data.queue?.due?.total ?? 0;
      const overdue = data.queue?.due?.overdue ?? 0;
      const sessions = data.sessions ?? [];
      const [sortBy, setSortBy] = useState("stage");
      const nowMs = new Date(data.now ?? Date.now()).getTime();
      const dayStartHour = Number(data.config?.dayStartHour ?? SETTING_NUMBER_RULES.dayStartHour.fallback);
      const dueLabel = (item) => relDueDay(item.due, nowMs, dayStartHour);
      const reviewState = (item) => {
        if (item.state === "new") return { label: t("新卡"), tone: "muted", cls: "" };
        const dueMs = new Date(item.due ?? 0).getTime();
        if (item.state !== "scheduled" && Number.isFinite(dueMs) && dueMs <= nowMs) return { label: t("待复习"), tone: "warm", cls: "is-pending" };
        if (item.state === "learning") return { label: t("学习中"), tone: "accent", cls: "" };
        if (item.state === "scheduled" || (Number.isFinite(dueMs) && dueMs > nowMs)) return { label: t("已排期"), tone: "accent", cls: "is-reviewed" };
        return { label: t("待复习"), tone: "warm", cls: "is-pending" };
      };
      // D12：首柱是「现在」与「今天稍后」两段之和；后续桶仍用 date/count。
      const firstBucket = list[0] ?? null;
      const firstCountRaw = Number.isFinite(firstBucket?.count) ? Math.max(0, firstBucket.count) : 0;
      const firstOverdue = Math.max(0, Number.isFinite(firstBucket?.overdue) ? firstBucket.overdue : overdue);
      let firstDueNow;
      if (Number.isFinite(firstBucket?.dueNow)) firstDueNow = Math.max(0, firstBucket.dueNow);
      else if (Number.isFinite(firstBucket?.dueToday)) firstDueNow = firstOverdue + Math.max(0, firstBucket.dueToday);
      else firstDueNow = firstCountRaw;
      const firstLaterToday = Number.isFinite(firstBucket?.laterToday)
        ? Math.max(0, firstBucket.laterToday)
        : Math.max(0, firstCountRaw - firstDueNow);
      const firstDueToday = Number.isFinite(firstBucket?.dueToday)
        ? Math.max(0, firstBucket.dueToday)
        : Math.max(0, firstDueNow - firstOverdue);
      const firstCount = firstDueNow + firstLaterToday;
      const barCount = (day, index) => index === 0 ? firstCount : (Number.isFinite(day?.count) ? Math.max(0, day.count) : 0);
      const max = Math.max(1, ...list.map(barCount));
      const label = (day, index) => index === 0 ? t("今天") : index === 1 ? t("明天") : (day.date ?? "").slice(5);
      const stageCount = (key) => Math.max(countOr(stages?.counts?.[key], oldStages[key]?.length ?? 0), oldStages[key]?.length ?? 0);
      const counts = [
        [t("学习中"), stageCount("learning"), "color-mix(in srgb, var(--cl-accent) 45%, var(--cl-fg))"],
        [t("待复习"), stageCount("review"), "var(--cl-warm)"],
        [t("已排期"), stageCount("scheduled"), "var(--cl-accent)"],
      ];
      const total = Math.max(counts.reduce((sum, [, n]) => sum + n, 0), oldCards.length);
      const activeCounts = counts.filter(([, n]) => n > 0);
      const renderReviewRow = (item, index) => {
        const rs = reviewState(item);
        return h(ExpandableListRow, { key: item.cardId, item, className: rs.cls || undefined },
          h("div", { style: { display: "flex", gap: 8, alignItems: "flex-start", width: "100%" } },
            h("span", { className: "cl-mono cl-faint", style: { fontSize: 11, flex: "none", paddingTop: 1 } }, String(index).padStart(2, "0")),
            h("div", { style: { flex: "1 1 auto", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 } },
              h("div", { style: { display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" } },
                h("span", { style: { fontSize: 12.5 } }, item.front),
                h(Chip, { tone: rs.tone }, rs.label)),
              h("span", { className: "cl-faint", style: { display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 10.5 } },
                TIER_LABEL[item.sourceTier ?? "self"] ? h("span", { title: item.quote || item.sourceTitle || undefined }, t(TIER_LABEL[item.sourceTier ?? "self"])) : null,
                item.criteriaTotal > 0 ? h("span", { title: t("这次对照覆盖的判据条数") }, t("判据 {0} 条", [item.criteriaTotal])) : null,
                item.tier === "fragile" ? h("span", null, t("想再熟悉一下")) : null,
                item.tier === "stable" ? h("span", null, t("最近比较顺手")) : null)),
            h("span", { className: "cl-faint", style: { fontSize: 10.5, flex: "none", whiteSpace: "nowrap", marginLeft: "auto", paddingTop: 1 }, title: formatDueTime(item.due) }, dueLabel(item))));
      };
      const groups = [
        ["learning", "学习中", "还在短间隔巩固，已排好下一次回忆；不只限今天开始学的卡。"],
        ["review", "待复习", "已到约定时间或已逾期，现在可以回忆。"],
        ["scheduled", "已排期", "还没到约定时间，按 FSRS 排好的间隔，到约定时间后再回忆。"],
      ];
      let seq = 0;
      const blocks = groups.map(([key, labelText, hint]) => {
        const rows = oldStages[key] ?? [];
        const stageTotal = stageCount(key);
        if (!rows.length && !stageTotal) return null;
        const subset = previewSubset(rows.length, stageTotal, "cards");
        return h("div", { key, style: { marginTop: 10 } },
          h("div", { className: "cl-kicker" }, h("span", null, t("{0} · {1}", [t(labelText), stageTotal])), subset ? h("span", null, subset) : null),
          hint ? h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 2 } }, t(hint)) : null,
          rows.length
            ? h("ul", { className: "cl-list", style: { marginTop: 4 } },
                rows.map((item) => {
                  seq += 1;
                  return renderReviewRow(item, seq);
                }))
            : null);
      }).filter(Boolean);
      return h("div", null,
        h(Hero, {
          kicker: t("旧卡复习"),
          title: dueTotal > 0 ? t("现在该复习") : t("今天没有该复习的旧卡"),
          sub: t("只列学过的旧卡；新内容先学再一起回忆，不在这里。"),
          actions: [
            dueTotal > 0
              ? h(Btn, { key: "start", variant: "primary", onClick: () => onFill(t("开始复习旧卡")) }, t("开始复习"))
              : h(Btn, { key: "learn", variant: "primary", onClick: () => go("today") }, t("去先学新内容")),
            h(Btn, { key: "line", variant: "ghost", onClick: () => onFill(t("帮我串讲 3 张关联的卡，然后我再逐张复述")) }, t("帮我串起来讲")),
          ],
          stats: [
            [t("今天待回忆"), data.queue?.due?.total ?? 0],
            [t("逾期"), overdue],
            [t("未来 6 天"), futureTotal],
          ],
        }),
        total === 0
          ? h(Card, { quiet: true },
              h("div", { className: "cl-muted", style: { fontSize: 12.5 } }, t("先学新内容，再一起回忆；学过的卡会按间隔回到这里。")))
          : h(Card,
              { quiet: true },
              h("div", { className: "cl-seg", role: "group", "aria-label": t("排序方式"), style: { width: 180, marginBottom: 8 } },
                h("button", { type: "button", "data-on": sortBy === "stage" ? "1" : "0", "aria-pressed": sortBy === "stage", onClick: () => setSortBy("stage") }, t("按阶段")),
                h("button", { type: "button", "data-on": sortBy === "due" ? "1" : "0", "aria-pressed": sortBy === "due", onClick: () => setSortBy("due") }, t("按时间"))),
              list.length > 0 ? h("div", { className: "cl-sect" },
                h("div", { className: "cl-kicker" }, h("span", null, t("现在该复习")), h("span", null, t("现在及今天稍后"))),
                h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 3, lineHeight: 1.6 } },
                  t("这里列出现在及今天稍后该复习的旧卡。首柱分现在该复习和今天稍后该复习两段，后 6 天是已排期。")),
                h("div", { className: "cl-faint", style: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", fontSize: 11, marginTop: 6 } },
                  h("span", null, h("i", { className: "cl-bar-dot is-due-now" }), t("现在该复习（含逾期）")),
                  h("span", null, h("i", { className: "cl-bar-dot is-due-later" }), t("今天稍后该复习"))),
                h("div", { className: "cl-bars cl-bars-due", style: { marginTop: 8 } },
                  list.map((day, index) => {
                    const count = barCount(day, index);
                    const height = Math.max(index === 0 && count > 0 && firstDueNow > 0 && firstLaterToday > 0 ? 6 : 3, Math.round((count / max) * 40));
                    const firstSplit = index === 0 && count > 0;
                    return h("div", { key: day.date },
                      firstSplit
                        ? h("i", {
                            className: "is-pending is-due-split",
                            style: { height },
                            title: t("现在该复习 {0} 张 · 今天稍后该复习 {1} 张", [firstDueNow, firstLaterToday]),
                          },
                            // CSS 是纵向 column：先 now 后 later，画面上才是「上实心、下斜纹」。
                            firstDueNow > 0 ? h("span", { className: "is-due-now", style: { flexGrow: firstDueNow } }) : null,
                            firstLaterToday > 0 ? h("span", { className: "is-due-later", style: { flexGrow: firstLaterToday } }) : null)
                        : h("i", { className: count ? undefined : "is-empty", style: { height } }),
                      h("span", { className: "cl-faint", style: { fontSize: 9.5 } }, label(day, index)),
                      h("span", { className: "cl-faint cl-mono", style: { fontSize: 10 } }, String(count)));
                  })),
                h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 6, lineHeight: 1.6 } },
                  t("首柱高度 = 现在该复习 {0} 张（逾期 {1} 张 + 今天已到点 {2} 张）+ 今天稍后该复习 {3} 张；后 6 天各柱仍按已排期张数计。", [firstDueNow, firstOverdue, firstDueToday, firstLaterToday]))) : null,
              total > 0 && activeCounts.length > 1 ? h(StackBar, { items: counts, title: t("构成") }) : null,
              sortBy === "due"
                ? (() => {
                    const sorted = [...oldCards].sort((a, b) => String(a.due ?? "9999").localeCompare(String(b.due ?? "9999")));
                    if (!total) return h("div", { className: "cl-empty" }, t("还没有学过的旧卡。"));
                    const subset = previewSubset(sorted.length, total, "cards");
                    return h("div", null,
                      h("div", { className: "cl-kicker" }, h("span", null, t("按时间 · {0}", [total])), subset ? h("span", null, subset) : null),
                      sorted.length
                        ? h("ul", { className: "cl-list", style: { marginTop: 4 } },
                            sorted.map((item, index) => renderReviewRow(item, index + 1)))
                        : null);
                  })()
                : (blocks.length ? h("div", null, ...blocks) : h("div", { className: "cl-empty" }, t("还没有学过的旧卡。")))),
        sessions.length
          ? h(Card, null,
              Kicker({ children: t("进行中") }),
              sessions.map((session) =>
                h("div", { key: session.sessionId, className: "cl-row" },
                  h("span", null, t("{0} · 已回忆 {1}/{2} 张（含再次回忆）", [t(MODE_LABELS[session.mode] ?? session.mode), session.reviewed, session.limit])),
                  h(Chip, { tone: "accent" }, t("继续")))))
          : null);
    }

        function ScreenFinish({ data, onCopy, onFill }) {
      const [copied, setCopied] = useState(false);
      const summary = data.stageReview?.sentence ?? "";
      const copySummary = async () => {
        if (!summary) return;
        try { await navigator.clipboard.writeText(summary); } catch { /* 忽略：无剪贴板权限 */ }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      };
      const todayCards = data.today?.cards ?? [];
      const todayTotal = Math.max(countOr(data.today?.cardCount, todayCards.length), todayCards.length);
      const reviewedToday = data.today?.reviews ?? 0;
      const dueLeft = data.queue?.due?.total ?? 0;
      const streak = data.todayPlan?.streak?.current ?? data.plan?.streak?.current ?? 0;
      return h("div", null,
        h(Hero, {
          kicker: t("收尾"),
          title: t("把今天的理解收个尾"),
          sub: t("说清「今天串起了什么」，再留一个下次可以接着想的 seed。学习内容留在知识库，明天从这里继续。"),
          aside: h(Ring, { value: todayTotal ? 1 : 0, big: t("{0} 张", [todayTotal]), small: t("今天串起") }),
          actions: [
            h(Btn, { key: "wrap", variant: "primary", icon: "flag", onClick: () => onFill(t("帮我收尾：说清今天串起了什么，留一个 seed")) }, t("让 agent 带我收尾")),
            summary ? h(Btn, { key: "copy", icon: "copy", variant: "ghost", onClick: copySummary }, t(copied ? "已复制" : "复制收尾摘要")) : null,
            h(Btn, { key: "stage", icon: "chart", variant: "ghost", onClick: () => onFill(t("这阵子学得怎么样")) }, t("阶段回顾")),
            h(Btn, { key: "week", icon: "chart", variant: "ghost", onClick: () => onFill(t("这周怎么样？帮我看看周报")) }, t("看看这一周")),
          ],
          stats: [
            [t("今日已回忆"), t("{0} 次", [reviewedToday])],
            [t("今天串起"), t("{0} 张", [todayTotal])],
            [t("连续天数"), t("{0} 天", [streak])],
            [t("待复习"), t("{0} 张", [dueLeft])],
          ],
        }),
        h(TodayProgress, { plan: data.todayPlan }),
        data.stageReview
          ? h(Card, null,
              Kicker({ children: t("阶段回顾") }),
              h("div", { className: "cl-h2", style: { marginTop: 3, fontSize: 15 } }, data.stageReview.sentence),
              (data.stageReview.weakest ?? []).length > 0
                ? h("div", { style: { marginTop: 8 } },
                    data.stageReview.weakest.map((item) =>
                      h("div", { key: item.id, className: "cl-row" },
                        h("span", { className: "cl-muted", style: { fontSize: 12 } }, item.front),
                        h("span", { className: "cl-faint", style: { fontSize: 11 } },
                          Number.isInteger(item.passes)
                            ? t("回忆 {0} 次 · 其中 {1} 次想起来了", [item.tries, item.passes])
                            : t("回忆 {0} 次（想起来了的次数暂缺）", [item.tries])))),
                    h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } },
                      t("回忆=总次数；「想起来了」包括当时自报想起来了或很顺畅的次数。仅记录当时的回忆感受，不是对你的能力判断。")))
                : null)
          : null,
        todayCards.length
          ? h(Card, { quiet: true },
              Kicker({ children: t("今天串起来的") }),
              h("ul", { className: "cl-list", style: { marginTop: 4 } },
                todayCards.map((item) => h(ExpandableListRow, { key: item.cardId, item },
                  h("span", { style: { fontSize: 12.5 } }, item.front)))),
              todayTotal > todayCards.length ? h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } }, previewSubset(todayCards.length, todayTotal, "cards")) : null,
              h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } }, t("收尾时挑一条串成一句话，比逐条复述更记得住。")))
          : null);
    }

    function ScreenSettings({ data, sessionId, onSaved, onToast, session: sessionFromParent }) {
      const [copiedPath, setCopiedPath] = useState(false);
      const config = data.config ?? {};
      const [busy, setBusy] = useState("");
      const [error, setError] = useState("");
      const [numberErrors, setNumberErrors] = useState({});
      const [armReadOnly, setArmReadOnly] = useState(false);
      const save = async (key, value, confirm = false) => {
        const session = sessionFromParent ?? readSession();
        const uiCwd = workspaceDirForUi(data, session);
        if (!uiCwd && !sessionId) { setError(t("这个会话还没有工作区目录，无法保存设置")); return; }
        setBusy(key);
        setError("");
        try {
          const res = await fetch("/api/continue-learning/settings-set", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: uiCwd, sessionId, key, value, confirm }),
          });
          const body = await res.json().catch(() => ({}));
          if (!body?.ok) setError(body?.error?.message ?? t("保存失败，可重试"));
          else {
            setError("");
            onToast?.(t("已保存"));
            onSaved?.();
          }
        } catch {
          setError(t("保存失败，请检查连接后重试"));
        } finally {
          setBusy("");
        }
      };
      const help = (text) => h("span", { className: "cl-help", title: text, "aria-label": text }, "?");
      const lbl = (text, tip) => h("span", { className: "cl-muted" }, text, tip ? help(tip) : null);
      const clearNumberError = (key) => setNumberErrors((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      const numberRow = (label, key, value, min, max, tip) => {
        const fieldError = numberErrors[key];
        const errorId = `cl-num-error-${key}`;
        return h("div", { className: "cl-row", key },
          lbl(label, tip),
          h("div", { style: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, minWidth: 0 } },
            h("input", {
              type: "number", min, max, step: 1, defaultValue: String(value ?? ""), key: `${key}-${value}`,
              className: "cl-num", disabled: config.readOnly === true || busy === key,
              "aria-invalid": fieldError ? "true" : undefined,
              "aria-describedby": fieldError ? errorId : undefined,
              onChange: () => { clearNumberError(key); setError((prev) => (prev ? "" : prev)); },
              onBlur: (event) => {
                const checked = integerSettingInput(event.target.value, label, min, max);
                if (!checked.ok) {
                  setNumberErrors((prev) => ({ ...prev, [key]: checked.error }));
                  setError("");
                  return;
                }
                clearNumberError(key);
                if (checked.value === value) { setError(""); return; }
                save(key, checked.value);
              },
              onKeyDown: (event) => { if (event.key === "Enter") event.currentTarget.blur(); },
            }),
            fieldError ? h("div", { id: errorId, role: "alert", style: { color: "var(--cl-danger)", fontSize: 11.5, lineHeight: 1.5, textAlign: "right" } }, fieldError) : null));
      };
      const switchRow = (label, key, on, hint, tip) => h("div", { className: "cl-row" },
        lbl(label, tip),
        h("button", {
          type: "button", role: "switch", "aria-checked": on === true, title: tip ?? undefined,
          className: "cl-switch" + (on === true ? " on" : ""), disabled: busy === key,
          onClick: () => save(key, !on),
        }, h("i", null), h("span", null, on ? t(hint?.on ?? "开") : t(hint?.off ?? "关"))));
      const modes = [["quiet", t("安静")], ["standard", t("标准")], ["proactive", t("主动")]];
      const guidance = config.guidance ?? "standard";
      const goalTitle = data.goal?.title ?? data.goalMeta?.title ?? config.goals?.title ?? t("未设目标");
      const knowledgeDir = String(config.artifactsDir || config.learningDefault || data.learningDefault || cwdRef.current || "");
      return h(
        "div",
        null,
        Kicker({ children: t("工作区设置") }),
        h("div", { className: "cl-h2", style: { marginTop: 3 } }, t("工作区设置")),
        h("div", { className: "cl-sub" }, t("只对当前工作区生效，换工作区不共享；改动立即写入本工作区。全局项在右上「全局设置」。")),
        h("div", { style: { height: 12 } }),
        h(
          Card,
          null,
          h("div", { className: "cl-row" },
            lbl(t("当前工作区"), t("卡片、页面、目标与记录都属于这个工作区；不再按项目切换或拆分。")),
            h("span", { className: "cl-mono" }, safeDisplayLabel(data.project, "—"))),
          h("div", { className: "cl-row", style: { alignItems: "flex-start", gap: 10 } },
            lbl(t("学习主旨"), t("目标是「学什么、要达到什么」，起点决定从哪一层讲起。也可直接在对话里说「把起点改成有点基础」。")),
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", maxWidth: 430 } },
              h("span", { className: "cl-faint", style: { fontSize: 11.5, flex: "1 1 100%" } },
                goalTitle + (data.diagnosis?.focus ? " · " + data.diagnosis.focus : "")),
              [["beginner", t("从零开始")], ["some", t("有点基础")], ["solid", t("先验证")]].map(([value, label]) =>
                h(Btn, {
                  key: value, size: "sm", variant: data.diagnosis?.phase === value ? "primary" : "ghost",
                  disabled: config.readOnly === true || busy === "diagnosis",
                  onClick: () => data.diagnosis?.phase !== value && save("diagnosis", { phase: value, focus: data.diagnosis?.focus ?? "", target: data.diagnosis?.target ?? "" }),
                }, label)))),
          h("div", { className: "cl-row" },
            lbl(t("只读"), t("打开后所有工具都不写盘：不建卡、不记复习、不改页面；只能再把它关掉。")),
            h("button", {
              type: "button", role: "switch", "aria-checked": config.readOnly === true,
              className: "cl-switch" + (config.readOnly === true ? " on" : ""), disabled: busy === "readOnly",
              title: t("打开后所有工具都不写盘：不建卡、不记复习、不改页面；只能再把它关掉。"),
              onClick: () => {
                if (!config.readOnly && !armReadOnly) { setArmReadOnly(true); return; }
                setArmReadOnly(false);
                save("readOnly", !config.readOnly, !config.readOnly);
              },
            }, h("i", null), h("span", null, config.readOnly === true ? t("开") : armReadOnly ? t("再点一次确认") : t("关")))),
          numberRow(t("一天开始于（点）"), "dayStartHour", config.dayStartHour ?? SETTING_NUMBER_RULES.dayStartHour.fallback, SETTING_NUMBER_RULES.dayStartHour.min, SETTING_NUMBER_RULES.dayStartHour.max, dayStartHourHelp()),
          numberRow(t("每日总上限（次）"), "dailyCap", config.dailyCap ?? SETTING_NUMBER_RULES.dailyCap.fallback, SETTING_NUMBER_RULES.dailyCap.min, SETTING_NUMBER_RULES.dailyCap.max, dailyCapHelp()),
          numberRow(t("每天新卡（张）"), "newPerDay", config.newPerDay ?? SETTING_NUMBER_RULES.newPerDay.fallback, SETTING_NUMBER_RULES.newPerDay.min, SETTING_NUMBER_RULES.newPerDay.max, newPerDayHelp()),
          h("div", { className: "cl-row" },
            lbl(t("提示模式"), t("安静=只在被问时答；标准=每次会话最多一条自然提示；主动=最多两条，可随时叫停。")),
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
              modes.map(([value, label]) => h(Btn, {
                key: value, size: "sm", variant: guidance === value ? "primary" : "ghost",
                disabled: config.readOnly === true || busy === "guidance",
                onClick: () => value !== guidance && save("guidance", value),
              }, label)))),
          h("div", { className: "cl-row" },
            lbl(t("知识库目录"), t("填完整目录路径（绝对路径，如 E:\\projects\\demo-project\\my-learning 或 /home/me/learning）。留空 = 按统一规则解析（当前默认显示在下方）。")),
            h("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "nowrap", flex: "1 1 420px", minWidth: 240 } },
              h("input", {
                type: "text", defaultValue: String(config.artifactsDir ?? ""),
                placeholder: String(config.learningDefault ?? data.learningDefault ?? cwdRef.current ?? ""),
                title: knowledgeDir,
                className: "cl-path-input",
                key: `artifacts-${config.artifactsDir ?? ""}`,
                disabled: config.readOnly === true || busy === "project.artifactsDir",
                onChange: () => { setError((prev) => (prev ? "" : prev)); },
                onBlur: (event) => {
                  const next = event.target.value.trim();
                  if (next === String(config.artifactsDir ?? "")) { setError(""); return; }
                  save("project.artifactsDir", next);
                },
                onKeyDown: (event) => { if (event.key === "Enter") event.currentTarget.blur(); },
              }),
              h("button", {
                className: "cl-btn ghost",
                style: { flex: "none", whiteSpace: "nowrap" },
                onClick: async () => {
                  const target = String(config.artifactsDir || config.learningDefault || data.learningDefault || cwdRef.current || "");
                  if (!target) return;
                  try { await navigator.clipboard.writeText(target); } catch { /* 忽略：无剪贴板权限时不打断 */ }
                  setCopiedPath(true);
                  setTimeout(() => setCopiedPath(false), 2000);
                },
              }, t(copiedPath ? "已复制" : "复制路径")))),
          h("div", { style: { fontSize: 11, lineHeight: 1.6, color: "rgba(199,206,216,.72)", wordBreak: "break-all", marginLeft: 96 } },
            t("当前写入：") + String(config.artifactsDir || config.learningDefault || data.learningDefault || cwdRef.current || "—")),
          switchRow(t("提醒"), "reminder.enabled", config.reminder?.enabled === true, { on: "开", off: "关" }, t("是否允许每日提醒：每天至多一条，命中该复习的卡或新卡才说，可随时关掉。")),
          switchRow(t("页面写入知识库目录"), "pages.syncFiles", config.pages?.syncFiles === true, { on: "开", off: "关" }, t("页面起草/发布时同步写一份 Markdown 到知识库目录，方便 Obsidian 或 Git 管理。")),
        ),
        error ? h(Card, { quiet: true }, h("div", { style: { color: "var(--cl-danger)", fontSize: 12 } }, error)) : null,
        h(Card, { quiet: true },
          h("div", { className: "cl-faint", style: { fontSize: 11.5, lineHeight: 1.7 } },
            t("「只读」是敏感项：打开需要再点一次确认。数字框回车或失焦即保存；其余设置也可继续用对话修改。"))),
      );
    }


    const NAV_GROUP_STARTERS = new Set(["today", "pages", "finish"]);
    const WB_NAV = [
      ["start", "启动", "arrow"],
      ["path", "路径", "tree"],
      ["today", "今天", "sun"],
      ["review", "待复习", "layers"],
      ["errors", "常回看", "alert"],
      ["trends", "趋势", "chart"],
      ["pages", "知识库", "book"],
      ["ideas", "想法", "bulb"],
      ["finish", "收尾", "flag"],
      ["settings", "设置", "sliders"],
    ];

    const IDEA_COLUMNS = [
      ["open", "待验证"],
      ["verified", "已证实"],
      ["refuted", "已证伪"],
      ["done", "已归档"],
    ];

    function ScreenIdeas({ data, onCopy, onFill, onReload, onToast, session: sessionFromParent }) {
      const ideas = data.ideas ?? [];
      const previewCounts = IDEA_COLUMNS.map(([status]) => ideas.filter((idea) => idea.status === status).length);
      const counts = IDEA_COLUMNS.map(([status], index) => countOr(data.ideaCounts?.[status], previewCounts[index]));
      const totalIdeas = Math.max(countOr(data.ideasTotal, counts.reduce((sum, n) => sum + n, 0)), ideas.length);
      const open = counts[0];
      const ideasSubset = totalIdeas > ideas.length ? previewSubset(ideas.length, totalIdeas, "ideas") : "";
      const [dragging, setDragging] = useState(null);
      const [over, setOver] = useState(null);
      const [preview, setPreview] = useState(null);
      const showPreview = (idea, event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setPreview({ id: idea.id, idea, rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom } });
      };
      const hidePreview = (id) => setPreview((current) => (current && current.id === id ? null : current));

      const move = async (id, status) => {
        const idea = ideas.find((entry) => entry.id === id);
        if (!idea || idea.status === status) return;
        const session = sessionFromParent ?? readSession();
        const uiCwd = workspaceDirForUi(data, session);
        try {
          const res = await fetch("/api/continue-learning/idea-status", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: uiCwd, sessionId: session.sessionId, id, status }),
          });
          const payload = await res.json().catch(() => null);
          if (!res.ok || payload?.ok !== true) throw new Error(payload?.error?.message ?? "想法状态更新失败");
          onToast?.(t("已移到「{0}」", [t({ open: "待验证", verified: "已证实", refuted: "已证伪", done: "已归档" }[status])]));
          onReload?.();
        } catch (error) {
          onToast?.(String(error?.message ?? error));
        }
      };

      return h(
        "div",
        null,
        h(Hero, {
          kicker: t("{0} 条待验证 · 共 {1} 条", [open, totalIdeas]) + (ideasSubset ? " · " + ideasSubset : ""),
          title: t("想法"),
          sub: t("对话里冒出的假设、灵感、待验证的判断，先记一笔；把卡片拖到对应列即可改状态，悬停或聚焦卡片可查看完整内容。"),
          actions: [
            h(Btn, { key: "idea", variant: "primary", icon: "bulb", onClick: () => onFill(t("帮我把刚才这段记成一条想法")) }, t("记一条想法")),
            h(Btn, { key: "page", icon: "book", variant: "ghost", onClick: () => onFill(t("把这段整理成一页知识页草稿")) }, t("沉淀成知识页")),
          ],
          stats: IDEA_COLUMNS.map(([, label], index) => [label, counts[index]]),
        }),
        totalIdeas > 0
          ? h(Card, { quiet: true },
              h(StackBar, {
                items: IDEA_COLUMNS.map(([, label], index) => [t(label), counts[index]]),
                title: t("状态构成"),
              }))
          : null,
        totalIdeas === 0
          ? h(Card, { quiet: true }, h("div", { className: "cl-faint" }, t("还没有想法。看到一个值得记住的念头时，在对话里说「记一条想法」即可。")))
          : h("div", { className: "cl-kanban" },
              IDEA_COLUMNS.map(([status, label], index) => {
                const laneIdeas = ideas.filter((idea) => idea.status === status);
                const laneCount = counts[index];
                return h("section", {
                  key: status,
                  className: "cl-lane" + (over === status ? " is-over" : ""),
                  onDragOver: (event) => { event.preventDefault(); if (over !== status) setOver(status); },
                  onDragLeave: () => { if (over === status) setOver(null); },
                  onDrop: (event) => {
                    event.preventDefault();
                    setOver(null);
                    const id = event.dataTransfer?.getData("text/plain") || dragging;
                    if (id) move(id, status);
                  },
                },
                  h("div", { className: "cl-lane-h" }, h("span", null, t(label)), h("span", null, String(laneCount))),
                  laneIdeas.map((idea) =>
                    h("article", {
                      key: idea.id,
                      className: "cl-idea" + (dragging === idea.id ? " dragging" : "") + (preview?.id === idea.id ? " is-previewing" : ""),
                      draggable: true,
                      tabIndex: 0,
                      onMouseEnter: (event) => showPreview(idea, event),
                      onMouseLeave: () => hidePreview(idea.id),
                      onFocus: (event) => showPreview(idea, event),
                      onBlur: () => hidePreview(idea.id),
                      onDragStart: (event) => { setPreview(null); event.dataTransfer?.setData("text/plain", idea.id); setDragging(idea.id); },
                      onDragEnd: () => { setDragging(null); setOver(null); },
                    },
                      h("div", { className: "cl-idea-t" }, idea.title),
                      idea.body ? h("div", { className: "cl-idea-b" }, idea.body) : null)),
                  laneCount === 0
                    ? h("div", { className: "cl-lane-empty" }, t("拖到这里"))
                    : laneCount > laneIdeas.length
                      ? h("div", { className: "cl-lane-empty" }, previewSubset(laneIdeas.length, laneCount, "ideas"))
                    : null);
              }),
            ),
        preview
          ? (() => {
              const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
              const vh = typeof window !== "undefined" ? window.innerHeight : 800;
              const width = Math.min(380, Math.max(220, vw - 24));
              const left = Math.max(12, Math.min(preview.rect.left, vw - width - 12));
              const spaceBelow = vh - preview.rect.bottom - 12;
              const placeAbove = spaceBelow < 180 && preview.rect.top > spaceBelow;
              const maxHeight = Math.max(120, Math.min(360, placeAbove ? preview.rect.top - 20 : vh - preview.rect.bottom - 20));
              const pos = placeAbove
                ? { left, bottom: Math.max(12, vh - preview.rect.top + 8), maxHeight, width }
                : { left, top: preview.rect.bottom + 8, maxHeight, width };
              return h("div", { className: "cl-idea-pop", role: "tooltip", "data-idea-preview": preview.id, style: pos },
                h("div", { className: "cl-idea-pop-t" }, preview.idea.title),
                preview.idea.body ? h("div", { className: "cl-idea-pop-b" }, preview.idea.body) : null);
            })()
          : null,
      );
    }

    function escapeHtml(text) {
      return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    // 面板展示的工作区目录：宿主 /state 已经按 sessionId 解析过会话工作区，
    // 这是目录归属的权威来源；Desktop Next 的会话对象可能没有 cwd，旧宿主也兼容。
    function workspaceDirForUi(data, session) {
      const fromState = typeof data?.workspace?.dir === "string" ? data.workspace.dir.trim() : "";
      if (fromState) return fromState;
      return typeof session?.cwd === "string" ? session.cwd.trim() : "";
    }

    // 知识页默认展开最近更新的待审草稿。已发布旧页的新草稿要看草稿自身时间，
    // 不能拿已发布版本的 updatedAt；旧宿主未给 draftUpdatedAt 时回退旧字段。
    function latestDraftForUi(pages) {
      let latest = null;
      let latestAt = "";
      for (const page of pages ?? []) {
        if (page?.draft !== true && page?.hasDraft !== true) continue;
        const at = String(page.draftUpdatedAt ?? page.updatedAt ?? "");
        if (!latest || at > latestAt) {
          latest = page;
          latestAt = at;
        }
      }
      return latest;
    }

    // 图片源要转成官方 MarkdownText 能接受的绝对地址。官方只认 http(s)/data/blob
    // 与 dsh-app://app/api/file?... 这几类（见 primitives 的 vocabularyImageUrl），
    // 根相对地址会被整张丢弃。桌面端页面 origin 是 dsh-app://app，插件自己的
    // asset 路由不在白名单里，所以统一走宿主自带的 /api/file（带连接鉴权、
    // 接受任意绝对路径，聊天里的工作区图片也走它）。
    let assetUrlLogged = false;
    function workspaceAbsolutePath(cwd, src) {
      const path = String(src).replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
      if (/^[A-Za-z]:\//.test(path) || path.startsWith("/")) return path;
      const base = String(cwd).replace(/[\\/]+$/, "");
      if (!base) return path;
      return base + (/^[A-Za-z]:\//.test(base) ? "\\" : "/") + path;
    }

    function assetUrl(cwd, src) {
      if (!src) return src;
      if (/^(https?:|data:|blob:)/i.test(src)) return src;
      if (!cwd) return src;
      const origin =
        typeof window !== "undefined" && window.location && window.location.origin
          ? String(window.location.origin).replace(/\/+$/, "")
          : "";
      if (!origin) return src;
      const url = origin + "/api/file?path=" + encodeURIComponent(workspaceAbsolutePath(cwd, src));
      if (!assetUrlLogged) {
        assetUrlLogged = true;
        uiLog("asset-url", JSON.stringify({ origin, src, url }));
      }
      return url;
    }

    // 正文渲染统一走官方 MarkdownText（GFM、表格、代码、图片、KaTeX）；
    // 插件不再自带 Markdown 渲染库：图示用工作区里的 SVG/PNG 图片表达。
    let MarkdownPrimitives = null;
    try {
      MarkdownPrimitives = require("@deepseek-ai/dsh-client-ui-primitives");
    } catch (error) {
      uiLog("md-primitives-missing", error && error.message ? error.message : String(error));
    }

    function stripDuplicateTitle(markdown, title) {
      const text = String(markdown ?? "").replace(/\r\n/g, "\n");
      const heading = String(title ?? "").trim();
      if (!heading) return text;
      const matched = /^\s*#\s+(.+?)\s*(?:\n|$)/.exec(text);
      if (!matched || matched[1].trim() !== heading) return text;
      return text.slice(matched[0].length).replace(/^\s*\n/, "");
    }

    function mdLabels() {
      return {
        code: {
          copyLabel: t("复制"),
          copiedLabel: t("已复制"),
          toolbarLabels: { codeLabel: t("代码"), wrapLabel: t("换行"), unwrapLabel: t("不换行") },
        },
        footnotes: t("脚注"),
      };
    }

    function linkifyWikiLinks(markdown) {
      const parts = String(markdown ?? "").split(/(```[\s\S]*?```|`[^`\n]*`)/g);
      return parts.map((part, index) => {
        if (index % 2 === 1) return part;
        return part.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (whole, rawSlug, label) => {
          const slug = String(rawSlug ?? "").trim();
          if (!slug) return whole;
          const text = label ? String(label).trim() : slug;
          return `[${text}](#cl-page-${encodeURIComponent(slug)})`;
        });
      }).join("");
    }

    const MdBody = React.memo(function MdBody({ text, cwd, title, className, style, onOpenPage }) {
      const value = React.useMemo(() => linkifyWikiLinks(stripDuplicateTitle(text, title)), [text, title]);
      const labels = React.useMemo(mdLabels, []);
      const pathImages = React.useMemo(() => ({ resolve: (s) => assetUrl(cwd, s) }), [cwd]);
      const MarkdownText = MarkdownPrimitives && MarkdownPrimitives.MarkdownText;
      const onClick = (event) => {
        if (!onOpenPage) return;
        const target = event.target;
        const anchor = target && target.closest ? target.closest("a") : null;
        const href = anchor ? String(anchor.getAttribute("href") ?? "") : "";
        const matched = /^#cl-page-(.+)$/.exec(href);
        if (!matched) return;
        event.preventDefault();
        onOpenPage(decodeURIComponent(matched[1]));
      };
      if (!MarkdownText) return h("pre", { className: "cl-md", style }, value);
      return h("div", { className: className ?? "cl-md", style, onClick },
        h(MarkdownText, { text: value, labels, pathImages, variant: "body" }));
    });

    // 时间展示统一到秒：有 ISO 原文就按原时区截取，避免本地化带来歧义。
    function fmtTime(value) {
      if (!value) return "";
      const text = String(value);
      const matched = text.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/);
      if (matched) return matched[1] + " " + matched[2];
      const date = new Date(text);
      if (Number.isNaN(date.getTime())) return text;
      const pad = (n) => String(n).padStart(2, "0");
      return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
        " " + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
    }



    function pageTreeOf(pages, graphStats) {
      const list = (pages ?? []).filter((page) => page && page.slug);
      const known = new Set(list.map((page) => page.slug));
      const orderIndex = new Map(list.map((page, index) => [page.slug, index]));
      const outgoing = new Map();
      const backlinks = new Map(list.map((page) => [page.slug, 0]));
      for (const edge of (graphStats?.edges ?? [])) {
        if (!edge || edge.resolved === false) continue;
        const from = String(edge.from ?? "");
        const to = String(edge.to ?? "");
        if (!known.has(from) || !known.has(to) || from === to) continue;
        if (!outgoing.has(from)) outgoing.set(from, new Set());
        const targets = outgoing.get(from);
        if (targets.has(to)) continue;
        targets.add(to);
        backlinks.set(to, (backlinks.get(to) ?? 0) + 1);
      }
      const foundationOrder = list.slice().sort((a, b) => {
        const oa = outgoing.get(a.slug)?.size ?? 0;
        const ob = outgoing.get(b.slug)?.size ?? 0;
        if (oa !== ob) return oa - ob;
        const ba = backlinks.get(a.slug) ?? 0;
        const bb = backlinks.get(b.slug) ?? 0;
        if (ba !== bb) return bb - ba;
        return orderIndex.get(a.slug) - orderIndex.get(b.slug);
      });
      const orderPos = new Map(foundationOrder.map((page, index) => [page.slug, index]));
      const placed = new Set();
      const parentOf = new Map();
      for (const page of foundationOrder) {
        const candidates = [...(outgoing.get(page.slug) ?? [])].filter((slug) => placed.has(slug));
        if (candidates.length) {
          candidates.sort((a, b) => orderPos.get(a) - orderPos.get(b));
          parentOf.set(page.slug, candidates[0]);
        }
        placed.add(page.slug);
      }
      const childrenOf = new Map(list.map((page) => [page.slug, []]));
      const roots = [];
      for (const page of list) {
        const parent = parentOf.get(page.slug);
        if (parent && childrenOf.has(parent)) childrenOf.get(parent).push(page);
        else roots.push(page);
      }
      return { roots, childrenOf, parentOf };
    }

    const CLP_SLOTS = {
      1: [{ left: 370, top: 52, width: 300, height: 64 }],
      2: [{ left: 150, top: 56, width: 300, height: 64 }, { left: 590, top: 294, width: 300, height: 64 }],
      3: [{ left: 92, top: 38, width: 280, height: 62 }, { left: 710, top: 38, width: 254, height: 62 }, { left: 96, top: 312, width: 300, height: 64 }],
      4: [{ left: 92, top: 45, width: 280, height: 62 }, { left: 710, top: 45, width: 254, height: 62 }, { left: 92, top: 309, width: 272, height: 64 }, { left: 690, top: 309, width: 270, height: 64 }],
      5: [{ left: 92, top: 34, width: 280, height: 62 }, { left: 700, top: 34, width: 256, height: 62 }, { left: 47, top: 199, width: 230, height: 64 }, { left: 143, top: 316, width: 272, height: 64 }, { left: 647, top: 316, width: 270, height: 64 }],
    };
    const CLP_CENTER = { left: 370, top: 173, width: 300, height: 74 };
    const CLP_STAGE = { width: 1040, height: 420 };

    function clpGlyph(title) {
      const chars = Array.from(String(title ?? "").trim());
      return chars[0] ?? "知";
    }
    function clpShortTitle(title) {
      const full = String(title ?? "").trim();
      const short = full.split(/[：:]/)[0].trim();
      return short.length >= 2 ? short : full;
    }
    function clpShortTime(value, withToday = false) {
      if (!value) return "";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const hm = pad(date.getHours()) + ":" + pad(date.getMinutes());
      const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
      if (sameDay) return (withToday ? t("今天 ") : "") + hm;
      const md = pad(date.getMonth() + 1) + "-" + pad(date.getDate());
      if (date.getFullYear() === now.getFullYear()) return md + " " + hm;
      return date.getFullYear() + "-" + md;
    }
    // 宿主给的是正文纯文本摘要，正文常以一级标题开头；卡片已显示标题，摘要里不再重复一遍。
    function clpPreviewText(title, summary) {
      const heading = String(title ?? "").trim();
      let text = String(summary ?? "").trim();
      if (heading && text.startsWith(heading)) text = text.slice(heading.length).trim();
      return text;
    }
    // 把一段文字切成命中/未命中片段；用原文大小写呈现，多个词可各自高亮。
    function clpSearchParts(text, terms = []) {
      const source = String(text ?? "");
      const needles = [...new Set((Array.isArray(terms) ? terms : []).map((term) => String(term ?? "").trim().toLowerCase()).filter(Boolean))].sort((a, b) => b.length - a.length);
      if (!source) return [];
      if (!needles.length) return source ? [{ text: source, hit: false }] : [];
      const re = new RegExp(needles.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "giu");
      const parts = [];
      let last = 0;
      for (const match of source.matchAll(re)) {
        const at = match.index ?? 0;
        if (at > last) parts.push({ text: source.slice(last, at), hit: false });
        if (match[0]) {
          parts.push({ text: match[0], hit: true });
          last = at + match[0].length;
        }
      }
      if (last < source.length) parts.push({ text: source.slice(last), hit: false });
      return parts.length ? parts : [{ text: source, hit: false }];
    }
    function clpEdge(from, to, gap) {
      const dx = to.x - from.x, dy = to.y - from.y;
      if (!dx && !dy) return { x: from.x, y: from.y };
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx ? from.hw / Math.abs(dx) : Infinity;
      const ty = dy ? from.hh / Math.abs(dy) : Infinity;
      const ratio = Math.min(tx, ty);
      return { x: from.x + dx * ratio + (dx / len) * gap, y: from.y + dy * ratio + (dy / len) * gap };
    }

    function clpEscAction({ expanded = null, tab = "pages", focusSlug = null, pageContextSlug = null } = {}) {
      if (expanded) return "exit-detail";
      if (tab === "relations" && focusSlug) return "clear-focus";
      if (pageContextSlug) return "exit-context";
      return "none";
    }

    // Esc 与上下文按钮共用的状态迁移：清焦点不丢来源页；回到来源页或重置焦点也不退出上下文。
    function clpFocusTransition({ action, focusSlug = null, pageContextSlug = null } = {}) {
      if (action === "clear-focus" || action === "reset-default") return { focusSlug: null, pageContextSlug };
      if (action === "return-context") return { focusSlug: pageContextSlug, pageContextSlug };
      if (action === "exit-context") return { focusSlug: null, pageContextSlug: null };
      return { focusSlug, pageContextSlug };
    }

    // 从详情进入关系图 / 健康时的页签状态迁移：保留来源页作为上下文；
    // 离开到全库页面时清空；已经处在关系图时切换页签不丢焦点。
    function clpTabTransition({ key, expanded = null, pageContextSlug = null, focusSlug = null } = {}) {
      if (key === "pages") return { pageContextSlug: null, focusSlug: null };
      if (expanded) return { pageContextSlug: expanded, focusSlug: key === "relations" ? expanded : null };
      if (key === "relations") return { pageContextSlug, focusSlug: focusSlug ?? pageContextSlug ?? null };
      return { pageContextSlug, focusSlug: null };
    }

    // 详情当前查看哪一版以这里为准：显式进入草稿或切换版本都要记住，后续刷新不能退回旧选择。
    function clpRememberPageView(views, slug, view) {
      if (!slug || (view !== "draft" && view !== "published")) return views;
      const known = views && typeof views === "object" ? views : {};
      return known[slug] === view ? known : { ...known, [slug]: view };
    }

    // 后端可能已经发布/驳回，不能再按请求的 view 硬贴「草稿预览」；
    // 详情响应的实际状态才是这一版是否仍为草稿的依据。
    function clpActualPageView(page) {
      return page?.status === "draft" ? "draft" : "published";
    }

    // 列表摘要刷新后，若这页已经没有待审草稿，旧视图记忆要自动失效。
    // 仍有草稿时保留用户显式切到的版本；没有记忆则沿默认：有稿看稿，否则看已发布。
    function clpResolvePageView(views, slug, page) {
      const known = views && typeof views === "object" ? views : {};
      const remembered = known[slug] === "draft" || known[slug] === "published" ? known[slug] : null;
      const hasDraft = page?.draft === true || page?.hasDraft === true;
      if (remembered === "draft" && page && !hasDraft) {
        const next = { ...known };
        delete next[slug];
        return { views: next, view: "published" };
      }
      if (remembered) return { views: known, view: remembered };
      return { views: known, view: hasDraft ? "draft" : "published" };
    }

    function clpRevisionKind(row) {
      if (row?.current) return "current";
      if (row?.status === "draft") return "draft";
      if (row?.status === "rejected") return "unpublished";
      if (Number(row?.revision) === 1 && row?.status === "published") return "first-published";
      if (row?.status === "published") return "published";
      return "other";
    }

    // 修订链只认 revision，当前显示版永远在最前；同号的历史快照可能是已发布页仍带着的旧稿，不重复列出。
    function clpRevisionChain(currentRow, storedRevisions) {
      const rows = [];
      const seen = new Set();
      const ordered = [currentRow, ...(Array.isArray(storedRevisions) ? storedRevisions.filter((row) => row && Number.isFinite(Number(row.revision))).slice().sort((a, b) => Number(b.revision) - Number(a.revision) || String(b.at ?? "").localeCompare(String(a.at ?? ""))) : [])];
      for (const row of ordered) {
        if (!row || !Number.isFinite(Number(row.revision))) continue;
        const revision = Number(row.revision);
        if (seen.has(revision)) continue;
        seen.add(revision);
        rows.push(row);
      }
      return rows;
    }

    function ScreenPages({ data, onCopy, onReload, onToast, session: sessionFromParent }) {
      // 行级 diff：修订与当前正文对比用；行数过大时退化为整段展示，避免卡死。
      function diffLines(previous, next) {
        const a = String(previous ?? "").split("\n");
        const b = String(next ?? "").split("\n");
        if (a.length * b.length > 250000) {
          return [
            ...a.map((line) => ({ kind: "-", text: line })),
            ...b.map((line) => ({ kind: "+", text: line })),
          ];
        }
        const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
        for (let i = a.length - 1; i >= 0; i -= 1) {
          for (let j = b.length - 1; j >= 0; j -= 1) {
            dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
          }
        }
        const rows = [];
        let i = 0;
        let j = 0;
        while (i < a.length && j < b.length) {
          if (a[i] === b[j]) { rows.push({ kind: " ", text: a[i] }); i += 1; j += 1; }
          else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ kind: "-", text: a[i] }); i += 1; }
          else { rows.push({ kind: "+", text: b[j] }); j += 1; }
        }
        while (i < a.length) { rows.push({ kind: "-", text: a[i] }); i += 1; }
        while (j < b.length) { rows.push({ kind: "+", text: b[j] }); j += 1; }
        return rows;
      }
      const pages = data.pages ?? [];
      const graphStats = data.graphStats ?? null;
      const health = data.health ?? null;
      const healthTotals = health?.totals ?? null;
      const session = sessionFromParent ?? readSession();
      const uiCwd = workspaceDirForUi(data, session);
      const pagesSig = pages.map((page) => [
        page.slug,
        page.title ?? "",
        page.draft === true ? 1 : 0,
        page.hasDraft === true ? 1 : 0,
        page.updatedAt ?? "",
        page.draftUpdatedAt ?? "",
        page.draftTitle ?? "",
        page.summary ?? "",
        page.draftSummary ?? "",
        (page.revisions ?? []).length,
      ].join(":")).join("|");
      const [tab, setTab] = useState("pages");
      const [expanded, setExpanded] = useState(null);
      const [pageView, setPageView] = useState({});
      const [detail, setDetail] = useState({});
      const [openDraft, setOpenDraft] = useState(() => latestDraftForUi(pages)?.slug ?? null);
      const [busy, setBusy] = useState({});
      const [showAllContext, setShowAllContext] = useState(false);
      const [showRevisions, setShowRevisions] = useState(false);
      const [revisionPick, setRevisionPick] = useState({});
      const [focusSlug, setFocusSlug] = useState(null);
      const [pageContextSlug, setPageContextSlug] = useState(null);
      const [searchText, setSearchText] = useState("");
      const [searchState, setSearchState] = useState({ query: "", status: "idle", items: [], total: 0, terms: [], error: "" });
      const [searchNonce, setSearchNonce] = useState(0);
      const searchSeqRef = useRef(0);
      const pagesSigRef = useRef(pagesSig);
      const detailReq = useRef({});
      const autoDraftRef = useRef((() => { const draft = latestDraftForUi(pages); return draft ? [draft.slug, draft.draftUpdatedAt ?? draft.updatedAt ?? ""].join("@") : ""; })());

      useEffect(() => {
        const onEscape = (event) => {
          if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
          const target = event.target;
          if (target && typeof target.closest === "function" && target.closest("input,textarea,select,[contenteditable='true'],[role='textbox']")) return;
          const action = clpEscAction({ expanded, tab, focusSlug, pageContextSlug });
          if (action === "exit-detail") {
            setExpanded(null);
            setShowAllContext(false);
            setShowRevisions(false);
            setRevisionPick({});
          } else {
            if (action === "none") return;
            const nextFocus = clpFocusTransition({ action, focusSlug, pageContextSlug });
            setFocusSlug(nextFocus.focusSlug);
            setPageContextSlug(nextFocus.pageContextSlug);
          }
          event.preventDefault();
        };
        document.addEventListener("keydown", onEscape);
        return () => document.removeEventListener("keydown", onEscape);
      }, [expanded, tab, focusSlug, pageContextSlug]);

      const loadDetail = async (slug, view) => {
        const switchStart = Date.now();
        const sig = pagesSigRef.current;
        const reqId = (detailReq.current[slug] ?? 0) + 1;
        detailReq.current[slug] = reqId;
        try {
          const res = await fetch("/api/continue-learning/page-detail", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: uiCwd, sessionId: session.sessionId, slug, view }),
          });
          const payload = await res.json().catch(() => null);
          if (detailReq.current[slug] !== reqId) return;
          if (!res.ok || payload?.ok !== true) {
            uiLog("page-detail-fail", slug + " " + res.status + " " + JSON.stringify(payload?.error ?? null));
            setDetail((prev) => ({ ...prev, [slug]: { view, sig, error: "fail" } }));
            return;
          }
          const actualView = clpActualPageView(payload.value?.page);
          setDetail((prev) => ({ ...prev, [slug]: { ...payload.value, view: actualView, requestedView: view, sig } }));
          if (actualView !== view) setPageView((prev) => clpRememberPageView(prev, slug, actualView));
          uiLog("page-detail-ms", JSON.stringify({ slug, ms: Date.now() - switchStart }));
        } catch (error) {
          if (detailReq.current[slug] !== reqId) return;
          uiLog("page-detail-error", String((error && error.message) || error));
          setDetail((prev) => ({ ...prev, [slug]: { view, sig, error: "throw" } }));
        }
      };
      useEffect(() => {
        if (pagesSigRef.current === pagesSig) return;
        pagesSigRef.current = pagesSig;
        if (!expanded) return;
        const page = pages.find((item) => item.slug === expanded);
        if (!page) return;
        const resolved = clpResolvePageView(pageView, expanded, page);
        if (resolved.views !== pageView) setPageView(resolved.views);
        loadDetail(expanded, resolved.view);
      }, [pagesSig, expanded]);
      useEffect(() => {
        if (!pageContextSlug) return;
        const info = detail[pageContextSlug];
        if (info && !info.error && info.sig === pagesSigRef.current) return;
        const page = pages.find((item) => item.slug === pageContextSlug);
        loadDetail(pageContextSlug, clpResolvePageView(pageView, pageContextSlug, page).view);
      }, [pageContextSlug, pagesSig]);
      useEffect(() => {
        const draft = latestDraftForUi(pages);
        const key = draft ? [draft.slug, draft.draftUpdatedAt ?? draft.updatedAt ?? ""].join("@") : "";
        if (autoDraftRef.current === key) return;
        autoDraftRef.current = key;
        if (draft) setOpenDraft(draft.slug);
      }, [pagesSig]);
      useEffect(() => {
        const query = searchText.trim();
        const seq = ++searchSeqRef.current;
        if (!query) {
          setSearchState({ query: "", status: "idle", items: [], total: 0, terms: [], error: "" });
          return undefined;
        }
        setSearchState({ query, status: "loading", items: [], total: 0, terms: [], error: "" });
        const timer = setTimeout(async () => {
          try {
            const res = await fetch("/api/continue-learning/page-search", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ cwd: uiCwd, sessionId: session.sessionId ?? null, query }),
            });
            const payload = await res.json().catch(() => null);
            if (seq !== searchSeqRef.current) return;
            if (!res.ok || !payload?.ok) {
              const message = payload?.error?.message || ("HTTP " + res.status);
              setSearchState({ query, status: "error", items: [], total: 0, terms: [], error: message });
              return;
            }
            const value = payload.value ?? {};
            setSearchState({ query, status: "done", items: Array.isArray(value.items) ? value.items : [], total: Number(value.total ?? 0), terms: Array.isArray(value.terms) ? value.terms : [], error: "" });
          } catch (error) {
            if (seq !== searchSeqRef.current) return;
            setSearchState({ query, status: "error", items: [], total: 0, terms: [], error: String(error?.message ?? error) });
          }
        }, 250);
        return () => {
          clearTimeout(timer);
          if (searchSeqRef.current === seq) searchSeqRef.current += 1;
        };
      }, [searchText, pagesSig, searchNonce, uiCwd, session.sessionId]);

      const mark = (slug, text) => { if (onToast) onToast(text); uiLog("pages-action", slug + " " + text); };
      const switchView = (slug, view) => {
        setPageView((prev) => clpRememberPageView(prev, slug, view));
        setShowRevisions(false);
        loadDetail(slug, view);
      };
      const openPage = (page) => {
        const slug = page.slug;
        const resolved = clpResolvePageView(pageView, slug, page);
        if (resolved.views !== pageView) setPageView(resolved.views);
        const view = resolved.view;
        setTab("pages");
        setPageContextSlug(null);
        setFocusSlug(null);
        setShowAllContext(false);
        setShowRevisions(false);
        setExpanded(slug);
        const info = detail[slug];
        if (info && !info.error && info.view === view && info.sig === pagesSigRef.current) return;
        loadDetail(slug, view);
      };
      const jumpPage = (slug, view) => {
        const target = String(slug ?? "").trim();
        if (!target) return;
        const page = pages.find((item) => item.slug === target);
        const nextView = view ?? clpResolvePageView(pageView, target, page).view;
        setPageView((prev) => clpRememberPageView(prev, target, nextView));
        setTab("pages");
        setPageContextSlug(null);
        setFocusSlug(null);
        setShowAllContext(false);
        setShowRevisions(false);
        setExpanded(target);
        const info = detail[target];
        if (info && !info.error && info.view === nextView && info.sig === pagesSigRef.current) return;
        loadDetail(target, nextView);
      };
      const goTab = (key) => {
        const next = clpTabTransition({ key, expanded, pageContextSlug, focusSlug });
        setPageContextSlug(next.pageContextSlug);
        setFocusSlug(next.focusSlug);
        setTab(key);
        setExpanded(null);
        setShowAllContext(false);
        setShowRevisions(false);
        setRevisionPick({});
      };
      const exportPage = async (slug) => {
        const info = detail[slug];
        if (!info?.page?.id) return;
        setBusy((prev) => ({ ...prev, [slug]: "export" }));
        try {
          // 同源本地接口：直接写知识库目录，不触发浏览器下载、不联网。
          const res = await fetch("/api/continue-learning/page-export", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: uiCwd, sessionId: session.sessionId, id: info.page.id, view: info.view ?? "published" }),
          });
          const payload = await res.json().catch(() => null);
          if (!res.ok || payload?.ok !== true) {
            const reason = payload?.error;
            throw new Error(typeof reason === "string" ? reason : (reason?.message ?? ("HTTP " + res.status)));
          }
          const value = payload.value;
          const target = value.path ?? value.filename;
          setDetail((prev) => {
            const current = prev[slug];
            if (!current?.page) return prev;
            return { ...prev, [slug]: { ...current, export: { path: target, at: new Date().toISOString(), bytes: null }, exportPath: target } };
          });
          onToast?.(panelExportToast(value, target, t));
        } catch (error) {
          mark(slug, String(error?.message ?? error));
        } finally {
          setBusy((prev) => ({ ...prev, [slug]: "" }));
        }
      };

      const pageCounts = data.pageCounts ?? null;
      const pageTotal = countOr(data.pagesTotal, pages.filter((page) => page.draft !== true).length);
      const previewDraftOnly = pages.filter((page) => page.draft === true).length;
      const draftTotal = countOr(data.drafts, countOr(pageCounts?.drafts, previewDraftOnly));
      const draftOnlyTotal = countOr(pageCounts?.draftOnly, Math.max(0, draftTotal - countOr(pageCounts?.draftsOnPublished, 0)));
      const inventoryTotal = Math.max(pageCounts ? countOr(pageCounts.total, pageTotal + draftOnlyTotal) : pages.length, pageTotal, pages.length);
      const pagesSubset = previewSubset(pages.length, inventoryTotal, "pages");
      const healthOldSum = healthTotals
        ? (healthTotals.orphanPages ?? 0) + (healthTotals.brokenLinks ?? 0) + (healthTotals.stalePages ?? 0) + (healthTotals.orphanCards ?? 0) +
          (healthTotals.projectionMissing ?? 0) + (healthTotals.projectionStale ?? 0) + (healthTotals.projectionOutdated ?? 0) + (healthTotals.projectionRootMissing ?? 0)
        : 0;
      const healthProblemCount = healthTotals ? countOr(healthTotals.problems, healthOldSum) : 0;

      const graphNodes = Array.isArray(graphStats?.nodes) ? graphStats.nodes.filter((node) => node && node.slug) : [];
      const nodeBySlug = new Map(graphNodes.map((node) => [node.slug, node]));
      const outgoing = new Map(graphNodes.map((node) => [node.slug, new Set()]));
      const incoming = new Map(graphNodes.map((node) => [node.slug, new Set()]));
      for (const edge of (graphStats?.edges ?? [])) {
        if (!edge || edge.resolved === false || !nodeBySlug.has(edge.from) || !nodeBySlug.has(edge.to) || edge.from === edge.to) continue;
        outgoing.get(edge.from).add(edge.to);
        incoming.get(edge.to).add(edge.from);
      }
      const linksTotal = countOr(graphStats?.links, graphNodes.reduce((sum, node) => sum + (outgoing.get(node.slug)?.size ?? 0), 0));
      const mutualPairs = [];
      for (const node of graphNodes) {
        for (const other of outgoing.get(node.slug) ?? []) {
          if (node.slug < other && outgoing.get(other)?.has(node.slug)) mutualPairs.push([node.slug, other]);
        }
      }
      const singleEdges = [];
      for (const node of graphNodes) {
        for (const target of outgoing.get(node.slug) ?? []) {
          if (!incoming.get(node.slug)?.has(target)) singleEdges.push([node.slug, target]);
        }
      }
      const hubs = graphNodes.map((node) => ({ slug: node.slug, title: node.title ?? node.slug, count: incoming.get(node.slug)?.size ?? 0 }))
        .filter((row) => row.count > 0).sort((a, b) => b.count - a.count || String(a.title).localeCompare(String(b.title)));
      const statePageBySlug = new Map(pages.map((page) => [page.slug, page]));
      const defaultFocusSlug = graphNodes.slice().sort((a, b) =>
        String(statePageBySlug.get(b.slug)?.updatedAt ?? "").localeCompare(String(statePageBySlug.get(a.slug)?.updatedAt ?? "")) ||
        String(a.title ?? a.slug).localeCompare(String(b.title ?? b.slug)) || String(a.slug).localeCompare(String(b.slug)))[0]?.slug ?? null;
      const focusNode = nodeBySlug.get(focusSlug) ?? nodeBySlug.get(defaultFocusSlug) ?? null;
      const directionRank = { mutual: 0, out: 1, in: 2 };
      const neighborRows = focusNode ? [...new Set([...(outgoing.get(focusNode.slug) ?? []), ...(incoming.get(focusNode.slug) ?? [])])].filter((slug) => slug !== focusNode.slug && nodeBySlug.has(slug)).map((slug) => {
        const isOut = outgoing.get(focusNode.slug)?.has(slug) === true;
        const isIn = incoming.get(focusNode.slug)?.has(slug) === true;
        return { slug, node: nodeBySlug.get(slug), direction: isOut && isIn ? "mutual" : (isOut ? "out" : "in") };
      }).sort((a, b) => directionRank[a.direction] - directionRank[b.direction] || String(a.node.title ?? a.slug).localeCompare(String(b.node.title ?? b.slug))) : [];
      const drawnNeighbors = neighborRows.slice(0, 5);
      const hiddenNeighborCount = Math.max(0, neighborRows.length - drawnNeighbors.length);
      const titleOf = (slug) => nodeBySlug.get(slug)?.title ?? slug;
      const draftRows = pages.filter((page) => page.draft === true || page.hasDraft === true).slice().sort((a, b) => String(b.draftUpdatedAt ?? b.updatedAt ?? "").localeCompare(String(a.draftUpdatedAt ?? a.updatedAt ?? "")));
      const publishedRows = pages.filter((page) => page.draft !== true).slice().sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));

      const draftPrompt = (page, slugFallback) => {
        const name = page.draftTitle ?? page.title ?? page.slug ?? slugFallback;
        fillComposerPrompt(t("请继续完善知识页草稿《{0}》（slug：{1}，id：{2}）。先读草稿，再告诉我你想补什么、怎么组织，等我确认后再用 cl_page_upsert 写入；先不要发布。", [name, page.slug ?? slugFallback, page.id]), onToast);
      };
      const editPrompt = (info, slug) => {
        fillComposerPrompt(t("请在对话里和我一起改知识页《{0}》（slug：{1}，id：{2}）。先告诉我你建议改哪几处以及为什么，等我确认后再用 cl_page_upsert 写成新草稿；先不要发布，也不要改其他页面。", [info.page.title, info.page.slug ?? slug, info.page.id]), onToast);
      };
      const ideaPrompt = (title, idea) => {
        fillComposerPrompt(t("我把知识页《{0}》和想法「{1}」放在一起想到：{2}。请只围绕这条线索和我聊聊，看看是否值得再验证或补进页面；先不要改页面或想法状态。", [title, idea.title, String(idea.body ?? "").slice(0, 400)]), onToast);
      };

      const tabsView = () => h("div", { className: "clp-tabs", role: "tablist", "aria-label": t("知识库视图") },
        [
          ["pages", t("页面"), pageTotal, null],
          ["relations", t("关系图"), linksTotal, null],
          ["health", t("健康"), null, healthProblemCount > 0 ? "warm" : null],
        ].map(([key, label, count, tone]) => h("button", {
          key, type: "button", role: "tab", "aria-selected": tab === key ? "true" : "false", "data-on": tab === key ? "1" : "0",
          onClick: () => goTab(key),
        }, label, count != null ? h("span", { className: "clp-tab-count", style: tone === "warm" ? { color: "var(--cl-warm)", background: "color-mix(in srgb, var(--cl-warm) 13%, transparent)" } : null }, count) : null)));

      const contextTitle = pageContextSlug
        ? (detail[pageContextSlug]?.page?.title ?? statePageBySlug.get(pageContextSlug)?.title ?? titleOf(pageContextSlug))
        : "";
      const applyFocusTransition = (action) => {
        const nextFocus = clpFocusTransition({ action, focusSlug, pageContextSlug });
        setFocusSlug(nextFocus.focusSlug);
        setPageContextSlug(nextFocus.pageContextSlug);
      };
      const exitPageContext = () => applyFocusTransition("exit-context");
      const contextBar = pageContextSlug ? h("div", { className: "clp-context-bar", "data-context": pageContextSlug },
        h("div", { className: "clp-context-bar-copy" },
          h("span", { className: "clp-context-bar-kicker" }, h("span", { className: "clp-context-bar-dot", "aria-hidden": "true" }), t("正在带着这篇知识页看")),
          h("strong", null, t("《{0}》", [clpShortTitle(contextTitle)])),
          h("span", { className: "clp-context-bar-note" }, tab === "relations"
            ? (nodeBySlug.has(pageContextSlug)
              ? (focusNode && focusNode.slug === pageContextSlug
                ? t("焦点先落在它身上；点任一邻居可以换中心，不会改动任何关系。")
                : t("当前中心是《{0}》；可以回到它以它为中心重看。", [clpShortTitle(focusNode?.title ?? focusNode?.slug ?? "")]))
              : t("它还没有发布，暂未进入关系图；下面先展示全库关系。"))
            : t("下面先给出这篇的检查结果，再列全库健康概览；不会改动任何页面。"))),
        h("div", { className: "clp-context-bar-actions" },
          tab === "relations" && nodeBySlug.has(pageContextSlug) && focusNode && focusNode.slug !== pageContextSlug
            ? h("button", { type: "button", className: "clp-context-btn", onClick: () => applyFocusTransition("return-context") }, "↺ ", t("回到《{0}》", [clpShortTitle(contextTitle)]))
            : null,
          tab === "relations"
            ? h("button", { type: "button", className: "clp-context-btn", onClick: () => jumpPage(pageContextSlug) }, t("返回《{0}》详情", [clpShortTitle(contextTitle)]))
            : null,
          h("button", { type: "button", className: "clp-context-btn", onClick: exitPageContext }, t("退出这篇的上下文")))) : null;

      // ── 页面列表 ───────────────────────────────────────────────
      if (!expanded) {
        const hero = tab === "relations"
          ? { kicker: t("RELATIONS · 知识关系"), title: t("让知识，彼此照亮。"), lead: t("看清一篇知识和哪些内容真正相连。这里只呈现你在正文里亲手写下的链接——不猜测，不自动补线。") }
          : tab === "health"
            ? { kicker: t("KNOWLEDGE HEALTH · 知识健康"), title: t("知道哪里需要照顾。"), lead: t("只检查当前项目的已发布页，让每一篇都有来处、有回响；需要整理的地方列出来，由你决定。") }
            : { kicker: t("KNOWLEDGE · 知识库"), title: t("把理解，留在这里。"), lead: t("写下的页面在这里生长。先看还在等待确认的草稿，再读已经发布的知识，以及它们之间真实的联系。") };
        const heroView = h("section", { className: "clp-hero" },
          h("div", { className: "clp-hero-copy" },
            h("div", { className: "clp-eyebrow" }, hero.kicker),
            h("h1", null, hero.title),
            h("p", { className: "clp-lead" }, hero.lead)),
          tab === "pages" ? h("div", { className: "clp-hero-actions" },
            h("button", { type: "button", className: "clp-btn clp-btn-primary", onClick: () => fillComposerPrompt(t("把刚才这段理解整理成一页知识页草稿，先给我看草稿。"), onToast) }, h(Icon, { name: "book", size: 15 }), t("整理成知识页")),
            h("button", { type: "button", className: "clp-btn", onClick: () => fillComposerPrompt(t("把知识页导出成知识包（cl_page_export），写进设置里的知识库目录，并告诉我导出到哪里。"), onToast) }, h(Icon, { name: "layers", size: 15 }), t("导出知识包"))) : null);

        const pagesSummary = h("div", { className: "clp-summary", role: "group", "aria-label": t("知识库概览") },
          [[t("已发布"), pageTotal, t("篇")], [t("待审草稿"), draftTotal, t("篇")], [t("知识链接"), linksTotal, t("条")], [t("健康提醒"), healthProblemCount, t("项")]].map(([label, value, unit]) =>
            h("div", { key: label, className: "clp-sum-item" }, h("span", { className: "clp-sum-label" }, label), h("span", { className: "clp-sum-value" }, value, h("small", null, unit)))));

        let body = null;
        if (tab === "pages") {
          const searchQuery = searchText.trim();
          const searchActive = searchQuery !== "";
          const searchLoading = searchActive && (searchState.status === "loading" || searchState.query !== searchQuery);
          const searchError = searchActive && !searchLoading && searchState.query === searchQuery && searchState.status === "error" ? searchState.error : "";
          const searchTerms = searchActive && searchState.query === searchQuery && searchState.status === "done" ? searchState.terms : [];
          const searchFieldLabels = { title: t("标题"), tags: t("标签"), slug: t("slug"), body: t("正文") };
          const highlightSearch = (text) => clpSearchParts(text, searchTerms).map((part, index) => part.hit
            ? h("mark", { key: index, className: "clp-search-hit" }, part.text)
            : h(React.Fragment, { key: index }, part.text));
          const clearSearch = () => {
            searchSeqRef.current += 1;
            setSearchText("");
            setSearchState({ query: "", status: "idle", items: [], total: 0, terms: [], error: "" });
          };
          const openSearchResult = (row) => {
            jumpPage(row.slug, row.view);
          };
          const searchForm = h("form", {
            className: "clp-search", role: "search",
            onSubmit: (event) => { event.preventDefault(); if (searchQuery) setSearchNonce((n) => n + 1); },
          },
            h("div", { className: "clp-search-field" },
              h("span", { className: "clp-search-icon", "aria-hidden": "true" }, h(Icon, { name: "search", size: 15 })),
              h("input", {
                className: "clp-search-input", type: "search", value: searchText, maxLength: 160, autoComplete: "off", spellCheck: false,
                placeholder: t("搜索标题、标签、slug 或正文…"), "aria-label": t("搜索知识页"), "aria-controls": "clp-search-results",
                onChange: (event) => setSearchText(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === "Escape" && searchText !== "") {
                    event.preventDefault();
                    event.stopPropagation();
                    clearSearch();
                  }
                },
              }),
              searchText !== "" ? h("button", { type: "button", className: "clp-search-clear", "aria-label": t("清空搜索"), title: t("清空搜索"), onClick: clearSearch }, "×") : null),
            h("button", { type: "submit", className: "clp-btn clp-search-submit" }, t("搜索")));
          let searchResultsView = null;
          if (searchActive) {
            const statusTitle = searchLoading ? t("正在查找「{0}」…", [searchQuery]) : searchError ? t("搜索没有完成") : searchState.total > 0 ? t("找到 {0} 条匹配结果", [searchState.total]) : t("搜索「{0}」", [searchQuery]);
            const resultRows = searchLoading || searchError || searchState.total === 0 ? null : h(React.Fragment, null,
              h("div", { className: "clp-search-card", role: "list" }, searchState.items.map((row) => {
                const isDraft = row.view === "draft";
                const badges = [];
                if (isDraft) {
                  badges.push(h("span", { key: "status", className: "clp-pill clp-pill-warm" }, t("待审草稿")));
                  badges.push(h("span", { key: "kind", className: "clp-pill clp-pill-neutral" }, row.hasPublished ? t("已发布页的新草稿") : t("新页面")));
                } else {
                  badges.push(h("span", { key: "status", className: "clp-pill clp-pill-mint" }, t("已发布")));
                  if (row.hasDraft) badges.push(h("span", { key: "kind", className: "clp-pill clp-pill-neutral" }, t("另有待审草稿")));
                }
                const tags = Array.isArray(row.tags) ? row.tags.filter(Boolean) : [];
                const matchedFields = Array.isArray(row.matchedFields) ? row.matchedFields : [];
                const updated = row.updatedAt ?? "";
                const title = row.title ?? row.slug;
                return h("article", { key: row.slug + "@" + row.view, className: "clp-search-item", role: "listitem" },
                  h("button", { type: "button", className: "clp-search-row", "data-slug": row.slug, "data-view": row.view, "aria-label": t("打开《{0}》", [title]), onClick: () => openSearchResult(row) },
                    h("span", { className: "clp-glyph clp-search-glyph", "aria-hidden": "true" }, clpGlyph(title)),
                    h("span", { className: "clp-search-main" },
                      h("span", { className: "clp-search-titleline" }, h("span", { className: "clp-search-title", title }, highlightSearch(title)), ...badges),
                      tags.length ? h("span", { className: "clp-search-tags" }, tags.map((tag, index) => h("span", { key: index, className: "clp-search-tag" }, h("span", { "aria-hidden": "true" }, "#"), highlightSearch(tag)))) : null,
                      h("span", { className: "clp-search-snippet" }, highlightSearch(row.snippet || t("这一页还没有可检索的正文。"))),
                      h("span", { className: "clp-search-sub" },
                        h("span", { className: "clp-slug" }, highlightSearch(row.slug)),
                        updated ? h("span", { className: "clp-meta-sep", "aria-hidden": "true" }) : null,
                        updated ? h("span", { title: fmtTime(updated) }, t("更新于 {0}", [clpShortTime(updated, true)])) : null,
                        matchedFields.length ? h("span", { className: "clp-search-fields" }, t("命中：{0}", [matchedFields.map((field) => searchFieldLabels[field] ?? field).join(" · ")])) : null)),
                    h("span", { className: "clp-search-chev", "aria-hidden": "true" }, h(Icon, { name: "expand", size: 15 }))));
              })),
              searchState.total > searchState.items.length ? h("p", { className: "clp-search-more" }, t("已显示前 {0} 条，共 {1} 条；可以换更具体的关键词。", [searchState.items.length, searchState.total])) : null);
            searchResultsView = h("section", { className: "clp-search-results", id: "clp-search-results", role: "status", "aria-live": "polite", "aria-label": t("知识页搜索结果") },
              h("div", { className: "clp-search-results-head" },
                h("strong", null, statusTitle),
                h("span", { className: "clp-search-scope" }, t("已发布页 + 待审草稿 · 按字面匹配"))),
              searchLoading ? h("div", { className: "clp-search-state" }, t("正在查标题、标签、slug 和正文…")) : null,
              searchError ? h("div", { className: "clp-search-state is-error" },
                h("strong", null, t("暂时无法搜索")), h("span", null, searchError),
                h("div", null, h("button", { type: "button", className: "clp-btn clp-btn-sm", onClick: () => setSearchNonce((n) => n + 1) }, t("重试")))) : null,
              !searchLoading && !searchError && searchState.total === 0 ? h("div", { className: "clp-search-empty" },
                h("strong", null, t("没有找到匹配的知识页")),
                h("p", null, t("换个关键词或缩短一些试试；这里只查标题、标签、slug 和当前已发布、待审草稿的正文，不搜旧修订。"))) : null,
              resultRows);
          }
          const draftsBlock = draftRows.length > 0 ? h("section", { "aria-label": t("待你过目的草稿") },
            h("div", { className: "clp-section-head", style: { marginBottom: 10 } },
              h("h2", null, t("待你过目")),
              h("span", { className: "clp-count-badge is-warm" }, t("{0} 篇草稿", [draftTotal])),
              h("span", { className: "clp-section-note" }, t("发布前，先给你看草稿"))),
            h("div", { className: "clp-drafts" }, draftRows.map((page) => {
              const open = openDraft === page.slug;
              const isNew = page.draft === true;
              const name = page.draftTitle ?? page.title ?? page.slug;
              const updated = page.draftUpdatedAt ?? page.updatedAt ?? "";
              return h("article", { key: page.slug, className: "clp-draft" + (open ? " is-open" : ""), "data-draft": page.slug },
                h("button", {
                  type: "button", className: "clp-draft-head", "data-draft-slug": page.slug,
                  "aria-label": isNew ? t("查看草稿《{0}》全文（待审新草稿）", [name]) : t("查看草稿《{0}》全文（待审页面更新草稿）", [name]),
                  onClick: () => jumpPage(page.slug, "draft"),
                },
                  h("span", { className: "clp-draft-glyph" }, h(Icon, { name: "spark", size: 16 })),
                  h("span", { className: "clp-draft-copy" },
                    h("span", { className: "clp-draft-topline" }, h("span", { className: "clp-pill clp-pill-warm" }, t("待你过目")), h("span", { className: "clp-pill clp-pill-neutral" }, t("草稿 · 未发布"))),
                    h("span", { className: "clp-draft-title" }, name),
                    h("span", { className: "clp-draft-meta", title: fmtTime(updated) }, isNew ? t("新草稿 · 更新于 {0} · 尚未发布", [clpShortTime(updated, true)]) : t("页面更新草稿 · 更新于 {0} · 原页已发布", [clpShortTime(updated, true)]))),
                  h("span", { className: "clp-draft-side" }, h("span", { className: "clp-diff-badge" }, t("查看全文")), h("span", { className: "clp-chev" }, h(Icon, { name: "expand", size: 15 })))),
                h("div", { className: "clp-draft-body", id: "clp-draft-body-" + page.slug, "aria-hidden": open ? "false" : "true", inert: open ? undefined : "" },
                  h("div", { className: "clp-draft-inner" },
                    h("div", { className: "clp-draft-excerpt" }, h("p", { style: { margin: 0 } }, clpPreviewText(name, page.draftSummary || page.summary) || t("草稿暂时没有正文预览，可在对话里继续完善。"))),
                    h("div", { className: "clp-draft-notice" }, h("span", { className: "clp-notice-mark" }, "i"), h("span", null, isNew ? t("这是一张全新页面的草稿。发布后才会进入知识库、被引用并出现在关系视图。") : t("这是一张已发布页的新草稿。旧版继续在线；发布前不会替换原文，也不会改变现有关系。"))),
                    h("div", { className: "clp-draft-foot" },
                      h("span", { className: "clp-source-tag" }, h(Icon, { name: "book", size: 13 }), t("草稿只在对话里修改与发布 · 工作台只读预览")),
                      h("button", { type: "button", className: "clp-btn clp-btn-sm", tabIndex: open ? undefined : -1, onClick: () => draftPrompt(page) }, t("在对话里继续完善"), h(Icon, { name: "arrow", size: 13 }))))));
            }))) : null;
          const publishedBlock = h("section", { "aria-label": t("已发布的知识页") },
            h("div", { className: "clp-section-head", style: { marginBottom: 10 } },
              h("h2", null, t("已发布的知识页")),
              h("span", { className: "clp-count-badge" }, t("{0} 篇", [pageTotal])),
              h("span", { className: "clp-section-note" }, pagesSubset || t("按最近更新排序"))),
            h("div", { className: "clp-pages-card" }, publishedRows.length === 0
              ? h("div", { className: "clp-empty" }, h("strong", null, t("还没有已发布的知识页")), t("让 agent 和你一起把一段理解写成草稿，确认后再发布；它会出现在这里，也会成为知识关系的一部分。"))
              : publishedRows.map((page) => {
                  const inbound = incoming.get(page.slug)?.size ?? 0;
                  const outbound = outgoing.get(page.slug)?.size ?? 0;
                  return h("article", { key: page.slug, className: "clp-page-item" },
                    h("button", { type: "button", className: "clp-page-row", "data-slug": page.slug, "aria-label": t("查看《{0}》", [page.title ?? page.slug]), onClick: () => openPage(page) },
                      h("span", { className: "clp-glyph", "aria-hidden": "true" }, clpGlyph(page.title)),
                      h("span", { className: "clp-page-main" },
                        h("span", { className: "clp-page-heading" }, h("span", { className: "clp-page-title", title: page.title }, page.title ?? page.slug), h("span", { className: "clp-pill clp-pill-mint" }, t("已发布"))),
                        h("span", { className: "clp-page-preview" }, clpPreviewText(page.title, page.summary) || t("这一页还没有正文摘要。")),
                        h("span", { className: "clp-page-sub" }, h("span", { className: "clp-slug" }, page.slug), page.updatedAt ? h("span", { className: "clp-meta-sep", "aria-hidden": "true" }) : null, page.updatedAt ? h("span", { title: fmtTime(page.updatedAt) }, t("更新于 {0}", [clpShortTime(page.updatedAt, true)])) : null)),
                      h("span", { className: "clp-page-rel" },
                        h("span", { className: "clp-rel-chip", title: t("被其他已发布页引用") }, h("span", null, "↙"), t("被引"), h("strong", null, inbound)),
                        h("span", { className: "clp-rel-chip", title: t("正文里引用了其他已发布页") }, h("span", null, "↗"), t("出链"), h("strong", null, outbound))),
                      h("span", { className: "clp-page-chev", "aria-hidden": "true" }, h(Icon, { name: "expand", size: 15 }))));
                })),
            pagesSubset ? h("p", { className: "clp-reading-note" }, h("span", { className: "clp-foot-icon" }, "i"), h("span", null, pagesSubset)) : null);
          const listBody = h(React.Fragment, null,
            h("div", { className: "clp-root-panel" }, draftsBlock),
            h("div", { style: { height: 8 } }),
            publishedBlock);
          body = h(React.Fragment, null, searchForm, searchActive ? searchResultsView : listBody);
          return h("div", { className: "clp-root", "data-clp-view": "pages" },
            heroView,
            pagesSummary,
            tabsView(),
            body,
            h("p", { className: "clp-reading-note" }, h("span", { className: "clp-foot-icon" }, "i"), h("span", null, t("工作台只读呈现。起草、修订与发布，都在对话里由你确认后完成。"))));
        }

        if (tab === "relations") {
          if (!graphNodes.length) return h("div", { className: "clp-root", "data-clp-view": "relations" }, heroView, tabsView(), h("div", { className: "clp-pages-card" }, h("div", { className: "clp-empty" }, h("strong", null, t("还没有已发布页面，暂无关系图。")), t("先发布一页知识，它就会在这里出现。"))));
          const centerRect = CLP_CENTER;
          const centerPoint = { x: centerRect.left + centerRect.width / 2, y: centerRect.top + centerRect.height / 2, hw: centerRect.width / 2, hh: centerRect.height / 2 };
          const positions = {};
          drawnNeighbors.forEach((row, index) => { positions[row.slug] = CLP_SLOTS[drawnNeighbors.length]?.[index] ?? CLP_SLOTS[1][0]; });
          const p2 = (pt) => pt.x.toFixed(1) + " " + pt.y.toFixed(1);
          const edges = drawnNeighbors.map((row) => {
            const slot = positions[row.slug];
            const nr = { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2, hw: slot.width / 2, hh: slot.height / 2 };
            const cToN = clpEdge(centerPoint, nr, 5);
            const nToC = clpEdge(nr, centerPoint, 5);
            if (row.direction === "mutual") return h("path", { key: row.slug, className: "is-mutual", d: "M " + p2(cToN) + " L " + p2(nToC), markerStart: "url(#clp-arrow-mutual-start)", markerEnd: "url(#clp-arrow-mutual-end)" });
            if (row.direction === "out") return h("path", { key: row.slug, className: "is-single", d: "M " + p2(cToN) + " L " + p2(nToC), markerEnd: "url(#clp-arrow-single-end)" });
            return h("path", { key: row.slug, className: "is-single", d: "M " + p2(nToC) + " L " + p2(cToN), markerEnd: "url(#clp-arrow-single-end)" });
          });
          const focusSummary = clpPreviewText(focusNode.title, statePageBySlug.get(focusNode.slug)?.summary);
          const mapView = h("section", { className: "clp-map-card", "data-focus": focusNode.slug },
            h("div", { className: "clp-map-head" },
              h("div", null, h("h2", null, h("span", null, h(Icon, { name: "tree", size: 16 })), t("局部关系图")), h("p", { className: "clp-map-sub" }, t("从一篇出发，只看它和直接相连的一跳邻居。"))),
              h("div", { className: "clp-map-focusline" }, h("span", null, t("当前焦点"), h("strong", null, " ", focusNode.title ?? focusNode.slug)),
                focusNode.slug !== defaultFocusSlug ? h("button", { type: "button", className: "clp-map-reset", onClick: () => applyFocusTransition("reset-default") }, "↺ ", t("回到 {0}", [clpShortTitle(titleOf(defaultFocusSlug))])) : null)),
            h("div", { className: "clp-map-scroll", role: "region", "aria-label": t("局部关系图，可横向滚动"), tabIndex: 0 },
              h("div", { className: "clp-map-stage", role: "group", "aria-label": t("当前焦点：{0}。显示 {1} 个直接相连的一跳邻居。点击任一邻居可重新聚焦。", [focusNode.title ?? focusNode.slug, drawnNeighbors.length]) },
                h("span", { className: "clp-map-aura is-outer", "aria-hidden": "true" }),
                h("span", { className: "clp-map-aura", "aria-hidden": "true" }),
                h("svg", { className: "clp-map-edges", width: CLP_STAGE.width, height: CLP_STAGE.height, viewBox: "0 0 " + CLP_STAGE.width + " " + CLP_STAGE.height, "aria-hidden": "true", focusable: "false" },
                  h("defs", null,
                    h("marker", { id: "clp-arrow-mutual-end", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto" }, h("path", { d: "M 1 1.2 L 8.8 5 L 1 8.8", fill: "none", stroke: "var(--cl-accent)", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round" })),
                    h("marker", { id: "clp-arrow-mutual-start", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, h("path", { d: "M 1 1.2 L 8.8 5 L 1 8.8", fill: "none", stroke: "var(--cl-accent)", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round" })),
                    h("marker", { id: "clp-arrow-single-end", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto" }, h("path", { d: "M 1 1.2 L 8.8 5 L 1 8.8", fill: "none", stroke: "var(--clp-blue)", strokeWidth: 1.35, strokeLinecap: "round", strokeLinejoin: "round" }))),
                  edges),
                h("div", { className: "clp-map-center", role: "group", "aria-label": t("当前焦点 {0}", [focusNode.title ?? focusNode.slug]) },
                  h("span", { className: "clp-node-title", title: focusNode.title ?? focusNode.slug }, clpShortTitle(focusNode.title ?? focusNode.slug)),
                  h("span", { className: "clp-node-sub", title: focusSummary }, focusSummary || t("已发布的知识页"))),
                drawnNeighbors.map((row) => {
                  const slot = positions[row.slug];
                  const fullTitle = row.node.title ?? row.slug;
                  const summary = clpPreviewText(fullTitle, statePageBySlug.get(row.slug)?.summary);
                  return h("button", {
                    key: row.slug, type: "button", className: "clp-map-node", "data-node": row.slug,
                    title: t("聚焦 {0}", [fullTitle]), "aria-label": t("聚焦 {0}", [fullTitle]),
                    style: { left: slot.left + "px", top: slot.top + "px", width: slot.width + "px", height: slot.height + "px" },
                    onClick: () => setFocusSlug(row.slug),
                  },
                    h("span", { className: "clp-node-glyph", "aria-hidden": "true" }, clpGlyph(fullTitle)),
                    h("span", { className: "clp-node-copy" }, h("span", { className: "clp-node-title" }, clpShortTitle(fullTitle)), h("span", { className: "clp-node-sub" }, summary || t("已发布的知识页"))));
                })),
            h("div", { className: "clp-map-legend" },
              h("span", { className: "clp-legend-item" }, h("i", { className: "clp-legend-line is-mutual" }), t("互相引用（双向箭头）")),
              h("span", { className: "clp-legend-item" }, h("i", { className: "clp-legend-line is-single" }), t("单向链接（箭头指向被引用页）")),
              h("span", { className: "clp-legend-item" }, "◉ ", t("悬停高亮 · 点击任一页，以它为中心重看")),
              hiddenNeighborCount > 0 ? h("span", { className: "clp-legend-item" }, t("另有 {0} 个直接相连的页面，见下方完整文字关系", [hiddenNeighborCount])) : null,
              h("span", { className: "clp-legend-item clp-legend-spacer" }, h("span", { className: "clp-foot-icon" }, "i"), t("只画已发布页 · 草稿、建议、未解析链接不入图")))));
          const graphPageTotal = countOr(graphStats.pages, graphNodes.length);
          const graphSubset = previewSubset(graphNodes.length, graphPageTotal, "pages");
          const statPills = h("div", { className: "clp-fact-pills", "aria-label": t("知识关系统计") },
            [[t("{0} 篇已发布", [graphPageTotal]), null], [t("{0} 条知识链接", [linksTotal]), null], [t("{0} 个孤页", [countOr(graphStats.isolated, 0)]), null], [t("{0} 条未解析", [countOr(graphStats.unresolved, 0)]), null], [t("{0} 项健康提醒", [healthProblemCount]), null]].map(([text]) => h("span", { key: text, className: "clp-fact-pill" }, text))
            .concat(graphSubset ? [h("span", { key: "graph-subset", className: "clp-fact-pill is-warm", title: t("关系图当前只收到部分已发布页，统计仍用全量值") }, graphSubset)] : []));
          const maxHub = Math.max(1, ...hubs.map((hub) => hub.count));
          const healthSection = h("section", { className: "clp-related-card" },
            h("div", { className: "clp-related-head" }, h("span", { className: "clp-related-icon" }, "✓"), h("h3", null, t("有没有被落下的页面？")), h("span", { className: "clp-related-count" }, t("健康提醒 {0}", [healthProblemCount]))),
            healthProblemCount === 0
              ? h("div", { className: "clp-health-ok" }, h("span", { className: "clp-health-check" }, "✓"), h("span", null, h("strong", null, t("没有孤页，也没有未解析的链接。")), h("br"), t("每一篇已发布页都至少有一条连接。需要留意的页面会单独列在这里，不混进正式关系。")))
              : h("div", null,
                  h("p", { className: "clp-related-desc" }, t("有些地方值得回去看一眼；提醒只列出来，不会自动改页面。")),
                  healthProblemCount > 0 && healthTotals ? h("ul", { className: "clp-health-issue-list" },
                    [["orphanPages", t("孤页")], ["brokenLinks", t("断链")], ["stalePages", t("久未更新")], ["orphanCards", t("孤儿卡")], ["projectionMissing", t("投影缺失")], ["projectionOutdated", t("投影过期")], ["projectionStale", t("投影残留")], ["projectionRootMissing", t("根脚手架缺失")]].map(([key, label]) => Number(healthTotals[key] ?? 0) > 0 ? h("li", { key }, label + " · " + Number(healthTotals[key])) : null)) : null,
                  h("button", { type: "button", className: "clp-btn clp-btn-sm", style: { marginTop: 10 }, onClick: () => setTab("health") }, t("去健康页看看"), h(Icon, { name: "arrow", size: 12 }))));
          const relationsText = h(React.Fragment, null,
            h("div", { className: "clp-related-title" }, h("h2", null, t("不用看图，也能读懂的关系")), h("p", null, t("完整文字版：每一条都来自正文里的显式链接，不混入未链接建议。"))),
            h("div", { className: "clp-related-cols" },
              h("div", { className: "clp-related-stack" },
                h("section", { className: "clp-related-card" },
                  h("div", { className: "clp-related-head" }, h("span", { className: "clp-related-icon" }, "⇄"), h("h3", null, t("互相照亮")), h("span", { className: "clp-related-count" }, t("{0} 组互引", [mutualPairs.length]))),
                  h("p", { className: "clp-related-desc" }, t("两篇都在正文里提到了对方。读其中一篇时，另一篇也值得顺手打开。")),
                  mutualPairs.length === 0 ? h("p", { className: "clp-ctx-empty" }, t("还没有两篇已发布页在正文里互相引用。")) : h("div", { className: "clp-pair-list" },
                    mutualPairs.map(([a, b]) => h("div", { key: a + "|" + b, className: "clp-pair-row" },
                      h("span", { className: "clp-pair-mark", "aria-hidden": "true" }, "⇄"),
                      h("button", { type: "button", className: "clp-linkbtn", onClick: () => jumpPage(a) }, titleOf(a)),
                      h("span", { className: "clp-pair-dot", "aria-hidden": "true" }, "·"),
                      h("button", { type: "button", className: "clp-linkbtn is-accent", onClick: () => jumpPage(b) }, titleOf(b)))))),
                h("section", { className: "clp-related-card" },
                  h("div", { className: "clp-related-head" }, h("span", { className: "clp-related-icon" }, "▥"), h("h3", null, t("被引用最多")), h("span", { className: "clp-related-count" }, t("按被引次数"))),
                  h("p", { className: "clp-related-desc" }, t("数的是「其他已发布页的正文里有多少个链接指向它」；同一页多次提及只算一条链接。")),
                  hubs.length === 0 ? h("p", { className: "clp-ctx-empty" }, t("还没有页面被其他已发布页引用。")) : hubs.slice(0, 5).map((hub) => h("div", { key: hub.slug, className: "clp-hub-row" },
                    h("button", { type: "button", className: "clp-linkbtn", onClick: () => jumpPage(hub.slug) }, hub.title),
                    h("span", { className: "clp-hub-count" }, t("{0} 次", [hub.count])),
                    h("span", { className: "clp-hub-bar", "aria-hidden": "true" }, h("i", { style: { width: Math.max(4, Math.round(hub.count / maxHub * 100)) + "%" } })))))),
              h("div", { className: "clp-related-stack" },
                h("section", { className: "clp-related-card" },
                  h("div", { className: "clp-related-head" }, h("span", { className: "clp-related-icon" }, "↗"), h("h3", null, t("单向的提及")), h("span", { className: "clp-related-count" }, t("{0} 条单向", [singleEdges.length]))),
                  h("p", { className: "clp-related-desc" }, t("箭头从写下链接的页面指向被引用的页面。被提到一次，也已经是值得回看的线索。")),
                  singleEdges.length === 0 ? h("p", { className: "clp-ctx-empty" }, t("还没有单向的提及。")) : h("div", { className: "clp-single-list" },
                    singleEdges.map(([from, to]) => h("div", { key: from + "→" + to, className: "clp-single-row" },
                      h("span", { className: "clp-single-arrow", "aria-hidden": "true" }, "→"),
                      h("span", { className: "clp-single-copy" },
                        h("button", { type: "button", className: "clp-linkbtn", onClick: () => jumpPage(from) }, titleOf(from)),
                        h("span", { className: "clp-single-target" }, t("提到了"), " ", h("button", { type: "button", className: "clp-linkbtn is-accent", onClick: () => jumpPage(to) }, titleOf(to)))))))),
                healthSection)));
          return h("div", { className: "clp-root", "data-clp-view": "relations", "data-context": pageContextSlug ?? "" }, heroView, tabsView(), contextBar, statPills, mapView, relationsText,
            h("p", { className: "clp-related-foot" }, h("span", { className: "clp-foot-icon" }, "i"), h("span", null, t("真正的关系只来自已发布页的正文。想让两篇相连，就在正文里写下一个显式的 [[链接]]，或在对话里确认一次修订。"))));
        }

        // tab === "health"
        const bars = healthTotals ? [
          [t("孤儿页"), healthTotals.orphanPages ?? 0], [t("断链"), healthTotals.brokenLinks ?? 0], [t("久未更新"), healthTotals.stalePages ?? 0],
          [t("孤儿卡"), healthTotals.orphanCards ?? 0], [t("草稿"), healthTotals.drafts ?? 0], [t("投影缺失"), healthTotals.projectionMissing ?? 0],
          [t("投影过期"), healthTotals.projectionOutdated ?? 0], [t("投影残留"), healthTotals.projectionStale ?? 0],
        ] : [];
        const maxBar = Math.max(1, ...bars.map(([, count]) => count));
        const issueGroups = healthTotals ? [
          [t("孤页"), (health?.orphanPages ?? []).map((row) => row.title ?? row.slug), healthTotals.orphanPages],
          [t("断链"), (health?.brokenLinks ?? []).map((row) => (row.from?.slug ?? "?") + " → [[" + row.slug + "]]"), healthTotals.brokenLinks],
          [t("久未更新"), (health?.stalePages ?? []).map((row) => (row.title ?? row.slug) + "（" + relDay(row.updatedAt) + "）"), healthTotals.stalePages],
          [t("投影缺失"), (health?.projection?.missing ?? []).map((row) => row.path ?? row.slug), healthTotals.projectionMissing],
          [t("投影过期或被改"), (health?.projection?.outdated ?? []).map((row) => row.path ?? row.slug), healthTotals.projectionOutdated],
          [t("投影残留"), (health?.projection?.stale ?? []).map((row) => row.path ?? row.slug), healthTotals.projectionStale],
          [t("根脚手架缺失"), (health?.projection?.rootMissing ?? []), healthTotals.projectionRootMissing],
        ] : [];
        const healthPrompt = t("跑一下知识健康检查（cl_page_health），列出孤儿页、断链、久未更新页、没挂页的卡、待审草稿和磁盘投影（缺失/过期/已删残留/根脚手架），先问我整理哪一类；清理前先给我看清单和确认。");
        const contextInfo = pageContextSlug ? detail[pageContextSlug] : null;
        const contextHealthReady = Boolean(contextInfo && !contextInfo.error && contextInfo.sig === pagesSigRef.current);
        let contextHealthView = null;
        if (pageContextSlug) {
          const contextHealthKnown = contextHealthReady && Object.prototype.hasOwnProperty.call(contextInfo, "health");
          const focusHealth = contextHealthKnown ? contextInfo.health : null;
          let focusBody = null;
          if (!contextHealthReady) {
            focusBody = h("p", { className: "clp-page-health-loading" }, t("正在读取这篇的检查结果…"));
          } else if (!contextHealthKnown) {
            focusBody = h("div", { className: "clp-page-health-unpublished" },
              h("p", null, t("当前宿主版本暂不提供单页健康检查；下面仍保留全库健康概览。")),
              h("button", { type: "button", className: "clp-btn clp-btn-sm", onClick: () => jumpPage(pageContextSlug) }, t("回到《{0}》", [clpShortTitle(contextTitle)])));
          } else if (!focusHealth || focusHealth.published !== true) {
            focusBody = h("div", { className: "clp-page-health-unpublished" },
              h("p", null, t("这篇还是草稿，尚未发布。草稿不参与全库健康检查，也不会进入关系图或生成磁盘投影；发布后这里会给出这篇的检查结果。")),
              h("button", { type: "button", className: "clp-btn clp-btn-sm", onClick: () => jumpPage(pageContextSlug) }, t("回到《{0}》", [clpShortTitle(contextTitle)])));
          } else {
            const projection = focusHealth.projection ?? { state: "disabled", path: null, reason: null };
            const hasBroken = (focusHealth.brokenLinks ?? []).length > 0;
            const projectionTone = projection.state === "missing" || projection.state === "outdated" ? "warn" : projection.state === "disabled" ? "neutral" : "ok";
            const projectionTitle = projection.state === "synced" ? t("投影已同步")
              : projection.state === "missing" ? t("投影缺失")
                : projection.state === "outdated" ? t("投影过期或被改") : t("未启用知识库投影");
            const projectionDetail = projection.state === "synced"
              ? t("已写入知识库投影：{0}", [projection.path])
              : projection.state === "missing" ? t("知识库目录已启用，但还没有写入投影文件：{0}", [projection.path])
                : projection.state === "outdated"
                  ? (projection.reason === "file-modified" ? t("投影文件与导出记录不一致，可能被手改或过期：{0}", [projection.path])
                    : projection.reason === "unmanifested" ? t("磁盘上有这个文件，但不在导出清单里：{0}", [projection.path])
                      : t("导出记录对应的是另一版页面：{0}", [projection.path]))
                  : t("还没有可用的知识库目录，投影检查暂未启用。");
            const updatedAt = focusHealth.updatedAt ? clpShortTime(focusHealth.updatedAt, true) : "";
            const facts = [
              { key: "orphan", tone: focusHealth.orphan ? "warn" : "ok", title: focusHealth.orphan ? t("孤儿页") : t("不是孤儿页"),
                detail: focusHealth.orphan
                  ? t("还没有挂卡，也没有其他已发布页在正文里引用它。")
                  : (focusHealth.counts.cards > 0 && focusHealth.counts.incoming > 0
                    ? t("已挂 {0} 张卡，被 {1} 篇已发布页在正文里提到。", [focusHealth.counts.cards, focusHealth.counts.incoming])
                    : focusHealth.counts.cards > 0 ? t("已挂 {0} 张卡，所以不算孤儿页；目前还没有其他已发布页引用它。", [focusHealth.counts.cards])
                      : t("已有 {0} 篇已发布页在正文里提到它，所以不算孤儿页。", [focusHealth.counts.incoming])) },
              { key: "broken", tone: hasBroken ? "warn" : "ok", title: hasBroken ? t("有 {0} 条未解析链接", [focusHealth.brokenLinks.length]) : t("没有断链"),
                detail: hasBroken ? t("这些链接还找不到已发布页：{0}", [focusHealth.brokenLinks.map((item) => "[[" + item + "]]").join(" · ")]) : t("正文里引用的链接都能找到已发布页。") },
              { key: "stale", tone: focusHealth.stale ? "warn" : "ok", title: focusHealth.stale ? t("久未更新") : t("没有标记为久未更新"),
                detail: updatedAt
                  ? (focusHealth.stale ? t("上次更新于 {0}，已超过 {1} 天的检查线。", [updatedAt, focusHealth.staleDays]) : t("上次更新于 {0}，在 {1} 天的检查线内。", [updatedAt, focusHealth.staleDays]))
                  : t("这篇没有可用的更新时间，未能按久未更新规则判断。") },
              { key: "projection", tone: projectionTone, title: projectionTitle, detail: projectionDetail },
            ];
            const problemCount = focusHealth.problemCount ?? 0;
            focusBody = h(React.Fragment, null,
              h("div", { className: "clp-page-health-head" },
                h("div", { className: "clp-page-health-copy" },
                  h("div", { className: "clp-page-health-kicker" }, t("当前知识页 · 只读检查")),
                  h("h2", null, t("《{0}》的健康", [focusHealth.title ?? contextTitle])),
                  h("p", null, t("检查的是这篇的已发布版本；结果只读，不会自动改页面或覆盖磁盘文件。"))),
                h("span", { className: "clp-page-health-verdict " + (problemCount > 0 ? "is-warn" : "is-ok") }, problemCount > 0 ? t("这篇有 {0} 项需要留意", [problemCount]) : t("这篇没有需要留意的地方"))),
              h("div", { className: "clp-page-health-grid", role: "list", "aria-label": t("《{0}》的逐项健康结果", [focusHealth.title ?? contextTitle]) },
                facts.map((fact) => h("div", { key: fact.key, className: "clp-page-health-fact is-" + fact.tone, role: "listitem" },
                  h("span", { className: "clp-page-health-mark", "aria-hidden": "true" }, fact.tone === "ok" ? "✓" : fact.tone === "warn" ? "!" : "·"),
                  h("div", null, h("strong", null, fact.title), h("p", null, fact.detail))))),
              h("div", { className: "clp-page-health-foot" },
                h("span", null, t("正文出链 {0} · 被引 {1} · 关联卡 {2}", [focusHealth.counts.outgoing ?? 0, focusHealth.counts.incoming ?? 0, focusHealth.counts.cards ?? 0])),
                focusHealth.counts.hasDraft ? h("span", { className: "clp-page-health-draft" }, t("另有新版草稿等待过目；上面的检查仍针对已发布版本。")) : null,
                h("button", { type: "button", className: "clp-btn clp-btn-sm", onClick: () => jumpPage(pageContextSlug) }, t("回到《{0}》", [clpShortTitle(contextTitle)]))));
          }
          contextHealthView = h("section", { className: "clp-health-card clp-page-health-card", "data-health-context": pageContextSlug }, focusBody);
        }
        return h("div", { className: "clp-root", "data-clp-view": "health", "data-context": pageContextSlug ?? "" }, heroView, tabsView(), contextBar, contextHealthView,
          h("section", { className: "clp-health-card" },
            healthTotals ? h(React.Fragment, null,
              h("h2", null, t("知识健康检查")),
              h("p", null, t("只统计当前项目的已发布页，不含待审草稿；「草稿」单列供参考，不计入健康提醒。")),
              h("p", { style: { marginTop: 3 } }, t("健康提醒按问题项累计，同一页可能跨多类重复计入，所以不是页数。")),
              h("div", { className: "clp-hbars" }, bars.map(([label, count]) => h("div", { key: label, className: "clp-hbar-row" + ((label === t("草稿") || label === t("投影过期")) ? " is-warm" : "") },
                h("span", null, label), h("span", { className: "clp-hbar-track", "aria-hidden": "true" }, h("i", { style: { width: (count > 0 ? Math.max(3, Math.round(count / maxBar * 100)) : 0) + "%" } })), h("b", null, count)))),
              h("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12 } },
                h("span", { className: "clp-pill " + (healthProblemCount > 0 ? "clp-pill-warm" : "clp-pill-mint") }, healthProblemCount > 0 ? t("共有 {0} 项需要留意", [healthProblemCount]) : t("健康提醒 0 项")),
                h("button", { type: "button", className: "clp-btn clp-btn-sm clp-health-prompt", onClick: () => onCopy?.(healthPrompt) }, t("复制健康检查指令"))),
              issueGroups.some(([, rows]) => rows.length > 0) ? h("div", { className: "clp-health-details" },
                issueGroups.map(([label, rows, total]) => rows.length > 0 ? h("div", { key: label, className: "clp-health-detail" },
                  h("b", null, label + "："), rows.join(" · "),
                  rows.length < countOr(total, rows.length) ? h("span", { className: "clp-health-subset" }, previewSubset(rows.length, total, "issues")) : null) : null)) : null,
              data.ui?.debugUiLog === true && data.toolTrace && data.toolTrace.total > 0 ? h("div", { className: "clp-health-debug" },
                h("div", null, t("{0} 次调用 · 错误 {1} · 错误率 {2}% · p50 {3}ms · p95 {4}ms", [data.toolTrace.total ?? 0, data.toolTrace.errors ?? 0, Math.round((data.toolTrace.errorRate ?? 0) * 100), data.toolTrace.p50 ?? 0, data.toolTrace.p95 ?? 0])),
                (data.toolTrace.byCode ?? []).slice(0, 3).map((row) => h("div", { key: row.code }, row.code + " × " + row.count)),
                (data.toolTrace.byTool ?? []).slice(0, 4).map((row) => h("div", { key: row.tool }, row.tool + " × " + row.calls + (row.errors ? t("（错 {0}）", [row.errors]) : ""))),
                data.toolTrace.recentErrors?.slice(0, 3).map((row) => h("div", { key: String(row.at) + "-" + row.tool }, String(row.tool) + " · " + String(row.code ?? "E_UNKNOWN") + " · " + String(row.error ?? "").slice(0, 60))),
                h("div", null, t("每次工具调用落一行 trace，存在本工作区 runtime/ 下；只读。"))) : null)
            : h("div", { className: "clp-empty" }, h("strong", null, t("还没有健康检查数据。")), t("刷新一下，或让我在对话里跑一次知识健康检查。"))));
      }

      // ── 页面详情 ───────────────────────────────────────────────
      const slug = expanded;
      const pageSummary = pages.find((item) => item.slug === slug) ?? null;
      const currentView = clpResolvePageView(pageView, slug, pageSummary).view;
      const info = detail[slug];
      const ready = Boolean(info && !info.error && info.sig === pagesSigRef.current && info.view === currentView);
      const shownIsDraft = ready ? info.view === "draft" : currentView === "draft";
      const title = ready ? info.page.title : ((shownIsDraft ? (pageSummary?.draftTitle ?? pageSummary?.title) : pageSummary?.title) ?? slug);
      const pageHasDraft = pageSummary?.hasDraft === true && pageSummary?.draft !== true;
      const currentRevision = ready ? (info.page.revision ?? 1) : null;
      const detailHeader = h("div", { className: "clp-detail-head" },
        h("button", { type: "button", className: "clp-back", onClick: () => { setExpanded(null); setShowAllContext(false); setShowRevisions(false); } }, h(Icon, { name: "collapse", size: 13 }), t("返回知识库")),
        h("div", { className: "clp-title-row" },
          h("div", { className: "clp-title-wrap" },
            h("span", { className: "clp-glyph clp-detail-glyph", "aria-hidden": "true" }, clpGlyph(title)),
            h("div", { className: "clp-detail-titlebox" },
              h("h1", null, title),
              h("div", { className: "clp-detail-meta" },
                h("span", { className: "clp-pill " + (shownIsDraft ? "clp-pill-warm" : "clp-pill-mint") }, shownIsDraft ? t("草稿预览") : t("已发布")),
                h("span", { className: "clp-slug" }, info?.page?.slug ?? slug),
                shownIsDraft ? h("span", null, t("尚未发布")) : null,
                ready && info.page.updatedAt ? h("span", { title: fmtTime(info.page.updatedAt) }, shownIsDraft ? t("草稿更新于 {0}", [clpShortTime(info.page.updatedAt)]) : t("最近修订 {0}", [clpShortTime(info.page.updatedAt)])) : null,
                pageHasDraft && !shownIsDraft ? h("span", { className: "clp-pill clp-pill-warm" }, t("有新版等待过目")) : null))),
          h("div", { className: "clp-detail-actions" },
            ready ? h("button", { type: "button", className: "clp-btn clp-btn-sm", disabled: busy[slug] === "export", onClick: () => exportPage(slug) }, h(Icon, { name: "layers", size: 13 }), busy[slug] === "export" ? t("导出中…") : t("导出这页")) : null,
            ready ? h("button", { type: "button", className: "clp-btn clp-btn-sm clp-btn-primary", onClick: () => (shownIsDraft ? draftPrompt(info.page, slug) : editPrompt(info, slug)) }, h(Icon, { name: "book", size: 13 }), shownIsDraft ? t("在对话里继续完善") : t("在对话里改这篇")) : null)),
        pageHasDraft ? h("div", { style: { display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" } },
          h("div", { className: "clp-tabs", role: "group", "aria-label": t("选择查看版本") },
            [["published", t("已发布")], ["draft", t("草稿（新）")]].map(([key, label]) => h("button", { key, type: "button", "data-on": currentView === key ? "1" : "0", "aria-pressed": currentView === key ? "true" : "false", onClick: () => switchView(slug, key) }, label))),
          h("span", { className: "clp-preview-note" }, t("旧版继续在线；发布前不会替换原文，也不会改变现有关系。"))) : null);

      const renderArticle = () => {
        if (!ready) {
          if (info?.error) return h("div", { className: "clp-reading-loading" }, t("正文没加载出来，点「重试」再试一次。"), " ", h("button", { type: "button", className: "clp-btn clp-btn-sm", onClick: () => loadDetail(slug, currentView) }, t("重试")));
          return h("div", { className: "clp-reading-loading" }, t("正文加载中…"));
        }
        const shown = info.page;
        const links = Array.isArray(shown.links) ? shown.links : [];
        const backlinks = Array.isArray(shown.backlinks) ? shown.backlinks : [];
        const visibleLinks = showAllContext ? links : links.slice(0, 3);
        const visibleBacklinks = showAllContext ? backlinks : backlinks.slice(0, 3);
        const hiddenContext = Math.max(0, links.length - 3) + Math.max(0, backlinks.length - 3);
        const relatedIdeas = (Array.isArray(info.ideas) ? info.ideas : []).filter((idea) => idea && idea.status === "open" && idea.title && Array.isArray(idea.matchedKeywords) && idea.matchedKeywords.length > 0).slice(0, 2);
        const storedRevisions = Array.isArray(info.revisions) ? info.revisions.filter((row) => row && Number.isFinite(Number(row.revision))) : [];
        const currentRow = { revision: currentRevision ?? shown.revision ?? 1, title: shown.title, at: shown.updatedAt, body: shown.body, status: shown.status ?? (shownIsDraft ? "draft" : "published"), current: true };
        const historyRows = clpRevisionChain(currentRow, storedRevisions);
        const revLabel = (row) => {
          switch (clpRevisionKind(row)) {
            case "current": return t("修订 {0} · 当前", [row.revision]);
            case "draft": return t("修订 {0} · 草稿快照", [row.revision]);
            case "unpublished": return t("修订 {0} · 未发布快照", [row.revision]);
            case "first-published": return t("修订 1 · 首次发布");
            case "published": return t("修订 {0} · 已发布历史", [row.revision]);
            default: return t("修订 {0} · 历史版本", [row.revision]);
          }
        };
        const totalRevisions = Math.max(Number(currentRevision) || 1, ...storedRevisions.map((row) => Number(row.revision) || 1));
        const nodes = [];
        if (shownIsDraft) {
          nodes.push(h("div", { className: "clp-draft-banner" },
            h("span", { className: "clp-notice-mark" }, "i"),
            h("span", null, t("草稿预览，尚未发布。下面的正文是待确认的新内容；发布前请以旧版为准。"))));
        }
        nodes.push(h("div", { className: "clp-reading" },
          h(MdBody, { text: shown.body ?? "", cwd: uiCwd, title: shown.title, onOpenPage: (target) => jumpPage(target) })));

        if (links.length > 0) {
          const chips = links.map((link) => h("button", {
            key: link.slug, type: "button", className: "clp-sourcechip",
            onClick: () => jumpPage(link.slug),
          }, h("span", { className: "clp-source-doc" }, "▤"), link.title ?? link.slug));
          nodes.push(h("section", { className: "clp-article-segment", "aria-label": t("正文引用出处") },
            h("div", { className: "clp-seg-kicker" }, t("出处 · 正文引用")),
            h("div", { className: "clp-seg-head" },
              h("h2", null, t("这篇从哪些内容出发")),
              h("span", { className: "clp-scope-note" }, "↗ ", t("正文里的显式链接"))),
            h("div", { className: "clp-sourcechips" }, chips,
              h("span", { className: "clp-source-count" }, t("{0} 篇都已发布", [links.length])))));
        }

        if (links.length > 0 || backlinks.length > 0) {
          const linkButtons = visibleLinks.map((link) => h("button", {
            key: link.slug, type: "button", className: "clp-ctx-item", onClick: () => jumpPage(link.slug),
          },
            h("span", { className: "clp-dir-mark" }, "↗"),
            h("span", { className: "clp-ctx-copy" },
              h("span", { className: "clp-ctx-title" }, link.title ?? link.slug),
              link.context ? h("p", { className: "clp-ctx-snippet" }, link.context) : null,
              h("span", { className: "clp-ctx-source" }, t("本篇引用了它 · 来自正文的显式链接"),
                h("span", { className: "clp-chev" }, h(Icon, { name: "expand", size: 9 }))))));
          const backlinkButtons = visibleBacklinks.map((item, index) => h("button", {
            key: (item.slug ?? "backlink") + "-" + index, type: "button", className: "clp-ctx-item",
            onClick: () => item.slug && jumpPage(item.slug),
          },
            h("span", { className: "clp-dir-mark is-blue" }, "↙"),
            h("span", { className: "clp-ctx-copy" },
              h("span", { className: "clp-ctx-title" }, item.title ?? item.slug ?? t("未命名页面")),
              item.context ? h("p", { className: "clp-ctx-snippet" }, item.context) : null,
              h("span", { className: "clp-ctx-source" }, t("引用了本篇 · 来自正文的显式链接"),
                h("span", { className: "clp-chev" }, h(Icon, { name: "expand", size: 9 }))))));
          const outgoing = links.length === 0
            ? h("p", { className: "clp-ctx-empty" }, t("这篇正文还没有引用其他已发布页。"))
            : h("div", { className: "clp-ctx-list" }, linkButtons);
          const incoming = backlinks.length === 0
            ? h("p", { className: "clp-ctx-empty" }, t("还没有其他已发布页在正文里提到这篇。"))
            : h("div", { className: "clp-ctx-list" }, backlinkButtons);
          let moreButton = null;
          if (hiddenContext > 0) {
            moreButton = h("button", {
              type: "button", className: "clp-more-context",
              "aria-expanded": showAllContext ? "true" : "false",
              onClick: () => setShowAllContext((value) => !value),
            },
              showAllContext ? t("收起其余提及") : t("展开其余 {0} 条提及", [hiddenContext]),
              h("span", { className: "clp-chev" + (showAllContext ? " is-open" : ""), style: { transform: showAllContext ? "rotate(90deg)" : "rotate(0deg)" } },
                h(Icon, { name: "expand", size: 11 })));
          }
          nodes.push(h("section", { className: "clp-article-segment", "aria-label": t("知识关系") },
            h("div", { className: "clp-seg-kicker" }, t("关系脉络 · 仅已发布页")),
            h("div", { className: "clp-seg-head" },
              h("h2", null, t("这篇知识，和谁相连")),
              h("span", { className: "clp-scope-note" }, h("span", { className: "clp-foot-icon" }, "i"), t("只展示正文中的显式提及"))),
            h("div", { className: "clp-context-cols" },
              h("div", { className: "clp-context-col" },
                h("div", { className: "clp-context-label" }, h("span", { className: "clp-dir-mark" }, "↗"), t("这篇引用了 {0} 篇 · 出链", [links.length])),
                outgoing),
              h("div", { className: "clp-context-col" },
                h("div", { className: "clp-context-label" }, h("span", { className: "clp-dir-mark is-blue" }, "↙"), t("有 {0} 篇提到了这篇 · 被引用", [backlinks.length])),
                incoming)),
            moreButton));
        }

        if (relatedIdeas.length > 0) {
          const ideaItems = relatedIdeas.map((idea) => {
            const evidenceWords = Array.isArray(idea.matchedPhrases) && idea.matchedPhrases.length > 0
              ? idea.matchedPhrases
              : (Array.isArray(idea.matchedKeywords) ? idea.matchedKeywords : []);
            return h("div", {
              key: idea.id ?? idea.title, className: "clp-suggestion-item",
            },
            h("p", { className: "clp-suggestion-title" }, h("strong", null, t("想法板里有一个还在验证的念头：")), "「" + idea.title + "」"),
            idea.body ? h("p", { className: "clp-suggestion-quote" }, h("mark", null, String(idea.body).slice(0, 180))) : null,
            evidenceWords.length > 0
              ? h("p", { className: "clp-suggestion-why" }, t("两边都提到了：{0}", [evidenceWords.map((word) => "「" + word + "」").join(" ")]))
              : null,
            h("div", { className: "clp-suggestion-foot" },
              h("span", { className: "clp-not-relation" }, h("span", { className: "clp-pair-mark", style: { color: "var(--cl-faint)" } }, "↗"), t("未加入知识图谱 · 不计入链接")),
              h("button", { type: "button", className: "clp-btn clp-btn-quiet", onClick: () => ideaPrompt(title, idea) },
                t("在对话里聊聊这条线索"), h(Icon, { name: "arrow", size: 12 }))));
          });
          nodes.push(h("aside", { className: "clp-suggestions", "aria-label": t("也许还可以连到") },
            h("div", { className: "clp-suggestion-lead" },
              h("span", { className: "clp-suggestion-bulb" }, h(Icon, { name: "bulb", size: 14 })),
              h("div", null,
                h("div", { className: "clp-suggestion-heading" }, t("也许还可以连到…"), h("span", { className: "clp-pill clp-pill-warm" }, t("仅作线索"))),
                h("p", { className: "clp-suggestion-sub" }, t("这些是尚未写进正文的可能关联，只是提醒你回头看看，不会自动加入页面，也不会画进关系图。")))),
            h("div", { className: "clp-suggestion-list" }, ideaItems)));
        }

        const revisionItems = historyRows.map((row, index) => {
          const rowKey = String(row.revision) + "@" + String(row.at ?? index);
          const comparable = !row.current && typeof row.body === "string";
          // 历史快照存的是「被改写前」的正文；它天然与紧邻的更高一版对照，而不是一律对照当前版。
          const nextRow = historyRows[index - 1] ?? null;
          const nextRevision = Number(nextRow?.revision);
          const canCompare = comparable && Boolean(nextRow) && Number.isFinite(nextRevision) && nextRevision !== Number(row.revision);
          const picked = canCompare && revisionPick[slug] === rowKey;
          const diff = picked ? diffLines(row.body ?? "", nextRow.body ?? "") : [];
          // 只把「真有增删」的对比画成差异；全是上下文行时说明两版一致。
          const diffChanged = diff.some((line) => line.kind === "+" || line.kind === "-");
          return h("div", { key: rowKey, className: "clp-rev-entry" + (picked ? " is-picked" : ""), role: "listitem" },
            h("button", {
              type: "button", className: "clp-rev-item" + (picked ? " is-picked" : ""), disabled: !canCompare,
              "aria-expanded": canCompare ? (picked ? "true" : "false") : undefined,
              title: canCompare ? (picked ? t("收起旧正文与差异") : t("查看旧正文与下一版的差异")) : undefined,
              onClick: () => { if (canCompare) setRevisionPick((prev) => ({ ...prev, [slug]: picked ? null : rowKey })); },
            },
              h("span", { className: "clp-rev-version" }, revLabel(row)),
              h("span", { className: "clp-rev-summary" }, row.title || t("未命名修订"),
                canCompare ? h("small", { className: "clp-rev-cmp-hint" }, picked ? t("正在对照修订 {0}", [nextRevision]) : t("点开看旧正文与下一版的差异")) : null),
            h("span", { className: "clp-rev-when", title: fmtTime(row.at ?? "") }, clpShortTime(row.at ?? ""))),
            picked
              ? h("div", { className: "clp-rev-detail" },
                  h("div", { className: "clp-rev-detail-label" }, t("修订 {0} 的旧正文 · 只读", [row.revision])),
                  h("pre", { className: "clp-rev-oldbody" }, String(row.body ?? "")),
                  h("div", { className: "clp-rev-detail-label" }, t("从修订 {0} 到修订 {1} 的变化", [row.revision, nextRevision])),
                  diffChanged
                    ? h("div", { className: "cl-diff clp-rev-diff" }, diff.map((line, lineIndex) =>
                        h("div", { key: lineIndex, className: "cl-diff-line " + (line.kind === "+" ? "add" : line.kind === "-" ? "del" : "") },
                          h("span", { className: "cl-diff-mark" }, line.kind === " " ? "" : line.kind),
                          h("span", null, line.text || " "))))
                    : h("div", { className: "clp-diff-same" }, t("两版正文一致，没有差异。")))
              : null);
        });
        nodes.push(h("section", { className: "clp-revisions", "aria-label": t("修订记录") },
          h("div", { className: "clp-rev-row" },
            h("span", { className: "clp-rev-mark", "aria-hidden": "true" }, "↺"),
            h("div", { className: "clp-rev-copy" },
              h("div", { className: "clp-rev-title" }, t("修订记录")),
              h("div", { className: "clp-rev-desc" }, shownIsDraft
                ? t("当前是草稿第 {0} 次修订 · 草稿更新于 {1} · 修改前的内容仍然保留", [currentRevision ?? 1, clpShortTime(shown.updatedAt)])
                : t("当前是第 {0} 次修订 · 最近修订 {1} · 修改前的内容仍然保留", [currentRevision ?? 1, clpShortTime(shown.updatedAt)]))),
            h("span", { className: "clp-rev-count" }, t("{0} 次修订", [totalRevisions])),
            h("button", {
              type: "button", className: "clp-btn clp-btn-sm clp-rev-toggle",
              "aria-expanded": showRevisions ? "true" : "false", onClick: () => setShowRevisions((value) => !value),
            }, showRevisions ? t("收起修订历史") : t("查看修订历史"),
              h("span", { className: "clp-chev" + (showRevisions ? " is-open" : "") }, h(Icon, { name: "expand", size: 11 })))),
          showRevisions ? h("div", { className: "clp-rev-history" },
            h("div", { className: "clp-rev-list", role: "list" }, revisionItems)) : null));
        return h(React.Fragment, null, ...nodes);
      };

      return h("div", { className: "clp-root", "data-clp-view": "detail", "data-slug": slug },
        detailHeader,
        tabsView(),
        h("article", { className: "clp-article" }, h("div", { className: "clp-article-inner" }, renderArticle())),
        h("p", { className: "clp-reading-note" }, h("span", { className: "clp-foot-icon" }, "i"), h("span", null, t("正文只读展示。草稿、修订建议与关系确认，都在对话里由你决定。"))));
    }


    function ScreenErrors({ data, onFill }) {
      const errors = data.errors ?? { total: 0, byType: {}, byTag: {}, recent: [] };
      const total = errors.total ?? 0;
      const windowDays = typeof errors.windowDays === "number" && Number.isFinite(errors.windowDays) ? errors.windowDays : 30;
      const shortRange = windowDays === 1 ? t("近 1 天") : t("近 {0} 天", [windowDays]);
      const rangeText = windowDays === 1 ? t("最近 1 天") : t("最近 {0} 天", [windowDays]);
      const shakyText = total === 1 ? t("1 次想再确认") : t("{0} 次想再确认", [total]);
      const recent = errors.recent ?? [];
      const typeEntries = Object.entries(errors.byType ?? {});
      const tagEntries = Object.entries(errors.byTag ?? {}).slice(0, 8);
      const byCard = new Map((errors.byCard ?? []).map((row) => [row.cardId, row]));
      const trend = errors.trend ?? {};
      const last7 = trend.last7 ?? 0;
      const prev7 = trend.prev7 ?? 0;
      return h(
        "div",
        null,
        h(Hero, {
          kicker: t("常回看 · {0}", [shortRange]),
          title: total > 0 ? t("{0}有 {1}", [rangeText, shakyText]) : t("{0}没有想再确认的记录", [rangeText]),
          sub: t("看看最近常回看的回忆线索与卡片，只陈述回忆次数；在对话里继续回忆会慢慢积累。"),
          actions: [
            h(Btn, { key: "weak", variant: "primary", icon: "spark", onClick: () => onFill?.(t("从最近常回看的内容里取 5 张")) }, t("再看几张")),
            h(Btn, { key: "week", variant: "ghost", icon: "chart", onClick: () => onFill?.(t("这周怎么样？帮我看看周报")) }, t("看这周节奏")),
          ],
          stats: [
            [t("{0}想再确认", [shortRange]), total],
            [t("最近 7 天"), last7],
            [t("前 7 天"), prev7],
            [t("涉及卡片"), (errors.byCard ?? []).length],
          ],
        }),
        h(
          Card,
          null,
          Kicker({ children: t("回忆线索与标签") }),
          typeEntries.length
            ? h("div", null,
                h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 } },
                  typeEntries.map(([type, count]) => h(Chip, { key: type, tone: "warm" }, `${type} × ${count}`))),
                h(StackBar, { items: typeEntries.map(([type, count]) => [type, count]), title: t("回忆线索") }),
                h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 6 } },
                  t("回忆线索按想再确认的记录计：每条记录至多一个回忆线索，未标注的按未知处理、不推断。")))
            : h("div", { className: "cl-faint", style: { fontSize: 12, marginTop: 6 } },
                total > 0
                  ? t("这些想再确认的记录都没有标注回忆线索，按未知处理、不推断；标签、趋势和建议仍照常统计。")
                  : t("继续按自己的节奏走就好；记录会慢慢积累起来。")),
          tagEntries.length
            ? h("div", null,
                h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 10 } },
                  t("标签命中率：以 {0} 条想再确认的记录为分母；同一张卡的多个标签各命中一次，合计可超过 100%，不是构成比。", [total])),
                h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 } },
                  tagEntries.map(([tag, count]) => h(Chip, { key: tag }, t("#{0} · {1}% 命中（{2} 次）", [tag, total > 0 ? Math.round((count / total) * 100) : 0, count])))))
            : total > 0
              ? h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 10 } }, t("这些想再确认的记录对应的卡片没有标签。"))
              : null,
        ),
        h(
          Card,
          null,
          Kicker({ children: t("最近想再确认的几张") }),
          recent.length < total
            ? h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } }, t("仅显示 {0} / 共 {1} 条", [recent.length, total]))
            : null,
          recent.length === 0
            ? h("div", { className: "cl-empty" }, t("还没有记录。"))
            : h("ul", { className: "cl-list" },
                recent.map((item, index) =>
                  h(ExpandableListRow, { key: item.cardId + index, item },
                    h("div", null,
                      h("div", { style: { fontSize: 12.5 } }, item.front),
                      h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 2 } },
                        [
                          item.errorType,
                          ...(item.tags ?? []).slice(0, 3).map((tag) => `#${tag}`),
                          byCard.get(item.cardId) ? t("×{0} · 上次 {1}", [byCard.get(item.cardId).count, relDay(byCard.get(item.cardId).lastAt)]) : null,
                        ].filter(Boolean).join(" · ")))))),
          errors.nextStep
            ? h("div", { className: "cl-muted", style: { fontSize: 12.5, marginTop: 8 } }, t("下一步：{0}", [t(errors.nextStep)]))
            : null,
        ),
      );
    }

    function localizeRec(line) {
      const text = String(line ?? "");
      if (text.startsWith("这周还没复习")) return t("这周还没复习；从 3 张该复习的卡开始就够了。");
      if (text.startsWith("这周没有特别反复回看的主题")) return t("这周没有特别反复回看的主题；按自己的节奏来就好。");
      const match = /「(.+?)」/.exec(text);
      if (text.startsWith("这周你常回看") && match) return t("这周你常回看「{0}」；想的话，下周也可以再翻翻这些内容。", [match[1]]);
      return text;
    }

    function ScreenTrends({ data, onFill }) {
      const weekly = data.weekly ?? { days: [], totals: {}, weakTags: [], recommendations: [] };
      const days = weekly.days ?? [];
      const max = Math.max(1, ...days.flatMap((day) => [day.learned ?? 0, day.reviewedOnly ?? 0]));
      const totals = weekly.totals ?? {};
      const [heatHover, setHeatHover] = useState(null);
      const heatMax = Math.max(1, ...(data.history ?? []).map((item) => item.count));
      return h(
        "div",
        null,
        h(Hero, {
          kicker: t("趋势"),
          title: t("学习节奏"),
          sub: t("按天看近 7 天与最近 28 天的学习、复习节奏；近 7 天每组柱是当天各自去重卡数（左右可重叠，不相加），近 28 天色块是当天的回忆记录次数。"),
          actions: [
            h(Btn, { key: "errors", variant: "primary", icon: "alert", onClick: () => onFill?.(t("我想回看最近常想起来的内容")) }, t("去回看")),
            h(Btn, { key: "stage", variant: "ghost", icon: "chart", onClick: () => onFill?.("这阵子学得怎么样") }, t("阶段回顾")),
          ],
          stats: [
            [t("近 7 天学习（次）"), totals.learnedReviews ?? 0],
            [t("近 7 天复习（次）"), totals.reviews ?? 0],
            [t("近 7 天新增（张）"), totals.newCards ?? 0],
            [t("近 7 天涉及卡片（张）"), totals.allCards ?? totals.cards ?? 0],
          ],
        }),
        h(
          Card,
          null,
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline" } },
            h(Kicker, null, t("近 7 天")),
            h("span", { className: "cl-faint cl-mono", style: { fontSize: 11 } }, t("学习 {0} 次 · 复习 {1} 次 · 新卡 {2} 张", [weekly.totals?.learnedReviews ?? 0, weekly.totals?.reviews ?? 0, weekly.totals?.newCards ?? 0]))),
          h("div", { className: "cl-sub" }, t("按天看节奏：每组左柱是当天学习去重张数，右柱是当天复习去重张数；同一张卡两组可各计一次，不能相加当总数；空白是休息日。")),
          h("div", { style: { display: "flex", gap: 12, alignItems: "center", fontSize: 11, margin: "8px 0 2px" } },
            h("span", { className: "cl-faint" }, h("span", { className: "cl-bar-dot is-learn" }), t("学习")),
            h("span", { className: "cl-faint" }, h("span", { className: "cl-bar-dot is-review" }), t("复习"))),
          h("div", { className: "cl-bars cl-bars-split" },
            days.map((day) => {
              const learned = day.learned ?? 0;
              const reviewed = day.reviewedOnly ?? 0;
              return h("div", { key: day.date },
                h("div", { className: "cl-bar-pair" },
                  h("i", { className: "is-learn", title: t("学习 {0} 张（当天去重）", [learned]), style: { height: Math.max(3, Math.round((learned / max) * 72)), opacity: learned ? 1 : 0.18 } }),
                  h("i", { className: "is-review", title: t("复习 {0} 张（当天去重）", [reviewed]), style: { height: Math.max(3, Math.round((reviewed / max) * 72)), opacity: reviewed ? 1 : 0.18 } })),
                h("span", { className: "cl-faint cl-mono", style: { fontSize: 9.5 } }, `${learned} · ${reviewed}`),
                h("span", { className: "cl-faint", style: { fontSize: 10 } }, (day.date ?? "").slice(5)));
            })),
          (data.history ?? []).length > 0
            ? h("div", null,
                h("div", { className: "cl-heat" },
                  (data.history ?? []).map((day) => h("i", {
                    key: day.date,
                    title: t("{0} · 回忆记录 {1} 次", [day.date, day.count]),
                    "data-date": day.date,
                    tabIndex: 0,
                    "aria-label": t("{0} · 回忆记录 {1} 次", [day.date, day.count]),
                    onMouseEnter: () => setHeatHover(day),
                    onMouseLeave: () => setHeatHover(null),
                    onFocus: () => setHeatHover(day),
                    onBlur: () => setHeatHover(null),
                    style: { "--d": String(Math.max(0.06, Math.min(1, day.count / heatMax))) },
                  }))),
                h("div", { className: "cl-faint", role: "status", "aria-live": "polite", style: { fontSize: 10.5, marginTop: 6, maxWidth: 336, marginLeft: "auto", marginRight: "auto", textAlign: "center" } }, heatHover ? t("{0} · 回忆记录 {1} 次", [heatHover.date, heatHover.count]) : t("最近 28 天 · 回忆记录次数：颜色越深，当天回忆记录越多")))
            : null,
          h("div", { className: "cl-muted", style: { fontSize: 12, marginTop: 8 } },
            t("本周（含今天）涉及 {0} 张去重卡 · 已收尾轮次 {1} 轮（含主动结束）", [weekly.totals?.allCards ?? weekly.totals?.cards ?? 0, weekly.totals?.sessions ?? 0])),
        ),
        h(
          Card,
          null,
          Kicker({ children: t("接下来可以怎么走") }),
          (weekly.weakTags ?? []).length === 0
            ? h("div", { className: "cl-faint", style: { fontSize: 12, marginTop: 6 } },
                (weekly.totals?.weakReviews ?? 0) > 0
                  ? t("这周有 {0} 次想再确认的回忆，但这些卡没有打标签。", [weekly.totals.weakReviews])
                  : t("这周还没有反复回看的主题。"))
            : h("div", null,
                h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0 4px" } },
                  (weekly.weakTags ?? []).map((item) => h(Chip, { key: item.tag, tone: "warm" }, `#${item.tag} × ${item.count}`))),
                h("div", { className: "cl-faint", style: { fontSize: 11, marginBottom: 8 } },
                  t("标签后的 × 次数是这些记录命中标签的次数：同一条记录可因多个标签各计一次，不是构成占比。"))),
          (weekly.recommendations ?? []).map((line, index) =>
            h("div", { key: index, className: "cl-muted", style: { fontSize: 12.5, padding: "3px 0 3px 16px", position: "relative" } },
              h("span", { style: { position: "absolute", left: 0, color: "var(--cl-accent)" } }, "·"), localizeRec(line))),
        )
      );
    }

    // BUG-154：切换会话/工作区时宿主会重新挂载面板；模块级缓存让重挂载的第一帧
    // 就沿用上次的项目与页面数据，不再先闪一帧「读取中…」和默认「启动」高亮。
    const wbStateCache = new Map();
    let wbLastState = null;
    const cacheLearningState = (key, entry) => {
      if (key) {
        wbStateCache.set(key, entry);
        if (wbStateCache.size > 12) {
          const oldest = wbStateCache.keys().next().value;
          if (oldest !== undefined) wbStateCache.delete(oldest);
        }
      }
      wbLastState = entry;
    };

    function useLearningState(explicitSessionId, notify, explicitCwd) {
      const hasExplicitSession = typeof explicitSessionId === "string" && explicitSessionId !== "";
      const initialSession = (() => {
        if (hasExplicitSession) return { sessionId: explicitSessionId, cwd: explicitCwd ?? null };
        try { return readSession(); } catch { return { sessionId: null }; }
      })();
      const initialKey = initialSession.sessionId ?? "";
      // 只复用同一会话的缓存；旧宿主没有显式会话时才允许用最近状态兜底，不能把旧会话状态闪给新会话。
      const seed = (initialKey && wbStateCache.get(initialKey)) || (hasExplicitSession ? null : wbLastState);
      const [state, setState] = useState(() => (
        seed?.state
          ? { loading: true, error: null, data: seed.state.data }
          : { loading: true, error: null, data: null }
      ));
      const [toast, setToast] = useState("");
      // 提示只有一条通道：Workbench 传进来就用它，否则退回 hook 自己的状态（全屏页仍能显示）。
      const raise = (message, ms) => {
        if (typeof notify === "function") { notify(message, ms); return; }
        setToast(message);
        setTimeout(() => setToast(""), ms ?? 2500);
      };

      const load = useCallback(async () => {
        setState((prev) => ({ ...prev, loading: true, error: null }));
        try {
          const session = typeof explicitSessionId === "string" && explicitSessionId !== ""
            ? { sessionId: explicitSessionId, cwd: explicitCwd ?? null }
            : readSession();
          uiLog("session", JSON.stringify(session) + " keys=" + Object.keys(sessionsService ?? {}).join(","));
          if (!session.sessionId) {
            try {
              const snap = sessionsService?.list?.getSnapshot?.();
              uiLog("session-snap", JSON.stringify(snap && Object.keys(snap)));
            } catch {}
          }
          const sessionId = typeof explicitSessionId === "string" && explicitSessionId !== ""
            ? explicitSessionId
            : session.sessionId;
          const response = await fetch("/api/continue-learning/state", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              sessionId,
              cwd: session.cwd,
            }),
          });
          const payload = await response.json();
          if (!payload || payload.ok !== true) {
            throw Object.assign(new Error(payload?.error?.message ?? "state"), { code: payload?.error?.code });
          }
          const nextState = { loading: false, error: null, data: payload.value };
          setState(nextState);
          cacheLearningState(sessionId || readSession().sessionId || "", {
            state: nextState,
          });
        } catch (error) {
          // 面板错误要能自证：带上错误码与原始信息，避免只显示「出了点问题」。
          const detail = [error?.code, error?.message].filter(Boolean).join(": ");
          setState({ loading: false, error: detail ? t("出了点问题") + "（" + detail + "）" : t("出了点问题"), data: null });
        }
      }, [explicitSessionId, explicitCwd]);

      useEffect(() => {
        load();
        // 自动刷新：可见时 10 秒轮询，窗口回到前台立即刷新。
        const timer = setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          load();
        }, 10000);
        const onFocus = () => load();
        if (typeof window !== "undefined") window.addEventListener("focus", onFocus);
        return () => {
          clearInterval(timer);
          if (typeof window !== "undefined") window.removeEventListener("focus", onFocus);
        };
      }, [load]);

      const onCopy = useCallback((value) => {
        fillComposerPrompt(value, raise);
      }, []);

      return { state, toast, load, onCopy };
    }

    // 兼容旧调用点：统一走 prefillComposer，避免出现第二套注入逻辑。
    function insertComposerText(text) {
      return prefillComposer(text);
    }

    // 所有「把一句话放进输入框」的按钮共用这一条逻辑：先预填，失败再重试，最后兜底复制。
    let promptNotifier = null;
    function fillComposerPrompt(text, notify, options) {
      const raise = typeof notify === "function" ? notify : promptNotifier;
      const say = raise || (() => {});
      const attempt = (tries) => {
        if (prefillComposer(text)) {
          say(t("提示词已填入输入框，按 Enter 发送"), 2500);
          return;
        }
        if (tries < 12) {
          setTimeout(() => attempt(tries + 1), 200);
          return;
        }
        uiLog("prefill-fail", "composer not found");
        try {
          navigator.clipboard?.writeText?.(text);
          say(t("输入框还没就绪，已复制到剪贴板，粘贴后发送"), 3000);
        } catch {
          say(t("复制失败，请手动输入"), 3000);
        }
      };
      attempt(0);
      return true;
    }

    const THEMES = [
      ["auto", "自动", "跟随 Agent", ["#eef2f7", "#ffffff", "#2f6fd0", "#c9a86a"]],
      ["dsh", "Agent 适配", "中性灰 · 一点蓝", ["#f6f8fb", "#ffffff", "#2f6fd0", "#1b2433"]],
      ["glass", "玻璃质感", "柔光 · 毛玻璃", ["#eaf0f6", "#ffffff", "#cc4520", "#23303f"]],
      ["nightgold", "夜色金线", "近黑 · 香槟金", ["#0e0e10", "#17171a", "#c9a86a", "#efe6d6"]],
      ["paper", "极简纸白", "细线 · 黑白", ["#fafaf9", "#ffffff", "#18181b", "#5a5a63"]],
      ["bluehour", "蓝调时刻", "日落后 · 冻住的雾", ["#0d1a34", "#1a2c4e", "#f0a96b", "#9fb2cc"]],
      ["snow", "雪原清晨", "空旷 · 一点暖光", ["#f7fafd", "#ffffff", "#3e6e9e", "#d9a05b"]],
      ["autumn", "秋日落叶", "羊皮纸 · 赭色", ["#f8f2e8", "#fffdf8", "#b4562e", "#2a2018"]],
      ["custom", "自定义", "调色板", ["#16233f", "#070e20", "#f0a96b", "#eaf0fa"]],
    ];

    function hostDark() {
      try { return document.body.hasAttribute("data-ds-dark-theme"); } catch { return false; }
    }

    function resolveMode(ui) {
      const mode = ui?.mode;
      if (mode === "light" || mode === "dark") return mode;
      return hostDark() ? "dark" : "light";
    }

    function inkFor(hex) {
      const m = /^#([0-9a-f]{6})$/i.exec(hex ?? "");
      if (!m) return "#ffffff";
      const n = parseInt(m[1], 16);
      const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      return luminance > 0.62 ? "#101014" : "#ffffff";
    }

    // 渐变类主题的底图放这里（JS 侧拼图层）；纯色主题的底色仍由 CSS 变量 --cl-bg 给。
    const THEME_GRADIENTS = {
      bluehour: { light: "linear-gradient(180deg,#f5f8fc 0%,#eef3f9 62%,#e4ebf3 100%)", dark: "linear-gradient(180deg,#070e20 0%,#0d1a34 38%,#1a2c4e 68%,#324660 88%,#4b3d34 100%)" },
      snow: { light: "linear-gradient(180deg,#f0f6fb 0%,#e0eaf4 55%,#cfe0ee 100%)", dark: "linear-gradient(180deg,#0b1420 0%,#12233a 55%,#1b3452 100%)" },
    };
    function themeProps(ui, imageUrl) {
      const theme = ui?.theme ?? "auto";
      const mode = resolveMode(ui);
      const attrs = { "data-cl-theme": theme, "data-cl-mode": mode };
      const style = {};
      if (theme === "custom" && ui?.custom) {
        const c = ui.custom;
        if (c.bg) style["--cl-bg"] = c.bg;
        if (c.surface) style["--cl-surface"] = c.surface;
        if (c.text) style["--cl-fg"] = c.text;
        if (c.accent) { style["--cl-accent"] = c.accent; style["--cl-accent-ink"] = inkFor(c.accent); }
      }
      style["--cl-bg-size"] = ui?.backgroundFit === "contain" ? "contain" : "cover";
      const veilPct = Number.isFinite(Number(ui?.veil)) ? Math.min(90, Math.max(0, Number(ui.veil))) / 100 : 0.45;
      const layers = [];
      const hasImage = Boolean(ui?.background && imageUrl);
      if (hasImage) {
        const veil = mode === "dark" ? "rgba(6,10,18," + veilPct + ")" : "rgba(255,255,255," + Math.max(veilPct, 0.2) + ")";
        layers.push("linear-gradient(" + veil + "," + veil + ")");
        layers.push('url("' + imageUrl + '")');
        // 有整张背景图时不再铺主题底色/渐变，图就是底。
        style["--cl-bg"] = "transparent";
      } else {
        const gradient = THEME_GRADIENTS[theme]?.[mode];
        if (gradient) layers.push(gradient);
      }
      style["--cl-bg-layers"] = layers.length ? layers.join(", ") : "none";
      return { attrs, style };
    }

    function ScreenAppearance({ data, onSaved }) {
      const ui = data?.ui ?? {};
      const [saving, setSaving] = useState(false);
      const [veil, setVeil] = useState(Number(ui.veil ?? 45));
      const [custom, setCustom] = useState(ui.custom ?? { bg: "#070e20", surface: "#16233f", text: "#eaf0fa", accent: "#f0a96b" });
      const [toast, setToast] = useState("");
      const save = async (patch) => {
        setSaving(true);
        try {
          const response = await fetch("/api/continue-learning/theme", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(patch),
          });
          const payload = await response.json();
          if (!payload || payload.ok !== true) throw Object.assign(new Error(payload?.error?.message ?? "save"), { code: payload?.error?.code });
          setToast(t("已保存"));
          await onSaved?.();
        } catch (error) {
          setToast(errorText(error));
        } finally {
          setSaving(false);
          setTimeout(() => setToast(""), 2500);
        }
      };
      const onFile = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => save({ backgroundDataUrl: String(reader.result) });
        reader.readAsDataURL(file);
      };
      return h(
        Card,
        null,
        h(Kicker, null, t("外观")),
        h("p", { className: "cl-muted", style: { margin: "4px 0 12px", fontSize: 12 } },
          t("全局设置：外观 / 语言 / 调试，均不随工作区变化；自动模式跟随 Agent 深浅。")),
        h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 } },
          THEMES.map(([key, name, caption, swatches]) =>
            h("button", {
              key,
              type: "button",
              className: "cl-btn",
              "data-on": (ui.theme ?? "auto") === key ? "1" : "0",
              disabled: saving,
              onClick: () => save({ theme: key }),
              style: {
                flexDirection: "column", alignItems: "stretch", gap: 6, padding: "9px 10px",
                borderRadius: 10, opacity: saving ? 0.7 : 1,
                boxShadow: (ui.theme ?? "auto") === key ? "inset 0 0 0 1px var(--cl-accent)" : "none",
              },
            },
              h("span", { style: { display: "flex", gap: 4 } },
                swatches.map((color, index) =>
                  h("span", { key: index, style: { width: 14, height: 14, borderRadius: 4, background: color, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.12)" } }))),
              h("span", { style: { fontSize: 12, fontWeight: 600, textAlign: "left" } }, t(name)),
              h("span", { className: "cl-faint", style: { fontSize: 11, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, t(caption)))),
        ),
        h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 12 } },
          h("span", { className: "cl-faint", style: { fontSize: 12 } }, t("深浅")),
          h("div", { className: "cl-seg", style: { width: 190 } },
            [["auto", t("自动")], ["light", t("浅色")], ["dark", t("深色")]].map(([mode, label]) =>
              h("button", { key: mode, type: "button", "data-on": (ui.mode ?? "auto") === mode ? "1" : "0", disabled: saving, onClick: () => save({ mode }) }, label)))),
        (ui.theme === "custom")
          ? h("div", { style: { marginTop: 12 } },
              h(Kicker, null, t("调色板")),
              [["bg", "#070e20"], ["surface", "#16233f"], ["text", "#eaf0fa"], ["accent", "#f0a96b"]].map(([key, fallback]) =>
                h("div", { key, style: { display: "flex", alignItems: "center", gap: 8, marginTop: 6 } },
                  h("span", { style: { fontSize: 12, width: 60, color: "var(--cl-muted)" } }, key),
                  h("input", {
                    type: "color", value: custom[key] ?? fallback, disabled: saving,
                    onChange: (event) => setCustom({ ...custom, [key]: event.target.value }),
                    style: { width: 26, height: 24, padding: 0, border: "1px solid var(--cl-border)", borderRadius: 6, background: "transparent" },
                  }),
                  h("input", {
                    type: "text", value: custom[key] ?? fallback, disabled: saving,
                    onChange: (event) => setCustom({ ...custom, [key]: event.target.value }),
                    style: { flex: 1, minWidth: 0, background: "var(--cl-surface2)", border: "1px solid var(--cl-border)", borderRadius: 7, color: "var(--cl-fg)", font: "inherit", fontSize: 12, padding: "4px 8px" },
                  }))),
              h("div", { className: "cl-btns", style: { marginTop: 8 } },
                h(Btn, { disabled: saving, onClick: () => save({ custom }) }, t("保存")),
                h(Btn, { disabled: saving, onClick: () => { setCustom({ bg: "#070e20", surface: "#16233f", text: "#eaf0fa", accent: "#f0a96b" }); save({ custom: null }); } }, t("重置"))))
          : null,
        h("div", { style: { marginTop: 14 } },
          h(Kicker, null, t("背景图")),
          h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 6 } },
            h("label", { className: "cl-btn", style: { cursor: saving ? "default" : "pointer", opacity: saving ? 0.7 : 1 } },
              t("选择图片"),
              h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", disabled: saving, onChange: onFile, style: { display: "none" } })),
            ui.background
              ? h(Btn, { disabled: saving, onClick: () => save({ clearBackground: true }) }, t("清除背景"))
              : h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("PNG / JPG · 建议 ≥1600px 宽"))),
          h("p", { className: "cl-faint", style: { fontSize: 11, marginTop: 6 } },
            t("有背景图时整张图作底，可调遮罩浓度与铺满/完整。")),
          ui.background
            ? h("div", { style: { marginTop: 10, display: "flex", flexDirection: "column", gap: 8 } },
                h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
                  h("span", { className: "cl-faint", style: { fontSize: 12, width: 60 } }, t("适配")),
                  h("div", { className: "cl-seg", style: { width: 180 } },
                    [["cover", t("铺满")], ["contain", t("完整")]].map(([fit, label]) =>
                      h("button", { key: fit, type: "button", "data-on": (ui.backgroundFit ?? "cover") === fit ? "1" : "0", disabled: saving, onClick: () => save({ backgroundFit: fit }) }, label)))),
                h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
                  h("span", { className: "cl-faint", style: { fontSize: 12, width: 60 } }, t("遮罩")),
                  h("input", {
                    type: "range", min: 0, max: 90, value: veil, disabled: saving,
                    onChange: (event) => setVeil(Number(event.target.value)),
                    onPointerUp: () => save({ veil }),
                    onKeyUp: () => save({ veil }),
                    style: { flex: 1, accentColor: "var(--cl-accent)" },
                  }),
                  h("span", { className: "cl-faint", style: { fontSize: 12, width: 34, textAlign: "right" } }, veil + "%")))
            : null),
        h("div", { style: { marginTop: 14, borderTop: "1px solid var(--cl-border)", paddingTop: 12 } },
          h(Kicker, null, t("语言")),
          h("div", { className: "cl-row", style: { marginTop: 6 } },
            h("span", { className: "cl-muted" }, t("界面语言")),
            h("span", { style: { display: "inline-flex", gap: 6 } },
              h(Btn, { variant: LANG === "zh" ? "primary" : "ghost", onClick: () => setLang("zh") }, "中文"),
              h(Btn, { variant: LANG === "en" ? "primary" : "ghost", onClick: () => setLang("en") }, "English"))),
          h("p", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } },
            t("语言是全局设置，切换后整个插件界面立即生效。")),
        ),
        h("div", { style: { marginTop: 14, borderTop: "1px solid var(--cl-border)", paddingTop: 12 } },
          h(Kicker, null, t("插件运行日志")),
          h("label", { style: { display: "flex", alignItems: "flex-start", gap: 8, marginTop: 6, fontSize: 12, cursor: "pointer" } },
            h("input", { type: "checkbox", checked: ui.debugUiLog === true, disabled: saving, onChange: (event) => save({ debugUiLog: event.target.checked }), style: { marginTop: 2 } }),
            h("span", null,
              t("开启插件运行日志（排障用）"),
              h("span", {
                title: t("开启后会把插件活动写入 log.jsonl，用于排障；不影响学习数据。"),
                style: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 14, height: 14, marginLeft: 6, borderRadius: 7, border: "1px solid var(--cl-border)", color: "var(--cl-muted)", fontSize: 10, cursor: "help", verticalAlign: "middle" },
              }, "?"),
              h("span", { className: "cl-faint", style: { display: "block", fontSize: 11 } }, t("写到 ~/.continue-learning/log.jsonl（JSONL，512KB 轮转，保留最近 7 天）；记录工具调用、接口访问与客户端事件，不含对话原文。"))),
          ),
          h("div", { className: "cl-row", style: { marginTop: 8 } },
            h(Btn, {
              disabled: saving,
              onClick: async () => {
                try {
                  const res = await fetch("/api/continue-learning/log-export", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
                  const body = await res.json();
                  const file = body?.value?.path;
                  if (body?.ok && file) setToast(t("已导出到 {0}", [file]));
                  else setToast(t("导出失败"));
                } catch {
                  setToast(t("导出失败"));
                } finally {
                  setTimeout(() => setToast(""), 4000);
                }
              },
            }, t("导出运行日志"))),
        ),
        h("div", { style: { marginTop: 14, borderTop: "1px solid var(--cl-border)", paddingTop: 12 } },
          h(Kicker, null, t("关于")),
          h("div", { className: "cl-row", style: { marginTop: 6 } },
            h("span", { className: "cl-muted" }, t("插件版本")),
            h("span", null, data?.meta?.version ?? "—")),
          h("p", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } },
            t("版本与更新信息属于插件本身，不随工作区变化。")),
        ),
        toast ? h("div", { className: "cl-toast" + (toastAnchor() ? " is-anchored" : ""), style: toastAnchor() || undefined }, toast) : null,
      );
    }

    let bgBlobUrl = null;
    let bgKey = 0;
    function Workbench({ openView, variant, sessionId, useSessions }) {
      const SCREEN_STORAGE_KEY = "cl-screens";
      const LEGACY_SCREEN_STORAGE_KEY = "cl-screen";
      const screenValues = new Set([...WB_NAV.map(([key]) => key), "look"]);
      const screenScopeKey = (data) => {
        const workspace = safeDisplayLabel(data?.workspace?.dir, "");
        return workspace ? `workspace::${workspace}` : "";
      };
      const readScreenMap = () => {
        try {
          const raw = localStorage.getItem(SCREEN_STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : {};
          return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
        } catch { return {}; }
      };
      const readSavedScreen = (scope) => {
        if (!scope) return "start";
        try {
          const map = readScreenMap();
          if (typeof map[scope] === "string" && screenValues.has(map[scope])) return map[scope];
          const legacy = localStorage.getItem(LEGACY_SCREEN_STORAGE_KEY);
          if (screenValues.has(legacy)) {
            map[scope] = legacy;
            localStorage.setItem(SCREEN_STORAGE_KEY, JSON.stringify(map));
            localStorage.removeItem(LEGACY_SCREEN_STORAGE_KEY);
            return legacy;
          }
        } catch { /* 忽略：无存储时回到启动页 */ }
        return "start";
      };
      const writeSavedScreen = (scope, value) => {
        if (!scope) return;
        try {
          const map = readScreenMap();
          map[scope] = value;
          localStorage.setItem(SCREEN_STORAGE_KEY, JSON.stringify(map));
        } catch { /* 忽略：无存储时仅在本次会话内切换 */ }
      };
      const [navOpen, setNavOpen] = useState(() => {
        try { return localStorage.getItem("cl-nav") !== "0"; } catch { return true; }
      });
      const toggleNav = () => {
        setNavOpen((prev) => {
          const next = !prev;
          try { localStorage.setItem("cl-nav", next ? "1" : "0"); } catch { /* 忽略：无存储时每次默认展开 */ }
          return next;
        });
      };
      useLangTick();
      const narrow = variant === "sidebar";
      // 宿主把当前会话作为 props 传入时，以它和实时会话快照为准；旧宿主没有这两个 props 时才走旧存储。
      const sessionsSnapshot = typeof useSessions === "function" ? useSessions((value) => value) : null;
      const currentSession = readSession(sessionId, sessionsSnapshot);
      const [toast, setToast] = useState("");
      const notify = (message, ms) => {
        setToast(message);
        setTimeout(() => setToast(""), ms ?? 2600);
      };
      useEffect(() => { promptNotifier = notify; return () => { promptNotifier = null; }; });
      const { state, load, onCopy } = useLearningState(sessionId, notify, currentSession.cwd);
      // 切回对话，并把一句起步话放进输入框（用户自己按发送）。
      const goChat = (text) => {
        return (async () => {
          let clicked = false;
          try {
            clicked = await clickConversationTab(typeof document === "undefined" ? null : document, "chat");
          } catch { clicked = false; }
          if (!clicked) {
            try { openView?.("chat"); } catch { /* 右栏面板里可能没有 openView */ }
          }
          if (!text) return;
          fillComposerPrompt(text, notify);
        })();
      };
      const enableHere = async () => {
        const session = currentSession;
        // 重启后经常只剩 sessionId（cwd 为空）：交给宿主用绑定关系解析工作区，不再静默返回。
        if (!session.cwd && !session.sessionId) {
          uiLog("enable-no-target", "no cwd and no sessionId");
          return;
        }
        uiLog("enable-enter", JSON.stringify({ cwd: session.cwd ?? null, sessionId: session.sessionId ?? null }));
        try {
          const response = await fetch("/api/continue-learning/toggle", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: session.cwd ?? null, sessionId: session.sessionId ?? null, enabled: true }),
          });
          const payload = await response.json().catch(() => null);
          if (!payload?.ok) uiLog("enable-fail", JSON.stringify(payload?.error ?? null));
        } catch (error) {
          uiLog("enable-error", String(error));
        }
        window.dispatchEvent(new CustomEvent("cl-enabled-changed", { detail: { cwd: session.cwd ?? null, enabled: true } }));
        load();
      };
      useEffect(() => {
        const refresh = () => load();
        window.addEventListener("cl-refresh", refresh);
        return () => window.removeEventListener("cl-refresh", refresh);
      }, [load]);
      const data = state.data;
      const emptyStatusMessage = safeDisplayLabel(data?.message, "");
      const screenScope = screenScopeKey(data);
      const [screenState, setScreenState] = useState({ scope: "", value: "start" });
      // 作用域就绪的同一帧直接解析出上次页面，避免先渲染「启动」再跳走（BUG-153）。
      const screen = !screenScope
        ? "start"
        : screenState.scope === screenScope
          ? screenState.value
          : readSavedScreen(screenScope);
      const setScreen = (next) => {
        const value = screenValues.has(next) ? next : "start";
        setScreenState({ scope: screenScope, value });
        writeSavedScreen(screenScope, value);
      };
      useEffect(() => {
        if (!screenScope || screenState.scope === screenScope) return;
        setScreenState((prev) => (prev.scope === screenScope ? prev : { scope: screenScope, value: readSavedScreen(screenScope) }));
      }, [screenScope, screenState.scope]);
      const [bgTick, setBgTick] = useState(0);
      // 会话视图本身就是一整页：始终铺满并收起宿主输入框（A02）。
      const fullView = variant === "view";
      useEffect(() => {
        if (!fullView) return undefined;
        document.body.setAttribute("data-cl-view", "1");
        // 全屏工作台是一整页：把宿主输入框整块收起。
        // 做法：找到「本视图 root」与「输入框卡片」的最低公共祖先，隐藏 LCA 下通向输入框的那个分支，
        // 这样只收输入框、不会连带隐藏工作台自己（之前的实现按层数上溯，遇到滚动容器就提前退出）。
        const marked = new Set();
        const lcaBranch = (root, card) => {
          if (!root || !card) return null;
          const chain = (node) => {
            const list = [];
            let n = node;
            while (n && n !== document.body) {
              list.push(n);
              n = n.parentElement;
            }
            return list;
          };
          const above = new Set(chain(root));
          const fromCard = chain(card);
          const lca = fromCard.find((node) => above.has(node));
          if (!lca) return null;
          let child = card;
          while (child.parentElement && child.parentElement !== lca) child = child.parentElement;
          return child.parentElement === lca ? child : null;
        };
        const mark = () => {
          const root = rootRef.current ?? document.querySelector("[data-cl-root]");
          const card =
            document.querySelector("[data-composer-card]") ??
            document.querySelector('[data-slot="conversation.composer"]');
          const branch = lcaBranch(root, card);
          if (branch && !marked.has(branch)) {
            branch.setAttribute("data-cl-hide-composer", "1");
            marked.add(branch);
          }
        };
        mark();
        const observer = typeof MutationObserver === "undefined"
          ? null
          : new MutationObserver(() => {
              mark();
              if (marked.size > 0 && observer) observer.disconnect();
            });
        observer?.observe(document.body, { childList: true, subtree: true });
        const stopTimer = setTimeout(() => observer?.disconnect(), 4000);
        return () => {
          clearTimeout(stopTimer);
          observer?.disconnect();
          document.body.removeAttribute("data-cl-view");
          for (const el of marked) el.removeAttribute("data-cl-hide-composer");
        };
      }, [fullView]);
      useEffect(() => {
        const next = data?.ui?.language;
        if ((next === "zh" || next === "en") && next !== LANG) setLang(next, { persist: false });
      }, [data?.ui?.language]);
      const rootRef = useRef(null);
      const [width, setWidth] = useState(0);
      useEffect(() => {
        const el = rootRef.current;
        if (!el || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver((entries) => {
          const w = entries[0]?.contentRect?.width ?? el.getBoundingClientRect().width;
          setWidth((prev) => (Math.abs(prev - w) > 1 ? Math.round(w) : prev));
        });
        ro.observe(el);
        setWidth(Math.round(el.getBoundingClientRect().width));
        return () => ro.disconnect();
      }, []);
      const compact = narrow || (width > 0 && width < 760);
      const mid = !compact && width > 0 && width < 1040;
      useEffect(() => {
        const want = Boolean(data?.ui?.background);
        const savedAt = Number(data?.ui?.backgroundSavedAt ?? 0);
        const fresh = want && bgBlobUrl && bgKey === savedAt;
        if (fresh) return;
        const hadBlob = Boolean(bgBlobUrl);
        if (bgBlobUrl) { URL.revokeObjectURL(bgBlobUrl); bgBlobUrl = null; bgKey = 0; }
        // 只在确实撤销了已加载的底图时刷新一次；本来就没有底图时刷新会再次进入本 effect，形成无限更新。
        if (!want) { if (hadBlob) setBgTick((v) => v + 1); return; }
        fetch("/api/continue-learning/background", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        })
          .then((res) => res.json())
          .then((payload) => {
            if (!payload?.ok) throw Object.assign(new Error(payload?.error?.message ?? "background"), { code: payload?.error?.code ?? "E_INTERNAL" });
            const data = payload.value?.data;
            if (!data) throw Object.assign(new Error("empty"), { code: "E_VALIDATE" });
            bgBlobUrl = data;
            bgKey = savedAt;
            uiLog("bg-ok", String(data.length));
            setBgTick((v) => v + 1);
          })
          .catch((error) => uiLog("bg-fail", String(error && error.message ? error.message : error)));
      }, [data?.ui?.background, data?.ui?.backgroundSavedAt, bgTick]);
      // 会话视图只占宿主给的那块区域：高度跟随容器，宽度交给 flex，不做全屏覆盖。
      useEffect(() => {
        const el = rootRef.current;
        if (!el || narrow || !openView) return undefined;
        const host = el.parentElement;
        if (!host) return undefined;
        let raf = 0;
        const apply = () => {
          raf = 0;
          const h = host.getBoundingClientRect().height;
          el.style.height = Math.max(240, h > 40 ? h : window.innerHeight) + "px";
        };
        const schedule = () => { if (!raf) raf = requestAnimationFrame(apply); };
        apply();
        const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
        if (ro) ro.observe(host);
        window.addEventListener("resize", schedule);
        return () => {
          if (raf) cancelAnimationFrame(raf);
          if (ro) ro.disconnect();
          window.removeEventListener("resize", schedule);
          el.style.height = "";
        };
      }, [narrow, openView]);
      useEffect(() => {
        const el = rootRef.current;
        if (!el) return;
        try {
          const cs = getComputedStyle(el);
          uiLog("theme-probe", JSON.stringify({
            theme: el.getAttribute("data-cl-theme"),
            mode: el.getAttribute("data-cl-mode"),
            bgVar: cs.getPropertyValue("--cl-bg").trim(),
            bgColor: cs.backgroundColor,
            bgImage: String(cs.backgroundImage).slice(0, 70),
            ui: { theme: data?.ui?.theme, veil: data?.ui?.veil, background: data?.ui?.background },
          }));
        } catch {}
      }, [data?.ui?.theme, data?.ui?.veil, data?.ui?.background]);
      const labels = { ...Object.fromEntries(WB_NAV.map(([key, label]) => [key, label])), look: t("全局设置") };
      const navBadges = {
        today: data?.todayPlan?.due?.total ?? 0,
        review: data?.queue?.due?.total ?? 0,
        pages: countOr(data?.pagesTotal, (data?.pages ?? []).filter((page) => page.draft !== true).length),
        ideas: countOr(data?.ideaCounts?.open, (data?.ideas ?? []).filter((row) => (row.status ?? "open") === "open").length),
      };
      const subs = {
        path: t("从全局看清阶段、分支与下一步"),
        today: t("今天该复习多少、目标到哪了"),
        review: t("在对话里一张张过"),
        pages: t("已发布的理解与来源"),
        errors: t("最近常回看"),
        trends: t("这周的节奏与常回看的主题"),
        look: t("主题与背景"),
        settings: t("全部经由对话修改"),
        finish: t("把今天串起来"),
      };
      return h(
        "div",
        { className: "cl-root cl-workbench" + (compact ? " cl-wb-narrow" : mid ? " cl-wb-mid" : " cl-wb-wide"), ref: rootRef, ...themeProps(data?.ui, bgBlobUrl).attrs, style: themeProps(data?.ui, bgBlobUrl).style },
        h("style", null, CSS),
        compact
          ? h("div", { className: "cl-wb-top" },
              h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
                h(Lockup),
                h(
                  "div",
                  { className: "cl-controls", style: { marginLeft: "auto" } },
                  h(WorkspaceIdentity, { data }),
                  h(Btn, { variant: "ghost", icon: "refresh", onClick: () => load() }, t("刷新")),
                  h(Btn, { variant: "ghost", icon: "spark", onClick: () => setScreen("look") }, t("全局设置")),
                )),
              h("div", { className: "cl-wb-nav" },
                WB_NAV.map(([key, label, icon]) =>
                  h("button", { key, type: "button", className: NAV_GROUP_STARTERS.has(key) ? "is-group" : undefined, "data-on": screen === key ? "1" : "0", onClick: () => setScreen(key) },
                    h(Icon, { name: icon, size: 14 }), t(label)))))
          : h(
          "nav",
          { className: "cl-rail", style: navOpen ? undefined : { display: "none" } },
          h("button", { type: "button", className: "cl-rail-toggle", title: t("收起侧栏"), onClick: toggleNav }, h(Icon, { name: "collapse", size: 15 })),
          h(Lockup, { big: true }),
          h(
            "div",
            { className: "cl-nav" },
            WB_NAV.map(([key, label, icon]) => {
              const badge = navBadges[key] ?? 0;
              return h(
                "button",
                { key, type: "button", className: NAV_GROUP_STARTERS.has(key) ? "is-group" : undefined, "data-on": screen === key ? "1" : "0", onClick: () => setScreen(key) },
                h(Icon, { name: icon, size: 15 }),
                t(label),
                badge > 0 ? h("span", { className: "cl-nav-badge" }, String(badge > 99 ? "99+" : badge)) : null,
              );
            }),
          ),
          h("div", { style: { marginTop: "auto", padding: "10px 8px 2px", fontSize: 11, color: "var(--cl-faint)", lineHeight: 1.7 } },
            t("学习和复习发生在对话里；"),
            h("br"),
            t("工作台负责看路径与节奏。")),
        ),
        navOpen ? null : h("div", { className: "cl-rail cl-rail-mini" },
          h("button", { type: "button", className: "cl-rail-toggle", title: t("展开侧栏"), onClick: toggleNav }, h(Icon, { name: "expand", size: 15 }))),
        h(
          "main",
          { className: "cl-main" },
          h(
            "div",
            { className: "cl-main-inner" },
            compact ? null : h(
              "div",
              { className: "cl-header" },
              h("div", null,
                h("div", { className: "cl-h1" }, t(labels[screen] ?? "今日")),
                h("div", { className: "cl-sub" }, subs[screen] ?? "")),
              h(
                "div",
                { className: "cl-controls" },
                h(WorkspaceIdentity, { data }),
                h(Btn, { variant: "ghost", icon: "refresh", onClick: () => load() }, t("刷新")),
                h(Btn, { variant: "ghost", icon: "spark", onClick: () => setScreen("look") }, t("全局设置")),
              ),
            ),
            data?.initialized === false && screen !== "look"
              ? data?.enabled === false
                ? h(
                    Card,
                    { quiet: true },
                    h("div", { className: "cl-h1", style: { fontSize: 16 } }, t("未开启持续学习")),
                    h("div", { className: "cl-muted", style: { margin: "6px 0 10px" } },
                      t("开启后才会记录卡片、复习与产物（第一次真正开始学习时也会自动启用），只保存在这个工作区；随时关掉不会删数据。")),
                    h(
                      "div",
                      { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
                      h(Btn, { variant: "primary", icon: "spark", onClick: () => enableHere() }, t("在本工作区启用")),
                      h(Btn, { variant: "ghost", onClick: () => goChat(t("开始学习")) }, t("打开对话开始")),
                    ),
                  )
                : h(
                    Card,
                    { quiet: true },
                    h("div", { className: "cl-h1", style: { fontSize: 16 } }, t("这个工作区还没有开始")),
                    h("div", { className: "cl-muted", style: { margin: "6px 0 10px" } },
                      t(emptyStatusMessage || "第一次真正用到时才会在这个工作区创建学习数据；可以点下面的按钮打开对话开始。")),
                    h(Btn, { variant: "primary", onClick: () => goChat(t("开始学习")) }, t("打开对话开始")),
                  )
              : state.error
              ? h(Card, { quiet: true }, h("div", { style: { color: "var(--cl-danger)" } }, safeDisplayLabel(state.error, t("出了点问题"))))
              : state.loading && !data
                ? h("div", { className: "cl-empty" }, t("读取中…"))
                : data
                  ? h(
                      "div",
                      null,
                      screen === "start" ? h(ScreenStart, { data, onCopy, onFill: goChat, onChat: () => goChat(t("开始学习")), go: setScreen })
                          : (screen === "today" ? h(ScreenToday, { data, onCopy, onFill: goChat, onChat: () => goChat(t("开始学习")) }) : null),
                        screen === "path" ? h(ScreenPath, { data, session: currentSession, onCopy, onFill: goChat, onReload: () => load(), onToast: (msg) => { setToast(msg); setTimeout(() => setToast(""), 2500); } }) : null,
                        h(ScreenHint, { screen, data, onCopy: (text) => onCopy(text, "hint") }),
                      screen === "review" ? h(ScreenReview, { data, onCopy, onFill: goChat, go: setScreen }) : null,
                      screen === "pages" ? h(ScreenPages, { data, session: currentSession, onCopy, onReload: () => load(), onToast: (msg) => { setToast(msg); setTimeout(() => setToast(""), 3000); } }) : null,
                      screen === "ideas" ? h(ScreenIdeas, { data, session: currentSession, onCopy, onFill: goChat, onReload: () => load(), onToast: (msg) => { setToast(msg); setTimeout(() => setToast(""), 2500); } }) : null,
                      screen === "errors" ? h(ScreenErrors, { data, onFill: goChat }) : null,
                      screen === "trends" ? h(ScreenTrends, { data, onFill: goChat }) : null,
                      screen === "look" ? h(ScreenAppearance, { data, onSaved: () => load() }) : null,
                      screen === "settings" ? h(ScreenSettings, { data, sessionId, session: currentSession, onToast: (msg) => { setToast(msg); setTimeout(() => setToast(""), 2500); }, onSaved: () => load() }) : null,
                      screen === "finish" ? h(ScreenFinish, { data, onCopy, onFill: goChat }) : null,
                    )
                  : null,
            data?.retirementWarnings?.length
              ? h(Card, { quiet: true }, ...data.retirementWarnings.map((item) => h("div", { style: { color: "var(--cl-danger)" } }, item.message)))
              : null,
            toast ? h("div", { className: "cl-toast" + (toastAnchor() ? " is-anchored" : ""), style: toastAnchor() || undefined }, toast) : null,
          ),
        ),
      );
    }

    // 输入框左侧的「学习」开关（参考设计台）：按工作区记录启用/关闭，不删除数据。
    function ToggleButton({ sessionId, useSessions }) {
      const [enabled, setEnabled] = useState(null);
      const [busy, setBusy] = useState(false);
      const cwdRef = useRef(null);
      const sidRef = useRef(null);
      // 状态接口回传的判定结果（BUG-35）：开关点下去就作用在这个目录上，不再自己推导。
      const dirRef = useRef(null);
      // 输入框开关同样以槽位 props 的会话 + 实时快照为准；只保留对旧宿主的 cwdRef/sidRef 兜底。
      const sessionsSnapshot = typeof useSessions === "function" ? useSessions((value) => value) : null;
      const sessionSignature = readSession(sessionId, sessionsSnapshot);
      useEffect(() => {
        let alive = true;
        dirRef.current = null;
        cwdRef.current = null;
        sidRef.current = null;
        // 会话快照可能晚于按钮挂载：最多重试 10 次（约 4 秒），拿到 cwd/sessionId 为止。
        let tries = 0;
        let timer = null;
        const attempt = () => {
          if (!alive) return;
          const session = readSession(sessionId, sessionsSnapshot);
          cwdRef.current = session.cwd;
          sidRef.current = session.sessionId;
          if (!session.cwd && !session.sessionId && tries < 10) {
            tries += 1;
            timer = setTimeout(attempt, 400);
            return;
          }
          if (!session.cwd && !session.sessionId) return;
          fetch("/api/continue-learning/state", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: session.cwd, sessionId: session.sessionId ?? null }),
          })
            .then((res) => res.json())
            .then((body) => {
              if (!alive) return;
              dirRef.current = body?.value?.workspace?.dir ?? null;
              setEnabled(body?.value?.enabled !== false);
            })
            .catch(() => { if (alive) setEnabled(false); });
        };
        attempt();
        return () => { alive = false; if (timer) clearTimeout(timer); };
      }, [sessionId, sessionSignature.sessionId, sessionSignature.cwd]);
      useEffect(() => {
        const onEnabled = (event) => {
          const detail = event?.detail;
          if (!detail || detail.cwd !== cwdRef.current) return;
          setEnabled(detail.enabled !== false);
        };
        window.addEventListener("cl-enabled-changed", onEnabled);
        return () => window.removeEventListener("cl-enabled-changed", onEnabled);
      }, []);
      const toggle = async () => {
        uiLog("toggle-enter", JSON.stringify({ busy, enabled }));
        if (busy) return;
        const session = readSession(sessionId, sessionsSnapshot);
        const cwd = session.cwd ?? dirRef.current ?? cwdRef.current;
        const activeSessionId = session.sessionId ?? sidRef.current ?? null;
        uiLog("toggle-resolve", JSON.stringify({ cwd: cwd ?? null, sessionId: activeSessionId }));
        if (!cwd && !activeSessionId) return;
        setBusy(true);
        const next = !enabled;
        uiLog("toggle-click", JSON.stringify({ cwd: cwd ?? null, sessionId: activeSessionId, next }));
        try {
          const res = await fetch("/api/continue-learning/toggle", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd, sessionId: activeSessionId, enabled: next }),
          });
          const body = await res.json().catch(() => null);
          const resolvedCwd = body?.value?.cwd ?? cwd;
          if (resolvedCwd) cwdRef.current = resolvedCwd;
          if (body?.ok === true) {
            setEnabled(next);
            window.dispatchEvent(new CustomEvent("cl-enabled-changed", { detail: { cwd: resolvedCwd, enabled: next } }));
            window.dispatchEvent(new CustomEvent("cl-refresh"));
          } else {
            uiLog("toggle-fail", JSON.stringify({ status: res.status, code: body?.error?.code ?? null, message: body?.error?.message ?? null }));
          }
        } catch (error) {
          uiLog("toggle-error", String(error && error.message ? error.message : error));
        } finally {
          setBusy(false);
        }
      };
      ensureSeatStyle();
      if (!cwdRef.current && !sidRef.current) return null;
      return h(
        "button",
        {
          type: "button",
          className: "cl-composer-toggle",
          "data-on": enabled ? "1" : "0",
          title: enabled ? t("关闭本工作区的持续学习（数据保留）") : t("在本工作区启用持续学习"),
          onClick: toggle,
        },
        h("span", { className: "cl-toggle-ico", "aria-hidden": "true" }, h(BookMark, { size: 15 })),
        t("持续学习"),
      );
    }

    function apply(ctx) {
      uiLog("apply-enter");
      // conversation.view 的 props 自带 sessionId；侧栏/命令没有，就查宿主 sessions 服务。
      try {
        sessionsService = ctx.get?.("sessions") ?? null;
        workspacesService = ctx.get?.("workspaces") ?? null;
      } catch {
        sessionsService = null;
      }
      const attempt = (label, fn) => {
        try {
          const dispose = fn();
          uiLog("seat-ok", label);
          return typeof dispose === "function" ? dispose : null;
        } catch (error) {
          uiLog("seat-error", label + " | " + String(error && error.message ? error.message : error));
          return null;
        }
      };
      // 会话顶部的「学习」视图：和 对话 / 轨迹 / 上下文 并排，占满会话区。
      attempt("view", () => ctx.slots.inject("conversation.view", () => ctx.slots.register({
        name: "conversation.view",
        id: "continue-learning",
        order: 40,
        label: () => t("持续学习"),
      }, (props) => {
        rememberComposerActions(props);
        return h(Workbench, {
          key: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : "legacy",
          variant: "view",
          openView: props?.openView,
          sessionId: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : null,
          useSessions: props?.useSessions,
        });
      })));
      // 右侧栏 tab：与「上下文」「文件」等并列，在侧边栏指南页里可选一个「学习」面板。
      attempt("sidebar-tab", () => ctx.inject(["sidebarRightTabs"], (scope) => {
        const tabs = typeof scope?.sidebarRightTabs === "object" ? scope.sidebarRightTabs : scope?.get?.("sidebarRightTabs");
        if (!tabs || typeof tabs.register !== "function") {
          uiLog("seat-error", "sidebarRightTabs missing");
          return;
        }
        const disposers = [];
        disposers.push(tabs.register({
          id: "continue-learning",
          kind: "continue-learning",
          title: () => t("持续学习"),
          guide: [{
            id: "continue-learning",
            order: 25,
            title: () => t("持续学习"),
            description: () => t("持续学习工作台：今天该复习、目标进度、知识页与趋势。"),
            icon: () => h(Mark, { size: 18 }),
          }],
        }));
        disposers.push(scope.slots.inject("sidebar.right.pane.tab", () => scope.slots.register({
          name: "sidebar.right.pane.tab",
          key: "continue-learning",
        }, (props) => h(Workbench, {
          key: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : "legacy",
          variant: "sidebar",
          sessionId: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : null,
          useSessions: props?.useSessions,
        }))));
        disposers.push(scope.slots.inject("sidebar.right.pane.tab.title", () => scope.slots.register({
          name: "sidebar.right.pane.tab.title",
          key: "continue-learning",
        }, () => h("span", null, t("持续学习")))));
        uiLog("seat-ok", "sidebar-tab");
        return () => { for (const dispose of disposers) { try { dispose?.(); } catch {} } };
      }));
      attempt("composer-actions", () => ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
        name: "conversation.input.overlay",
        id: "continue-learning-composer-actions",
        order: 5,
        inject: (props) => {
          rememberComposerActions(props);
          return {};
        },
      }, (props) => {
        rememberComposerActions(props);
        return null;
      })));
      attempt("composer-toggle", () => ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
        name: "conversation.input.left",
        id: "continue-learning-toggle",
        order: 40,
      }, (props) => h(ToggleButton, {
        key: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : "legacy",
        sessionId: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : null,
        useSessions: props?.useSessions,
      }))));
      attempt("command", () => ctx.inject(["commandUi"], (scope) => {
        const command = scope.get?.("commandUi") ?? scope.commandUi;
        if (!command || typeof command.register !== "function") {
          uiLog("seat-error", "commandUi.register missing");
          return;
        }
        scope.effect(() => command.register({
          name: "continue-learning",
          description: () => t("打开持续学习工作台"),
          available: () => true,
          ui: { kind: "action", run: () => { void openLearningViewFromCommand(ctx.get?.("layout") ?? ctx.layout, typeof document === "undefined" ? null : document, t("持续学习")); } },
        }), "continue-learning: workbench command");
        uiLog("seat-ok", "command");
      }));
      return undefined;
    }
    return {
      name: "continue-learning",
      inject: ["slots"],
      apply(ctx) {
        uiLog("apply-call");
        try {
          const styleDispose = apply(ctx);
          uiLog("applied");
          return () => {
            try { styleDispose?.(); } catch {}
          };
        } catch (error) {
          uiLog("apply-error", String(error && error.stack ? error.stack : error));
          throw error;
        }
      },
    };
  },
});

})();
