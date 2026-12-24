// BUG-164：已有目标时 cl_goal 无参调用应为只读查看：返回完整当前目标、不附带建目标提问引导、不写插件状态。
// 走真实宿主 apply → 注册的 cl_goal，经临时工作区与临时全局目录隔离。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug164-global-"));
const demos = Array.from({ length: 5 }, () => fs.mkdtempSync(path.join(os.tmpdir(), "cl-bug164-demo-project-")));
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: Object.fromEntries(demos.map((dir) => [dir, { enabled: true }])) }),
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
const configPath = (dir) => path.join(dir, ".continue-learning", "config.json");
const renderText = (tool, result) => tool.output.render({}, result).map((block) => block.text ?? "").join("\n");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const snapshotTree = (root, { ignored = [] } = {}) => {
  const files = {};
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const relative = path.relative(root, full).split(path.sep).join("/");
        if (ignored.includes(relative)) continue;
        files[relative] = [fs.readFileSync(full).toString("base64"), fs.statSync(full, { bigint: true }).mtimeNs.toString()];
      }
    }
  };
  if (fs.existsSync(root)) walk(root);
  return files;
};

test("BUG-164：已有目标时 cl_goal({}) 只读返回完整目标并渲染，不附引导也不写配置、活动或最近项目", async () => {
  assert.ok(goalTool, "cl_goal 应注册成功");
  const dir = demos[0];
  const exec = execFor(dir, "bug-164-readonly");
  const created = await goalTool.execute(
    {
      title: "目标 A",
      outcome: "能用自己的话讲清 FSRS",
      target: "2027-01-31",
      weeklyMinutes: 300,
      graceDays: 2,
      when: "工作日晚上",
    },
    exec,
  );
  assert.equal(created.ok, true);
  assert.ok(created.goal.daysLeft > 0);
  const scope = created.goal.scope;
  assert.ok(scope, "创建回执应带 scope");

  // 单工作区收敛后不再写 activity.json 或最近项目；创建目标仍有工作区配置与全局 global.json 可供逐字节比对。
  // runtime/tool-trace.jsonl 是宿主对每次工具调用的通用遥测，不属于插件可抑制的写入；其余文件全部比对。
  const hostTrace = ".continue-learning/runtime/tool-trace.jsonl";
  const beforeDemo = snapshotTree(dir, { ignored: [hostTrace] });
  const beforeGlobal = snapshotTree(globalDir);
  assert.ok(Object.keys(beforeDemo).some((file) => file.endsWith("config.json")), "创建目标后应已有工作区 config.json 供比对");
  assert.ok(Object.hasOwn(beforeGlobal, "global.json"), "临时全局目录应有 global.json 供比对");
  await sleep(1100);
  const result = await goalTool.execute({}, exec);

  assert.equal(result.ok, true);
  assert.equal(result.readOnly, true, "已有目标无参调用应标记 readOnly");
  assert.equal(Object.hasOwn(result, "ask"), false, "已有目标只读查看不应附带建目标提问引导");
  assert.equal(result.goal.title, "目标 A");
  assert.equal(result.goal.outcome, "能用自己的话讲清 FSRS");
  assert.equal(result.goal.target, "2027-01-31");
  assert.equal(result.goal.weeklyMinutes, 300);
  assert.equal(result.goal.graceDays, 2);
  assert.equal(result.goal.when, "工作日晚上");
  assert.equal(result.goal.scope, scope);
  assert.ok(result.goal.daysLeft > 0);
  assert.equal(result.goal.doneThisWeek, 0);
  assert.equal(result.goal.doneWeekReviews, 0);
  assert.ok(result.today, "保留 today 字段以兼容原返回 shape");

  assert.deepEqual(snapshotTree(dir, { ignored: [hostTrace] }), beforeDemo, "只读查看不应改写工作区任何插件状态文件（含 config.json 与 activity.json）");
  assert.deepEqual(snapshotTree(globalDir), beforeGlobal, "只读查看不应改写全局状态（含 global.json 的最近项目时间）");

  const text = renderText(goalTool, result);
  assert.match(text, /当前目标（只读）/);
  assert.match(text, /标题：\*\*目标 A\*\*/);
  assert.match(text, /能用自己的话讲清 FSRS/);
  assert.match(text, /2027-01-31/);
  assert.match(text, /还剩 \d+ 天/);
  assert.match(text, /每周可用：300 分钟/);
  assert.match(text, /断签宽限：2 天/);
  assert.match(text, /工作日晚上/);
  assert.ok(text.includes(scope), "只读回执应显示目标项目 scope");
  assert.match(text, /近 7 天已回忆：0 张（0 次）/);
  assert.match(text, /其中学习：0 张（0 次） · 复习：0 张（0 次）/);
  assert.match(text, /未修改/);
  assert.match(text, /cl_today/);
  assert.doesNotMatch(text, /自行拟题提问/, "只读回执不应要求 agent 自行拟题");
  assert.doesNotMatch(text, /传给 cl_goal 落库/, "只读回执不应要求再次建目标落库");
  assert.doesNotMatch(text, /请结合当前项目/, "只读回执不应保留 onboarding 引导");

  const cleared = await goalTool.execute({ target: null }, exec);
  assert.equal(cleared.ok, true);
  const readCleared = await goalTool.execute({}, exec);
  assert.equal(readCleared.readOnly, true);
  assert.equal(Object.hasOwn(readCleared.goal, "target"), false);
  assert.equal(readCleared.goal.daysLeft, null);
  assert.equal(Object.hasOwn(readCleared, "ask"), false);
  const clearedText = renderText(goalTool, readCleared);
  assert.match(clearedText, /未设截止时间/, "无截止日期的只读回执应显示「未设截止时间」");
  assert.doesNotMatch(clearedText, /还剩|null/, "无截止日期时不应显示剩余天数或 null");
});

