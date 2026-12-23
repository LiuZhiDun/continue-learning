// 写入回执与只读视图采用同一诊断过滤：旧目标遗留的无绑定诊断不能从 cl_plan/换序路由重新露出。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-diagnosis-receipts-"));
const globalDir = path.join(root, "global");
const dir = path.join(root, "demo-project");
fs.mkdirSync(globalDir);
fs.mkdirSync(dir);
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [dir]: { enabled: true } } }));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { apply } = await import("../src/hosts/dsh/index.mjs");
const { openStore } = await import("../src/core/store.mjs");
const { setConfigValue } = await import("../src/core/config.mjs");
const { readPlan, updatePlan } = await import("../src/core/plan.mjs");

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

const planTool = tools.get("cl_plan");
const planOrderRoute = routes.get("/api/continue-learning/plan-order");
const exec = { agent: { session: { id: "diagnosis-receipts", header: { cwd: dir } } } };
const seed = async () => {
  const store = await openStore(path.join(dir, ".continue-learning"), { fsync: false });
  setConfigValue(store, { key: "goals", value: { title: "当前目标", outcome: "当前成果", weeklyMinutes: 120 } });
  updatePlan(store, {
    nodes: [{ id: "n1", title: "一" }, { id: "n2", title: "二" }],
    diagnosis: { phase: "some", focus: "遗留旧主题", target: "旧成果", at: "2026-12-19T10:00:00+08:00" },
  });
  return store;
};

test("cl_plan 写入回执与只读分支一致：隐藏未绑定当前目标的旧诊断且保留原记录", async () => {
  assert.ok(planTool, "cl_plan 已注册");
  const store = await seed();
  assert.equal(planTool.name, "cl_plan");
  const readonly = await planTool.execute({ project: "demo-project" }, exec);
  assert.equal(readonly.ok, true);
  assert.equal(readonly.diagnosis, null, "只读分支隐藏旧诊断");

  const written = await planTool.execute({ nodeId: "n1", status: "active" }, exec);
  assert.equal(written.ok, true, "写节点状态成功");
  assert.equal(written.diagnosis, null, "写回执不能带出未绑定当前目标的旧诊断");
  assert.equal(written.activeNode?.id, "n1", "节点状态更新仍反映在回执中");
  assert.equal(readPlan(store).diagnosis.focus, "遗留旧主题", "底层历史诊断不物理删除");
});

test("计划换序 HTTP 回执不泄漏未绑定当前目标的旧诊断", async () => {
  assert.equal(typeof planOrderRoute, "function", "plan-order 路由已注册");
  const store = await seed();
  const before = readPlan(store);
  const response = await planOrderRoute({ json: async () => ({ cwd: dir, ids: ["n2", "n1"] }) }).then((r) => r.json());
  assert.equal(response.ok, true, "合法换序仍成功");
  assert.equal(response.value?.plan?.diagnosis, null, "换序回执不能带出未绑定当前目标的旧诊断");
  assert.deepEqual(response.value?.plan?.nodes?.map((node) => node.id), ["n2", "n1"], "换序结果保留");
  assert.equal(before.diagnosis.focus, "遗留旧主题", "原记录仍有历史快照");
});
