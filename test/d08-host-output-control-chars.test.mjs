// D08/D18 宿主输出护栏：单工作区的内部规范 project 键与夹带控制字符的分组标签
// 不得出现在工具回执、渲染文本、运行日志或导出的 graph.md 中；分组名展示工作区名，Mermaid 仍可解析。
// 隔离临时目录，不读真实学习数据；不联网。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d08-output-"));
const globalDir = path.join(root, "global");
fs.mkdirSync(globalDir);
const dir = path.join(root, "workspace-ctl");
fs.mkdirSync(path.join(dir, ".continue-learning"), { recursive: true });
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: { [dir]: { enabled: true } }, debug: { uiLog: true } }),
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { WORKSPACE_PROJECT_KEY } = await import("../src/contracts.mjs");
const { openStore } = await import("../src/core/store.mjs");
const { draftPage, reviewPage } = await import("../src/core/pages.mjs");

const pageStore = await openStore(path.join(dir, ".continue-learning"), { fsync: false });
const page = draftPage(pageStore, { title: "控制字符分组", slug: "ctl-group", body: "正文" });
reviewPage(pageStore, { id: page.id, action: "publish", confirm: true });
assert.equal(pageStore.publishedPages.get(page.id).project, WORKSPACE_PROJECT_KEY, "复现前提：新页归当前工作区的内部规范键");

const { apply } = await import("../src/hosts/dsh/index.mjs");
const tools = new Map();
const routes = new Map();
apply(
  {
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
  },
  {},
);
const exec = { agent: { session: { id: "d08-output", header: { cwd: dir } } } };

function hasControlChar(text) {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31) || (code >= 127 && code <= 159)) return true;
  }
  return false;
}

function assertCleanOutput(value, where) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  assert.equal(hasControlChar(text), false, `${where} 不应含控制字符：${JSON.stringify(text.slice(0, 240))}`);
  assert.equal(text.includes(WORKSPACE_PROJECT_KEY), false, `${where} 不应泄露内部规范 project 键`);
}

function renderText(tool, args, value) {
  const blocks = tool.output.render(args, value);
  return blocks.map((block) => block.text ?? "").join("\n");
}

test("D08 宿主：cl_graph(by=project) 回执与渲染把规范键显示为工作区名，Mermaid 无控制字符", async () => {
  const tool = tools.get("cl_graph");
  assert.ok(tool, "cl_graph 应已注册");
  const args = { by: "project" };
  const value = await tool.execute(args, exec);
  assert.equal(value.by, "project");
  assert.ok(value.nodes >= 1, "已发布页参与图谱");
  assertCleanOutput(value, "cl_graph 回执");
  assertCleanOutput(value.mermaid, "cl_graph mermaid");
  assert.match(value.mermaid, /subgraph g_[A-Za-z0-9_]+\["workspace-ctl"\]/, "project 分组 label 用工作区显示名");
  const rendered = renderText(tool, args, value);
  assertCleanOutput(rendered, "cl_graph 渲染文本");
  assert.match(rendered, /\["workspace-ctl"\]/);
});

test("D08 宿主：cl_graph(dir) 写出的 graph.md 与整包/单页导出的 graph.md 同样干净", async () => {
  const graphTool = tools.get("cl_graph");
  const graphDir = path.join(root, "out-graph");
  const graphResult = await graphTool.execute({ by: "project", dir: graphDir }, exec);
  assert.equal(graphResult.file, path.join(graphDir, "graph.md"));
  const graphMd = fs.readFileSync(graphResult.file, "utf8");
  assertCleanOutput(graphMd, "cl_graph dir graph.md");
  assert.match(graphMd, /\["workspace-ctl"\]/);

  const exportTool = tools.get("cl_page_export");
  assert.ok(exportTool, "cl_page_export 应已注册");
  const allDir = path.join(root, "out-all");
  const all = await exportTool.execute({ dir: allDir, by: "project" }, exec);
  assertCleanOutput(all, "cl_page_export 整包回执");
  const allMd = fs.readFileSync(path.join(allDir, "graph.md"), "utf8");
  assertCleanOutput(allMd, "cl_page_export 整包 graph.md");
  assert.match(allMd, /\["workspace-ctl"\]/);

  const oneDir = path.join(root, "out-one");
  const one = await exportTool.execute({ dir: oneDir, slug: "ctl-group", by: "project" }, exec);
  assertCleanOutput(one, "cl_page_export 单页回执");
  const oneMd = fs.readFileSync(path.join(oneDir, "graph.md"), "utf8");
  assertCleanOutput(oneMd, "cl_page_export 单页 graph.md");

  // 面板单页导出路由写出的内容同样不得夹带控制字符（同一 exportPage 管线）。
  const pageExportRoute = routes.get("/api/continue-learning/page-export");
  assert.equal(typeof pageExportRoute, "function", "page-export 路由应已注册");
  const response = await pageExportRoute({ json: async () => ({ id: page.id, cwd: dir }) });
  const payload = await response.json();
  assert.equal(payload.ok, true, JSON.stringify(payload.error ?? null));
  assertCleanOutput(payload.value, "page-export 路由回执");
  assertCleanOutput(payload.value.content, "page-export 路由内容");
});

test("D08 宿主：带控制字符的入参/工作区键在工具回执与运行日志中被清洗", async () => {
  const graphTool = tools.get("cl_graph");
  // 文本/标签/文件名/标题都可能夹带控制字符；旧 project 值原样留记录，但输出层统一安全化。
  const value = await graphTool.execute({
    by: "project",
    title: "图谱\u0007标题",
    project: "旧标签\u0002来源",
  }, exec);
  assertCleanOutput(value, "带控制字符入参的 cl_graph 回执");

  const logFile = path.join(globalDir, "log.jsonl");
  assert.ok(fs.existsSync(logFile), "开启 uiLog 后应有运行日志");
  const logText = fs.readFileSync(logFile, "utf8");
  assertCleanOutput(logText, "运行日志");
  assert.match(logText, /"event":"cl_graph"/);
  assert.match(logText, /旧标签来源/, "入参文本保留可读部分，但夹带的控制字符已去除");
  assert.equal(logText.includes("旧标签\u0002来源"), false, "运行日志不保留原始控制字符");
});
