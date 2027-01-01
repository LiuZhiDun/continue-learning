// 宿主工具 schema 守卫：宿主要求每个 type:"object" 都显式声明 additionalProperties。
// 这类问题只会让整批工具注册失败，之前 101 条测试覆盖不到宿主层，所以用一个静态守卫兜住。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(here, "..", "src", "hosts", "dsh", "index.mjs");
const source = fs.readFileSync(sourcePath, "utf8");

function enclosingObject(text, typeIndex) {
  const open = text.lastIndexOf("{", typeIndex);
  assert.ok(open >= 0, "找不到 type:\"object\" 所属的对象");
  let depth = 0;
  let quote = null;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(open, i + 1);
    }
  }
  return text.slice(open);
}

test("每个 type:\"object\" 都显式声明 additionalProperties", () => {
  const pattern = /type:\s*["']object["']/g;
  const failures = [];
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const block = enclosingObject(source, match.index);
    if (!/additionalProperties\s*:/.test(block)) {
      const line = source.slice(0, match.index).split("\n").length;
      failures.push(`第 ${line} 行`);
    }
  }
  assert.deepEqual(failures, [], `缺少 additionalProperties 的对象: ${failures.join("、")}`);
});

test("41 个 cl_* 工具都注册了，退休的 cl_note 不再注册", () => {
  const names = new Set([...source.matchAll(/name:\s*"(cl_[a-z_]+)"/g)].map((m) => m[1]));
  assert.equal(names.size, 41, `实际 ${names.size} 个：${[...names].join(",")}`);
  assert.ok(!names.has("cl_note"), "cl_note 已退休");
  for (const name of ["cl_recall", "cl_context_brief"]) {
    assert.ok(names.has(name), `缺少 ${name}`);
  }
});

test("检索、快照与 trace 已接入状态接口（v0.5.1）", () => {
  assert.ok(source.includes("summarizeToolTrace(readToolTrace(store.dir))"), "状态接口缺 toolTrace");
  assert.ok(source.includes('name: "cl_recall"'), "缺 cl_recall 工具");
  assert.ok(source.includes('name: "cl_context_brief"'), "缺 cl_context_brief 工具");
  assert.ok(source.includes("recordToolTrace(service, exec"), "工具执行包装缺 trace 记录");
  assert.ok(!source.includes("service.stores()?.get?.(sessionId)"), "trace 不能按 sessionId 直查 store（会拿不到工作区）");
  assert.ok(source.includes("await service.ready(exec)"), "trace 用例走工具同一条 ready 解析");
});

test("知识页有草稿时能切到草稿预览（BUG-11）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(src.includes('"草稿（新）"'), "client 缺少草稿视图切换");
  assert.ok(src.includes('view }'), "page-detail 请求没有带上 view");
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes('body?.view === "draft"'), "page-detail 没有 view=draft 分支");
});

test("预填提示词的按钮统一走一个入口（BUG-52/BUG-53）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(src.includes("const prefillComposer = (text) =>"), "缺少 composer 预填函数");
  // 官方通道优先：inputActions.insertText → setDraft → contenteditable 兜底
  const draftAt = src.indexOf("composerActions.setDraft");
  const insertAt = src.indexOf("composerActions.insertText");
  assert.ok(draftAt > 0 && insertAt > draftAt, "预填应先整段替换（setDraft），再退回 insertText");
  assert.ok(src.includes("contenteditable=\"true\""), "DOM 兜底应找 Lexical contenteditable，而不是 textarea");
  assert.ok(src.includes("document.execCommand(\"insertText\""), "DOM 兜底需要 execCommand 插入");
  assert.ok(!src.includes("insertComposerText(text) {\n      try"), "不应再有第二套注入实现");
  assert.ok(src.includes("const rememberComposerActions"), "槽位里要捕获宿主 inputActions");
  assert.ok(src.includes("const goChat = (text) =>"), "缺少切回对话并预填的入口");
  assert.ok(src.includes("function fillComposerPrompt(text, notify, options)"), "所有预填按钮要共用一条逻辑");
  assert.equal(src.match(/prefillComposer\(/g).length, 2, "预填只允许在一个 helper 里调用（定义 + 唯一调用点）");
  assert.ok(src.includes('t("提示词已填入输入框，按 Enter 发送")'), "预填成功的提示文案应统一");
  assert.ok(src.includes("position: fixed; z-index: 80;"), "提示条要固定定位，长页面滚动后也看得见");
  assert.ok(src.includes("is-anchored") && src.includes("toastAnchor"), "提示条要就近锚到点击位置");
  assert.ok(src.includes('goChat(t("开始学习"))'), "两个开始按钮应走 goChat");
  // 所有「要求预填」的按钮都应走 onFill，而不是复制
  const promptButtons = [
    "今天先不学，帮我推到明天",
    "帮我串讲 3 张关联的卡，然后我再逐张复述",
    "帮我收尾：说清今天串起了什么，留一个 seed",
    "这阵子学得怎么样",
    "这周怎么样？帮我看看周报",
    "帮我把刚才这段记成一条想法",
    "把这段整理成一页知识页草稿",
  ];
// 带模板参数的推测按钮也要走 onFill
  assert.ok(src.includes('onFill(t("{0}。我想学：", [text]))'), "起点三选一应预填");
  assert.ok(src.includes('onFill(t("开始学习，先学「{0}」这一章", [node.title]))'), "单元「开始」应预填");
  for (const text of promptButtons) {
    const fill = `onFill(t("${text}"))`;
    const copy = `onCopy(t("${text}")`;
    assert.ok(src.includes(fill), `按钮「${text}」应走 onFill 预填`);
    assert.ok(!src.includes(copy), `按钮「${text}」不应再复制`);
  }
});