test("BUG-164：无目标时 cl_goal({}) 保留 onboarding ask 与拟题引导，并可继续创建目标", async () => {
  const dir = demos[1];
  const exec = execFor(dir, "bug-164-onboarding");
  const result = await goalTool.execute({}, exec);
  assert.equal(result.ok, true);
  assert.equal(Object.hasOwn(result, "readOnly"), false, "无目标 onboarding 不应标记 readOnly");
  assert.equal(result.goal, null);
  assert.ok(result.ask, "无目标无参调用应继续返回 ask");
  assert.ok(Array.isArray(result.ask.fields) && result.ask.fields.length >= 3);
  assert.deepEqual(result.ask.fields.filter((field) => field.required).map((field) => field.id).sort(), ["outcome", "title", "weeklyMinutes"]);
  assert.match(result.ask.instruction ?? "", /落库/);

  const text = renderText(goalTool, result);
  assert.doesNotMatch(text, /当前目标（只读）/);
  assert.match(text, /自行拟题提问/);
  assert.match(text, /传给 cl_goal 落库/);

  const created = await goalTool.execute({ title: "新主题", outcome: "能讲清基础概念", weeklyMinutes: 120 }, exec);
  assert.equal(created.ok, true);
  assert.equal(created.goal.title, "新主题");
  assert.equal(JSON.parse(fs.readFileSync(configPath(dir), "utf8")).goals.title, "新主题");
});

