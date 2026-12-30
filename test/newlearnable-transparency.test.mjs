// 回归：新卡「实际可学 0」必须说清是额度、库存还是每日总上限，不能笼统说成“新卡已学完”。
// 纯函数 + 真实宿主工具 + 面板渲染三层覆盖；全部使用临时目录，不读真实学习数据。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { describeTodayReason } from "../src/core/plan-reason.mjs";
import { buildToday } from "../src/core/today.mjs";
import { buildQueue, reviewStatus } from "../src/core/queue.mjs";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { tempStore, NOW } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-newlearnable-"));
const globalDir = path.join(root, "global");
const dir = path.join(root, "demo-project");
fs.mkdirSync(globalDir);
fs.mkdirSync(dir);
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
const exec = { agent: { session: { id: "newlearnable-transparency", header: { cwd: dir } } } };
const renderText = (tool, result) => tool.output.render({}, result).map((block) => block.text ?? "").join("\n");

test("新可学口径：原因由三项事实决定，不再笼统说新卡已学完", () => {
  const stockEmpty = describeTodayReason({ dueTotal: 2, newQuota: 5, newAvailable: 0, newLearnable: 0, remainingCap: 18, newPerDay: 5 });
  assert.match(stockEmpty, /该复习 2 张/);
  assert.match(stockEmpty, /库里没有待学的新卡（新卡额度还剩 5 张）/);
  assert.match(stockEmpty, /先学一个新主题/);
  assert.doesNotMatch(stockEmpty, /新卡已学完|今天的新卡额度已用完|今日已到上限/);

  const quotaEmpty = describeTodayReason({ dueTotal: 0, newQuota: 0, newAvailable: 9, newLearnable: 0, remainingCap: 18, newPerDay: 5 });
  assert.match(quotaEmpty, /今天的新卡额度已用完/);
  assert.match(quotaEmpty, /明天的新卡额度会重新计算/);
  assert.doesNotMatch(quotaEmpty, /库里没有待学|新卡已学完|今日已到上限/);

  const capEmpty = describeTodayReason({ dueTotal: 3, newQuota: 5, newAvailable: 9, newLearnable: 0, remainingCap: 0, newPerDay: 5 });
  assert.match(capEmpty, /该复习 3 张/);
  assert.match(capEmpty, /今日已到上限/);
  assert.match(capEmpty, /今天先到这里，明天再来就好/);
  assert.doesNotMatch(capEmpty, /新卡已学完|新卡还能学|今天的新卡额度已用完|库里没有待学/);

  const disabled = describeTodayReason({ dueTotal: 0, newQuota: 0, newAvailable: 0, newLearnable: 0, remainingCap: 18, newPerDay: 0 });
  assert.match(disabled, /每天的新卡额度设为 0，暂未开放新卡，库里也没有待学的新卡/);
  assert.doesNotMatch(disabled, /今天的新卡额度已用完|明天的新卡额度会重新计算/);

  const canLearn = describeTodayReason({ dueTotal: 1, newQuota: 5, newAvailable: 9, newLearnable: 2, remainingCap: 2, newPerDay: 5 });
  assert.match(canLearn, /该复习 1 张 · 新卡还能学 2 张/);
  assert.doesNotMatch(canLearn, /立即|已到上限|额度已用完|库里没有/);
});

test("新可学口径：today / queue / reviewStatus / context brief 同源带出三项并说明原因", async () => {
  const { store } = await tempStore();
  const today = buildToday(store, { now: NOW, project: "demo-project" });
  const queue = buildQueue(store, { now: NOW, project: "demo-project", mode: "standard" });
  const status = reviewStatus(store, { now: NOW, project: "demo-project" });
  for (const value of [today, queue.new, status.new]) {
    assert.equal(value.newQuota ?? value.quotaLeft, 5, "新卡额度剩余 5，不应误报额度耗尽");
    assert.equal(value.newAvailable ?? value.available, 0, "库存为 0");
    assert.equal(value.newLearnable ?? value.learnable, 0, "实际可学仍取三者最小");
  }
  for (const value of [today.newPerDay, queue.new.newPerDay, status.new.newPerDay]) assert.equal(value, 5);
  for (const value of [today.remainingCap, queue.new.remainingCap, status.new.remainingCap]) assert.ok(Number.isSafeInteger(value) && value > 0);
  assert.equal(queue.new.learnable, 0);
  assert.equal(queue.new.quotaLeft, today.newQuota);
  assert.equal(status.reason, today.reason);
  assert.match(today.reason, /库里没有待学的新卡（新卡额度还剩 5 张）/);
  assert.doesNotMatch(today.reason, /新卡已学完|今天的新卡额度已用完|今日已到上限/);
  const brief = buildContextBrief(store, { project: "demo-project", now: NOW });
  assert.match(brief.text, /新卡可学 0 张（新卡额度还剩 5 张、库内待学 0 张、每日总上限还剩 \d+ 次）/);
  assert.doesNotMatch(brief.text, /新卡可学 [1-9]/);
});