test("会话 cwd 缺失时按工作区登记反查（重启后按钮失效回归）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(src, /ctx\.get\?\.\("workspaces"\)/, "必须拿到 workspaces 服务");
  assert.match(src, /session-workspace-lookup/, "反查后要留日志，便于定位");
  assert.match(src, /sessionIds\.includes\(id\)/, "按 sessionId 找所属工作区");
  assert.match(src, /resolved\.cwd = dir/, "反查到的目录要写回 cwd");
});

test("用 onFill 的组件必须真正接到 onFill（BUG-53 回归）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const users = ["ScreenToday", "ScreenReview", "ScreenFinish", "ScreenIdeas"];
  for (const name of users) {
    const sig = src.match(new RegExp("function " + name + "\\(\\{([^}]*)\\}\\)"));
    assert.ok(sig, name + " 组件签名缺失");
    assert.ok(/onFill/.test(sig[1]), name + " 签名里缺少 onFill（按钮会 ReferenceError）");
    const usage = src.match(new RegExp("h\\(" + name + ",\\s*\\{([^}]*)\\}"));
    assert.ok(usage, name + " 渲染处缺失");
    assert.ok(/onFill:\s*goChat/.test(usage[1]), name + " 渲染处没传 onFill");
  }
});

test("面板正文走官方 MarkdownText，不再自带渲染器（BUG-28）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(src.includes('require("@deepseek-ai/dsh-client-ui-primitives")'), "面板应 require 官方 primitives");
  assert.ok(src.includes("MarkdownPrimitives.MarkdownText") || src.includes("MarkdownPrimitives && MarkdownPrimitives.MarkdownText"), "应使用官方 MarkdownText 渲染正文");
  assert.ok(src.includes("pathImages"), "图片应交给官方渲染器解析路径");
  assert.ok(!/function mdHtml\(/.test(src), "旧正则渲染器应已删除");
  assert.ok(!/function paintMermaid\(/.test(src), "自建 Mermaid 渲染应已删除");
  assert.ok(!src.includes("markdown-it"), "不再随包 markdown-it");
});

test("renderQueue / renderGoal 只用在对得上的工具上", () => {
  const chunks = source.split(/name:\s*"(cl_[a-z_]+)"/);
  const usersOf = (renderer) => {
    const users = [];
    for (let i = 1; i < chunks.length; i += 2) {
      if (new RegExp(`render:\\s*${renderer}`).test(chunks[i + 1] ?? "")) users.push(chunks[i]);
    }
    return users.sort();
  };
  assert.deepEqual(usersOf("renderQueue"), ["cl_review_queue", "cl_today"]);
  assert.deepEqual(usersOf("renderGoal"), ["cl_goal"]);
});

test("修订对比只在真有增删时画差异，一致时给提示", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(src, /const diffChanged = diff\.some\(\(line\) => line\.kind === "\+" \|\| line\.kind === "-"\)/);
  assert.match(src, /两版正文一致，没有差异。/);
});

