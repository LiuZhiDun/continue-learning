// 只读模式必须同时挡住设置页的 diagnosis 写入，不能只靠前端禁用按钮。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-readonly-diag-global-"));
const demo = fs.mkdtempSync(path.join(os.tmpdir(), "cl-readonly-diag-demo-project-"));
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
delete process.env.CONTINUE_LEARNING_STATE_DIR;
fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [demo]: { enabled: true } } }));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { apply } = await import("../src/hosts/dsh/index.mjs");

const tools = new Map();
const routes = new Map();
const ctx = {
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
};
apply(ctx, {});

const exec = { agent: { session: { id: "readonly-diag-test", header: { cwd: demo } } } };
const settingsRoute = routes.get("/api/continue-learning/settings-set");
const stateFile = path.join(demo, ".continue-learning");
const planFile = path.join(stateFile, "plan.json");
const callRoute = async (body) => settingsRoute({ json: async () => body }).then((response) => response.json());

test("设置页 diagnosis 写入遵循 readOnly：路由拒绝且不落 plan.json", async () => {
  assert.ok(tools.get("cl_settings_set"), "cl_settings_set 已注册");
  assert.equal(typeof settingsRoute, "function", "settings-set 路由已注册");

  const locked = await tools.get("cl_settings_set").execute({ key: "readOnly", value: "true", confirm: true }, exec);
  assert.equal(locked.ok, true, "先进入只读模式");
  const before = fs.existsSync(planFile) ? fs.readFileSync(planFile, "utf8") : null;

  const denied = await callRoute({ cwd: demo, key: "diagnosis", value: { phase: "some", focus: "不应写入", target: "X" } });
  assert.equal(denied.ok, false, "只读时 diagnosis 路由必须失败");
  assert.equal(denied.error?.code, "E_READ_ONLY", "错误码应是 E_READ_ONLY");
  assert.match(denied.error?.message ?? "", /只读模式/, "错误消息说明只读原因和怎么办");
  const after = fs.existsSync(planFile) ? fs.readFileSync(planFile, "utf8") : null;
  assert.equal(after, before, "拒绝时不应新建或改写 plan.json");

  const unlocked = await tools.get("cl_settings_set").execute({ key: "readOnly", value: "false" }, exec);
  assert.equal(unlocked.ok, true);
  const saved = await callRoute({ cwd: demo, key: "diagnosis", value: { phase: "some", focus: "可写入", target: "Y" } });
  assert.equal(saved.ok, true, "解除只读后同一路由正常写入");
  assert.equal(JSON.parse(fs.readFileSync(planFile, "utf8")).diagnosis.focus, "可写入");
});
