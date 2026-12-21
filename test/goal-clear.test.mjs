// BUG-162：cl_goal 省略 target 保留原值；显式 null / 空串清除截止日期。
// 走真实宿主 apply → 注册的 cl_goal，经临时工作区与临时全局目录隔离。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug162-global-"));
const demo = fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug162-demo-project-"));
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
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
const ctx = {
  effect(fn) { fn(); return () => {}; },
  inject(_deps, fn) {
    fn({ tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
};
apply(ctx, {});
const goalTool = tools.get("cl_goal");
const todayTool = tools.get("cl_today");
const exec = { agent: { session: { id: "bug-162-test", header: { cwd: demo } } } };
const config = () => JSON.parse(fs.readFileSync(path.join(demo, ".continue-learning", "config.json"), "utf8"));

test("BUG-162：cl_goal 传 null 或空串能清除截止日期并在回执/页面显示「未设截止时间」", async () => {
  assert.ok(goalTool, "cl_goal 应注册成功");
  let result = await goalTool.execute({ title: "目标 A", outcome: "讲清楚", target: "2027-01-31", weeklyMinutes: 300 }, exec);
  assert.equal(result.goal.target, "2027-01-31");
  assert.equal(result.goal.daysLeft > 0, true);

  result = await goalTool.execute({ title: "目标 B" }, exec);
  assert.equal(result.goal.title, "目标 B");
  assert.equal(result.goal.target, "2027-01-31", "省略 target 应保留原截止日期");
  assert.equal(config().goals.target, "2027-01-31");

  result = await goalTool.execute({ target: null }, exec);
  assert.equal(Object.hasOwn(result.goal, "target"), false, "回执不应残留 target");
  assert.equal(result.goal.daysLeft, null);
  assert.equal(Object.hasOwn(config().goals, "target"), false, "落盘目标不应残留 target");

  result = await goalTool.execute({ target: "2027-03-15" }, exec);
  assert.equal(config().goals.target, "2027-03-15");
  await assert.rejects(() => goalTool.execute({ target: "2027/03/15" }, exec), /target 必须是 YYYY-MM-DD/);
  for (const invalid of ["   ", "\t", " 2027-04-01 ", "2027-04-01 ", "2027-02-31", "2027-13-01", "2026-02-29", "2027-04-31"]) {
    await assert.rejects(() => goalTool.execute({ target: invalid }, exec), /target 必须是 YYYY-MM-DD/, `非法 target 应被拒绝: ${JSON.stringify(invalid)}`);
    assert.equal(config().goals.target, "2027-03-15", `非法 target 不应清除或改写原截止日期: ${JSON.stringify(invalid)}`);
  }
  result = await goalTool.execute({ target: "2028-02-29" }, exec);
  assert.equal(config().goals.target, "2028-02-29", "闰年 02-29 应被接受");
  result = await goalTool.execute({ target: "2027-03-15" }, exec);
  result = await goalTool.execute({ target: "" }, exec);
  assert.equal(Object.hasOwn(result.goal, "target"), false, "空串应清除 target");
  assert.equal(result.goal.daysLeft, null);
  assert.equal(Object.hasOwn(config().goals, "target"), false);

  const goalText = JSON.stringify(goalTool.output.render({}, result));
  assert.match(goalText, /未设截止时间/, "目标回执应统一显示「未设截止时间」");
  assert.doesNotMatch(goalText, /未设截止(?!时间)/, "不应残留旧的「未设截止」说法");

  const today = await todayTool.execute({}, exec);
  assert.equal(today.goal.daysLeft, null);
  const todayText = JSON.stringify(todayTool.output.render({}, today));
  assert.match(todayText, /未设截止时间/);
  assert.doesNotMatch(todayText, /未设截止(?!时间)/);
});
