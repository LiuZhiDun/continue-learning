import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { openStore } from "../src/core/store.mjs";
import { draftPage, reviewPage, pageExportPath } from "../src/core/pages.mjs";

test("退休清理·宿主打开：旧随记自动备份移除，旧笔记页墓碑，其他页保留；不再注册 cl_note，今日与队列无笔记计数", async () => {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-retire-host-"));
  const globalDir = path.join(root, "global");
  const wcwd = path.join(root, "demo-project");
  const stateDir = path.join(wcwd, ".continue-learning");
  const learning = path.join(wcwd, "learning");
  fs.mkdirSync(globalDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(learning, { recursive: true });
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
  delete process.env.CONTINUE_LEARNING_STATE_DIR;
  fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));

  const seed = await openStore(stateDir, { fsync: false });
  seed.artifactsDir = learning;
  seed.config = { ...seed.config, project: { ...seed.config.project, artifactsDir: learning } };
  seed.saveConfig();
  const normal = draftPage(seed, { title: "保留的知识页", slug: "keep-page", body: "## 保留\n正文不变" });
  reviewPage(seed, { id: normal.id, action: "publish", confirm: true });
  const legacy = draftPage(seed, { title: "学习笔记", slug: "learning-notes", body: "## 旧随记镜像", sources: [{ kind: "note", ref: "learning_notes.md", title: "学习笔记" }] });
  reviewPage(seed, { id: legacy.id, action: "publish", confirm: true });
  const raw = "# 2026-12-25 20:30\n[project:demo-project] 旧随记一条\n";
  fs.writeFileSync(path.join(stateDir, "learning_notes.md"), raw);
  const normalProjection = fs.readFileSync(pageExportPath(seed, normal), "utf8");
  const normalPage = structuredClone(seed.publishedPages.get(normal.id));

  const { apply } = await import("../src/hosts/dsh/index.mjs");
  const tools = new Map();
  const routes = new Map();
  apply({
    effect(fn) { fn(); return () => {}; },
    inject(deps, fn) {
      if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
      if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } });
      return () => {};
    },
    logger: { info() {}, warn() {}, error() {} },
  }, {});
  assert.equal(tools.has("cl_note"), false, "新宿主不再注册 cl_note");
  const call = (name, args = {}) => tools.get(name).execute(args, { agent: { session: { id: "retire-session", header: { cwd: wcwd } } } });
  const today = await call("cl_today");
  assert.ok(!("notesToday" in today), "cl_today 不再返回 notesToday");
  const route = routes.get("/api/continue-learning/state");
  const state = (await (await route({ json: async () => ({ cwd: wcwd }) })).json()).value;
  assert.ok(!("notesToday" in state.todayPlan));
  assert.equal(state.todayPlan.createdToday, 0);
  assert.equal(state.todayPlan.reviewedToday, 0);
  assert.equal(state.todayPlan.notesToday, undefined, "面板进展只保留新建卡与已回忆两类");

  assert.equal(fs.existsSync(path.join(stateDir, "learning_notes.md")), false, "真实旧随记打开后被备份并移除");
  const backups = fs.readdirSync(path.join(stateDir, "backups")).filter((name) => name.endsWith("-retire-notes"));
  assert.equal(backups.length, 1, "宿主打开只留档一次");
  assert.equal(fs.readFileSync(path.join(stateDir, "backups", backups[0], "learning_notes.md"), "utf8"), raw);
  const after = await openStore(stateDir, { fsync: false });
  assert.equal(after.publishedPages.has(legacy.id), false);
  assert.deepEqual(after.publishedPages.get(normal.id), normalPage);
  assert.equal(fs.readFileSync(pageExportPath(after, normal), "utf8"), normalProjection);
  assert.equal(fs.existsSync(path.join(learning, "10-knowledge", "learning-notes.md")), false);
  assert.equal(fs.readFileSync(path.join(stateDir, "pages.jsonl"), "utf8").includes('"type":"page_deleted"'), true);
  assert.equal(JSON.stringify(state).includes("notesToday"), false, "面板状态不再暴露笔记字段");
  assert.equal(JSON.stringify(today).includes("notesToday"), false, "工具回执不再暴露笔记字段");
  assert.equal(state.retirementWarnings.length, 1, "面板状态能看到退休成功提示");
  assert.equal(state.retirementWarnings[0].code, "W_LEGACY_NOTES_RETIRED");
  assert.match(state.retirementWarnings[0].message, /备份到.*清理结果/);

  const failcwd = path.join(root, "demo-fail");
  const failState = path.join(failcwd, ".continue-learning");
  fs.mkdirSync(failState, { recursive: true });
  const failRaw = path.join(failState, "learning_notes.md");
  fs.writeFileSync(failRaw, raw);
  fs.writeFileSync(path.join(failState, "backups"), "阻止创建备份目录", { mode: 0o400 });
  fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true }, [failcwd]: { enabled: true } } }));
  const failResp = await (await route({ json: async () => ({ cwd: failcwd }) })).json();
  assert.equal(failResp.ok, true);
  const failWarn = failResp.value.retirementWarnings ?? [];
  assert.equal(failWarn.some((item) => item.code === "W_LEGACY_NOTES_NOT_RETIRED"), true, "备份失败必须在面板状态中可见");
  assert.match(failWarn.find((item) => item.code === "W_LEGACY_NOTES_NOT_RETIRED").message, /清理未完成.*备份与文件权限/);
  assert.equal(fs.readFileSync(failRaw, "utf8"), raw, "失败时原随记不被删除");
});