test("出题卡片把短复习标记渲染出来", () => {
  assert.ok(source.includes("这是刚才那张的短复习"), "renderCard 丢了 shortReview 标记");
});

test("页面详情等路由在会话 cwd 缺失时按 sessionId 反查（BUG-17）", async () => {
  const src = await fs.promises.readFile(sourcePath, "utf8");
  assert.match(src, /const resolveBodyEntry = async \(body, init = true\)/);
  assert.match(src, /const entry = await resolveBodyEntry\(body, false\);/); // 页面详情
  assert.doesNotMatch(src, /缺少工作区目录或页面 slug/);
});

test("会话视图占满时收起输入框座位（BUG-20）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(src, /body\[data-cl-view="1"\] \[data-composer-seat\] \{ display: none !important; \}/);
  assert.match(src, /body\[data-cl-view="1"\] \[data-cl-hide-composer\] \{ display: none !important; \}/);
  assert.match(src, /\[data-cl-hide-composer\]/);
  assert.match(src, /variant: "view"/);
});

test("面板脚本不再用变量 URL 调 fetch，原 postJson 助手已移除（BUG-19 → BUG-156）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.ok(!src.includes("postJson("), "postJson 变量 URL 助手应已移除");
  assert.doesNotMatch(src, /\bfetch\(\s*url\b/, "fetch 首参不能是变量 URL");
});

test("工作台视图先声明 state 再使用（BUG-41）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const wb = src.indexOf("function Workbench(");
  const decl = src.indexOf("const data = state.data;", wb);
  const use = src.indexOf('const fullView = variant === "view";', wb);
  assert.ok(wb >= 0 && decl > wb, "Workbench 里应先声明 const data = state.data");
  assert.ok(use > decl, "fullView 判断必须放在 data 声明之后，否则视图页签会白屏");
});

test("工作区设置可在面板内直接修改（settings-set 路由 + 数字输入）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(client, /\/api\/continue-learning\/settings-set/);
  assert.match(client, /className: "cl-num"/);
  assert.match(host, /path: "\/api\/continue-learning\/settings-set"/);
  assert.match(host, /setConfigValue\(entry\.store, \{ key/);
});

test("知识库目录可在面板里显式配置，且不再显示「默认项目」（BUG-49）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.match(src, /save\("project\.artifactsDir"/);
  assert.match(src, /lbl\(t\("知识库目录"\)/);
  assert.ok(!src.includes('lbl(t("默认项目")'), "默认项目行应已移除");
  assert.match(source, /artifactsDir: store\.config\.project\?\.artifactsDir/);
});

test("pages.syncFiles 等带点配置键写进嵌套对象（BUG-50）", () => {
  const core = fs.readFileSync(path.join(here, "..", "src", "core", "config.mjs"), "utf8");
  assert.match(core, /key\.includes\("\."\)/);
  assert.match(core, /next\[head\] = \{ \.\.\.\(next\[head\] \?\? \{\}\)/);
});

test("工具错误统一补「为什么/怎么办」提示表", () => {
  assert.ok(source.includes("ERROR_HINTS"), "缺少错误提示表");
  for (const code of ["E_VALIDATE", "E_NOT_FOUND", "E_STATE", "E_CONFLICT", "E_READ_ONLY", "E_STORE", "E_LIMIT", "E_INTERNAL"]) {
    assert.ok(source.includes(`${code}: "为什么`), `${code} 缺提示文案`);
  }
});

test("面板只读：编辑/保存/发布/导入端点都已移除（BUG-21/BUG-24）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  for (const key of ["page-save", "page-publish", "page-import"]) {
    assert.ok(!client.includes(key), `面板不应再调用 ${key}`);
    assert.ok(!source.includes(`/api/continue-learning/${key}`), `宿主不应再注册 ${key} 端点`);
  }
  assert.ok(client.includes("page-export"), "导出 MD 仍应走 page-export");
  assert.ok(source.includes("/api/continue-learning/page-export"), "宿主应保留 page-export 端点");
  assert.ok(!client.includes("全屏编辑"), "编辑入口应已移除");
});

test("工作区开关在客户端拿不到 cwd 时按会话反查（BUG-25/BUG-35）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const src = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(client, /const activeSessionId = session\.sessionId \?\? sidRef\.current \?\? null;[\s\S]{0,700}body: JSON\.stringify\(\{ cwd, sessionId: activeSessionId, enabled: next \}\)/, "开关请求应带 sessionId 兜底");
  assert.match(client, /if \(!cwdRef\.current && !sidRef\.current\) return null;/, "有 sessionId 时就应显示开关");
  assert.match(src, /const context = await resolveContext\(body, \{ init: false, allowActivityFallback: true \}\)/, "宿主 toggle 应走唯一的 resolveContext");
});

