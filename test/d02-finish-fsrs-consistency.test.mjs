// D02：收尾报告的标准与后续排期必须来自不同事实，不能用评分阈值代猜 FSRS。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d02-global-"));
const demo = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d02-demo-project-"));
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

const { Sessions } = await import("../src/core/sessions.mjs");
const { emptyCardFields } = await import("../src/core/fsrs.mjs");
const { apply } = await import("../src/hosts/dsh/index.mjs");
const { cardFixture, tempStore, NOW } = await import("./helpers.mjs");

const tools = new Map();
apply({
  effect(fn) { fn(); return () => {}; },
  inject(_deps, fn) {
    fn({ tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});
const renderer = tools.get("cl_finish_session").output.render;
const renderText = (value) => renderer({}, value).map((block) => block.text ?? "").join("\n");
const SHORT_MS = 30 * 60 * 1000;

function appendNewCard(store, now, id) {
  store.appendCardEvent(cardFixture({
    id,
    project: "demo-project",
    front: `新卡 ${id}？`,
    ...emptyCardFields(now),
    reps: 0,
    lapses: 0,
    lastReview: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ratingSum: 0,
    ratingCount: 0,
  }), "card_created");
}

async function reviewOne({ rating, newCard = true }) {
  const { store } = await tempStore();
  const now = new Date(NOW);
  if (newCard) {
    appendNewCard(store, now, `new-${rating}`);
  } else {
    store.appendCardEvent(cardFixture({
      id: `review-${rating}`,
      project: "demo-project",
      front: "已在复习周期的旧卡？",
      due: new Date(now.getTime() - 86400000).toISOString(),
      lastReview: new Date(now.getTime() - 86400000).toISOString(),
      stability: 5,
      difficulty: 5,
      elapsedDays: 1,
      scheduledDays: 1,
      reps: 3,
      lapses: 0,
      state: "review",
      createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 86400000).toISOString(),
      ratingSum: 9,
      ratingCount: 3,
    }), "card_created");
  }
  const sessions = new Sessions({ store, now: () => now });
  const session = sessions.create({ mode: "deep", project: "demo-project" });
  const next = sessions.next({ sessionId: session.sessionId });
  const rated = sessions.review({ sessionId: session.sessionId, cardId: next.card.cardId, rating });
  const card = store.getCard(next.card.cardId);
  const done = sessions.finish({ sessionId: session.sessionId });
  return { done, card, rated, now };
}

test("D02：新卡六个评分档按实际 due 分类，评 3/4 分并不等于已排长间隔", async () => {
  // 与仓库锁定的 ts-fsrs 4.7.1 / contracts.ratingToFsrs 对应；若排期档位有意改变，应同步复核本契约。
  const shortByRating = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: false };
  for (const rating of [0, 1, 2, 3, 4, 5]) {
    const { done, card, now } = await reviewOne({ rating });
    const delay = new Date(card.due).getTime() - now.getTime();
    assert.equal(delay <= SHORT_MS, shortByRating[rating], `评分 ${rating} 的演示夹具应验证到真实排期边界`);
    assert.equal(done.reviewed, 1);
    assert.equal(done.metStandard, rating >= 3 ? 1 : 0, `metStandard 只由评分决定（rating=${rating}）`);
    assert.equal(done.passed, done.metStandard, "passed 是 metStandard 的兼容别名，数值不变");
    assert.equal(done.pendingShortReview, shortByRating[rating] ? 1 : 0, `待短间隔必须看真实 due（rating=${rating}）`);
    assert.equal(done.scheduledNextReview, shortByRating[rating] ? 0 : 1, `其余应由后续复习计数（rating=${rating}）`);
    assert.equal(done.unknownNextReview, 0);
    assert.equal(done.pendingShortReview + done.scheduledNextReview + done.unknownNextReview, done.reviewed);
    assert.equal(card.state, rating === 5 ? "review" : "learning", "FSRS 原排期与状态映射保持不变");
    if (rating === 3 || rating === 4) {
      assert.equal(delay, 10 * 60 * 1000, "新卡评 3/4 分仍为 10 分钟学习步骤，不能报成已排长间隔");
    }
  }
});

test("D02：处于 review 的旧卡评 2 分实际排到数天后，不算待短间隔也不冒充达标", async () => {
  const { done, card, rated, now } = await reviewOne({ rating: 2, newCard: false });
  const delay = new Date(card.due).getTime() - now.getTime();
  assert.equal(rated.state, "review", "旧卡评分 2 的 FSRS 排期保持原行为");
  assert.equal(delay, 6 * 86400000, "锁定的 FSRS 将该旧卡排到 6 天后");
  assert.ok(delay > SHORT_MS);
  assert.equal(done.reviewed, 1);
  assert.equal(done.metStandard, 0);
  assert.equal(done.passed, 0);
  assert.equal(done.pendingShortReview, 0, "评分 ≤2 不再自动等于待短复习");
  assert.equal(done.scheduledNextReview, 1);
  assert.equal(done.unknownNextReview, 0);
  assert.equal(done.pendingShortReview + done.scheduledNextReview + done.unknownNextReview, done.reviewed);
});

test("D02：本轮进行中已到期的短间隔卡仍待再巩固，不误报已排后续复习", async () => {
  const { store } = await tempStore();
  let now = new Date(NOW);
  appendNewCard(store, now, "long-session");
  const sessions = new Sessions({ store, now: () => new Date(now) });
  const session = sessions.create({ mode: "deep", project: "demo-project" });
  const next = sessions.next({ sessionId: session.sessionId });
  sessions.review({ sessionId: session.sessionId, cardId: next.card.cardId, rating: 3 });
  const card = store.getCard(next.card.cardId);
  assert.equal(new Date(card.due).getTime() - now.getTime(), 10 * 60 * 1000);

  now = new Date(now.getTime() + 15 * 60 * 1000);
  assert.ok(new Date(card.due).getTime() - now.getTime() < 0, "收尾时这张新卡已经到期");
  const done = sessions.finish({ sessionId: session.sessionId });
  assert.equal(done.reviewed, 1);
  assert.equal(done.metStandard, 1);
  assert.equal(done.pendingShortReview, 1, "已到期的短步卡仍属于待再巩固");
  assert.equal(done.scheduledNextReview, 0, "已到期的短步卡不能冒充已排入后续复习");
  assert.equal(done.unknownNextReview, 0);
  assert.equal(done.nextDueAt, card.due);
  const receipt = renderText(done);
  assert.match(receipt, /这轮过了一遍 \*\*1\*\* 张：\*\*1\*\* 张已排短间隔，待再巩固。/);
  assert.match(receipt, /当时想起来了或觉得很顺畅：\*\*1\*\* 张；这只记录你那一刻的感受，不等于已经记牢，也不代表后续安排。/);
  assert.doesNotMatch(receipt, /已排入后续复习|均已排入后续复习|评分|得分/);
});

test("D02：缺少或无效 due 不抛错、不计入任一已排期档，回执说排期暂无法确认", async () => {
  for (const bad of [undefined, null, "", "not-a-date"]) {
    const { store } = await tempStore();
    const now = new Date(NOW);
    appendNewCard(store, now, "damaged-schedule");
    const sessions = new Sessions({ store, now: () => now });
    const session = sessions.create({ mode: "deep", project: "demo-project" });
    const next = sessions.next({ sessionId: session.sessionId });
    sessions.review({ sessionId: session.sessionId, cardId: next.card.cardId, rating: 4 });
    store.getCard(next.card.cardId).due = bad;
    const done = sessions.finish({ sessionId: session.sessionId });
    assert.equal(done.reviewed, 1);
    assert.equal(done.metStandard, 1);
    assert.equal(done.pendingShortReview, 0, "未知 due 不冒充已排短间隔");
    assert.equal(done.scheduledNextReview, 0, "未知 due 不冒充已排后续复习");
    assert.equal(done.unknownNextReview, 1);
    assert.equal(done.pendingShortReview + done.scheduledNextReview + done.unknownNextReview, done.reviewed);
    assert.equal(done.nextDueAt, null);
    const receipt = renderText(done);
    assert.match(receipt, /这轮过了一遍 \*\*1\*\* 张：\*\*1\*\* 张排期暂无法确认。/);
    assert.doesNotMatch(receipt, /已排短间隔|已排入后续复习|后续安排以|评分|得分/);
  }
});

test("D02：五张中四张短间隔、一张后续复习，回执和文本分别报告两套事实", async () => {
  const { store } = await tempStore();
  const now = new Date(NOW);
  for (const id of ["m1", "m2", "m3", "m4", "m5"]) appendNewCard(store, now, id);
  const sessions = new Sessions({ store, now: () => now });
  const session = sessions.create({ mode: "standard", project: "demo-project" });
  for (const rating of [3, 3, 3, 3, 5]) {
    const next = sessions.next({ sessionId: session.sessionId });
    assert.equal(next.done, false);
    sessions.review({ sessionId: session.sessionId, cardId: next.card.cardId, rating });
  }
  const done = sessions.finish({ sessionId: session.sessionId });
  assert.equal(done.reviewed, 5);
  assert.equal(done.metStandard, 5);
  assert.equal(done.passed, 5);
  assert.equal(done.pendingShortReview, 4);
  assert.equal(done.scheduledNextReview, 1);
  assert.equal(done.unknownNextReview, 0);
  assert.equal(done.pendingShortReview + done.scheduledNextReview + done.unknownNextReview, done.reviewed);

  const receipt = renderText(done);
  assert.match(receipt, /这轮过了一遍 \*\*5\*\* 张：\*\*4\*\* 张已排短间隔，待再巩固；\*\*1\*\* 张已排入后续复习。/);
  assert.match(receipt, /当时想起来了或觉得很顺畅：\*\*5\*\* 张；这只记录你那一刻的感受，不等于已经记牢，也不代表后续安排。/);
  assert.doesNotMatch(receipt, /过了 \*\*5\*\* 张|张已过|待短复习（补讲确认后|评分|得分/);
});

test("D02：收尾文本覆盖只有短间隔、全部后续与零判分，不把达标写成掌握或已过", () => {
  const base = { weakPoints: [], seed: "下次见", nextDueAt: null, cardsCovered: [] };
  const onlyShort = renderText({ ...base, reviewed: 1, passed: 1, metStandard: 1, pendingShortReview: 1, scheduledNextReview: 0, unknownNextReview: 0 });
  assert.match(onlyShort, /这轮过了一遍 \*\*1\*\* 张：\*\*1\*\* 张已排短间隔，待再巩固。\n当时想起来了或觉得很顺畅：\*\*1\*\* 张；这只记录你那一刻的感受，不等于已经记牢，也不代表后续安排。/);
  assert.doesNotMatch(onlyShort, /已排入后续复习|张已过|这轮过了 \*\*/);

  const onlyLater = renderText({ ...base, reviewed: 2, passed: 1, metStandard: 1, pendingShortReview: 0, scheduledNextReview: 2, unknownNextReview: 0 });
  assert.match(onlyLater, /这轮过了一遍 \*\*2\*\* 张：均已排入后续复习。\n当时想起来了或觉得很顺畅：\*\*1\*\* 张；这只记录你那一刻的感受，不等于已经记牢，也不代表后续安排。/);
  assert.doesNotMatch(onlyLater, /待短复习|张已过|这轮过了 \*\*/);
  assert.match(onlyLater, /下次见/);

  const none = renderText({ ...base, reviewed: 0, passed: 0, metStandard: 0, pendingShortReview: 0, scheduledNextReview: 0, unknownNextReview: 0 });
  assert.match(none, /这轮还没有一起回看的卡。/);
  assert.doesNotMatch(none, /张已过|这轮过了|待短复习|后续复习/);
  assert.match(none, /下次见/);
});

test("D02：旧持久化回执没有真实排期字段时如实说明，不按下标或评分阈值猜排期", () => {
  const base = { weakPoints: [], seed: "下次见", nextDueAt: null, cardsCovered: [] };
  // 旧版本真实会写入的两类负载：高分却仍是短间隔 / 低分却实际排到数天后。
  const legacyShort = renderText({ ...base, reviewed: 1, passed: 1, pendingShortReview: 0 });
  const legacyLater = renderText({ ...base, reviewed: 1, passed: 0, pendingShortReview: 1 });
  for (const receipt of [legacyShort, legacyLater]) {
    assert.match(receipt, /这轮过了一遍 \*\*1\*\* 张（旧回执未记录实际排期，无法确认后续安排）。/);
    assert.match(receipt, /当时想起来了或觉得很顺畅：\*\*(1|0)\*\* 张；这只记录你那一刻的感受，不等于已经记牢，也不代表后续安排。/);
    assert.doesNotMatch(receipt, /已排短间隔|已排入后续复习|均已排入后续复习|评分|得分/);
  }
  assert.match(legacyShort, /当时想起来了或觉得很顺畅：\*\*1\*\* 张；/);
  assert.match(legacyLater, /当时想起来了或觉得很顺畅：\*\*0\*\* 张；/);

  // 只有部分新字段同样不完整：不把缺失档位视为 0，也不把总数塞进另一档。
  const partial = renderText({ ...base, reviewed: 2, metStandard: 1, pendingShortReview: 1 });
  assert.match(partial, /旧回执未记录实际排期，无法确认后续安排/);
  assert.doesNotMatch(partial, /已排短间隔|已排入后续复习|均已排入后续复习/);

  const missingUnknown = renderText({ ...base, reviewed: 2, metStandard: 1, pendingShortReview: 1, scheduledNextReview: 1 });
  assert.match(missingUnknown, /旧回执未记录实际排期，无法确认后续安排/);
  assert.doesNotMatch(missingUnknown, /已排短间隔|已排入后续复习|均已排入后续复习/);

  const oldNoScore = renderText({ ...base, reviewed: 1 });
  assert.match(oldNoScore, /旧回执未记录实际排期/);
  assert.doesNotMatch(oldNoScore, /回忆达到标准|已排短间隔|已排入后续复习/);
});
