// D31 宿主回执：cl_graph/graph.md 可读且无内部控制键；/state 默认健康检查能报规范键删除后的残留。
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d31-host-graph-"));
const globalDir = path.join(root, "global");
fs.mkdirSync(globalDir);
const workspace = path.join(root, "workspace-x");
const stateDir = path.join(workspace, ".continue-learning");
fs.mkdirSync(stateDir, { recursive: true });
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [workspace]: { enabled: true } } }));
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { openStore } = await import("../src/core/store.mjs");
const { setConfigValue } = await import("../src/core/config.mjs");
const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
const { WORKSPACE_PROJECT_KEY } = await import("../src/contracts.mjs");
const store = await openStore(stateDir, { fsync: false });
const bundle = path.join(root, "bundle");
fs.mkdirSync(bundle);
setConfigValue(store, { key: "project.artifactsDir", value: bundle });
store.config.pages.syncFiles = false;

const fresh = draftPage(store, { title: "新页", slug: "new-page", body: "见 [[old-page]]" });
reviewPage(store, { id: fresh.id, action: "publish", confirm: true });
const now = new Date().toISOString();
const legacy = {
  id: crypto.randomUUID(), slug: "old-page", kind: "concept", project: "legacy-old", title: "旧页",
  tags: [], body: "旧页正文", cardIds: [], sources: [], status: "draft", revision: 1, createdAt: now, updatedAt: now,
};
store.appendPageEvent("page_drafted", legacy);
reviewPage(store, { id: legacy.id, action: "publish", confirm: true });
exportPages(store, { dir: bundle, merge: true, by: "project" });

const { apply } = await import("../src/hosts/dsh/index.mjs");
const tools = new Map();
const routes = new Map();
apply({
  effect(fn) { fn(); return () => {}; },
  inject(deps, fn) {
    if (deps.includes("tools")) {
      fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    }
    if (deps.includes("connection")) {
      fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } });
    }
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});
const exec = { agent: { session: { id: "d31-host-graph", header: { cwd: workspace } } } };

function assertSafeText(text, label) {
  assert.equal(text.includes(WORKSPACE_PROJECT_KEY), false, `${label} 不含原始内部键`);
  assert.equal(text.includes("\\u0001"), false, `${label} 不含内部键转义字面量`);
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code === 10) continue;
    assert.equal(code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029, false, `${label} 含控制字符 code=${code}`);
  }
}

test("D31 host cl_graph：回执与 graph.md 用 workspaceName/清洗标签，不含 U+0001 或转义字面量", async () => {
  const tool = tools.get("cl_graph");
  assert.ok(tool);
  const value = await tool.execute({ by: "project" }, exec);
  assert.equal(value.project, null, "省略 project 时宿主回执不返回内部键");
  assert.equal(value.nodes, 2);
  assert.equal(value.groups, 2);
  assert.match(value.mermaid, /subgraph g_workspace_x\["workspace-x"\]/);
  assert.match(value.mermaid, /n_new_page\["新页"\]/);
  assert.match(value.mermaid, /n_old_page\["旧页"\]/);
  assertSafeText(value.mermaid, "cl_graph.mermaid");
  const rendered = tool.output.render({ by: "project" }, value).map((part) => part.text).join("\n");
  assertSafeText(rendered, "cl_graph 渲染回执");
  assert.match(rendered, /workspace-x/);

  const outDir = path.join(root, "graph-out");
  const withFile = await tool.execute({ by: "project", dir: outDir }, exec);
  assert.equal(withFile.file, path.join(outDir, "graph.md"));
  const graphMd = fs.readFileSync(withFile.file, "utf8");
  assertSafeText(graphMd, "host cl_graph(dir) graph.md");
  assert.match(graphMd, /subgraph g_workspace_x\["workspace-x"\]/);
  assert.match(graphMd, /n_old_page\["旧页"\]/);
});

test("D31 host /state：默认 project 口径能报规范新页删除后的残留", async () => {
  const route = routes.get("/api/continue-learning/state");
  const state = async () => {
    const response = await route({ json: async () => ({ cwd: workspace, sessionId: "d31-host-graph" }) });
    const payload = await response.json();
    assert.equal(payload.ok, true, JSON.stringify(payload.error ?? null));
    return payload.value;
  };
  let value = await state();
  assert.equal(value.health.totals.projectionStale, 0);
  const reviewTool = tools.get("cl_page_review");
  assert.ok(reviewTool);
  await reviewTool.execute({ id: fresh.id, action: "delete", confirm: true }, exec);
  value = await state();
  assert.equal(value.health.totals.projectionStale, 1, "/state 默认健康检查应看见 canonical 删除残留");
  assert.deepEqual(value.health.projection.stale.map((item) => item.slug), ["new-page"]);
});