test("状态目录当 cwd 上传时还原成工作区，且会话绑定优先于 cwd（BUG-33/BUG-35）", () => {
  const src = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  const hostCore = fs.readFileSync(path.join(here, "..", "src", "core", "host-workspace.mjs"), "utf8");
  const core = fs.readFileSync(path.join(here, "..", "src", "core", "workspace-resolve.mjs"), "utf8");
  assert.match(core, /export function normalizeWorkspaceCwd/, "单一判定里应把 …/.continue-learning 还原成工作区根");
  assert.ok(src.includes("findBoundCwd"), "入口应能按会话绑定找到工作区");
  assert.ok(hostCore.includes("resolveWorkspaceTarget"), "入口应统一走 workspace-resolve 判定");
  assert.match(src, /workspace: workspaceView/, "状态接口应回传判定结果，供客户端统一读取");
});

test("关闭工作区后面板回到默认布局（BUG-34）", () => {
  const hostCore = fs.readFileSync(path.join(here, "..", "src", "core", "host-workspace.mjs"), "utf8");
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(hostCore, /target\.reason === "closed"/, "关闭时不应把工作区当成启用");
  assert.ok(client.includes("const fullView = variant === \"view\";"), "会话视图应始终铺满（A02）");
});

test("今天已复习同时兼容 buildToday.reviewedToday 与 reviewStatus.todayDone（BUG-76）", () => {
  assert.ok(
    source.includes("formatReviewReceipt(summary)"),
    "cl_today / cl_review_queue 的「今天已复习」必须两个字段都能读",
  );
  assert.ok(
    source.includes("今日进展：新收") && source.includes("summary.progress.createdToday"),
    "cl_today 的今日进展只露出今天新收卡",
  );
  assert.ok(!source.includes("笔记落账") && !source.includes("notesToday"), "cl_today 不再露出已退休的随记计数");
});

test("面板不再自行加载 vendor 渲染库（BUG-28）", () => {
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(!client.includes("vendor-info"), "不应再探测 vendor-info");
  assert.ok(!client.includes("/api/continue-learning/vendor") && !client.includes("/api/continue-learning/vendor/"), "不应再请求 vendor 路由");
  assert.ok(!source.includes("VENDOR_FILES"), "宿主应删除 vendor 白名单");
  assert.ok(!source.includes("/api/continue-learning/vendor"), "宿主应删除 vendor 路由");
});

test("pending 开关落地后立刻按新状态取数据（BUG-60）", () => {
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(src, /let context = await resolveContext/);
  assert.match(src, /context = await resolveContext\(body, \{ init: pending === true/);
});

test("会话 cwd 缺失时先读 scope.jsonl 反查工作区（BUG-59）", () => {
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(src, /const readScopeFile = async \(dir\) =>/);
  assert.match(src, /scope\.jsonl/);
  assert.match(src, /row\?\.type === "scope_bound"/);
});

test("输入框座位在 overlay 槽位里可点（BUG-58）", () => {
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "client.js"), "utf8");
  assert.match(src, /\.cl-composer-toggle \{[^}]*pointer-events: auto/);
});

test("座位按钮样式只注入一次，不随面板卸载消失（BUG-40）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(src, /const SEAT_CSS = `/);
  assert.match(src, /ensureSeatStyle\(\)/);
  assert.match(src, /document\.getElementById\("cl-seat-style"\)/);
  assert.match(src, /document\.head\.appendChild\(el\)/);
});