test("新可学口径：真实 cl_today 与 cl_review_queue 回执同时给出零可学原因和三项事实", async () => {
  await openStore(path.join(dir, ".continue-learning"), { fsync: false });
  const todayTool = tools.get("cl_today");
  const queueTool = tools.get("cl_review_queue");
  const result = await todayTool.execute({ project: "demo-project" }, exec);
  assert.equal(result.newLearnable, 0);
  assert.equal(result.newQuota, 5);
  assert.equal(result.newAvailable, 0);
  assert.equal(result.newPerDay, 5);
  assert.ok(result.remainingCap > 0);
  assert.match(result.reason, /库里没有待学的新卡（新卡额度还剩 5 张）/);
  const text = renderText(todayTool, result);
  assert.match(text, /还可学 \*\*0\*\* 张新卡（新卡额度还剩 5 张 · 库内待学 0 张 · 每日总上限还剩 \d+ 次）/);
  assert.match(text, /库里没有待学的新卡（新卡额度还剩 5 张）/);
  assert.doesNotMatch(text, /新卡已学完|今天的新卡额度已用完/);

  const queueResult = await queueTool.execute({ project: "demo-project" }, exec);
  assert.equal(queueResult.new.learnable, 0);
  assert.equal(queueResult.new.quotaLeft, 5);
  assert.equal(queueResult.new.available, 0);
  assert.equal(queueResult.new.remainingCap, result.remainingCap);
  assert.equal(queueResult.new.newPerDay, 5);
  assert.equal(queueResult.reason, result.reason);
  const queueText = renderText(queueTool, queueResult);
  assert.match(queueText, /还可学 \*\*0\*\* 张新卡（新卡额度还剩 5 张 · 库内待学 0 张 · 每日总上限还剩 \d+ 次）/);
  assert.match(queueText, /库里没有待学的新卡（新卡额度还剩 5 张）/);
});

test("新可学口径：面板在统计旁显示三项实际值，旧宿主载荷保持兼容，中英文同步", () => {
  const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const start = src.indexOf("    function newCardCounts(");
  const end = src.indexOf("\n    // 面板行只保留", start);
  assert.ok(start > 0 && end > start);
  const h = (type, props, ...children) => ({ type, props, children });
  const t = (key, vars) => String(key).replace(/\{(\d+)\}/g, (_, index) => String(vars?.[Number(index)]));
  const { newCardCounts, newCardLedger } = new Function("t", "h", `${src.slice(start, end)}\nreturn { newCardCounts, newCardLedger };`)(t, h);
  assert.equal(newCardLedger(newCardCounts({ newLearnable: 0, newAvailable: 0 })), null, "旧宿主不伪造三项字段");
  const legacy = newCardCounts({ newLearnable: 2, newAvailable: 9 });
  assert.deepEqual(legacy, { learnable: 2, available: 9, value: "2 / 9" });
  const counts = newCardCounts({ newLearnable: 0, newAvailable: 0, newQuotaLeft: 0, remainingCap: 18, newPerDay: 0 });
  assert.deepEqual(counts, { learnable: 0, available: 0, value: "0 / 0", quotaLeft: 0, remainingCap: 18, newPerDay: 0 });
  const node = newCardLedger(newCardCounts({ newQuotaLeft: 5, newAvailable: 0, newLearnable: 0, remainingCap: 18, newPerDay: 5 }));
  assert.equal(node.props.className, "cl-newcard-ledger");
  assert.equal(node.children[0], "新卡额度还剩 5 张 · 每日总上限还剩 18 次 · 库内待学 0 张 → 实际可学 0 张");
  assert.equal((src.match(/newCardLedger\(newCardDisplay\)/g) ?? []).length, 2, "启动屏与今天屏共用同一行，不能只改一处");
  assert.ok(src.includes('"新卡额度还剩 {0} 张 · 每日总上限还剩 {1} 次 · 库内待学 {2} 张 → 实际可学 {3} 张": "New-card quota left:'));
  assert.ok(src.includes('每天的新卡额度设为 0，暂未开放新卡；想先听讲解，可以直接说「先学一个新主题」，懂不懂都不急着收卡。'));
});
