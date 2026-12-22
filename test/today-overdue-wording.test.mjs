// BUG-160：cl_today 的逾期提示缺字，必须写清「逾期 N 张」。
// 走真实宿主 apply → 已注册的 cl_today；临时目录隔离，不读真实学习数据。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug160-"));
const globalDir = path.join(root, "global");
const dir = path.join(root, "demo-project");
fs.mkdirSync(globalDir);
fs.mkdirSync(dir);
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: { [dir]: { enabled: true } } }),
);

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
const { cardFixture } = await import("./helpers.mjs");

const tools = new Map();
apply(
  {
    effect(fn) { fn(); return () => {}; },
    inject(_deps, fn) {
      fn({ tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
      return () => {};
    },
    logger: { info() {}, warn() {}, error() {} },
  },
  {},
);

const todayTool = tools.get("cl_today");
const exec = { agent: { session: { id: "bug-160-overdue-wording", header: { cwd: dir } } } };
const renderText = (result) => todayTool.output.render({}, result).map((block) => block.text ?? "").join("\n");

test("BUG-160：cl_today 对逾期卡写明「其中逾期 N 张」", async () => {
  const now = Date.now();
  const store = await openStore(path.join(dir, ".continue-learning"), { fsync: false });
  for (let i = 1; i <= 4; i += 1) {
    store.appendCardEvent(
      cardFixture({
        id: `overdue-${i}`,
        project: "demo-project",
        due: new Date(now - 2 * 86400000 - i * 1000).toISOString(),
        createdAt: new Date(now - 4 * 86400000).toISOString(),
        updatedAt: new Date(now - 2 * 86400000).toISOString(),
      }),
      "card_created",
    );
  }
  const result = await todayTool.execute({ project: "demo-project" }, exec);
  assert.deepEqual(result.due, { total: 4, overdue: 4 });
  const text = renderText(result);
  assert.match(text, /该复习 \*\*4\*\* 张（其中逾期 4 张） · 还可学/);
  assert.doesNotMatch(text, /其中逾\s*\d/, "不能保留旧版缺字文案「其中逾 N」");
});

test("BUG-160：没有逾期卡时不拼逾期片段", async () => {
  const emptyDir = path.join(root, "demo-project-empty");
  fs.mkdirSync(emptyDir);
  const store = await openStore(path.join(emptyDir, ".continue-learning"), { fsync: false });
  store.appendCardEvent(
    cardFixture({
      id: "future-1",
      project: "demo-project",
      due: new Date(Date.now() + 86400000).toISOString(),
    }),
    "card_created",
  );
  const emptyExec = { agent: { session: { id: "bug-160-no-overdue", header: { cwd: emptyDir } } } };
  const result = await todayTool.execute({ project: "demo-project" }, emptyExec);
  assert.equal(result.due.total, 0);
  const text = renderText(result);
  assert.match(text, /该复习 \*\*0\*\* 张 · 还可学/);
  assert.doesNotMatch(text, /逾期/);
});
