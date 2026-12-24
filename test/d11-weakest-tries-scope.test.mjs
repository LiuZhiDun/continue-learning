// D11：阶段薄弱点只看同一工作区的近 14 个逻辑日（旧 project 标签不隐藏）；tries/passes 分清总回忆与达标次数；收尾只报本轮，下次到期看整个工作区。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d11-global-"));
const demo = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d11-demo-project-"));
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

const { buildStageReview } = await import("../src/core/stage.mjs");
const { buildContextBrief } = await import("../src/core/context-brief.mjs");
const { Sessions } = await import("../src/core/sessions.mjs");
const { apply } = await import("../src/hosts/dsh/index.mjs");
const { cardFixture, tempStore } = await import("./helpers.mjs");
const { localIso } = await import("../src/core/time.mjs");

const tools = new Map();
apply({
  effect(fn) { fn(); return () => {}; },
  inject(_deps, fn) {
    fn({ tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});
const renderText = (tool, value) => tools.get(tool).output.render({}, value).map((block) => block.text ?? "").join("\n");

function addCard(store, { id, project = "demo-project", front = id, state = "review", due, tags = [] }) {
  store.appendCardEvent(cardFixture({
    id,
    project,
    front,
    state,
    tags,
    due: due ?? "2027-01-20T04:00:00.000Z",
  }), "card_created");
}

let seq = 0;
function logReview(store, { cardId, at, rating, project = "demo-project" }) {
  store.appendReview({
    id: `d11-${++seq}-${cardId}`,
    cardId,
    project,
    reviewedAt: new Date(at).toISOString(),
    rating,
    reviewKind: "review",
  });
}

async function weakestFixture() {
  const { store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 8 };
  const now = new Date("2026-12-23T06:00:00+08:00");
  // 逻辑今天=12-22，窗口=[12-09 08:00, now]（含端点，排除未来）。
  for (const [id, front] of [
    ["old", "旧卡：只在窗口前卡过"],
    ["future", "未来记录卡"],
    ["early", "只有一条入窗"],
    ["single", "单次回忆卡"],
    ["boundary", "恰好入窗卡"],
    ["big", "大样本卡"],
  ]) addCard(store, { id, front });

  // 全历史很弱（4 次中仅 1 次通过），但窗口内一条都没有 → 不能再当近 14 天薄弱点。
  for (const [at, rating] of [
    ["2026-11-01T10:00:00+08:00", 1],
    ["2026-11-02T10:00:00+08:00", 4],
    ["2026-11-03T10:00:00+08:00", 1],
    ["2026-11-04T10:00:00+08:00", 1],
  ]) logReview(store, { cardId: "old", at, rating });
  // 未来记录（now 之后 1ms / 下一个逻辑日）→ 必须排除。
  for (const [at, rating] of [
    [new Date(now.getTime() + 1), 1],
    ["2026-12-24T10:00:00+08:00", 1],
  ]) logReview(store, { cardId: "future", at, rating });
  // 窗口前 1ms 一条 + 窗口内 1 条：窗口内 tries=1，不到「反复」门槛。
  for (const [at, rating] of [
    ["2026-12-09T07:59:59.999+08:00", 1],
    ["2026-12-09T08:00:00.001+08:00", 1],
  ]) logReview(store, { cardId: "early", at, rating });
  logReview(store, { cardId: "single", at: new Date(now.getTime() - 60000), rating: 1 });
  // 起点与 now 均含；窗口内 2 次、其中 1 次通过（评分≥3）。第一条带旧 project 标签，
  // 仍须计入工作区薄弱点，不能被当成别的项目筛掉。
  logReview(store, { cardId: "boundary", project: "other-project", at: "2026-12-09T08:00:00.000+08:00", rating: 4 });
  logReview(store, { cardId: "boundary", at: now, rating: 1 });
  // 200 次里仅 3 次通过：passRate 四舍五入为 2%，旧回执按百分比反推会错报 4 次。
  for (let i = 0; i < 200; i += 1) {
    logReview(store, { cardId: "big", at: new Date(now.getTime() - 200000 + i * 1000), rating: i < 3 ? 4 : 1 });
  }
  return { store, now };
}

test("D11：weakest 统计整个工作区、同一14逻辑日窗口内评分且 tries>=2，旧标签不隐藏并给精确 tries/passes", async () => {
  const { store, now } = await weakestFixture();
  const review = buildStageReview(store, { project: "demo-project", now });
  assert.equal(review.windowDays, 14);
  assert.deepEqual(review.weakest.map((item) => item.id), ["big", "boundary"]);
  const big = review.weakest[0];
  assert.equal(big.front, "大样本卡");
  assert.equal(big.tries, 200, "tries=窗口内总回忆次数");
  assert.equal(big.passes, 3, "passes=评分≥3 的精确次数");
  assert.equal(big.passRate, 2, "百分比保留供排序，但不再用于反推次数");
  const boundary = review.weakest[1];
  assert.equal(boundary.tries, 2);
  assert.equal(boundary.passes, 1);
  assert.equal(boundary.passRate, 50);
  for (const id of ["old", "future", "early", "single"]) {
    assert.ok(!review.weakest.some((item) => item.id === id), `${id} 不应成为当前14天薄弱点`);
  }
});

test("D11：host 用精确 passes 渲染并解释「回忆」与「通过」，不再从 passRate 反推", async () => {
  const { store, now } = await weakestFixture();
  const review = buildStageReview(store, { project: "demo-project", now });
  const text = renderText("cl_stage_review", review);
  assert.match(text, /这 14 天里，常让你想再听一遍的内容/);
  assert.match(text, /《大样本卡》——回看 200 次 · 其中「想起来了 \/ 很顺畅」3 次/);
  assert.match(text, /《恰好入窗卡》——回看 2 次 · 其中「想起来了 \/ 很顺畅」1 次/);
  assert.match(text, /次数按留下的回忆记录计；「想起来了 \/ 很顺畅」只是当时自己记下的感受，不是对你能力的评价。/);
  assert.doesNotMatch(text, /200 次里想起来了 4 次|过了 200 次/);
  for (const front of ["旧卡：只在窗口前卡过", "未来记录卡", "只有一条入窗", "单次回忆卡"]) {
    assert.ok(!text.includes(front), `host 阶段回顾不应显示 ${front}`);
  }
  const brief = buildContextBrief(store, { project: "demo-project", now });
  assert.match(brief.text, /近 14 天常卡：大样本卡 \/ 恰好入窗卡/);
  assert.ok(!brief.text.includes("旧卡：只在窗口前卡过"));
});

test("D11：面板阶段回顾展示回忆次数与通过次数（回忆程度≥3），并带口径解释", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(client, /回忆 \{0\} 次 · 其中 \{1\} 次想起来了/);
  assert.match(client, /仅记录当时的回忆感受，不是对你的能力判断/);
  assert.match(client, /item\.passes/);
  assert.doesNotMatch(client, /"过了 \{0\} 次"/, "旧的「过了 N 次」口径必须移除");
});

test("D11：收尾 nextDueAt 取工作区非 new 卡的最早有效 due，旧标签也计入，忽略新卡/无效 due", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-23T12:00:00+08:00");
  addCard(store, { id: "same-future", front: "同项目有效未来到期", due: new Date(now.getTime() + 2 * 3600000).toISOString() });
  addCard(store, { id: "same-new", front: "同项目新卡", state: "new", due: new Date(now.getTime() - 30 * 86400000).toISOString() });
  addCard(store, { id: "same-invalid", front: "同项目坏排期", due: "not-a-date" });
  addCard(store, { id: "other-past", project: "other-project", front: "他项目很早到期", due: new Date(now.getTime() - 20 * 86400000).toISOString() });
  const sessions = new Sessions({ store, now: () => now });
  const s = sessions.create({ mode: "deep", project: "demo-project" });
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.nextDueAt, localIso(new Date(store.getCard("other-past").due)), "旧标签 other-project 的较早有效 due 不能被隐藏");
  assert.notEqual(done.nextDueAt, localIso(new Date(store.getCard("same-future").due)));
});