test("知识页面板只读且侧栏可收起（BUG-22）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(client, /localStorage\.setItem\("cl-nav"/, "侧栏开合状态没有持久化");
  // 导出只写知识库目录并提示绝对路径，不走浏览器下载（用户要求 2026-12-13）。
  assert.doesNotMatch(client, /downloadText\(/, "导出不应再触发浏览器下载");
  assert.match(client, /从未导出过/, "未导出时应显示「从未导出过」");
  assert.match(client, /已导出：/, "导出后应长期显示文件绝对路径");
  assert.match(client, /exportPath/, "详情接口应回传导出路径");

  assert.match(client, /\.cl-rail-mini \{/, "缺少侧栏收起后的窄条样式");
  assert.doesNotMatch(client, /function EditorOverlay\(/, "旧浮层组件应已移除");
  assert.doesNotMatch(client, /\.cl-page-editor \{/, "面板内编辑样式应已移除");
});

test("图谱卡片围栏完整、提醒没截止时不显示问号（BUG-43/BUG-44）", () => {
  assert.match(source, /const fence = "```";/);
  assert.match(source, /未设截止时间/);
  assert.match(fs.readFileSync(new URL("../client.js", import.meta.url), "utf8"), /未设截止时间/);
  assert.ok(!/还剩 \$\{value\.goal\.daysLeft \?\? "\?"\} 天/.test(source));
});


test("学习主旨：设置支持 diagnosis，今日屏有主旨在（动态可调）", () => {
  const host = fs.readFileSync(sourcePath, "utf8");
  assert.match(host, /key === "diagnosis"/, "settings 路由要支持 diagnosis");
  assert.match(host, /goalMeta:/, "状态要带 goalMeta（outcome/weeklyMinutes）");
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(client, /t\("学习主旨"\)/, "今日屏与设置里要有「学习主旨」");
  assert.match(client, /学习主旨[\s\S]{0,400}PHASE_LABEL/, "主旨卡展示起点");
});

test("单工作区：project/allProjects 只是工作区别名，不再按会话 id、绑定或 cwd 推断项目（D08）", () => {
  const src = fs.readFileSync(sourcePath, "utf8");
  assert.match(src, /function resolveProjectFor\(_store, _exec, _explicit, _options = \{\}\) \{\s*return WORKSPACE_PROJECT_KEY;/);
  assert.match(src, /function projectLabel\(store\) \{\s*return store\.workspaceName;/);
  assert.match(src, /function projectScope\(_store, _exec, _args = \{\}, _options = \{\}\) \{\s*return \{ all: true, project: undefined \};/);
  assert.match(src, /const scopeSource = "workspace";/);
  assert.match(src, /source: scopeSource/);
  assert.doesNotMatch(src, /bindSessionProject|boundInWorkspace|scope-ignored|rememberLastProject|readLastProject/);
  assert.doesNotMatch(src, /body\?\.project\s*\)?\.trim/);
});

test("单工作区架构：面板不再渲染项目选择器或项目来源提示，刷新不带项目覆盖", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.doesNotMatch(src, /function FollowingHint\(|function ProjectPicker\(/);
  assert.doesNotMatch(src, /h\((FollowingHint|ProjectPicker),/);
  assert.equal(src.includes('following === "cwd" ?'), false);
  assert.doesNotMatch(src, /__generic__|nextProject/);
  assert.match(src, /const \{ state, load, onCopy \} = useLearningState\(sessionId, notify, currentSession\.cwd\);/);
});

test("BUG-72 状态接口用 getCard 取卡（避免方法不存在导致面板 500）", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /store\.card\(/, "Store 没有 card() 方法，用 getCard()");
  assert.match(source, /store\.getCard\(log\.cardId\)/);
});

test("UI：今日/待复习列表不再写死 5 张上限", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../client.js", import.meta.url), "utf8");
  for (const name of ["ScreenToday", "ScreenReview"]) {
    const start = source.indexOf(`function ${name}(`);
    const end = source.indexOf("\n    function ", start + 1);
    const block = source.slice(start, end);
    assert.ok(block.length > 1000, `缺少 ${name}`);
    assert.doesNotMatch(block, /\.slice\(0, 5\)/, `${name} 的学习列表上限不要写死 5 张`);
  }
  assert.match(source, /neighborRows\.slice\(0, 5\)/, "关系图只画至多 5 个一跳邻居，并明确告知还有更多");
  assert.match(source, /hiddenNeighborCount/, "被折叠的邻居数量必须显式告诉用户");
});


test("能力一览每一项都能放进输入框（BUG-77）", () => {
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const block = client.slice(client.indexOf("const CAP_ITEMS"), client.indexOf("// 每屏底部的"));
  assert.ok(block.length > 200, "没找到能力清单定义");
  const rows = block.match(/\["[a-z]+", "[^"]+", "[^"]+", "[^"]*"\]/g) ?? [];
  assert.ok(rows.length >= 19, `能力清单项数异常：${rows.length}`);
  for (const row of rows) {
    const prompt = row.match(/"([^"]*)"\]$/);
    assert.ok(prompt && prompt[1].trim() !== "", `能力项缺少放进输入框的说法：${row}`);
  }
});

test("每屏有独有动作时显示「还能做什么」提示行，无则省略（BUG-78 / BUG-131）", () => {
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const block = client.slice(client.indexOf("const SCREEN_HINTS"), client.indexOf("function ScreenStart"));
  for (const key of ["today", "path", "review", "ideas", "finish", "settings"]) {
    assert.ok(block.includes(`${key}: [["`), `缺少 ${key} 屏的提示行`);
  }
  for (const key of ["pages", "errors", "trends"]) {
    assert.ok(!block.includes(`${key}: [`), `${key} 屏已有页签/主按钮，不应再重复列底栏动作`);
  }
});

test("用户可见文案统一用「该复习」，不再出现旧词「到期」", async () => {
  const files = ["client.js", "src/hosts/dsh/index.mjs", "src/core/today.mjs", "src/core/stage.mjs", "src/core/status.mjs"];
  for (const file of files) {
    const text = fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.ok(!text.includes("到期"), `${file} 里仍有旧词「到期」`);
  }
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(client.includes("该复习"), "client.js 缺少新词「该复习」");
});

test("默认首屏是「启动」（A09）", () => {
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(client.includes('if (!scope) return "start";'), "没有保存页面/作用域时默认屏应落在 start");
  assert.ok(client.includes("const [screenState, setScreenState] = useState({ scope: \"\", value: \"start\" });") && client.includes("const screen = !screenScope") && client.includes("? screenState.value") && client.includes(": readSavedScreen(screenScope);"), "作用域就绪时同一帧恢复合法保存值，不先闪启动页");
  const nav = client.slice(client.indexOf(`["start", "启动"`), client.indexOf(`["start", "启动"`) + 1600);
  const startAt = nav.indexOf(`["start"`);
  const todayAt = nav.indexOf(`["today"`);
  assert.ok(startAt !== -1 && todayAt !== -1 && startAt < todayAt, "导航第一项应为「启动」");
});

test("面板可感知项：状态带版本与更新时间、待复习可切排序、知识页反链、收尾可复制（BUG-74 续）", () => {
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes("meta: {") && host.includes("version:"), "状态接口缺少版本号");
  assert.ok(client.includes('t("插件版本")'), "全局设置缺少插件版本展示");
  const todayBlock = client.slice(client.indexOf("function ScreenToday"), client.indexOf("function ScreenStart"));
  assert.ok(!todayBlock.includes("meta?.version") && !todayBlock.includes("更新于"), "工作区相关页面不应显示插件版本/更新时间");
  assert.ok(client.includes('t("按时间")') && client.includes('t("按阶段")'), "待复习缺少排序切换");
  assert.ok(client.includes("谁引用了我"), "知识页缺少反向链接展示");
  assert.ok(client.includes("复制收尾摘要"), "收尾屏缺少复制收尾摘要");
  assert.ok(host.includes("backlinks: pageBacklinks("), "页面详情接口缺少反向链接");
});

test("判分审计与来源徽标：criteriaHit 通道 + 面板徽标（P0）", async () => {
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes("criteriaHit"), "cl_record_review 缺少 criteriaHit 参数");
  assert.ok(client.includes("TIER_LABEL"), "面板缺少来源徽标映射");
  assert.ok(client.includes('t("判据 {0}/{1}"'), "今日已过缺少判据覆盖显示");
});

test("状态接口不调用不存在的 store 方法（BUG-84 回归）", () => {
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(host, /store\.listReviews\(/, "store 没有 listReviews，应该用 store.reviews");
  assert.match(host, /Array\.isArray\(store\.reviews\)/, "updatedAt 应从 store.reviews 取最后一条");
});

test("界面把判据、来源原文、健康明细、工具分布、会话状态都露出来（UI 补齐）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes("criteriaTotal: (card.criteria ?? []).length"), "队列行要给客户端带判据条数");
  assert.ok(host.includes("quote: typeof card.evidence?.quote"), "队列行要带来源原文（卡片悬停看）");
  assert.ok(host.includes("stalePages: (health.stalePages ?? []).slice(0, 3)"), "健康明细要把久未更新的页也带上");
  assert.ok(src.includes("function relDay("), "缺相对日期 helper");
  assert.ok(src.includes('t("判据 {0} 条", [item.criteriaTotal])'), "待复习行要显示判据条数");
  assert.ok(src.includes("title: item.quote || item.sourceTitle"), "来源徽标要悬停显示原文/标题");
  assert.ok(src.includes('t("×{0} · 上次 {1}"'), "错题行要显示次数与上次时间");
  assert.ok(src.includes('["orphanPages", t("孤页")]') && src.includes('["projectionRootMissing", t("根脚手架缺失")]'), "知识健康要列出全部健康类别的明细");
  assert.ok(src.includes('t("孤页")') && src.includes('t("断链")'), "关系图健康卡片要保留孤页与断链名称");
  assert.ok(src.includes("(data.toolTrace.byTool ?? []).slice(0, 4)") && src.includes('row.tool + " × " + row.calls'), "知识健康卡片要显示按工具分布");
  assert.ok(src.includes('t("本会话进行中 · 已回忆 {0} 张（含再次回忆）"'), "启动页要显示本会话状态，并说明是含再次回忆的已回忆张数");
  assert.ok(src.includes('role: "switch"') && src.includes(".cl-switch"), "设置开关要换成 switch 控件");
  assert.ok(src.includes('t("今天串起来的")'), "收尾页要列今天串起来的卡");
});
test("BUG-97 回归：cl_page_upsert 的 sources 要声明 kind/ref/title/hash 属性（否则宿主校验拒绝所有来源）", () => {
  const host = fs.readFileSync(sourcePath, "utf8");
  const start = host.indexOf('name: "cl_page_upsert"');
  const end = host.indexOf('name: "cl_page_get"', start);
  assert.ok(start > 0 && end > start, "找不到 cl_page_upsert 定义");
  const block = host.slice(start, end);
  const src = block.slice(block.indexOf("sources:"));
  assert.match(src, /type: "object"/);
  assert.match(src, /additionalProperties: false/);
  for (const key of ["kind", "ref", "title", "hash"]) {
    assert.match(src, new RegExp("\\b" + key + ": \\{ type: \"string\""), "sources.items 缺属性 " + key);
  }
  assert.ok(!/sources: \{ type: "array", items: \{ type: "object", additionalProperties: false \},/.test(block), "不能再用无 properties 的空对象 schema");
});

test("BUG-117 cl_start_session 支持只出新卡的 new 模式，协议写明新卡请求", () => {
  assert.ok(source.includes('mode: { type: "string", enum: ["light", "standard", "deep", "new"]'), "schema enum 缺 new");
  assert.ok(source.includes("new=只出新卡"), "工具描述缺 new 模式说明");
  assert.match(source, /用户要新卡[^\n]*mode:"new"/, "协议缺新卡请求的处理方式");
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(client.includes("按模式出卡（轻 3 / 标准 8 / 深聊 1 / 新卡 1）"), "能力屏缺新卡模式口径");
});

test("学习闭环与 agentic-ai 方法论写入协议，并与先学再回忆流程一致", () => {
  assert.ok(source.includes("学习闭环（先学再回忆，九步）"), "协议缺少九步学习闭环");
  assert.ok(!source.includes("学习闭环（先学后测"), "协议不应再使用先测口径");
  assert.ok(source.includes("方法论（agentic-ai 可落地部分）"), "协议缺少 agentic-ai 方法论");
  assert.ok(source.includes("先走先学流程"), "协议遇到不懂/0 卡要先走先学流程");
  assert.ok(source.includes("先做示范与 1–2 个理解确认问题") && source.includes("听懂后再出题"), "收卡前要先示范和理解确认");
  assert.ok(source.includes("new 只出新卡"), "模式说明补充 new 只出新卡");
  assert.ok(source.includes("示范并确认理解后再进入「先学」流程"), "开课文案体现先学再回忆闭环");
});
