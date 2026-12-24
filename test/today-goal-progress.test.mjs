// BUG-163：cl_today 的目标摘要缺少本周复习进度，与 cl_goal 对同一目标的回执不一致。
// 走真实宿主 apply → 注册的 cl_today / cl_goal；临时工作区与临时全局目录隔离。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug163-global-"));
const dirs = Array.from({ length: 2 }, () => fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug163-demo-project-")));
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: Object.fromEntries(dirs.map((dir) => [dir, { enabled: true }])) }),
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
const { setConfigValue } = await import("../src/core/config.mjs");
const { addCards } = await import("../src/core/cards.mjs");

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
const execFor = (dir, id) => ({ agent: { session: { id, header: { cwd: dir } } } });
const renderText = (tool, result) => tool.output.render({}, result).map((block) => block.text ?? "").join("\n");

test("BUG-163：cl_today 与 cl_goal 对同一目标显示相同的本周复习张数和次数", async () => {
  assert.ok(goalTool && todayTool, "cl_goal / cl_today 应注册成功");
  const dir = dirs[0];
  const scope = path.basename(dir);
  const store = await openStore(path.join(dir, ".continue-learning"), { fsync: false });
  setConfigValue(store, {
    key: "goals",
    value: { title: "演示目标", outcome: "讲清一周复习节奏", target: "2027-01-31", weeklyMinutes: 300, graceDays: 1, scope },
  });
  const added = addCards(store, {
    project: scope,
    cards: Array.from({ length: 8 }, (_, i) => ({ front: `演示题 ${i + 1}`, back: `参考 ${i + 1}`, criteria: ["能复述要点"], source: { kind: "self" } })),
  });
  assert.equal(added.created.length, 8);
  const at = Date.now();
  for (let i = 0; i < 10; i += 1) {
    store.appendReview({
      id: `today-goal-review-${i + 1}`,
      cardId: added.created[i % 8],
      project: scope,
      reviewedAt: new Date(at - (i + 1) * 60_000).toISOString(),
      rating: 4,
      reviewKind: "review",
    });
  }

  const exec = execFor(dir, "bug-163-week-progress");
  const goalResult = await goalTool.execute({}, exec);
  const todayResult = await todayTool.execute({}, exec);
  assert.equal(goalResult.goal.doneThisWeek, 8);
  assert.equal(goalResult.goal.doneWeekReviews, 10);
  assert.equal(todayResult.goal.doneThisWeek, 8, "cl_today 应返回目标本周去重卡数");
  assert.equal(todayResult.goal.doneWeekReviews, 10, "cl_today 应返回目标本周复习次数");
  assert.equal(todayResult.goal.daysLeft, goalResult.goal.daysLeft);
  assert.equal(todayResult.goal.title, goalResult.goal.title);

  const goalText = renderText(goalTool, goalResult);
  const todayText = renderText(todayTool, todayResult);
  assert.match(goalText, /近 7 天已回忆：8 张（10 次）/);
  assert.match(todayText, /目标：\*\*演示目标\*\* · 还剩 \d+ 天/);
  assert.match(todayText, /近 7 天已回忆 8 张（10 次）/, "cl_today 汇总行应带近 7 天回忆活动");
});

test("BUG-163：本周没有复习时 cl_today 仍显示「本周 0 张」", async () => {
  const dir = dirs[1];
  const scope = path.basename(dir);
  const store = await openStore(path.join(dir, ".continue-learning"), { fsync: false });
  setConfigValue(store, { key: "goals", value: { title: "空进度目标", weeklyMinutes: 120, scope } });
  const exec = execFor(dir, "bug-163-zero-progress");
  const goalResult = await goalTool.execute({}, exec);
  const todayResult = await todayTool.execute({}, exec);
  assert.equal(goalResult.goal.doneThisWeek, 0);
  assert.equal(goalResult.goal.doneWeekReviews, 0);
  assert.equal(todayResult.goal.doneThisWeek, 0);
  assert.equal(todayResult.goal.doneWeekReviews, 0);
  assert.match(renderText(goalTool, goalResult), /近 7 天已回忆：0 张（0 次）/);
  assert.match(renderText(todayTool, todayResult), /近 7 天已回忆 0 张（0 次）/);
});