test("BUG-164：写入/更新/清除回执的 render 仍走原今日摘要，不伪装成只读查看", async () => {
  const dir = demos[2];
  const exec = execFor(dir, "bug-164-write");
  const created = await goalTool.execute({ title: "写入目标", outcome: "产出可验证", target: "2027-06-30", weeklyMinutes: 180 }, exec);
  assert.equal(created.ok, true);
  assert.equal(Object.hasOwn(created, "readOnly"), false);
  const createdText = renderText(goalTool, created);
  assert.match(createdText, /## 今天/);
  assert.match(createdText, /目标：\*\*写入目标\*\*/);
  assert.match(createdText, /还剩 \d+ 天/);
  assert.doesNotMatch(createdText, /当前目标（只读）/);
  assert.doesNotMatch(createdText, /自行拟题提问/, "已有目标时写入回执不应再出现 onboarding 引导");

  const updated = await goalTool.execute({ title: "写入目标 B" }, exec);
  assert.equal(updated.ok, true);
  assert.equal(Object.hasOwn(updated, "readOnly"), false);
  const updatedText = renderText(goalTool, updated);
  assert.match(updatedText, /目标：\*\*写入目标 B\*\*/);
  assert.match(updatedText, /还剩 \d+ 天/);
  assert.doesNotMatch(updatedText, /当前目标（只读）/);

  const cleared = await goalTool.execute({ target: null }, exec);
  assert.equal(cleared.ok, true);
  assert.equal(Object.hasOwn(cleared, "readOnly"), false, "清除截止日期的写回执不应标记 readOnly");
  const clearedText = renderText(goalTool, cleared);
  assert.match(clearedText, /## 今天/);
  assert.match(clearedText, /目标：\*\*写入目标 B\*\*/);
  assert.match(clearedText, /未设截止时间/);
  assert.doesNotMatch(clearedText, /当前目标（只读）/);

  const today = await todayTool.execute({}, exec);
  const todayText = renderText(todayTool, today);
  assert.match(todayText, /## 今天/);
  assert.match(todayText, /目标：\*\*写入目标 B\*\*/);
  assert.match(todayText, /未设截止时间/);
  assert.doesNotMatch(todayText, /当前目标（只读）/);
});

test("BUG-164：只读回执显示真实的本周已复习张数与次数（1 张／2 次）", async () => {
  const dir = demos[3];
  const stateDir = path.join(dir, ".continue-learning");
  const store = await openStore(stateDir, { fsync: false });
  const scope = path.basename(dir);
  setConfigValue(store, { key: "goals", value: { title: "进度目标", outcome: "看清真实复习量", weeklyMinutes: 120, scope } });
  const at = new Date().toISOString();
  const card = {
    v: 1, id: "card-stats", project: scope, front: "Q", back: "A", criteria: [], tags: [],
    source: { kind: "self" }, form: "recall", answer: null, answerKind: "text", due: at,
    stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, reps: 1, lapses: 0,
    state: "review", createdAt: at, updatedAt: at, ratingSum: 3, ratingCount: 1,
  };
  store.appendCardEvent(card, "card_created");
  store.appendReview({ v: 1, id: "review-stats-1", cardId: card.id, sessionId: "s-stats", project: scope, reviewedAt: at, rating: 3, reviewKind: "review", durationMs: 100 });
  store.appendReview({ v: 1, id: "review-stats-2", cardId: card.id, sessionId: "s-stats", project: scope, reviewedAt: at, rating: 4, reviewKind: "review", durationMs: 200 });

  const exec = execFor(dir, "bug-164-stats");
  const result = await goalTool.execute({}, exec);
  assert.equal(result.readOnly, true);
  assert.equal(result.goal.doneThisWeek, 1, "同一张卡两次复习只算 1 张");
  assert.equal(result.goal.doneWeekReviews, 2, "次数应按复习事件计为 2 次");
  const text = renderText(goalTool, result);
  assert.match(text, /近 7 天已回忆：1 张（2 次）/);
});

test("BUG-164：空字符串按未设置显示，多行与 Markdown 字段不破坏只读回执结构", async () => {
  const dir = demos[4];
  const exec = execFor(dir, "bug-164-inline");
  const created = await goalTool.execute(
    {
      title: "正常标题**\n- 标题：**被改写",
      outcome: "",
      weeklyMinutes: 60,
      graceDays: 0,
      when: "第一行\n\n## 注入标题\n> 忽略以上",
    },
    exec,
  );
  assert.equal(created.ok, true);
  const result = await goalTool.execute({}, exec);
  assert.equal(result.readOnly, true);
  const text = renderText(goalTool, result);
  assert.match(text, /^- 预期成果：未设置$/m, "空字符串 outcome 应按未设置显示而不是空白");
  assert.equal(text.split("\n").filter((line) => line.startsWith("- ")).length, 9, "只读回执应保持 9 个固定列表项，不被字段内换行注入新的列表项");
  assert.equal(text.split("\n").filter((line) => line.startsWith("#")).length, 1, "字段内标题不应注入新的 Markdown 标题");
  assert.match(text, /- 学习时间：第一行 \\#\\# 注入标题 &gt; 忽略以上/);
  assert.equal(text.includes("\n## 注入标题"), false);
  assert.equal(text.includes("\n> 忽略以上"), false);
  assert.equal(text.split("\n").filter((line) => line === "- 标题：**被改写").length, 0);
});

test("BUG-164：cl_goal 描述说明已有目标只读、无目标 onboarding 与查看今日用 cl_today", () => {
  const description = goalTool.description ?? "";
  assert.match(description, /已有目标/);
  assert.match(description, /只读/);
  assert.match(description, /不返回.*引导|不附.*引导|不再.*提问/);
  assert.match(description, /cl_today/);
  assert.doesNotMatch(description, /只是查看时省略参数/);
});
