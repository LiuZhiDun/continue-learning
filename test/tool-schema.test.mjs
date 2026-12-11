// 宿主工具 schema 守卫：DSH 要求每个 type:"object" 都显式声明 additionalProperties。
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

test("40 个 cl_* 工具都注册了", () => {
  const names = new Set([...source.matchAll(/name:\s*"(cl_[a-z_]+)"/g)].map((m) => m[1]));
  assert.equal(names.size, 40, `实际 ${names.size} 个：${[...names].join(",")}`);
});

test("知识页有草稿时能切到草稿预览（D11）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(src.includes('"草稿（新）"'), "client 缺少草稿视图切换");
  assert.ok(src.includes('view }'), "page-detail 请求没有带上 view");
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes('body?.view === "draft"'), "page-detail 没有 view=draft 分支");
});

test("Mermaid 代码块在面板里给出不渲染提示（D12）", () => {
  const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(src.includes("Mermaid 暂不支持在面板内渲染"), "缺少 Mermaid 降级提示");
});

test("renderQueue 只用在对得上的工具上", () => {
  const chunks = source.split(/name:\s*"(cl_[a-z_]+)"/);
  const users = [];
  for (let i = 1; i < chunks.length; i += 2) {
    if (/render:\s*renderQueue/.test(chunks[i + 1] ?? "")) users.push(chunks[i]);
  }
  assert.deepEqual(users.sort(), ["cl_goal", "cl_review_queue", "cl_today"]);
});

test("修订对比只在真有增删时画差异，一致时给提示", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(src, /const diffChanged = diff\.some\(\(line\) => line\.kind === "\+" \|\| line\.kind === "-"\)/);
  assert.match(src, /与当前版本一致，没有差异。/);
});

test("出题卡片把短复习标记渲染出来", () => {
  assert.ok(source.includes("这是刚才那张的短复习"), "renderCard 丢了 shortReview 标记");
});

test("页面详情等路由在会话 cwd 缺失时按 sessionId 反查（D17）", async () => {
  const src = await fs.promises.readFile(sourcePath, "utf8");
  assert.match(src, /const resolveBodyEntry = async \(body, init = true\)/);
  assert.match(src, /const entry = await resolveBodyEntry\(body, false\);/); // 页面详情
  assert.doesNotMatch(src, /缺少工作区目录或页面 slug/);
});

test("会话视图占满时收起输入框座位（D20）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(src, /body\[data-cl-view="1"\] \[data-composer-seat\] \{ display: none !important; \}/);
  assert.match(src, /variant: "view"/);
});

test("面板脚本用到 postJson 时必须有定义（D19）", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  if (!src.includes("postJson(")) return;
  assert.match(src, /const postJson = async \(url, body\) => \{/);
});

test("工具错误统一补「为什么/怎么办」提示表", () => {
  assert.ok(source.includes("ERROR_HINTS"), "缺少错误提示表");
  for (const code of ["E_VALIDATE", "E_NOT_FOUND", "E_STATE", "E_CONFLICT", "E_READ_ONLY", "E_STORE", "E_LIMIT", "E_INTERNAL"]) {
    assert.ok(source.includes(`${code}: "为什么`), `${code} 缺提示文案`);
  }
});

test("编辑页占满高度且保存/发布有 id 兜底（D21/D24）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(client, /\.cl-page-editor \{ display: flex; flex-direction: column; gap: 8px; height: calc\(100vh - 160px\)/, "编辑页高度应确定，避免 textarea 被压成两行");
  assert.match(client, /\.cl-editor-body \{ display: flex; gap: 12px; flex: 1 1 auto; min-height: 0; \}/, "编辑页主体应可伸缩且不撑破");
  assert.match(client, /pages\.find\(\(item\) => item\.slug === slug\)\?\.id/, "保存/发布缺少列表 id 兜底");
  assert.match(client, /\.cl-mermaid svg \{ width: auto !important; max-width: 100%; height: auto !important; display: block; \}/, "Mermaid 图应按自然尺寸显示且不超过容器");
  assert.match(client, /flowchart: noMax/, "Mermaid 应关闭 useMaxWidth，避免图被拉满容器放大");
});

test("工作区开关在客户端拿不到 cwd 时按会话反查（D25）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const src = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(client, /JSON\.stringify\(\{ cwd, sessionId: sessionId \?\? null, enabled: next \}\)/, "开关请求应带 sessionId 兜底");
  assert.match(client, /if \(!cwdRef\.current && !sidRef\.current\) return null;/, "有 sessionId 时就应显示开关");
  assert.match(src, /const entry = await resolveEntry\(\{ cwd: null, sessionId, init: false \}\)/, "宿主 toggle 应按 sessionId 反查工作区");
});

test("今天已完成读的是 buildToday 的 reviewedToday", () => {
  assert.ok(source.includes("今天已完成 ${value.reviewedToday ?? 0} 张"), "cl_today 渲染字段名与 buildToday 返回不一致");
});

test("vendor 加载链保留 /api/file 退路（D18）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(source, /path: "\/api\/continue-learning\/vendor-info"/);
  assert.match(source, /"\/api\/continue-learning\/vendor",\s+methods: \["GET"\],\s+requestBody: "buffered",/);
  assert.match(client, /\/api\/file\?path=/);
  assert.match(client, /vendor-info/);
});

test("编辑页嵌在会话视图里与可收起侧栏（D21/D22）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(client, /\.cl-page-editor \{/, "缺少嵌入会话视图的编辑页样式");
  assert.match(client, /\.cl-main-inner:has\(\.cl-page-editor\)/, "编辑页没有放宽工作台宽度");
  assert.match(client, /\.cl-editor-body \{/, "编辑页缺少可滚动的主体容器");
  assert.doesNotMatch(client, /function EditorOverlay\(/, "旧浮层组件应已移除");
  assert.match(client, /localStorage\.setItem\("cl-nav"/, "侧栏开合状态没有持久化");
  assert.match(client, /\.cl-rail-mini \{/, "缺少侧栏收起后的窄条样式");
  assert.match(client, /event\.key === "Escape"/, "编辑页缺少 Esc 返回");
});
