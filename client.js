(function () {
// continue-learning — 浏览器侧 UI。
// 右侧栏「学习」页 + 全屏「学习工作台」；数据来自宿主只读路由
// POST /api/continue-learning/state（见 src/hosts/dsh/index.mjs）。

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
const EN = {
  " · {0} 草稿": " · {0} draft",
  "{0} · 已过 {1}/{2} 张": "{0} · {1}/{2} done",
  "{0} 张": "{0} cards",
  "{0} 张到期": "{0} due",
  "{0} 点": "{0}:00",
  "{0} 逾期": "{0} overdue",
  "{0} 页": "{0} pages",
  "一天开始于": "Day starts at",
  "不用复制任何指令。回到对话，直接说「开始学习」或「今天过 5 张」，agent 会一张一张带你过。": "No need to copy anything. Go back to the chat and say “start learning” or “5 cards today”; the agent will walk you through one by one.",
  "今天先不学": "Not today",
  "今天先不学，帮我推到明天": "Skip today; push it to tomorrow",
  "今天先过这些（{0}）": "Today’s cards ({0})",
  "今天到期多少、目标到哪了": "Due today and goal progress",
  "今天已经过了 {0} 次": "{0} reviews today",
  "今天没有到期的卡": "Nothing due today",
  "今日": "Today",
  "今日复习": "Reviews today",
  "今日已过": "Reviewed today",
  "全部经由对话修改": "All changes go through chat",
  "关": "Off",
  "其中 {0} 张逾期，不催，回来就好。": "{0} overdue — no rush; just come back when you can.",
  "到期": "Due",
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
  "独立窗口": "Standalone editor",
  "富文本": "Rich text",
  "Markdown": "Markdown",
  "富文本组件加载中…": "Loading rich-text editor…",
  "链接地址（https://…）": "Link URL (https://…)",
  "正文": "Paragraph",
  "· 列表": "• List",
  "1. 列表": "1. List",
  "引用": "Quote",
  "代码块": "Code block",
  "链接": "Link",
  "分隔线": "Divider",
  "收起侧栏": "Collapse sidebar",
  "展开侧栏": "Expand sidebar",
  "关闭": "Close",
  "已复制，粘贴到对话里即可": "Copied — paste it into the chat",
  "帮我串讲 3 张关联的卡，然后我再逐张复述": "Walk me through 3 related cards, then I’ll retell each one",
  "帮我串起来讲": "Connect them for me",
  "帮我收尾：说清今天串起了什么，留一个 seed": "Wrap up: what did I connect today, and leave a seed",
  "开始一轮": "Start a round",
  "开始学习": "Start learning",
  "开始学习，今天过 5 张就好": "Start learning; 5 cards today is enough",
  "开（由计划任务触发）": "On (from a scheduled task)",
  "弱项与建议": "Weak spots and suggestions",
  "当前项目": "Current project",
  "待复习": "To review",
  "总卡住的地方": "Where I get stuck",
  "打开持续学习工作台": "Open the Continue Learning workbench",
  "把今天串起来": "Tie today together",
  "持续学习": "Continue Learning",
  "持续学习工作台：今天到期、目标进度、知识页与趋势。": "Workbench: due today, goal progress, notes and trends.",
  "按自己的节奏来，三五张就够。": "At your own pace — three to five is plenty.",
  "提醒": "Reminder",
  "收尾": "Wrap up",
  "收尾时说清「今天串起了什么」，再留一个下次可以接着想的 seed。": "In the wrap-up, say what you connected today and leave a seed to pick up next time.",
  "新卡额度": "New-card allowance",
  "是（任何工具都不写盘）": "Yes (no tool writes to disk)",
  "最近 30 天有 {0} 次没答稳": "{0} shaky recalls in the last 30 days",
  "最近 30 天没有明显卡点": "No clear sticking points in the last 30 days",
  "最近卡住的几张": "Recently stuck cards",
  "未设置": "Not set",
  "本周已过 {0} 张 · 范围内到期 {1} 张": "{0} cards this week · {1} due in scope",
  "次": "times",
  "每天新卡": "New cards per day",
  "每日上限": "Daily cap",
  "没想起来 / 有点卡 / 想起来了 / 太熟了": "Forgot / Shaky / Got it / Second nature",
  "没有待复习的卡": "Nothing to review",
  "涉及 {0} 张卡 · {1} 轮": "{0} cards · {1} sessions",
  "状态读取失败": "Failed to load state",
  "状态读取失败：{0}": "Failed to load state: {0}",
  "目标": "Goal",
  "看看这一周": "Look at this week",
  "知识页": "Notes",
  "拖到这里": "Drop here",
  "修订历史": "Revision history",
  "还没有修订记录。": "No revisions yet.",
  "与当前版本一致，没有差异。": "No differences from the current version.",
  "草稿（新）": "Draft (new)",
  "图（Mermaid 暂不支持在面板内渲染；可复制到支持 Mermaid 的工具查看）。": "Diagram (Mermaid is not rendered in this panel yet — copy it into a Mermaid-capable tool).",
  "对比：所选版本 → 当前": "Diff: selected revision → current",
  "复制恢复指令": "Copy restore prompt",
  "修订 {0}": "Rev {0}",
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
  "继续按节奏走就好；卡点会自然积累出来。": "Just keep the rhythm; sticking points will surface naturally.",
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
  "这周的节奏与弱项": "This week’s rhythm and weak spots",
  "这周还没有明显弱项。": "No clear weak spots this week.",
  "进行中": "In progress",
  "错题": "Mistakes",
  "长期": "Long term",
  "队列": "Queue",
  "页面只在对话里经 cl_page_* 起草/发布；工作台只读。": "Notes are drafted/published only via cl_page_* in the chat; the workbench is read-only.",
  "默认项目": "Default project",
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
  "全局设置：外观 / 语言 / 调试，均不随工作区变化；自动模式跟随 DSH 深浅。": "Global settings: appearance / language / debug, shared across workspaces; auto mode follows DSH light-dark.",
  "工作区设置：只对当前工作区生效，换工作区不共享。": "Workspace settings: apply only to this workspace and are not shared.",
  "语言": "Language",
  "界面语言": "Interface language",
  "语言是全局设置，切换后整个插件界面立即生效。": "Language is global; switching applies to the whole plugin instantly.",
  "主题与背景": "Theme & background",
  "外观是全局设置（不随工作区变化）：只作用于持续学习自己的界面；自动模式跟随 DSH 深浅。": "Appearance is global (not workspace-scoped): it only affects Continue Learning's own UI; Auto follows DSH light/dark.",
  "深浅": "Light & dark",
  "自动": "Auto",
  "浅色": "Light",
  "深色": "Dark",
  "调色板": "Palette",
  "跟随 DSH": "Follows DSH",
  "DSH 适配": "DSH native",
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
  "这周还没复习；从 3 张到期卡开始就够了。": "No reviews yet this week — start with 3 due cards.",
  "这周比较均匀；保持节奏即可。": "A steady week — keep the rhythm.",
  "弱项集中在「{0}」，下周优先复习。": "Weak spots cluster around “{0}” — review it first next week.",
  "保存": "Save",
  "重置": "Reset",
  "背景图": "Background",
  "选择图片": "Choose image",
  "清除背景": "Clear background",
  "PNG / JPG · 建议 ≥1600px 宽": "PNG / JPG · 1600px wide or more recommended",
  "有背景图时整张图作底，可调遮罩浓度与铺满/完整。": "With a background image the whole image is the base; adjust the dim and fill/fit.",
  "背景图为空": "The image is empty",
  "已复制，粘贴到对话里即可": "Copied — paste it into the chat",
  "复制失败，请手动输入": "Copy failed — type it manually",
  "这个工作区还没有开始": "This workspace has not started yet",
  "插件运行日志": "Plugin runtime log",
  "开启插件运行日志（排障用）": "Enable plugin runtime log (troubleshooting)",
  "写到 ~/.continue-learning/log.jsonl（JSONL，512KB 轮转，保留最近 7 天）；记录工具调用、接口访问与客户端事件，不含对话原文。": "Writes to ~/.continue-learning/log.jsonl (JSONL, rotates at 512KB, keeps 7 days); records tool calls, route hits and client events, never conversation text.",
  "导出运行日志": "Export runtime log",
  "开启后会把插件活动写入 log.jsonl，用于排障；不影响学习数据。": "When on, plugin activity is written to log.jsonl for troubleshooting; learning data is untouched.",
  "已导出到 {0}": "Exported to {0}",
  "写到 ~/.continue-learning/log.jsonl，只用于排障，不含对话原文。": "Writes to ~/.continue-learning/log.jsonl for troubleshooting only; never conversation text.",
  "最近项目记忆": "Last project memory",
  "清除": "Clear",
  "最近项目只用于侧栏展示兜底（保留 30 天），不影响学习数据。": "Last-project memory only backs the sidebar display (kept 30 days); it never affects learning data.",
  "无": "None",
  "回到对话说「开始学习」，第一次使用时会自动创建学习目录（只建一次）。": "Say “start learning” in the chat — the first use creates the learning folder (once).",
  "打开对话开始": "Back to chat",
  "背景图读取失败": "Could not load the image",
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
    // 宿主 sessions 服务在 apply 时注入；会话 id / cwd 供状态路由做默认作用域。
    let sessionsService = null;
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
    const readSession = () => {
      try {
        const snapshot = sessionsService?.list?.getSnapshot?.();
        const byId = snapshot?.byId;
        const id = (typeof sessionsService?.current === "string" && sessionsService.current !== ""
          ? sessionsService.current
          : typeof snapshot?.current === "string" && snapshot.current !== "" ? snapshot.current : null)
          ?? readStoredSessionId();
        const entry = id && byId && typeof byId === "object" ? byId[id] : null;
        const cwd = entry?.cwd ?? entry?.header?.cwd ?? entry?.workspace?.cwd ?? null;
        const resolved = {
          sessionId: id,
          cwd: typeof cwd === "string" && cwd !== "" ? cwd : null,
        };
        if (!resolved.cwd) uiLog("session-cwd-missing", JSON.stringify({ id, hasBy: Boolean(byId), hasEntry: Boolean(entry) }));
        return resolved;
      } catch {
        return { sessionId: readStoredSessionId(), cwd: null };
      }
    };
    const { useState, useEffect, useCallback, useRef } = React;

    const FOUR_KEYS = t("没想起来 / 有点卡 / 想起来了 / 太熟了");

    const CSS = `
      .cl-root {
        --cl-surface: var(--dsw-alias-bg-layer-1, #ffffff);
        --cl-surface2: var(--dsw-alias-bg-layer-2, #f5f6f7);
        --cl-border: var(--dsw-alias-border-l1, rgba(0, 0, 0, .08));
        --cl-fg: var(--dsw-alias-label-primary, #1f2329);
        --cl-muted: var(--dsw-alias-label-secondary, #646a73);
        --cl-faint: var(--dsw-alias-label-tertiary, #8f959e);
        --cl-accent: #248a5f;
        --cl-accent-ink: #ffffff;
        --cl-accent-dim: rgba(36, 138, 95, .10);
        --cl-warm: #a8721c;
        --cl-track: rgba(16, 24, 22, .08);
        --cl-bg: var(--dsw-alias-bg-base, transparent);
        color: var(--cl-fg);
        font-family: "SF Pro Text", "PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif;
        font-size: var(--dsh-content-font-size, 13px);
        line-height: 1.55;
        -webkit-font-smoothing: antialiased;
      }
      /* DSH 主题由宿主写在 body[data-ds-dark-theme] 上；浅色/深色/跟随系统都会落到这个属性。 */
      body[data-ds-dark-theme] .cl-root {
        --cl-accent: #6fd6ab;
        --cl-accent-ink: #06231a;
        --cl-accent-dim: rgba(111, 214, 171, .14);
        --cl-warm: #f2c777;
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
        font-size: 10px; font-weight: 700; letter-spacing: .13em;
        text-transform: uppercase; color: var(--cl-faint);
      }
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
      .cl-card.quiet { background: transparent; border-style: dashed; }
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
      .cl-chip {
        display: inline-flex; align-items: center; gap: 3px;
        border-radius: 999px; padding: 1.5px 8px; font-size: 11px;
        background: var(--cl-surface2); color: var(--cl-muted);
        border: 1px solid var(--cl-border); white-space: nowrap;
      }
      .cl-chip.accent { background: var(--cl-accent-dim); color: var(--cl-accent); border-color: transparent; }
      .cl-chip.warm { background: rgba(242,199,119,.12); color: var(--cl-warm); border-color: transparent; }
      .cl-bar { height: 6px; border-radius: 999px; background: var(--cl-track); overflow: hidden; }
      .cl-bar > i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--cl-accent), #a9ecd0); }
      .cl-list { list-style: none; margin: 0; padding: 0; }
      .cl-list > li { padding: 8px 0; border-top: 1px dashed var(--cl-border); }
      .cl-list > li:first-child { border-top: 0; }
      .cl-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; border-top: 1px dashed var(--cl-border); font-size: 12px; }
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
      body[data-cl-view="1"] [data-conversation-scroll] { padding-bottom: 0 !important; }
      body[data-cl-view="1"] .cl-wb { min-height: 100%; }
      .cl-wb-wide .cl-main { padding: 26px 38px 48px; }
      .cl-wb-wide .cl-main-inner { max-width: none; }
      .cl-wb-wide .cl-hero { max-width: none; }
      .cl-composer-toggle { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--cl-line); background: transparent; color: var(--cl-ink-2); font-size: 12.5px; cursor: pointer; }
      .cl-composer-toggle:hover { color: var(--cl-ink); border-color: var(--cl-accent); }
      .cl-composer-toggle[data-on="0"] { opacity: .55; }
      .cl-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
      .cl-header .cl-sub { font-size: 12px; color: var(--cl-muted); margin-top: 4px; }
      .cl-controls { display: flex; align-items: center; gap: 8px; flex: none; }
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
        position: sticky; bottom: 12px; margin-top: 14px;
        display: inline-flex; align-items: center; gap: 6px;
        background: var(--cl-surface); border: 1px solid var(--cl-border);
        border-radius: 999px; padding: 5px 12px; font-size: 11.5px; color: var(--cl-muted);
        box-shadow: 0 6px 20px rgba(0,0,0,.25);
      }
      .cl-kanban { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
      .cl-lane { background: var(--cl-surface2); border: 1px solid var(--cl-border); border-radius: 12px; padding: 10px; min-height: 140px; display: flex; flex-direction: column; gap: 8px; }
      .cl-lane.is-over { border-color: var(--cl-accent); background: var(--cl-surface); }
      .cl-lane-h { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: var(--cl-muted); }
      .cl-idea { background: var(--cl-surface); border: 1px solid var(--cl-border); border-radius: 10px; padding: 8px 9px; cursor: grab; }
      .cl-idea:active { cursor: grabbing; }
      .cl-idea.dragging { opacity: .5; }
      .cl-idea-t { font-size: 12.5px; font-weight: 560; line-height: 1.45; }
      .cl-idea-b { font-size: 11.5px; color: var(--cl-muted); margin-top: 3px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      .cl-lane-empty { border: 1px dashed var(--cl-border); border-radius: 9px; padding: 8px; font-size: 11px; color: var(--cl-faint); text-align: center; }
      .cl-diff { margin-top: 8px; border: 1px solid var(--cl-border); border-radius: 9px; padding: 6px 0; max-height: 240px; overflow: auto; background: var(--cl-surface); }
      .cl-diff-line { display: flex; gap: 8px; font: 11px/1.6 var(--cl-mono, ui-monospace, monospace); padding: 0 9px; white-space: pre-wrap; word-break: break-word; }
      .cl-diff-line.add { background: color-mix(in srgb, var(--cl-accent) 16%, transparent); }
      .cl-diff-line.del { background: color-mix(in srgb, var(--cl-warm, #e9a86b) 14%, transparent); color: var(--cl-muted); }
      .cl-btn.sm { padding: 5px 11px; font-size: 12px; border-radius: 8px; }
      .cl-md { font-size: 13.5px; line-height: 1.75; color: var(--cl-ink); overflow-wrap: anywhere; }
      .cl-md-p { margin: 8px 0; }
      .cl-md-h { margin: 18px 0 8px; line-height: 1.35; }
      .cl-md-list { margin: 8px 0; padding-left: 22px; }
      .cl-md-list li { margin: 3px 0; }
      .cl-md-quote { margin: 10px 0; padding: 6px 12px; border-left: 3px solid var(--cl-accent); background: var(--cl-inset); border-radius: 0 8px 8px 0; color: var(--cl-ink-2); }
      .cl-md-pre { margin: 10px 0; padding: 12px 14px; background: rgba(9, 13, 24, 0.55); border-radius: 10px; overflow: auto; font-size: 12px; line-height: 1.6; }
      .cl-md-hint { margin: 10px 0 4px; padding: 7px 11px; border-radius: 8px; background: var(--cl-inset); border: 1px dashed var(--cl-line); color: var(--cl-ink-2); font-size: 11.5px; }
      .cl-mermaid { margin: 8px 0; }
      .cl-mermaid svg { max-width: 100%; height: auto; }
      .cl-md-task { list-style: none; }
      .cl-md { color-scheme: dark; }
      .cl-md img { max-width: 100%; border-radius: 10px; display: block; margin: 10px 0; }
      .cl-md-tablewrap { overflow-x: auto; margin: 12px 0; }
      .cl-md-table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 1.55; }
      .cl-md-table th, .cl-md-table td { border: 1px solid var(--cl-line); padding: 7px 10px; text-align: left; vertical-align: top; }
      .cl-md-table th { background: var(--cl-inset); font-weight: 600; color: var(--cl-ink); }
      .cl-md-table tr:nth-child(even) td { background: color-mix(in srgb, var(--cl-inset) 55%, transparent); }
      .cl-md-link { color: var(--cl-accent); }
      .cl-md-wiki { color: var(--cl-accent-2, #9fb2cc); }
      .cl-md code { background: var(--cl-inset); border-radius: 4px; padding: 1px 5px; font-size: 0.92em; }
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
      @media (max-width: 760px) { .cl-page-split { grid-template-columns: minmax(0, 1fr); } }
      .cl-bars { display: flex; align-items: flex-end; gap: 10px; height: 108px; margin: 6px 0 2px; }
      .cl-bars > div { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; min-width: 0; }
      .cl-bars i {
        width: 100%; max-width: 26px; border-radius: 4px 4px 2px 2px;
        background: linear-gradient(180deg, var(--cl-accent), rgba(111,214,171,.35));
      }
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
      .cl-rail-mini .cl-rail-toggle { width: 26px; height: 26px; }
      /* 独立编辑窗口：覆盖整个面板的浮层，编辑区不被侧栏挤窄。 */
      .cl-overlay {
        position: fixed; inset: 0; z-index: 260; display: flex;
        align-items: center; justify-content: center; padding: 18px;
        background: rgba(6, 9, 14, .56);
      }
      .cl-overlay-card {
        display: flex; flex-direction: column; gap: 10px;
        width: min(1160px, 100%); height: min(92vh, 940px);
        padding: 16px 18px 14px; border: 1px solid var(--cl-border); border-radius: 14px;
        background: var(--cl-bg); box-shadow: 0 30px 70px rgba(0, 0, 0, .38); overflow: hidden;
      }
      .cl-overlay-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .cl-overlay-title { font-size: 15px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cl-overlay-body { flex: 1; min-height: 0; display: flex; gap: 12px; }
      .cl-overlay-body > * { flex: 1; min-width: 0; min-height: 0; }
      .cl-overlay-body .cl-page-split { flex: 1; min-height: 0; }
      .cl-overlay-body textarea.cl-rev-editor { height: 100%; resize: none; }
      .cl-overlay-body .cl-md { overflow: auto; padding-right: 6px; }
      .cl-rich-toolbar { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
      .cl-rich-toolbar button {
        border: 1px solid var(--cl-border); background: transparent; color: var(--cl-muted);
        font: inherit; font-size: 11.5px; line-height: 1.3; padding: 3px 8px; border-radius: 6px; cursor: pointer;
      }
      .cl-rich-toolbar button:hover { background: var(--cl-surface2); color: var(--cl-fg, var(--cl-muted)); }
      .cl-rich {
        flex: 1; min-height: 0; overflow: auto; outline: none;
        padding: 10px 12px; border: 1px solid var(--cl-border); border-radius: 8px;
        font-size: 13.5px; line-height: 1.8;
      }
      .cl-rich:focus { border-color: var(--cl-accent); }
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
    `;

    function Icon({ name, size = 14 }) {
      const paths = {
        sun: ["M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4", "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"],
        layers: ["M12 3 3 8l9 5 9-5-9-5z", "M3 12l9 5 9-5", "M3 16l9 5 9-5"],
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
        width: size, height: size, viewBox: "0 0 32 32",
        className: "cl-mark", "aria-hidden": "true", focusable: "false",
      },
        h("defs", null,
          h("linearGradient", { id: gid, gradientUnits: "userSpaceOnUse", x1: "3", y1: "26", x2: "29", y2: "8" },
            h("stop", { offset: "0%", stopColor: "#e9a86b" }),
            h("stop", { offset: "38%", stopColor: "#3f4462" }),
            h("stop", { offset: "68%", stopColor: "#6f8fd4" }),
            h("stop", { offset: "100%", stopColor: "#f6e9d3" }),
          ),
        ),
        h("path", {
          d: "M4.20 24.80L4.29 24.76 L4.37 24.72 L4.46 24.69 L4.54 24.67 L4.63 24.65 L4.71 24.63 L4.80 24.62 L4.88 24.61 L4.97 24.61 L5.05 24.61 L5.14 24.61 L5.22 24.61 L5.31 24.61 L5.40 24.61 L5.48 24.62 L5.57 24.62 L5.65 24.62 L5.74 24.62 L5.82 24.62 L5.91 24.61 L5.99 24.60 L6.08 24.58 L6.16 24.56 L6.25 24.54 L6.33 24.51 L6.42 24.47 L6.51 24.42 L6.59 24.37 L6.68 24.31 L6.76 24.24 L6.85 24.16 L6.93 24.05 L7.02 23.92 L7.10 23.79 L7.19 23.66 L7.27 23.52 L7.36 23.37 L7.44 23.23 L7.53 23.08 L7.62 22.93 L7.70 22.78 L7.79 22.62 L7.87 22.47 L7.96 22.31 L8.04 22.16 L8.13 22.00 L8.21 21.84 L8.30 21.69 L8.38 21.53 L8.47 21.38 L8.55 21.23 L8.64 21.08 L8.73 20.93 L8.81 20.79 L8.90 20.65 L8.98 20.51 L9.07 20.38 L9.15 20.25 L9.24 20.13 L9.32 20.01 L9.41 19.89 L9.49 19.78 L9.58 19.68 L9.66 19.58 L9.75 19.48 L9.84 19.40 L9.92 19.31 L10.01 19.24 L10.09 19.17 L10.18 19.10 L10.26 19.05 L10.35 19.00 L10.43 18.95 L10.52 18.91 L10.60 18.88 L10.69 18.85 L10.77 18.83 L10.86 18.81 L10.95 18.80 L11.03 18.80 L11.12 18.79 L11.20 18.80 L11.29 18.81 L11.37 18.82 L11.46 18.84 L11.54 18.86 L11.63 18.88 L11.71 18.91 L11.80 18.94 L11.88 18.97 L11.97 19.00 L12.06 19.04 L12.14 19.08 L12.23 19.11 L12.31 19.15 L12.40 19.19 L12.48 19.23 L12.57 19.26 L12.65 19.30 L12.74 19.33 L12.82 19.37 L12.91 19.40 L12.99 19.43 L13.08 19.45 L13.17 19.47 L13.25 19.49 L13.34 19.51 L13.42 19.52 L13.51 19.52 L13.59 19.52 L13.68 19.52 L13.76 19.51 L13.85 19.50 L13.93 19.48 L14.02 19.45 L14.10 19.42 L14.19 19.38 L14.28 19.34 L14.36 19.29 L14.45 19.24 L14.53 19.17 L14.62 19.11 L14.70 19.03 L14.79 18.95 L14.87 18.87 L14.96 18.78 L15.04 18.68 L15.13 18.58 L15.21 18.47 L15.30 18.36 L15.39 18.24 L15.47 18.12 L15.56 17.99 L15.64 17.86 L15.73 17.72 L15.81 17.58 L15.90 17.44 L15.98 17.30 L16.07 17.15 L16.15 17.00 L16.24 16.85 L16.32 16.70 L16.41 16.54 L16.50 16.39 L16.58 16.23 L16.67 16.08 L16.75 15.92 L16.84 15.77 L16.92 15.62 L17.01 15.47 L17.09 15.32 L17.18 15.17 L17.26 15.03 L17.35 14.89 L17.43 14.75 L17.52 14.62 L17.61 14.49 L17.69 14.36 L17.78 14.24 L17.86 14.12 L17.95 14.01 L18.03 13.91 L18.12 13.81 L18.20 13.71 L18.29 13.62 L18.37 13.54 L18.46 13.46 L18.54 13.39 L18.63 13.32 L18.72 13.26 L18.80 13.21 L18.89 13.16 L18.97 13.11 L19.06 13.08 L19.14 13.05 L19.23 13.02 L19.31 13.00 L19.40 12.98 L19.48 12.97 L19.57 12.97 L19.65 12.97 L19.74 12.97 L19.83 12.98 L19.91 12.99 L20.00 13.00 L20.08 13.02 L20.17 13.03 L20.25 13.06 L20.34 13.08 L20.42 13.10 L20.51 13.13 L20.59 13.15 L20.68 13.18 L20.76 13.21 L20.85 13.23 L20.94 13.26 L21.02 13.28 L21.11 13.30 L21.19 13.32 L21.28 13.34 L21.36 13.35 L21.45 13.37 L21.53 13.37 L21.62 13.38 L21.70 13.38 L21.79 13.38 L21.87 13.37 L21.96 13.36 L22.05 13.35 L22.13 13.32 L22.22 13.30 L22.30 13.27 L22.39 13.23 L22.47 13.19 L22.56 13.14 L22.64 13.09 L22.73 13.04 L22.81 12.98 L22.90 12.91 L22.98 12.84 L23.07 12.76 L23.16 12.68 L23.24 12.60 L23.33 12.51 L23.41 12.42 L23.50 12.32 L23.58 12.22 L23.67 12.12 L23.75 12.01 L23.84 11.91 L23.92 11.80 L24.01 11.69 L24.09 11.58 L24.18 11.46 L24.27 11.35 L24.35 11.24 L24.44 11.13 L24.52 11.02 L24.61 10.91 L24.69 10.80 L24.78 10.69 L24.86 10.59 L24.95 10.49 L25.03 10.39 L25.12 10.30 L25.20 10.21 L25.29 10.12 L25.38 10.04 L25.46 9.96 L25.55 9.88 L25.63 9.81 L25.72 9.75 L25.80 9.69 L25.89 9.63 L25.97 9.58 L26.06 9.54 L26.14 9.50 L26.23 9.46 L26.31 9.43 L26.40 9.40", fill: "none", stroke: `url(#${gid})`, strokeWidth: 3.1, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        h("path", {
          d: "M25.92 12.71 L27.78 8.58 L23.27 8.23", fill: "none", stroke: `url(#${gid})`, strokeWidth: 3.1, strokeLinecap: "round", strokeLinejoin: "round",
        }),
      );
    }
    // cl-icon:end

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

    function Chip({ children, tone }) {
      return h("span", { className: "cl-chip" + (tone ? " " + tone : "") }, children);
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

    function ProjectPicker({ data, project, onChange }) {
      const raw = data?.projects ?? [];
      const current = project || "default";
      // 空的兜底桶不参与选择：未绑定时显示“未绑定项目”，有卡时才允许切回。
      const list = raw.filter((name) => name !== "default" || current === "default");
      if (!list.includes(current)) list.unshift(current);
      const label = (item) => (item === "default" ? t("未绑定项目") : item);
      return h(
        "select",
        { className: "cl-select", value: current, onChange: (event) => onChange(event.target.value) },
        list.map((item) => h("option", { key: item, value: item }, label(item))),
      );
    }

    function ScreenToday({ data, onCopy, onChat }) {
      const due = data.queue?.due ?? { total: 0, overdue: 0 };
      const goal = data.goal;
      const progress = goal
        ? Math.min(1, (goal.doneThisWeek ?? 0) / Math.max(1, (goal.doneThisWeek ?? 0) + (goal.dueInScope ?? 0)))
        : 0;
      return h(
        "div",
        null,
        h(
          "div",
          { className: "cl-card", style: { padding: "16px 18px", background: "linear-gradient(160deg, var(--cl-surface2), var(--cl-surface))" } },
          h("div", { className: "cl-kicker" }, "today"),
          h("div", { className: "cl-brand", style: { gap: 14, marginTop: 6 } },
            h("div", { style: { minWidth: 0 } },
              h("div", { className: "cl-h1", style: { fontSize: 26 } }, due.total > 0 ? t("{0} 张到期", [due.total]) : t("今天没有到期的卡")),
              h("div", { className: "cl-muted", style: { marginTop: 4 } },
                due.overdue > 0 ? t("其中 {0} 张逾期，不催，回来就好。", [due.overdue]) : t("按自己的节奏来，三五张就够。"))),
            h("div", { style: { marginLeft: "auto", textAlign: "right", flex: "none" } },
              h("div", { style: { fontSize: 11, color: "var(--cl-muted)" } }, t("今日已过")),
              h("div", { className: "cl-mono", style: { fontSize: 22, fontWeight: 700 } }, String(data.today?.reviews ?? 0)),
              h("div", { style: { fontSize: 11, color: "var(--cl-faint)" } }, t("次")))),
          h("div", { className: "cl-stat-row", style: { marginTop: 14 } },
            h(Stat, { label: t("到期"), value: due.total, hint: due.overdue ? t("{0} 逾期", [due.overdue]) : t("今日") }),
            h(Stat, { label: t("新卡额度"), value: data.queue?.newQuotaLeft ?? 0, hint: t("可建") }),
            h(Stat, { label: t("今日复习"), value: data.today?.reviews ?? 0, hint: t("次") })),
          data.todayPlan
            ? h("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12, fontSize: 12 } },
                h(Chip, { tone: (data.todayPlan.streak?.current ?? 0) > 0 ? "good" : "muted" },
                  (data.todayPlan.streak?.current ?? 0) > 0 ? t("连续 {0} 天", [data.todayPlan.streak.current]) : t("今天还没开始")),
                h("span", { className: "cl-faint" },
                  data.todayPlan.planned > 0
                    ? t("今日建议 {0} 张 · 约 {1} 分钟", [data.todayPlan.planned, data.todayPlan.minutes])
                    : t("按自己的节奏来")),
                h("span", { className: "cl-faint", style: { marginLeft: "auto" } }, data.todayPlan.reason ?? ""))
            : null,
        ),
        goal
          ? h(
              Card,
              null,
              h("div", { style: { display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" } },
                h("div", null,
                  h(Kicker, null, t("目标")),
                  h("div", { className: "cl-h2", style: { fontSize: 14, marginTop: 3 } }, goal.title ?? t("学习目标"))),
                h(Chip, { tone: "warm" }, goal.daysLeft !== null && goal.daysLeft !== undefined ? t("还剩 {0} 天", [goal.daysLeft]) : t("长期"))),
              h("div", { className: "cl-bar", style: { marginTop: 10 } }, h("i", { style: { width: Math.round(progress * 100) + "%" } })),
              h("div", { className: "cl-faint", style: { marginTop: 6, fontSize: 11.5 } },
                t("本周已过 {0} 张 · 范围内到期 {1} 张", [goal.doneThisWeek ?? 0, goal.dueInScope ?? 0])),
            )
          : null,
        data.plan && data.plan.nodes.length === 0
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
                  h(Btn, { key: phase, size: "sm", variant: phase === "beginner" ? "primary" : "ghost", onClick: () => onCopy(t("{0}。我想学：", [text]), "wizard") }, t(label)))),
              h("div", { className: "cl-faint", style: { marginTop: 8, fontSize: 11.5 } },
                t("选完把指令粘贴给 agent，它会用 cl_diagnose 给出一条路径。")),
            )
          : null,

        data.plan && data.plan.nodes.length
          ? h(
              Card,
              null,
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 } },
                h("div", null,
                  Kicker({ children: t("学习路径") }),
                  h("div", { className: "cl-h2", style: { fontSize: 14, marginTop: 3 } },
                    data.plan.activeNode ? data.plan.activeNode.title : t("当前没有进行中的单元"))),
                h(Chip, { tone: "muted" }, t("{0}/{1} 单元", [data.plan.progress.done, data.plan.progress.total]))),
              h("div", { className: "cl-bar", style: { marginTop: 10 } }, h("i", { style: { width: data.plan.progress.percent + "%" } })),
              h("div", { style: { display: "grid", gap: 6, marginTop: 10 } },
                data.plan.nodes.slice(0, 4).map((node) =>
                  h("div", { key: node.id, style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, opacity: node.status === "done" ? 0.6 : 1 } },
                    h("span", {
                      style: {
                        width: 6, height: 6, borderRadius: 999, flex: "none",
                        background: node.status === "done" ? "var(--cl-accent)" : node.status === "active" ? "var(--cl-accent-2)" : "var(--cl-faint)",
                      },
                    }),
                    h("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, node.title),
                    node.status === "active" && node.id === data.plan.activeNode?.id
                      ? h(Btn, { size: "sm", onClick: () => onCopy(t("开始学习，先学「{0}」这一单元", [node.title]), "node") }, t("开始"))
                      : null)),
              ),
              h("div", { className: "cl-faint", style: { marginTop: 8, fontSize: 11.5 } },
                t("路径由 cl_plan 维护；单元完成度会随复习自动更新。")),
            )
          : null,
        h(
          Card,
          null,
          Kicker({ children: t("开始一轮") }),
          h("div", { className: "cl-faint", style: { fontSize: 12, margin: "2px 0 10px", lineHeight: 1.7 } },
            t("不用复制任何指令。回到对话，直接说「开始学习」或「今天过 5 张」，agent 会一张一张带你过。")),
          h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
            h(Btn, { variant: "primary", icon: "sun", onClick: onChat ?? (() => onCopy(t("开始学习"), "chat")) }, t("回到对话开始")),
            h(Btn, { icon: "layers", onClick: () => onCopy(t("开始学习，今天过 5 张就好"), "quick") }, t("复制一句起步话"))),
          h("div", { style: { marginTop: 8 } },
            h(Btn, { variant: "ghost", onClick: () => onCopy(t("今天先不学，帮我推到明天"), "skip") }, t("今天先不学"))),
          h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 6 } }, t("四键：") + FOUR_KEYS),
        ),
        h(
          Card,
          { quiet: true },
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline" } },
            h(Kicker, null, t("知识页")),
            h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("{0} 页", [(data.pages ?? []).length]))),
          (data.pages ?? []).length === 0
            ? h("div", { className: "cl-faint", style: { fontSize: 12, marginTop: 6 } }, t("还没有已发布的页面。让 agent 整理一段内容时会起草。"))
            : h("ul", { className: "cl-list", style: { marginTop: 4 } },
                (data.pages ?? []).slice(0, 4).map((page) => h("li", { key: page.slug, style: { fontSize: 12.5 } }, page.title))),
        ),
      );
    }

    function ScreenReview({ data, onCopy }) {
      const cards = data.queue?.cards ?? [];
      const sessions = data.sessions ?? [];
      return h(
        "div",
        null,
        h(
          Card,
          null,
          Kicker({ children: t("队列") }),
          h("div", { className: "cl-h2", style: { marginTop: 3 } },
            cards.length ? t("今天先过这些（{0}）", [cards.length]) : t("没有待复习的卡")),
          h("div", { className: "cl-faint", style: { fontSize: 11.5, margin: "4px 0 8px" } },
            t("在对话里一张张来；先自己想，再看判据。")),
          cards.length
            ? h("ul", { className: "cl-list" },
                cards.map((item, index) =>
                  h("li", { key: item.cardId },
                    h("div", { style: { display: "flex", gap: 8, alignItems: "baseline" } },
                      h("span", { className: "cl-mono cl-faint", style: { fontSize: 11, flex: "none" } }, String(index + 1).padStart(2, "0")),
                      h("span", { style: { fontSize: 12.5 } }, item.front)),
                    (item.tags ?? []).length
                      ? h("div", { style: { marginTop: 4, paddingLeft: 22 } }, (item.tags ?? []).map((tag) => h(Chip, { key: tag }, tag)))
                      : null)))
            : h("div", { className: "cl-empty" }, t("空队列也很好；去聊点东西再回来。")),
        ),
        sessions.length
          ? h(
              Card,
              null,
              Kicker({ children: t("进行中") }),
              sessions.map((session) =>
                h("div", { key: session.sessionId, className: "cl-row" },
                  h("span", null, t("{0} · 已过 {1}/{2} 张", [t(MODE_LABELS[session.mode] ?? session.mode), session.reviewed, session.limit])),
                  h(Chip, { tone: "accent" }, t("继续")))),
            )
          : null,
        h(Btn, { icon: "layers", onClick: () => onCopy(t("帮我串讲 3 张关联的卡，然后我再逐张复述"), "serial") }, t("帮我串起来讲")),
      );
    }

    function ScreenFinish({ data, onCopy }) {
      return h(
        "div",
        null,
        h(
          Card,
          null,
          Kicker({ children: t("收尾") }),
          h("div", { className: "cl-h2", style: { marginTop: 3 } }, t("今天已经过了 {0} 次", [data.today?.reviews ?? 0])),
          h("div", { className: "cl-muted", style: { marginTop: 4, fontSize: 12.5 } },
            t("收尾时说清「今天串起了什么」，再留一个下次可以接着想的 seed。")),
        ),
        data.stageReview
          ? h(Card, null,
              Kicker({ children: t("阶段回顾") }),
              h("div", { className: "cl-h2", style: { marginTop: 3, fontSize: 15 } }, data.stageReview.sentence),
              (data.stageReview.weakest ?? []).length > 0
                ? h("div", { style: { marginTop: 8 } },
                    data.stageReview.weakest.map((item) =>
                      h("div", { key: item.id, className: "cl-row" },
                        h("span", { className: "cl-muted", style: { fontSize: 12 } }, item.front),
                        h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("过了 {0} 次", [item.tries])))))
                : null,
              h("div", { className: "cl-muted", style: { marginTop: 8, fontSize: 12.5 } },
                t("下一步：{0}", [data.stageReview.next ?? "—"])))
          : null,
        h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
          h(Btn, { variant: "primary", icon: "flag", onClick: () => onCopy(t("帮我收尾：说清今天串起了什么，留一个 seed"), "wrap") }, t("让 agent 带我收尾")),
          h(Btn, { icon: "chart", onClick: () => onCopy(t("这阵子学得怎么样"), "stage") }, t("阶段回顾")),
          h(Btn, { icon: "chart", onClick: () => onCopy(t("这周怎么样？帮我看看周报"), "weekly") }, t("看看这一周"))),
      );
    }

    function ScreenSettings({ data }) {
      const config = data.config ?? {};
      const rows = [
        [t("当前项目"), data.project],
        [t("只读"), config.readOnly ? t("是（任何工具都不写盘）") : t("否")],
        [t("一天开始于"), t("{0} 点", [config.dayStartHour ?? 4])],
        [t("每日上限"), t("{0} 张", [config.dailyCap ?? 20])],
        [t("每天新卡"), t("{0} 张", [config.newPerDay ?? 5])],
        [t("提示模式"), t(({ quiet: "安静（只在被问时答）", standard: "标准（每次会话最多一条提示）", proactive: "主动（最多两条，可随时叫停）" })[config.guidance ?? "standard"] ?? "标准（每次会话最多一条提示）")],
        [t("默认项目"), config.projectDefault ?? t("未设置")],
        [t("提醒"), config.reminder?.enabled ? t("开（由计划任务触发）") : t("关")],
      ];
      return h(
        "div",
        null,
        h("p", { className: "cl-muted", style: { margin: "0 0 10px", fontSize: 12 } },
          t("工作区设置：只对当前工作区生效，换工作区不共享。")),
        h(
          Card,
          null,
          rows.map(([label, value]) => h("div", { key: label, className: "cl-row" },
            h("span", { className: "cl-muted" }, label),
            h("span", { className: "cl-mono" }, String(value ?? "")))),
        ),
        h(Card, { quiet: true },
          h("div", { className: "cl-faint", style: { fontSize: 11.5, lineHeight: 1.7 } },
            t("设置只经对话修改（cl_settings_set）。例如：「把一天开始时间改成 5 点」「打开只读」「这周目标改成周五前过完 40 张」。"))),
      );
    }

    let openWorkbench = () => {};

    const WB_NAV = [
      ["today", "今日", "sun"],
      ["review", "待复习", "layers"],
      ["pages", "知识页", "book"],
      ["ideas", "想法", "bulb"],
      ["errors", "错题", "alert"],
      ["trends", "趋势", "chart"],
      ["finish", "收尾", "flag"],
      ["settings", "工作区设置", "sliders"],
    ];

    // 行级 diff：页面修订对比用；行数过大时退化为整段展示，避免卡死。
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

    const IDEA_COLUMNS = [
      ["open", "待验证"],
      ["verified", "已证实"],
      ["refuted", "已证伪"],
      ["done", "已归档"],
    ];

    function ScreenIdeas({ data, onCopy, onReload, onToast }) {
      const ideas = data.ideas ?? [];
      const open = ideas.filter((idea) => idea.status === "open").length;
      const [dragging, setDragging] = useState(null);
      const [over, setOver] = useState(null);

      const move = async (id, status) => {
        const idea = ideas.find((entry) => entry.id === id);
        if (!idea || idea.status === status) return;
        const session = readSession();
        try {
          const res = await fetch("/api/continue-learning/idea-status", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: session.cwd, sessionId: session.sessionId, id, status }),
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
        h(Card, null,
          Kicker({ children: t("想法板") }),
          h("div", { className: "cl-h2", style: { marginTop: 3 } }, t("{0} 条待验证", [open])),
          h("div", { className: "cl-muted", style: { marginTop: 4, fontSize: 12.5 } },
            t("对话里冒出的假设、灵感、待验证的判断，先记一笔；把卡片拖到对应列即可改状态。")),
          h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 } },
            h(Btn, { variant: "primary", icon: "bulb", onClick: () => onCopy(t("帮我把刚才这段记成一条想法"), "idea") }, t("记一条想法")),
            h(Btn, { icon: "book", onClick: () => onCopy(t("把这段整理成一页知识页草稿"), "page") }, t("沉淀成知识页")))),
        ideas.length === 0
          ? h(Card, { quiet: true }, h("div", { className: "cl-faint" }, t("还没有想法。看到一个值得记住的念头时，在对话里说「记一条想法」即可。")))
          : h("div", { className: "cl-kanban" },
              IDEA_COLUMNS.map(([status, label]) =>
                h("section", {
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
                  h("div", { className: "cl-lane-h" }, h("span", null, t(label)), h("span", null, String(ideas.filter((idea) => idea.status === status).length))),
                  ideas.filter((idea) => idea.status === status).map((idea) =>
                    h("article", {
                      key: idea.id,
                      className: "cl-idea" + (dragging === idea.id ? " dragging" : ""),
                      draggable: true,
                      onDragStart: (event) => { event.dataTransfer?.setData("text/plain", idea.id); setDragging(idea.id); },
                      onDragEnd: () => { setDragging(null); setOver(null); },
                    },
                      h("div", { className: "cl-idea-t" }, idea.title),
                      idea.body ? h("div", { className: "cl-idea-b" }, idea.body) : null)),
                  ideas.filter((idea) => idea.status === status).length === 0
                    ? h("div", { className: "cl-lane-empty" }, t("拖到这里"))
                    : null)),
            ),
      );
    }

    function escapeHtml(text) {
      return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function assetUrl(cwd, src) {
      if (!src) return src;
      if (/^(https?:|data:|blob:)/i.test(src)) return src;
      if (!cwd) return src;
      return "/api/continue-learning/asset?cwd=" + encodeURIComponent(cwd) + "&path=" + encodeURIComponent(src);
    }

    function mdInline(text, cwd) {
      let out = escapeHtml(text);
      out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
      out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => `<img alt="${alt}" src="${assetUrl(cwd, src)}" loading="lazy">`);
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => (/^https?:/i.test(href) ? `<a href="${href}" target="_blank" rel="noreferrer">${label}</a>` : `<span class="cl-md-link">${label}</span>`));
      out = out.replace(/\[\[([^\]]+)\]\]/g, '<span class="cl-md-wiki">[[$1]]</span>');
      return out;
    }

    function splitTableRow(line) {
      return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
    }

    function mdHtml(markdown, cwd) {
      const lines = String(markdown ?? "").replace(/\r\n/g, "\n").split("\n");
      const html = [];
      let list = null;
      let inCode = false;
      const closeList = () => {
        if (list) { html.push(`</${list}>`); list = null; }
      };
      const isTableStart = (i) => {
        if (!/^\s*\|/.test(lines[i] ?? "")) return false;
        const next = (lines[i + 1] ?? "").trim();
        return /^\|?[\s:|-]+\|?$/.test(next) && next.includes("-");
      };
      for (let i = 0; i < lines.length; i += 1) {
        const raw = lines[i];
        if (inCode) {
          if (/^\s*```/.test(raw)) { html.push("</code></pre>"); inCode = false; } else { html.push(escapeHtml(raw) + "\n"); }
          continue;
        }
        const line = raw.replace(/\s+$/, "");
        if (isTableStart(i)) {
          closeList();
          const header = splitTableRow(lines[i]);
          i += 1;
          const rows = [];
          while (i + 1 < lines.length && /^\s*\|/.test(lines[i + 1])) {
            rows.push(splitTableRow(lines[i + 1]));
            i += 1;
          }
          html.push(
            '<div class="cl-md-tablewrap"><table class="cl-md-table"><thead><tr>' +
            header.map((cell) => `<th>${mdInline(cell, cwd)}</th>`).join("") +
            '</tr></thead><tbody>' +
            rows.map((row) => "<tr>" + header.map((_, idx) => `<td>${mdInline(row[idx] ?? "", cwd)}</td>`).join("") + "</tr>").join("") +
            "</tbody></table></div>",
          );
          continue;
        }
        const fence = /^\s*```([^\s`]*)/.exec(line);
        if (fence) {
          closeList();
          inCode = true;
          if ((fence[1] ?? "").toLowerCase() === "mermaid") {
            const why = vendorState.error ? "（" + vendorState.error + "）" : "";
            html.push(`<div class="cl-md-hint">${escapeHtml(t("图（Mermaid 暂不支持在面板内渲染；可复制到支持 Mermaid 的工具查看）。") + why)}</div>`);
          }
          html.push('<pre class="cl-md-pre"><code>');
          continue;
        }
        if (!line.trim()) { closeList(); continue; }
        const heading = /^(#{1,4})\s+(.*)$/.exec(line);
        if (heading) {
          closeList();
          const level = Math.min(3, heading[1].length) + 1;
          html.push(`<h${level} class="cl-md-h">${mdInline(heading[2], cwd)}</h${level}>`);
          continue;
        }
        if (/^>\s?/.test(line)) { closeList(); html.push(`<blockquote class="cl-md-quote">${mdInline(line.replace(/^>\s?/, ""), cwd)}</blockquote>`); continue; }
        if (/^[-*]\s+/.test(line)) {
          if (list !== "ul") { closeList(); html.push('<ul class="cl-md-list">'); list = "ul"; }
          html.push(`<li>${mdInline(line.replace(/^[-*]\s+/, ""), cwd)}</li>`);
          continue;
        }
        if (/^\d+[.)]\s+/.test(line)) {
          if (list !== "ol") { closeList(); html.push('<ol class="cl-md-list">'); list = "ol"; }
          html.push(`<li>${mdInline(line.replace(/^\d+[.)]\s+/, ""), cwd)}</li>`);
          continue;
        }
        if (/^-{3,}\s*$/.test(line)) { closeList(); html.push('<hr class="cl-md-hr">'); continue; }
        closeList();
        html.push(`<p class="cl-md-p">${mdInline(line, cwd)}</p>`);
      }
      if (inCode) html.push("</code></pre>");
      closeList();
      return html.join("");
    }

    // —— Markdown / Mermaid：本地 vendor 渲染库（离线，不联网） ——
    const vendorPromises = new Map();
    const vendorState = { ready: false, error: "" };
    function loadVendor(name) {
      if (typeof window === "undefined") return Promise.resolve(false);
      if (vendorPromises.has(name)) return vendorPromises.get(name);
      const promise = new Promise((resolve) => {
        const globalName =
          name === "markdown-it.min.js" ? "markdownit"
            : name === "turndown.js" ? "TurndownService"
              : name === "turndown-plugin-gfm.js" ? "turndownPluginGfm"
                : "mermaid";
        if (window[globalName]) { vendorState.ready = true; resolve(true); return; }
        // 候选 1：宿主通用只读文件路由 /api/file?path=…（同源、按扩展名给 MIME）；
        // 候选 2：插件自己的只读路由（GET 已补 requestBody，兼容当前网关）；
        // 候选 3：DSH 插件静态资源路由（只放行图片扩展名，作为最后退路）。
        const mount = (src) => new Promise((done) => {
          if (typeof fetch === "function") {
            fetch(src, { credentials: "same-origin" })
              .then((res) => { if (!res.ok) uiLog("md-vendor-probe", src.split("?")[0] + " HTTP " + res.status); })
              .catch(() => {});
          }
          const script = document.createElement("script");
          script.src = src;
          script.async = true;
          script.onload = () => {
            const ok = Boolean(window[globalName]);
            if (!ok) uiLog("md-vendor", name + " 已加载但没有导出全局变量");
            done(ok);
          };
          script.onerror = () => { uiLog("md-vendor-probe", src.split("?")[0] + " 脚本加载失败"); done(false); };
          document.head.appendChild(script);
        });
        const apiCandidates = [
          "/api/continue-learning/vendor?name=" + encodeURIComponent(name),
          "/plugins/continue-learning/assets/vendor/" + encodeURIComponent(name),
        ];
        const resolveViaFileRoute = async () => {
          if (typeof fetch !== "function") return false;
          try {
            const res = await fetch("/api/continue-learning/vendor-info", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: "{}",
            });
            if (!res.ok) { uiLog("md-vendor-probe", "vendor-info HTTP " + res.status); return false; }
            const data = await res.json();
            const abs = data?.files?.[name];
            if (typeof abs !== "string" || abs === "") return false;
            return await mount("/api/file?path=" + encodeURIComponent(abs) + "&v=" + Date.now());
          } catch (error) {
            uiLog("md-vendor-probe", "vendor-info 失败：" + String(error?.message ?? error));
            return false;
          }
        };
        (async () => {
          if (await resolveViaFileRoute()) { vendorState.ready = true; resolve(true); return; }
          for (const src of apiCandidates) {
            if (await mount(src)) { vendorState.ready = true; resolve(true); return; }
          }
          resolve(false);
        })();
      });
      vendorPromises.set(name, promise);
      return promise;
    }

    let markdownIt = null;
    let mdWarned = false;
    let mdNotified = false;
    const mdWaiters = new Set();
    function notifyMdWaiters() {
      if (mdNotified) return;
      mdNotified = true;
      mdWaiters.forEach((fn) => { try { fn(); } catch {} });
    }
    function whenMarkdownIt() {
      return loadVendor("markdown-it.min.js").then((ok) => {
        if (!ok || typeof window.markdownit !== "function") return null;
        if (!markdownIt) {
          const md = window.markdownit({ html: false, linkify: true, typographer: false, breaks: false });
          md.renderer.rules.image = (tokens, idx, options, env, self) => {
            const token = tokens[idx];
            token.attrSet("src", assetUrl(env?.cwd, token.attrGet("src") ?? ""));
            token.attrSet("loading", "lazy");
            return self.renderToken(tokens, idx, options);
          };
          const baseLink = md.renderer.rules.link_open || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
          md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
            const href = tokens[idx].attrGet("href") ?? "";
            if (/^https?:/i.test(href)) { tokens[idx].attrSet("target", "_blank"); tokens[idx].attrSet("rel", "noreferrer noopener"); }
            return baseLink(tokens, idx, options, env, self);
          };
          md.renderer.rules.fence = (tokens, idx) => {
            const token = tokens[idx];
            const lang = (token.info || "").trim().split(/\s+/)[0].toLowerCase();
            if (lang === "mermaid") {
              return '<div class="cl-mermaid" data-code="' + encodeURIComponent(token.content) + '">' +
                '<div class="cl-md-hint">' + escapeHtml(t("图渲染中…若一直不出现，说明该图语法暂不支持。")) + "</div></div>";
            }
            const cls = lang ? ' class="language-' + escapeHtml(lang) + '"' : "";
            return '<pre class="cl-md-pre"><code' + cls + ">" + escapeHtml(token.content) + "</code></pre>";
          };
          markdownIt = md;
        }
        notifyMdWaiters();
        return markdownIt;
      });
    }

    let whenTurndownCache = null;
    function whenTurndown() {
      if (whenTurndownCache) return whenTurndownCache;
      whenTurndownCache = Promise.all([loadVendor("turndown.js"), loadVendor("turndown-plugin-gfm.js")])
        .then(([a, b]) => a && b && typeof window.TurndownService === "function");
      return whenTurndownCache;
    }

    // 富文本编辑 → Markdown：turndown 负责 HTML 回写；我们自己的提示节点先摘掉，避免混进正文。
    function htmlToMarkdown(html) {
      try {
        const Service = window.TurndownService;
        if (typeof Service !== "function") return null;
        const service = new Service({
          headingStyle: "atx",
          codeBlockStyle: "fenced",
          bulletListMarker: "-",
          emDelimiter: "*",
          strongDelimiter: "**",
        });
        const gfm = window.turndownPluginGfm;
        if (gfm?.gfm) service.use(gfm.gfm);
        const box = document.createElement("div");
        box.innerHTML = String(html ?? "");
        box.querySelectorAll(".cl-md-hint, .cl-mermaid").forEach((node) => node.remove());
        return service.turndown(box).replace(/\n{3,}/g, "\n\n").trim() + "\n";
      } catch (error) {
        uiLog("rich-to-md-fail", String(error?.message ?? error));
        return null;
      }
    }

    function normalizeHeading(text) {
      return String(text ?? "").replace(/\s+/g, "");
    }

    function renderMarkdown(text, cwd, title) {
      const source = String(text ?? "").replace(/\r\n/g, "\n");
      const md = markdownIt;
      if (!md) return mdHtml(source, cwd);
      const tokens = md.parse(source, { cwd });
      if (title && tokens[0]?.type === "heading_open" && tokens[0].tag === "h1" &&
          tokens[1]?.type === "inline" && normalizeHeading(tokens[1].content) === normalizeHeading(title)) {
        tokens.splice(0, 3);
      }
      let html = md.renderer.render(tokens, md.options, { cwd });
      html = html.replace(/<li>\[( |x|X)\]\s+/g, (m, flag) => '<li class="cl-md-task"><input type="checkbox" disabled' + (flag === " " ? "" : " checked") + "> ");
      return html;
    }

    const mermaidCache = new Map();
    function paintMermaid(root) {
      if (!root || typeof root.querySelectorAll !== "function") return;
      const boxes = Array.from(root.querySelectorAll(".cl-mermaid[data-code]"));
      if (!boxes.length) return;
      loadVendor("mermaid.min.js").then((ok) => {
        const mermaid = ok ? window.mermaid : null;
        if (!mermaid) return;
        const dark = root.closest?.(".cl-root")?.getAttribute("data-cl-mode") === "dark";
        try {
          mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default", fontFamily: "inherit" });
        } catch {}
        boxes.forEach((box, index) => {
          const code = decodeURIComponent(box.getAttribute("data-code") ?? "");
          const key = (dark ? "d:" : "l:") + code;
          const cached = mermaidCache.get(key);
          if (cached) {
            box.innerHTML = cached;
            return;
          }
          const id = "cl-mermaid-" + Date.now() + "-" + index;
          const fail = (error) => {
            box.innerHTML = '<div class="cl-md-hint">' + escapeHtml(t("图渲染失败：{0}", [String(error?.message ?? error)])) + "</div>";
          };
          try {
            Promise.resolve(mermaid.render(id, code)).then((result) => {
              const svg = result?.svg ?? "";
              if (svg) {
                if (mermaidCache.size > 40) mermaidCache.clear();
                mermaidCache.set(key, svg);
              }
              box.innerHTML = svg;
            }).catch(fail);
          } catch (error) {
            fail(error);
          }
        });
      });
    }

    function MdBody({ text, cwd, title, className, style }) {
      const ref = React.useRef(null);
      const [, bump] = React.useState(0);
      React.useEffect(() => {
        const wake = () => bump((value) => value + 1);
        mdWaiters.add(wake);
        whenMarkdownIt();
        return () => { mdWaiters.delete(wake); };
      }, []);
      React.useEffect(() => { paintMermaid(ref.current); }, [text, markdownIt]);
      const rendered = React.useMemo(() => {
        try {
          return { html: renderMarkdown(text, cwd, title), failed: false };
        } catch (error) {
          if (!mdWarned) {
            mdWarned = true;
            uiLog("page-render-error", String((error && error.message) || error));
          }
          return { html: "", failed: true };
        }
      }, [text, cwd, title, markdownIt]);
      const html = rendered.html;
      const failed = rendered.failed;
      return h("div", { ref, className: className ?? "cl-md", style },
        failed ? h("pre", { className: "cl-md-pre" }, String(text ?? "")) : h("div", { dangerouslySetInnerHTML: { __html: html } }));
    }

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

    function downloadText(filename, text, mime) {
      try {
        const blob = new Blob([text], { type: mime + ";charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        // 浏览器阻止下载时，文件已写入工作区，可手动打开。
      }
    }

    function ScreenPages({ data, onCopy, onReload, onToast }) {
      const pages = data.pages ?? [];
      const health = data.health ?? null;
      const healthTotals = health?.totals ?? null;
      const [expanded, setExpanded] = useState(null);
      const [detail, setDetail] = useState({});
      const [picked, setPicked] = useState({});
      const healthPrompt = t("跑一下知识健康检查（cl_page_health），列出孤儿页、断链、久未更新页、没挂页的卡和待审草稿，先问我整理哪一类。");
      const [pageView, setPageView] = useState({});
      const loadDetail = async (slug, view) => {
        const switchStart = Date.now();
        const session = readSession();
        try {
          const res = await fetch("/api/continue-learning/page-detail", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: session.cwd, sessionId: session.sessionId, slug, view }),
          });
          const payload = await res.json().catch(() => null);
          if (!res.ok || payload?.ok !== true) {
            uiLog("page-detail-fail", slug + " " + res.status + " " + JSON.stringify(payload?.error ?? null));
            setDetail((prev) => ({ ...prev, [slug]: { view, error: "fail" } }));
            return;
          }
          setDetail((prev) => ({ ...prev, [slug]: { ...payload.value, view } }));
          uiLog("page-detail-ms", JSON.stringify({ slug, ms: Date.now() - switchStart }));
        } catch (error) {
          uiLog("page-detail-error", String((error && error.message) || error));
          setDetail((prev) => ({ ...prev, [slug]: { view, error: "throw" } }));
        }
      };
      const openPage = async (slug) => {
        if (expanded === slug) { setExpanded(null); return; }
        setExpanded(slug);
        const view = pageView[slug] ?? "published";
        if (detail[slug] && detail[slug].view === view) return;
        await loadDetail(slug, view);
      };
      const [editing, setEditing] = useState({});
      const [editMode, setEditMode] = useState({});
      const [draftText, setDraftText] = useState({});
      const [busy, setBusy] = useState({});
      const [note, setNote] = useState({});
      const [fullEdit, setFullEdit] = useState(null);
      useEffect(() => {
        if (!fullEdit) return undefined;
        const onKey = (event) => { if (event.key === "Escape") setFullEdit(null); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [fullEdit]);
      const fill = (slug, text) => setDraftText((prev) => ({ ...prev, [slug]: text }));
      const mark = (slug, text) => { setNote((prev) => ({ ...prev, [slug]: text })); if (onToast) onToast(text); setTimeout(() => setNote((prev) => ({ ...prev, [slug]: "" })), 3000); };
      const patchDetail = (slug, changes) => setDetail((prev) => ({ ...prev, [slug]: { ...(prev[slug] ?? {}), page: { ...(prev[slug]?.page ?? {}), ...changes } } }));
      const postJson = async (url, body) => {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok || payload?.ok !== true) {
          const reason = payload?.error;
          throw new Error(typeof reason === "string" ? reason : (reason?.message ?? ("HTTP " + res.status)));
        }
        return payload.value;
      };
      const savePage = async (slug) => {
        const info = detail[slug];
        if (!info?.page?.id) return;
        const session = readSession();
        setBusy((prev) => ({ ...prev, [slug]: "save" }));
        try {
          const value = await postJson("/api/continue-learning/page-save", {
            cwd: session.cwd,
            sessionId: session.sessionId,
            project: data.project ?? null,
            id: info.page.id,
            title: info.page.title,
            kind: info.page.kind ?? "concept",
            tags: info.page.tags ?? [],
            body: draftText[slug] ?? info.page.body ?? "",
          });
          patchDetail(slug, { body: draftText[slug] ?? "", revision: value.page.revision, status: "draft" });
          setEditing((prev) => ({ ...prev, [slug]: false }));
          mark(slug, t("已保存为草稿"));
          onReload?.();
        } catch (error) {
          uiLog("publish-fail", String(error?.message ?? error));
          mark(slug, String(error?.message ?? error));
        } finally {
          setBusy((prev) => ({ ...prev, [slug]: "" }));
        }
      };
      const publishPage = async (slug) => {
        const info = detail[slug];
        uiLog("publish-click", JSON.stringify({ slug, hasPage: Boolean(info?.page), id: info?.page?.id ?? null }));
        if (!info?.page?.id) {
          uiLog("publish-no-page", JSON.stringify({ slug, loading: Boolean(info) }));
          mark(slug, t("正文还没加载完，稍等一下再点「发布」。"));
          return;
        }
        const session = readSession();
        setBusy((prev) => ({ ...prev, [slug]: "publish" }));
        try {
          await postJson("/api/continue-learning/page-publish", {
            cwd: session.cwd,
            sessionId: session.sessionId,
            id: info.page.id,
          });
          patchDetail(slug, { status: "published" });
          mark(slug, t("已发布"));
          uiLog("publish-ok", JSON.stringify({ slug, id: info.page.id }));
          onReload?.();
        } catch (error) {
          mark(slug, String(error?.message ?? error));
        } finally {
          setBusy((prev) => ({ ...prev, [slug]: "" }));
        }
      };
      const expandPage = (page) => {
        const prompt = t(
          "把知识页《{0}》（slug：{1}，id：{2}）扩写成更完整的一页：保留现有结构与观点，补充定义、关键机制、一个具体例子、适用边界与常见误区；需要图示时可以引用工作区图片或用 [[相关页]] 连接。写回时用 cl_page_upsert 传 id={2}（只写草稿，等我确认再发布），完成前先说明改动分成哪几块。",
          [page.title, page.slug, page.id],
        );
        const ok = insertComposerText(prompt);
        if (!ok) onToast?.(t("扩写指令已复制：粘贴到对话框发我即可"));
        else onToast?.(t("扩写指令已放进输入框，发送即可"));
      };

      const exportPage = async (slug, format) => {
        const info = detail[slug];
        if (!info?.page?.id) return;
        const session = readSession();
        setBusy((prev) => ({ ...prev, [slug]: "export-" + format }));
        try {
          const value = await postJson("/api/continue-learning/page-export", {
            cwd: session.cwd,
            sessionId: session.sessionId,
            id: info.page.id,
            format,
          });
          downloadText(value.filename, value.content, value.mime);

          mark(slug, t("已导出 {0}（同时写入工作区）", [value.filename]));
        } catch (error) {
          mark(slug, String(error?.message ?? error));
        } finally {
          setBusy((prev) => ({ ...prev, [slug]: "" }));
        }
      };
      const [importing, setImporting] = useState(false);
      const pickImport = () => {
        if (importing) return;
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".md,.markdown";
        input.multiple = true;
        input.onchange = async () => {
          const files = Array.from(input.files ?? []);
          if (!files.length) return;
          const session = readSession();
          setImporting(true);
          const results = [];
          for (const file of files) {
            try {
              const buffer = await file.arrayBuffer();
              const value = await postJson("/api/continue-learning/page-import", {
                cwd: session.cwd,
                sessionId: session.sessionId,
                project: data.project ?? null,
                fileName: file.name,
                dataBase64: arrayBufferToBase64(buffer),
              });
              results.push(t("《{0}》已导入", [value.page.title]));
            } catch (error) {
              results.push(t("{0} 导入失败：{1}", [file.name, String(error?.message ?? error)]));
            }
          }
          setImporting(false);
          onToast?.(results.join("；"));
          onReload?.();
        };
        input.click();
      };
      return h(
        Card,
        null,
        h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline" } },
          h(Kicker, null, t("知识页")),
          h("div", { className: "cl-row", style: { gap: 8, alignItems: "center" } },
            h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("{0} 页", [pages.length]) + (data.drafts ? t(" · {0} 草稿", [data.drafts]) : "")),
            h(Btn, { size: "sm", variant: "ghost", onClick: pickImport, disabled: importing }, importing ? t("导入中…") : t("导入文档")))),
        pages.length === 0
          ? h("div", { className: "cl-empty" }, t("还没有页面。让 agent 整理一段内容时会先起草，你确认后再发布。"))
          : h("ul", { className: "cl-list" },
              pages.map((page) => {
                const revisions = page.revisions ?? [];
                const isOpen = expanded === page.slug;
                return h("li", { key: page.slug },
                  h("div", {
                    className: "cl-row",
                    style: { justifyContent: "space-between", gap: 10, alignItems: "baseline", cursor: "pointer" },
                    onClick: () => openPage(page.slug),
                  },
                    h("span", { style: { fontSize: 13 } }, page.title),
                    h("div", { style: { display: "flex", gap: 6, alignItems: "center" } },
                      revisions.length ? h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("修订 {0}", [revisions.length])) : null,
                      h(Chip, null, page.kind ?? "concept"))),
                  h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 2 } },
                    page.slug + (page.updatedAt ? " · " + fmtTime(page.updatedAt) : "")),
                  isOpen
                    ? (() => {
                        const info = detail[page.slug];
                        const rows = info?.revisions ?? [];
                        const ordinalByAt = new Map(rows.slice().sort((a, b) => String(a.at).localeCompare(String(b.at))).map((row, index) => [row.at, index + 1]));
                        const chosen = picked[page.slug] ?? rows[0]?.at ?? null;
                        const old = rows.find((row) => row.at === chosen) ?? rows[0] ?? null;
                        const diff = old ? diffLines(old.body, info?.page?.body ?? "") : [];
                        // 只把「真有增删」的对比画成差异；全是上下文行时说明两版一致。
                        const diffChanged = diff.some((line) => line.kind === "+" || line.kind === "-");
                        const session = readSession();
                        const bodyNow = info?.page?.body ?? "";
                        const isEditing = editing[page.slug] === true;
                        const status = info?.page?.status ?? null;
                        return h("div", { className: "cl-inset", style: { marginTop: 8 } },
                          h("div", { className: "cl-row", style: { justifyContent: "space-between", alignItems: "center", gap: 8 } },
                            h("div", { className: "cl-row", style: { gap: 6, alignItems: "center" } },
                              info?.page?.hasDraft ? null : h(Chip, { tone: status === "published" ? null : "warm" }, status === "published" ? t("已发布") : t("草稿")),
                              info?.page?.hasDraft
                                ? h("div", { className: "cl-seg", style: { marginLeft: 4 } },
                                    [["published", t("已发布")], ["draft", t("草稿（新）")]].map(([key, label]) =>
                                      h("button", {
                                        key,
                                        type: "button",
                                        "data-on": (pageView[page.slug] ?? "published") === key ? "1" : "0",
                                        onClick: () => { setPageView((prev) => ({ ...prev, [page.slug]: key })); loadDetail(page.slug, key); },
                                      }, label)))
                                : null,
                              h("span", { className: "cl-faint", style: { fontSize: 11 } }, info?.page?.slug ?? page.slug)),
                            h("div", { className: "cl-row", style: { gap: 6 } },
                              h(Btn, { size: "sm", onClick: () => { setEditing((prev) => ({ ...prev, [page.slug]: !isEditing })); setEditMode((prev) => ({ ...prev, [page.slug]: prev[page.slug] ?? "split" })); fill(page.slug, bodyNow); }, disabled: busy[page.slug] === "save" }, isEditing ? t("完成") : t("编辑")),
                              h(Btn, { size: "sm", variant: "ghost", icon: "expand", onClick: () => { setFullEdit(page.slug); fill(page.slug, bodyNow); if (!detail[page.slug]) loadDetail(page.slug, pageView[page.slug] ?? "published"); } }, t("独立窗口")),
                              isEditing ? h(Btn, { size: "sm", variant: "primary", onClick: () => savePage(page.slug), disabled: busy[page.slug] === "save" }, busy[page.slug] === "save" ? t("保存中…") : t("保存草稿")) : null,
                              status !== "published" ? h(Btn, { size: "sm", onClick: () => publishPage(page.slug), disabled: busy[page.slug] === "publish" }, busy[page.slug] === "publish" ? t("发布中…") : t("发布")) : null)),
                          note[page.slug] ? h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 4 } }, note[page.slug]) : null,
                          isEditing
                            ? (() => {
                                const mode = editMode[page.slug] ?? "split";
                                const text = draftText[page.slug] ?? bodyNow;
                                const mdPreview = h(MdBody, { text, cwd: session.cwd, title: page.title, className: "cl-md cl-page-preview" });
                                const area = h("textarea", {
                                  className: "cl-rev-editor",
                                  value: text,
                                  onChange: (event) => fill(page.slug, event.target.value),
                                  rows: mode === "split" ? 16 : 18,
                                });
                                return h("div", null,
                                  h("div", { className: "cl-seg", style: { marginTop: 8 } },
                                    [["edit", t("编辑")], ["split", t("分屏")], ["preview", t("预览")]].map(([key, label]) =>
                                      h("button", { key, type: "button", "data-on": mode === key ? "1" : "0", onClick: () => setEditMode((prev) => ({ ...prev, [page.slug]: key })) }, label))),
                                  mode === "edit"
                                    ? area
                                    : mode === "preview"
                                      ? mdPreview
                                      : h("div", { className: "cl-page-split" }, area, mdPreview));
                              })()
                            : !info
                              ? h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 8 } }, t("正文加载中…"))
                              : info.error
                                ? h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 8 } },
                                    t("正文没加载出来，点「重试」再试一次。"), " ",
                                    h(Btn, { size: "sm", variant: "ghost", onClick: () => loadDetail(page.slug, info.view ?? "published") }, t("重试")))
                                : h(MdBody, { text: bodyNow, cwd: session.cwd, title: page.title, style: { marginTop: 8 } }),
                          h("div", { className: "cl-row", style: { gap: 6, marginTop: 8, flexWrap: "wrap" } },
                            h(Btn, { size: "sm", variant: "ghost", onClick: () => exportPage(page.slug, "md"), disabled: busy[page.slug] === "export-md" }, t("导出 MD")),
                            h(Btn, { size: "sm", variant: "ghost", onClick: () => expandPage(page) }, t("扩写"))),
                          h(Kicker, null, t("修订历史")),
                          rows.length === 0
                            ? h("div", { className: "cl-faint", style: { fontSize: 11.5 } }, t("还没有修订记录。"))
                            : h("div", { style: { marginTop: 4 } },
                                rows.map((entry) =>
                                  h("div", {
                                    key: entry.at,
                                    className: "cl-rev-row" + (entry.at === chosen ? " is-on" : ""),
                                    onClick: () => setPicked((prev) => ({ ...prev, [page.slug]: entry.at })),
                                  },
                                    h("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12 } },
                                      h("span", null, t("第 {0} 版 · {1}", [ordinalByAt.get(entry.at) ?? "?", fmtTime(entry.at)])),
                                      h("span", { className: "cl-faint" }, entry.title ?? "")),
                                    entry.at === chosen
                                      ? diffChanged
                                        ? h("div", { className: "cl-diff" }, diff.map((line, index) =>
                                            h("div", { key: index, className: "cl-diff-line " + (line.kind === "+" ? "add" : line.kind === "-" ? "del" : "") },
                                              h("span", { className: "cl-diff-mark" }, line.kind === " " ? "" : line.kind),
                                              h("span", null, line.text || " "))))
                                        : h("div", { className: "cl-faint", style: { fontSize: 11.5, marginTop: 6 } }, t("与当前版本一致，没有差异。"))
                                      : null))),
                          h("div", { className: "cl-row", style: { marginTop: 8, gap: 8, alignItems: "center" } },
                            h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("对比：所选版本 → 当前")),
                            h("button", {
                              className: "cl-btn ghost",
                              onClick: () => onCopy?.(t("把「{0}」的第 {1} 版恢复成草稿：用 cl_capture 更新这页，标题和正文用修订里的内容。", [page.slug, ordinalByAt.get(chosen) ?? "?"]), "revision"),
                            }, t("复制恢复指令"))));
                      })()
                    : null);
              })),
        healthTotals
          ? h("div", { className: "cl-inset", style: { marginTop: 10 } },
              h(Kicker, null, t("知识健康")),
              h("div", { className: "cl-faint", style: { fontSize: 12, marginTop: 4 } },
                t("{0} 孤儿页 · {1} 断链 · {2} 久未更新 · {3} 孤儿卡 · {4} 草稿", [
                  healthTotals.orphanPages ?? 0,
                  healthTotals.brokenLinks ?? 0,
                  healthTotals.stalePages ?? 0,
                  healthTotals.orphanCards ?? 0,
                  healthTotals.drafts ?? 0,
                ])),
              h("div", { className: "cl-row", style: { marginTop: 8, gap: 8 } },
                h("button", { className: "cl-btn ghost", onClick: () => onCopy?.(healthPrompt) }, t("复制健康检查指令"))))
          : null,
        h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 8 } }, t("页面只在对话里经 cl_page_* 起草/发布；工作台只读。")),
        fullEdit
          ? (() => {
              const info = detail[fullEdit];
              const page = info?.page ?? pages.find((item) => item.slug === fullEdit) ?? null;
              return h(EditorOverlay, {
                slug: fullEdit,
                page,
                text: draftText[fullEdit] ?? (info?.page?.body ?? ""),
                mode: editMode[fullEdit] ?? "split",
                busyState: busy[fullEdit] ?? "",
                onChange: (value) => fill(fullEdit, value),
                onModeChange: (key) => setEditMode((prev) => ({ ...prev, [fullEdit]: key })),
                onSave: () => savePage(fullEdit),
                onPublish: () => publishPage(fullEdit),
                onClose: () => setFullEdit(null),
              });
            })()
          : null,
      );
    }

    // 富文本编辑器：所见即所得，底层仍写回 Markdown（渲染用 markdown-it，回写用 turndown）。
    function RichToolbar({ getEl, onChanged }) {
      const run = (command, value) => {
        const el = getEl();
        if (!el) return;
        el.focus();
        try { document.execCommand(command, false, value ?? null); } catch { /* 浏览器不支持时忽略 */ }
        onChanged();
      };
      const items = [
        ["正文", "formatBlock", "p"],
        ["H2", "formatBlock", "h2"],
        ["H3", "formatBlock", "h3"],
        ["B", "bold"],
        ["I", "italic"],
        ["S", "strikeThrough"],
        ["· 列表", "insertUnorderedList"],
        ["1. 列表", "insertOrderedList"],
        ["引用", "formatBlock", "blockquote"],
        ["代码块", "formatBlock", "pre"],
        ["链接", "createLink"],
        ["分隔线", "insertHorizontalRule"],
      ];
      return h("div", { className: "cl-rich-toolbar" },
        items.map(([label, command, value]) =>
          h("button", {
            key: command + (value ?? ""),
            type: "button",
            title: label,
            onMouseDown: (event) => { event.preventDefault(); },
            onClick: () => {
              if (command !== "createLink") { run(command, value); return; }
              const url = window.prompt(t("链接地址（https://…）"), "https://");
              if (url) run("createLink", url);
            },
          }, label)));
    }

    function RichText({ text, cwd, title, onChange, editorRef }) {
      const timer = useRef(null);
      const elRef = useRef(null);
      useEffect(() => {
        const el = elRef.current;
        if (editorRef) editorRef.current = el;
        if (!el) return undefined;
        let alive = true;
        whenTurndown().then((ok) => {
          if (!alive || !el || !ok) return;
          if (el.dataset.md === text) return;
          el.innerHTML = renderMarkdown(text, cwd, title);
          el.dataset.md = text;
        });
        return () => { alive = false; if (editorRef) editorRef.current = null; };
      }, [text, cwd, title]);
      const sync = () => {
        const el = elRef.current;
        if (!el) return;
        const md = htmlToMarkdown(el.innerHTML);
        if (md == null) return;
        el.dataset.md = md;
        onChange(md);
      };
      return h("div", {
        className: "cl-rich cl-md",
        ref: elRef,
        contentEditable: true,
        suppressContentEditableWarning: true,
        spellCheck: false,
        onInput: () => { clearTimeout(timer.current); timer.current = setTimeout(sync, 400); },
        onBlur: () => { clearTimeout(timer.current); sync(); },
      });
    }

    // 独立编辑窗口：整块浮层，编辑/分屏/预览都能用满宽度；Esc 或点遮罩关闭。
    function EditorOverlay({ slug, page, text, mode, busyState, onChange, onModeChange, onSave, onPublish, onClose }) {
      const [rich, setRich] = useState(false);
      const [richReady, setRichReady] = useState(false);
      const editorRef = useRef(null);
      useEffect(() => { let alive = true; whenTurndown().then((ok) => { if (alive) setRichReady(ok === true); }); return () => { alive = false; }; }, []);
      const cwd = readSession().cwd;
      const mdPreview = h(MdBody, { text, cwd, title: page?.title, className: "cl-md cl-page-preview" });
      const area = h("textarea", { className: "cl-rev-editor", value: text, onChange: (event) => onChange(event.target.value) });
      const richArea = rich && richReady
        ? h("div", { style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } },
            h(RichToolbar, {
              getEl: () => editorRef.current,
              onChanged: () => {
                const el = editorRef.current;
                if (!el) return;
                const md = htmlToMarkdown(el.innerHTML);
                if (md == null) return;
                el.dataset.md = md;
                onChange(md);
              },
            }),
            h(RichText, { text, cwd, title: page?.title, onChange, editorRef }))
        : area;
      return h("div", { className: "cl-overlay", onClick: (event) => { if (event.target === event.currentTarget) onClose(); } },
        h("div", { className: "cl-overlay-card" },
          h("div", { className: "cl-overlay-head" },
            h("span", { className: "cl-overlay-title" }, page?.title ?? slug),
            h("span", { className: "cl-faint", style: { fontSize: 11, whiteSpace: "nowrap" } }, slug),
            h("span", { style: { marginLeft: "auto", display: "flex", gap: 6, flex: "none" } },
              h(Btn, { size: "sm", variant: "primary", onClick: onSave, disabled: busyState === "save" || !page?.id }, busyState === "save" ? t("保存中…") : t("保存草稿")),
              page?.status !== "published" ? h(Btn, { size: "sm", onClick: onPublish, disabled: busyState === "publish" }, busyState === "publish" ? t("发布中…") : t("发布")) : null,
              h(Btn, { size: "sm", variant: "ghost", onClick: onClose }, t("关闭")))),
          h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
            h("div", { className: "cl-seg" },
              [["edit", t("编辑")], ["split", t("分屏")], ["preview", t("预览")]].map(([key, label]) =>
                h("button", { key, type: "button", "data-on": mode === key ? "1" : "0", onClick: () => onModeChange(key) }, label))),
            richReady
              ? h("div", { className: "cl-seg", style: { marginLeft: 4 } },
                  [["md", t("Markdown")], ["rich", t("富文本")]].map(([key, label]) =>
                    h("button", { key, type: "button", "data-on": (rich ? "rich" : "md") === key ? "1" : "0", onClick: () => setRich(key === "rich") }, label)))
              : h("span", { className: "cl-faint", style: { fontSize: 11 } }, t("富文本组件加载中…"))),
          h("div", { className: "cl-overlay-body" },
            mode === "edit" ? richArea : mode === "preview" ? mdPreview : h("div", { className: "cl-page-split" }, area, mdPreview))));
    }

    function ScreenErrors({ data }) {
      const errors = data.errors ?? { total: 0, byType: {}, byTag: {}, recent: [] };
      const typeEntries = Object.entries(errors.byType ?? {});
      const tagEntries = Object.entries(errors.byTag ?? {}).slice(0, 8);
      return h(
        "div",
        null,
        h(
          Card,
          null,
          Kicker({ children: t("错题") }),
          h("div", { className: "cl-h2", style: { marginTop: 3 } },
            errors.total > 0 ? t("最近 30 天有 {0} 次没答稳", [errors.total]) : t("最近 30 天没有明显卡点")),
          typeEntries.length
            ? h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 } },
                typeEntries.map(([type, count]) => h(Chip, { key: type, tone: "warm" }, `${type} × ${count}`)))
            : h("div", { className: "cl-faint", style: { fontSize: 12, marginTop: 6 } }, t("继续按节奏走就好；卡点会自然积累出来。")),
          tagEntries.length
            ? h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 } },
                tagEntries.map(([tag, count]) => h(Chip, { key: tag }, `#${tag} × ${count}`)))
            : null,
        ),
        h(
          Card,
          null,
          Kicker({ children: t("最近卡住的几张") }),
          (errors.recent ?? []).length === 0
            ? h("div", { className: "cl-empty" }, t("还没有记录。"))
            : h("ul", { className: "cl-list" },
                (errors.recent ?? []).map((item, index) =>
                  h("li", { key: item.cardId + index },
                    h("div", { style: { fontSize: 12.5 } }, item.front),
                    h("div", { className: "cl-faint", style: { fontSize: 11, marginTop: 2 } },
                      [item.errorType, ...(item.tags ?? []).slice(0, 3).map((tag) => `#${tag}`)].filter(Boolean).join(" · "))))),
        ),
      );
    }

    function localizeRec(line) {
      const text = String(line ?? "");
      if (text.startsWith("这周还没复习")) return t("这周还没复习；从 3 张到期卡开始就够了。");
      if (text.startsWith("这周比较均匀")) return t("这周比较均匀；保持节奏即可。");
      const match = /「(.+?)」/.exec(text);
      if (text.startsWith("弱项集中在") && match) return t("弱项集中在「{0}」，下周优先复习。", [match[1]]);
      return text;
    }

    function ScreenTrends({ data }) {
      const weekly = data.weekly ?? { days: [], totals: {}, weakTags: [], recommendations: [] };
      const days = weekly.days ?? [];
      const max = Math.max(1, ...days.map((day) => day.reviewed));
      return h(
        "div",
        null,
        h(
          Card,
          null,
          h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline" } },
            h(Kicker, null, t("近 7 天")),
            h("span", { className: "cl-faint cl-mono", style: { fontSize: 11 } }, t("复习 {0} 次 · 新卡 {1}", [weekly.totals?.reviews ?? 0, weekly.totals?.newCards ?? 0]))),
          h("div", { className: "cl-bars" },
            days.map((day) =>
              h("div", { key: day.date },
                h("span", { className: "cl-faint cl-mono", style: { fontSize: 10 } }, String(day.reviewed || "")),
                h("i", { style: { height: Math.max(3, Math.round((day.reviewed / max) * 72)), opacity: day.reviewed ? 1 : 0.18 } }),
                h("span", { className: "cl-faint", style: { fontSize: 10 } }, (day.date ?? "").slice(5))))),
          h("div", { className: "cl-muted", style: { fontSize: 12, marginTop: 8 } },
            t("涉及 {0} 张卡 · {1} 轮", [weekly.totals?.cards ?? 0, weekly.totals?.sessions ?? 0])),
        ),
        h(
          Card,
          null,
          Kicker({ children: t("弱项与建议") }),
          (weekly.weakTags ?? []).length === 0
            ? h("div", { className: "cl-faint", style: { fontSize: 12, marginTop: 6 } }, t("这周还没有明显弱项。"))
            : h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0 10px" } },
                (weekly.weakTags ?? []).map((item) => h(Chip, { key: item.tag, tone: "warm" }, `#${item.tag} × ${item.count}`))),
          (weekly.recommendations ?? []).map((line, index) =>
            h("div", { key: index, className: "cl-muted", style: { fontSize: 12.5, padding: "3px 0 3px 16px", position: "relative" } },
              h("span", { style: { position: "absolute", left: 0, color: "var(--cl-accent)" } }, "·"), localizeRec(line))),
        ),
      );
    }

    function useLearningState(explicitSessionId) {
      const [project, setProject] = useState("");
      const [following, setFollowing] = useState("");
      const [state, setState] = useState({ loading: true, error: null, data: null });
      const [toast, setToast] = useState("");

      const load = useCallback(async (nextProject) => {
        setState((prev) => ({ ...prev, loading: true, error: null }));
        try {
          const session = readSession();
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
              project: nextProject ?? "",
              sessionId,
              cwd: session.cwd,
            }),
          });
          const payload = await response.json();
          if (!payload || payload.ok !== true) {
            throw Object.assign(new Error(payload?.error?.message ?? "state"), { code: payload?.error?.code });
          }
          setState({ loading: false, error: null, data: payload.value });
          setProject(payload.value.project ?? "");
          setFollowing(payload.value.scope?.source ?? "");
        } catch (error) {
          setState({ loading: false, error: errorText(error), data: null });
        }
      }, [explicitSessionId]);

      useEffect(() => {
        load("");
        // 自动刷新：可见时 10 秒轮询，窗口回到前台立即刷新。
        const timer = setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          load("");
        }, 10000);
        const onFocus = () => load("");
        if (typeof window !== "undefined") window.addEventListener("focus", onFocus);
        return () => {
          clearInterval(timer);
          if (typeof window !== "undefined") window.removeEventListener("focus", onFocus);
        };
      }, [load]);

      const onCopy = useCallback(async (value) => {
        if (insertComposerText(value)) {
          setToast(t("已放进输入框，检查后发送即可"));
        } else {
          try {
            await navigator.clipboard.writeText(value);
            setToast(t("已复制，粘贴到对话里即可"));
          } catch {
            setToast(t("复制失败，请手动输入"));
          }
        }
        setTimeout(() => setToast(""), 2500);
      }, []);

      return { project, following, setProject, state, toast, load, onCopy };
    }

    // 输入框注入：优先用宿主的 inputActions.setDraft，其次模拟插入到 Lexical 编辑器。
    let composerActions = null;
    function insertComposerText(text) {
      try {
        if (composerActions && typeof composerActions.setDraft === "function") {
          composerActions.setDraft(text);
          composerActions.focus?.();
          return true;
        }
      } catch {
        // 宿主接口不可用时继续尝试 DOM 方式。
      }
      try {
        const editor = document.querySelector("[data-composer-input]");
        if (!editor) return false;
        editor.focus();
        if (document.execCommand("insertText", false, text)) return true;
        const data = new DataTransfer();
        data.setData("text/plain", text);
        editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
        return true;
      } catch {
        return false;
      }
    }

    const THEMES = [
      ["auto", "自动", "跟随 DSH", ["#eef2f7", "#ffffff", "#2f6fd0", "#c9a86a"]],
      ["dsh", "DSH 适配", "中性灰 · 一点蓝", ["#f6f8fb", "#ffffff", "#2f6fd0", "#1b2433"]],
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
          t("全局设置：外观 / 语言 / 调试，均不随工作区变化；自动模式跟随 DSH 深浅。")),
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
        toast ? h("div", { className: "cl-toast" }, toast) : null,
      );
    }

    let bgBlobUrl = null;
    let bgKey = 0;
    function Workbench({ openView, variant, sessionId }) {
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
      const fullView = variant === "view";
      useEffect(() => {
        if (!fullView) return undefined;
        document.body.setAttribute("data-cl-view", "1");
        return () => document.body.removeAttribute("data-cl-view");
      }, [fullView]);
      const narrow = variant === "sidebar";
      const { project, following, state, toast, load, onCopy } = useLearningState(sessionId);
      const enableHere = async () => {
        const session = readSession();
        if (!session.cwd) return;
        try {
          await fetch("/api/continue-learning/toggle", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: session.cwd, enabled: true }),
          });
        } catch {
          /* 网络失败时保留原状，用户可重试 */
        }
        window.dispatchEvent(new CustomEvent("cl-enabled-changed", { detail: { cwd: session.cwd, enabled: true } }));
        load("");
      };
      useEffect(() => {
        const refresh = () => load("");
        window.addEventListener("cl-refresh", refresh);
        return () => window.removeEventListener("cl-refresh", refresh);
      }, [load]);
      const [screen, setScreen] = useState("today");
      const [bgTick, setBgTick] = useState(0);
      const data = state.data;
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
        if (bgBlobUrl) { URL.revokeObjectURL(bgBlobUrl); bgBlobUrl = null; bgKey = 0; }
        if (!want) { setBgTick((v) => v + 1); return; }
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
      const subs = {
        today: t("今天到期多少、目标到哪了"),
        review: t("在对话里一张张过"),
        pages: t("已发布的理解与来源"),
        errors: t("总卡住的地方"),
        trends: t("这周的节奏与弱项"),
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
                  h(ProjectPicker, { data, project, onChange: (value) => load(value) }),
                  following === "session"
                    ? h("span", { className: "cl-muted", style: { fontSize: 11 } }, t("跟随会话"))
                    : following === "cwd"
                      ? h("span", { className: "cl-muted", style: { fontSize: 11 } }, t("跟随工作区"))
                      : null,
                  h(Btn, { variant: "ghost", icon: "refresh", onClick: () => load("") }, t("刷新")),
                  h(Btn, { variant: "ghost", icon: "spark", onClick: () => setScreen("look") }, t("全局设置")),
                )),
              h("div", { className: "cl-wb-nav" },
                WB_NAV.map(([key, label, icon]) =>
                  h("button", { key, type: "button", "data-on": screen === key ? "1" : "0", onClick: () => setScreen(key) },
                    h(Icon, { name: icon, size: 14 }), t(label)))))
          : h(
          "nav",
          { className: "cl-rail", style: navOpen ? undefined : { display: "none" } },
          h("button", { type: "button", className: "cl-rail-toggle", title: t("收起侧栏"), onClick: toggleNav }, h(Icon, { name: "collapse", size: 15 })),
          h(Lockup, { big: true }),
          h(
            "div",
            { className: "cl-nav" },
            WB_NAV.map(([key, label, icon]) =>
              h(
                "button",
                { key, type: "button", "data-on": screen === key ? "1" : "0", onClick: () => setScreen(key) },
                h(Icon, { name: icon, size: 15 }),
                t(label),
              )),
          ),
          h("div", { style: { marginTop: "auto", padding: "10px 8px 2px", fontSize: 11, color: "var(--cl-faint)", lineHeight: 1.7 } },
            t("复习发生在对话里；"),
            h("br"),
            t("工作台负责看节奏。")),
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
                h(ProjectPicker, { data, project, onChange: (value) => load(value) }),
                following === "session"
                  ? h("span", { className: "cl-muted", style: { fontSize: 11.5 } }, t("跟随会话"))
                  : following === "cwd"
                    ? h("span", { className: "cl-muted", style: { fontSize: 11.5 } }, t("跟随工作区"))
                    : null,
                h(Btn, { variant: "ghost", icon: "refresh", onClick: () => load("") }, t("刷新")),
                h(Btn, { variant: "ghost", icon: "spark", onClick: () => setScreen("look") }, t("全局设置")),
              ),
            ),
            data?.initialized === false && screen !== "look"
              ? data?.enabled === false
                ? h(
                    Card,
                    { quiet: true },
                    h("div", { className: "cl-h1", style: { fontSize: 16 } }, t("这个工作区没有启用「持续学习」")),
                    h("div", { className: "cl-muted", style: { margin: "6px 0 10px" } },
                      t("启用后卡片、复习与产物只存在这个工作区；不想用时可以随时关掉，数据不会删。")),
                    h(
                      "div",
                      { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
                      h(Btn, { variant: "primary", icon: "spark", onClick: () => enableHere() }, t("在本工作区启用")),
                      h(Btn, { variant: "ghost", onClick: () => openView?.("chat") }, t("打开对话开始")),
                    ),
                  )
                : h(
                    Card,
                    { quiet: true },
                    h("div", { className: "cl-h1", style: { fontSize: 16 } }, t("这个工作区还没有开始")),
                    h("div", { className: "cl-muted", style: { margin: "6px 0 10px" } }, t(data.message ?? "")),
                    h(Btn, { variant: "primary", onClick: () => openView?.("chat") }, t("打开对话开始")),
                  )
              : state.error
              ? h(Card, { quiet: true }, h("div", { className: "cl-muted" }, state.error))
              : state.loading && !data
                ? h("div", { className: "cl-empty" }, t("读取中…"))
                : data
                  ? h(
                      "div",
                      null,
                      screen === "today" ? h(ScreenToday, { data, onCopy, onChat: () => openView?.("chat") }) : null,
                      screen === "review" ? h(ScreenReview, { data, onCopy }) : null,
                      screen === "pages" ? h(ScreenPages, { data, onCopy, onReload: () => load(""), onToast: (msg) => { setToast(msg); setTimeout(() => setToast(""), 3000); } }) : null,
                      screen === "ideas" ? h(ScreenIdeas, { data, onCopy, onReload: () => load(""), onToast: (msg) => { setToast(msg); setTimeout(() => setToast(""), 2500); } }) : null,
                      screen === "errors" ? h(ScreenErrors, { data }) : null,
                      screen === "trends" ? h(ScreenTrends, { data }) : null,
                      screen === "look" ? h(ScreenAppearance, { data, onSaved: () => load("") }) : null,
                      screen === "settings" ? h(ScreenSettings, { data }) : null,
                      screen === "finish" ? h(ScreenFinish, { data, onCopy }) : null,
                    )
                  : null,
            toast ? h("div", { className: "cl-toast" }, toast) : null,
          ),
        ),
      );
    }

    // 输入框左侧的「学习」开关（参考设计台）：按工作区记录启用/关闭，不删除数据。
    function ToggleButton() {
      const [enabled, setEnabled] = useState(null);
      const [busy, setBusy] = useState(false);
      const cwdRef = useRef(null);
      useEffect(() => {
        const session = readSession();
        cwdRef.current = session.cwd;
        if (!session.cwd) return;
        fetch("/api/continue-learning/state", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ cwd: session.cwd, sessionId: session.sessionId ?? null }),
        })
          .then((res) => res.json())
          .then((body) => setEnabled(body?.value?.enabled !== false))
          .catch(() => setEnabled(false));
      }, []);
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
        if (!cwdRef.current || busy) return;
        setBusy(true);
        const next = !enabled;
        try {
          await fetch("/api/continue-learning/toggle", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cwd: cwdRef.current, enabled: next }),
          });
          setEnabled(next);
          window.dispatchEvent(new CustomEvent("cl-enabled-changed", { detail: { cwd: cwdRef.current, enabled: next } }));
          window.dispatchEvent(new CustomEvent("cl-refresh"));
        } catch {
          /* 保持原状态 */
        } finally {
          setBusy(false);
        }
      };
      if (!cwdRef.current) return null;
      return h(
        "button",
        {
          type: "button",
          className: "cl-composer-toggle",
          "data-on": enabled ? "1" : "0",
          title: enabled ? t("关闭本工作区的持续学习（数据保留）") : t("在本工作区启用持续学习"),
          onClick: toggle,
        },
        h(Icon, { name: "spark", size: 14 }),
        t("学习"),
      );
    }

    function apply(ctx) {
      uiLog("apply-enter");
      // conversation.view 的 props 自带 sessionId；侧栏/命令没有，就查宿主 sessions 服务。
      try {
        sessionsService = ctx.get?.("sessions") ?? null;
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
        if (props?.inputActions) composerActions = props.inputActions;
        return h(Workbench, {
          variant: "view",
          openView: props?.openView,
          sessionId: typeof props?.sessionId === "string" && props.sessionId !== "" ? props.sessionId : null,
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
            description: () => t("持续学习工作台：今天到期、目标进度、知识页与趋势。"),
            icon: () => h(Mark, { size: 18 }),
          }],
        }));
        disposers.push(scope.slots.inject("sidebar.right.pane.tab", () => scope.slots.register({
          name: "sidebar.right.pane.tab",
          key: "continue-learning",
        }, () => h(Workbench, { variant: "sidebar" }))));
        disposers.push(scope.slots.inject("sidebar.right.pane.tab.title", () => scope.slots.register({
          name: "sidebar.right.pane.tab.title",
          key: "continue-learning",
        }, () => h("span", null, t("持续学习")))));
        uiLog("seat-ok", "sidebar-tab");
        return () => { for (const dispose of disposers) { try { dispose?.(); } catch {} } };
      }));
      // 左侧栏一级入口：和 插件 / 自动化任务 / 上下文洞察 并列，点击选中 main 面板。
      attempt("panellist", () => ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
        name: "sidebar.panellist",
        id: "continue-learning",
        order: 31,
        label: () => t("持续学习"),
      }, () => h(Mark, { size: 18 }))));
      openWorkbench = () => {
        try {
          ctx.get("layout")?.selectPanel?.("continue-learning");
        } catch {
          // 宿主的布局服务不可用时，工作台命令退化为无操作。
        }
      };
      attempt("main", () => ctx.slots.inject("main", () => ctx.slots.register(
        { name: "main", key: "continue-learning" },
        () => h(Workbench),
      )));
      attempt("composer-toggle", () => ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
        name: "conversation.input.left",
        id: "continue-learning-toggle",
        order: 40,
      }, () => h(ToggleButton))));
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
          ui: { kind: "action", run: () => openWorkbench() },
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
