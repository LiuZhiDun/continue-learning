import test from "node:test";
import assert from "node:assert/strict";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { reminderCheck } from "../src/core/status.mjs";
import { proposeReschedule, rescheduleCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { cardFixture, tempStore, NOW, DAY } from "./helpers.mjs";
import { WORKSPACE_PROJECT_KEY } from "../src/contracts.mjs";

test("D15 上下文快照：近14天去重张数与次数分开说，不写成本周次数", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", state: "review", due: new Date(NOW.getTime() + DAY).toISOString() }), "card_created");
  for (let i = 0; i < 3; i += 1) store.appendReview({ v: 1, id: `r${i}`, cardId: "c1", sessionId: `s${i}`, project: "p1", reviewedAt: new Date(NOW.getTime() - i * 60000).toISOString(), rating: 3, reviewKind: "review" });
  const brief = buildContextBrief(store, { project: "p1", now: NOW });
  assert.match(brief.text, /近 14 天回忆过 1 张（3 次）/);
  assert.doesNotMatch(brief.text, /本周已过/);
});

test("D15 提醒每日门按整个工作区：旧标签不隔离额度，工作区每天一条；旧记录同样占今日门", async () => {
  const { store } = await tempStore();
  for (const project of ["p1", "p2"]) store.appendCardEvent(cardFixture({ id: project, project }), "card_created");
  const first = reminderCheck(store, { now: NOW, project: "p1" });
  assert.equal(first.ok, true);
  assert.equal(first.project, WORKSPACE_PROJECT_KEY);
  assert.equal(first.due, 2, "旧来源卡均计入工作区提醒");
  assert.equal(reminderCheck(store, { now: NOW, project: "p2" }).reason, "already");
  assert.equal(reminderCheck(store, { now: NOW }).reason, "already");

  const { store: old } = await tempStore();
  for (const project of ["p1", "p2"]) old.appendCardEvent(cardFixture({ id: project, project }), "card_created");
  const day = "2026-12-09";
  old.appendReminder({ day, at: NOW.toISOString(), project: "p1", due: 1 });
  assert.equal(reminderCheck(old, { now: NOW, project: "p1" }).reason, "already");
  assert.equal(reminderCheck(old, { now: NOW, project: "p2" }).reason, "already");
  assert.equal(reminderCheck(old, { now: NOW }).reason, "already");
});

test("D15 改期提案只报可写数：缺失卡不计 changes，只读模式写数为0；实际改期遇缺失不部分写入", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", due: new Date(NOW.getTime() + DAY).toISOString() }), "card_created");
  const p = proposeReschedule(store, { cardIds: ["c1", "c1", "missing"], due: "2026-12-20T08:00:00+08:00", skipLearning: false });
  assert.equal(p.count, 2);
  assert.equal(p.writable, 1);
  assert.deepEqual(p.summary, { requested: 2, changes: 1, missing: 1, blockedReadOnly: 0, due: p.due });
  assert.match(p.message, /1 张卡改期.*1 张不存在/);
  const { store: ro } = await tempStore();
  ro.appendCardEvent(cardFixture({ id: "c1", project: "p1" }), "card_created");
  ro.config.readOnly = true;
  const pr = proposeReschedule(ro, { cardIds: ["c1", "missing"], due: "2026-12-20T08:00:00+08:00", skipLearning: false });
  assert.equal(pr.writable, 0);
  assert.equal(pr.summary.changes, 0);
  assert.equal(pr.summary.blockedReadOnly, 1);
  assert.match(pr.message, /只读模式.*可写 0 张/);
  assert.throws(() => rescheduleCards(ro, { cardIds: ["c1"], due: "2026-12-20T08:00:00+08:00" }), /只读/);
  ro.config.readOnly = false;
  const before = ro.getCard("c1").due;
  assert.throws(() => rescheduleCards(ro, { cardIds: ["c1", "missing"], due: "2026-12-20T08:00:00+08:00" }), /卡片不存在/);
  assert.equal(ro.getCard("c1").due, before, "缺失卡校验在写盘前，不应先改第一张");
});

test("D15 收尾达标/弱项只按本轮评分：同卡之后别的轮次评分不能冒充本轮", async () => {
  const { store } = await tempStore();
  let now = new Date(NOW);
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1", tags: ["概念"], due: new Date(now.getTime() - DAY).toISOString() }), "card_created");
  const sessions = new Sessions({ store, now: () => now });
  const made = sessions.create({ mode: "deep", project: "p1" });
  const next = sessions.next({ sessionId: made.sessionId });
  assert.equal(next.card.cardId, "c1");
  sessions.review({ sessionId: made.sessionId, cardId: "c1", rating: 1 });
  // 模拟同一张卡在本轮收尾前被另一轮再次评分：卡的最后日志为5分，但本轮真实评分仍为1。
  store.appendReview({ v: 1, id: "other-review", cardId: "c1", sessionId: "other-session", project: "p1", reviewedAt: new Date(now.getTime() + 1000).toISOString(), rating: 5, reviewKind: "review" });
  const done = sessions.finish({ sessionId: made.sessionId });
  assert.equal(done.reviewed, 1);
  assert.equal(done.metStandard, 0, "本轮评1分，不能拿他轮5分算达标");
  assert.equal(done.passed, done.metStandard);
  assert.deepEqual(done.weakPoints, ["概念"]);
});