test("D11：收尾有无效 due 时仍取旧标签卡的最早有效 due", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-23T12:00:00+08:00");
  addCard(store, { id: "same-invalid", due: "not-a-date" });
  addCard(store, { id: "other-valid", project: "other-project", due: new Date(now.getTime() - 86400000).toISOString() });
  const sessions = new Sessions({ store, now: () => now });
  const s = sessions.create({ mode: "deep", project: "demo-project" });
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.nextDueAt, localIso(new Date(store.getCard("other-valid").due)));
});

test("D11：收尾整个工作区只有无效 due 时 nextDueAt 为 null", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-23T12:00:00+08:00");
  addCard(store, { id: "same-invalid", due: "not-a-date" });
  const sessions = new Sessions({ store, now: () => now });
  const s = sessions.create({ mode: "deep", project: "demo-project" });
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.nextDueAt, null);
});

test("D11：weakPoints 仍只看本轮，文案改为「这轮想再听一遍的」，不把上一轮低分卡带入下一轮", async () => {
  const { store } = await tempStore();
  const now = new Date("2026-12-23T12:00:00+08:00");
  addCard(store, { id: "p-old", front: "上一轮的低分卡", state: "review", tags: ["上轮标签"], due: new Date(now.getTime() - 3600000).toISOString() });
  addCard(store, { id: "p-new", front: "本轮新卡", state: "new", tags: ["本轮标签"], due: now.toISOString() });
  const sessions = new Sessions({ store, now: () => now });
  const first = sessions.create({ mode: "deep", project: "demo-project" });
  const firstCard = sessions.next({ sessionId: first.sessionId });
  assert.equal(firstCard.done, false);
  sessions.review({ sessionId: first.sessionId, cardId: firstCard.card.cardId, rating: 1 });
  const done1 = sessions.finish({ sessionId: first.sessionId });
  assert.deepEqual(done1.weakPoints, ["上轮标签"]);

  const second = sessions.create({ mode: "new", project: "demo-project" });
  const secondCard = sessions.next({ sessionId: second.sessionId });
  assert.equal(secondCard.done, false);
  sessions.review({ sessionId: second.sessionId, cardId: secondCard.card.cardId, rating: 2 });
  const done2 = sessions.finish({ sessionId: second.sessionId });
  assert.deepEqual(done2.weakPoints, ["本轮标签"], "上一轮低分标签不能跨会话泄漏");
  const receipt = renderText("cl_finish_session", done2);
  assert.match(receipt, /这轮想再听一遍的：本轮标签/);
  assert.doesNotMatch(receipt, /\n弱项：|上轮标签/);
  assert.match(receipt, /\n下次：/);
});
