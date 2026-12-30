import test from "node:test";
import assert from "node:assert/strict";
import { Sessions } from "../src/core/sessions.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

async function setup() {
  const { dir, store } = await tempStore();
  store.appendCardEvent(
    cardFixture({ id: "c1", due: new Date(NOW.getTime() - 1000).toISOString(), front: "Q1" }),
    "card_created",
  );
  store.appendCardEvent(
    cardFixture({ id: "c2", due: new Date(NOW.getTime() - 2000).toISOString(), front: "Q2" }),
    "card_created",
  );
  const sessions = new Sessions({ store, now: () => NOW });
  return { dir, store, sessions };
}

test("完整会话：出题 → 评分 → 下一张 → 收尾", async () => {
  const { store, sessions } = await setup();
  const s = sessions.create({ mode: "standard", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  assert.equal(first.done, false);
  const rated = sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 3, durationMs: 6000 });
  assert.equal(rated.reps, 2);

  const second = sessions.next({ sessionId: s.sessionId });
  assert.equal(second.done, false);
  assert.notEqual(second.card.cardId, first.card.cardId);
  sessions.review({ sessionId: s.sessionId, cardId: second.card.cardId, rating: 1 });

  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.reviewed, 2);
  assert.equal(done.passed, 1);
  assert.equal(done.metStandard, 1);
  assert.equal(done.pendingShortReview, 1);
  assert.equal(done.scheduledNextReview, 1);
  assert.equal(done.pendingShortReview + done.scheduledNextReview, done.reviewed);
  assert.equal(done.weakPoints.length, 1);
  assert.ok(done.seed.length > 0);
  assert.equal(store.reviews.length, 2);
});


test("D02 收尾区分回忆达标与真实排期：旧卡评 4 分达到标准且进入后续复习", async () => {
  const { sessions } = await setup();
  const s = sessions.create({ mode: "deep", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 4 });
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.reviewed, 1);
  assert.equal(done.passed, 1);
  assert.equal(done.metStandard, 1);
  assert.equal(done.pendingShortReview, 0);
  assert.equal(done.scheduledNextReview, 1);
  assert.equal(done.pendingShortReview + done.scheduledNextReview, done.reviewed);
});

test("判分审计：criteriaHit 落库并校验越界", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(
    cardFixture({ id: "k1", due: new Date(NOW.getTime() - 1000).toISOString(), front: "Q", criteria: ["甲", "乙", "丙"] }),
    "card_created",
  );
  const sessions = new Sessions({ store, now: () => NOW });
  const s = sessions.create({ mode: "deep", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 3, criteriaHit: [2, 0, 2] });
  const log = store.reviews[0];
  assert.deepEqual(log.criteriaHit, [0, 2], "criteriaHit 应去重升序落库");
  assert.equal(log.criteriaTotal, 3, "应记下当时的判据条数");

  store.appendCardEvent(
    cardFixture({ id: "k2", due: new Date(NOW.getTime() - 3000).toISOString(), front: "Q2", criteria: ["甲", "乙"] }),
    "card_created",
  );
  const s2 = sessions.create({ mode: "deep", project: "p1" });
  sessions.next({ sessionId: s2.sessionId });
  assert.throws(
    () => sessions.review({ sessionId: s2.sessionId, rating: 3, criteriaHit: [5] }),
    /超出这张卡的判据数/,
  );
});

test("上一张未记录回忆感受时再取卡报错", async () => {
  const { sessions } = await setup();
  const s = sessions.create({ mode: "standard", project: "p1" });
  sessions.next({ sessionId: s.sessionId });
  assert.throws(() => sessions.next({ sessionId: s.sessionId }), /回忆感受还没记录/);
});

test("skip 跳过后继续，不计数", async () => {
  const { sessions } = await setup();
  const s = sessions.create({ mode: "standard", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  const skipped = sessions.next({ sessionId: s.sessionId, skip: true });
  assert.equal(skipped.done, false);
  assert.notEqual(skipped.card.cardId, first.card.cardId);
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.reviewed, 0);
});

test("评分后重复评分报错，会话结束后不能再出题", async () => {
  const { sessions } = await setup();
  const s = sessions.create({ mode: "deep", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 3 });
  assert.throws(
    () => sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 3 }),
    /不是当前出题卡/,
  );
  sessions.finish({ sessionId: s.sessionId });
  assert.throws(() => sessions.next({ sessionId: s.sessionId }), /已结束/);
});

test("30 分钟内再次出现的卡标记为短复习", async () => {
  const { store } = await tempStore();
  let now = new Date(NOW.getTime());
  store.appendCardEvent(
    cardFixture({ id: "c1", due: now.toISOString(), front: "Q1", state: "new", reps: 0 }),
    "card_created",
  );
  const sessions = new Sessions({ store, now: () => now });

  const a = sessions.create({ mode: "standard", project: "p1" });
  const first = sessions.next({ sessionId: a.sessionId });
  assert.equal(first.card.shortReview, undefined);
  sessions.review({ sessionId: a.sessionId, cardId: first.card.cardId, rating: 4 });

  now = new Date(now.getTime() + 11 * 60 * 1000);
  const b = sessions.create({ mode: "standard", project: "p1" });
  const again = sessions.next({ sessionId: b.sessionId });
  assert.equal(again.done, false);
  assert.equal(again.card.cardId, "c1");
  assert.equal(again.card.shortReview, true);
});

test("BUG-67 评分可省略 cardId：默认当前出题卡", async () => {
  const { store, sessions } = await setup();
  const s = sessions.create({ mode: "standard", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  const rated = sessions.review({ sessionId: s.sessionId, rating: 3, answerSummary: "省略 cardId" });
  assert.equal(rated.reps, 2);
  assert.equal(store.reviews.length, 1);
  assert.equal(store.reviews[0].cardId, first.card.cardId);

  // 没出题就评分 → 仍然报 cardId 必填（守卫不能退化成「随便评」）
  const s2 = sessions.create({ mode: "standard", project: "p1" });
  assert.throws(() => sessions.review({ sessionId: s2.sessionId, rating: 3 }), (error) => error.code === "E_VALIDATE");
});

test("BUG-69 渲染层按 card.shortReview 取短复习标记", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.match(source, /value\.card\?\.shortReview/, "渲染层必须从 card 上取 shortReview（挂在 card 里，不在顶层）");
});

test("BUG-71 出题时把四键用法说出来（可感知）", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.match(source, /想自己记下感受，回一句「没想起来 \/ 想起了一部分 \/ 想起来了 \/ 很顺畅」/, "出题文案要提示四键可覆盖 agent 判断");
});

test("BUG-95 连续重出达上限按跳过处理，本轮继续（不误报本轮结束）", async () => {
  const { sessions } = await setup();
  const s = sessions.create({ mode: "standard", project: "p1" });
  const first = sessions.next({ sessionId: s.sessionId });
  const r1 = sessions.next({ sessionId: s.sessionId, retry: true });
  assert.equal(r1.done, false);
  assert.equal(r1.card.cardId, first.card.cardId);
  const r2 = sessions.next({ sessionId: s.sessionId, retry: true });
  assert.equal(r2.done, false);
  assert.equal(r2.card.cardId, first.card.cardId);
  const r3 = sessions.next({ sessionId: s.sessionId, retry: true });
  assert.equal(r3.done, false, "第三次重出应按跳过继续本轮，不能返回 done:true");
  assert.notEqual(r3.card.cardId, first.card.cardId);
  const rated = sessions.review({ sessionId: s.sessionId, cardId: r3.card.cardId, rating: 3 });
  assert.equal(rated.reps, 2);
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.reviewed, 1);
});

test("会话断点恢复：落盘后重启可续轮（served 卡引用重建）", async () => {
  const { dir, store } = await tempStore();
  store.appendCardEvent(
    cardFixture({ id: "c1", due: new Date(NOW.getTime() - 1000).toISOString(), front: "Q1" }),
    "card_created",
  );
  store.appendCardEvent(
    cardFixture({ id: "c2", due: new Date(NOW.getTime() - 2000).toISOString(), front: "Q2" }),
    "card_created",
  );
  const firstSessions = new Sessions({ store, now: () => NOW });
  const created = firstSessions.create({ mode: "standard", project: "p1" });
  const first = firstSessions.next({ sessionId: created.sessionId });
  assert.equal(first.done, false);

  const { openStore } = await import("../src/core/store.mjs");
  const store2 = await openStore(dir, { fsync: false });
  const restored = new Sessions({ store: store2, now: () => NOW });
  const restoredSession = restored.get(created.sessionId);
  assert.equal(restoredSession.state, "active");
  assert.equal(restoredSession.served.id, first.card.cardId, "重启后当前出题卡应重建");
  assert.equal(restored.unfinished("p1").length, 1);
  assert.equal(restored.unfinished("p1")[0].currentCardId, first.card.cardId);
  assert.equal(restored.unfinished("other").length, 1);
  assert.equal(restored.unfinished("other")[0].currentCardId, first.card.cardId, "旧标签也恢复同一工作区未完成轮次");

  // 续轮：不传 cardId 记录评分仍认当前题；再取下一张、收尾都照常。
  const rated = restored.review({ sessionId: created.sessionId, rating: 3, answerSummary: "重启后续轮" });
  assert.equal(rated.reps, 2);
  assert.equal(store2.reviews.length, 1);
  const second = restored.next({ sessionId: created.sessionId });
  assert.equal(second.done, false);
  const finished = restored.finish({ sessionId: created.sessionId });
  assert.equal(finished.reviewed, 1);
  const { readFileSync } = await import("node:fs");
  const lines = readFileSync(`${dir}/sessions.jsonl`, "utf8").trim().split("\n");
  assert.ok(lines.length >= 4, "创建/出题/评分/收尾都应追加快照");
  assert.ok(lines.every((line) => JSON.parse(line).type === "session_state"));
});

test("只读模式不写 sessions.jsonl", async () => {
  const { dir, store, sessions } = await setup();
  store.config.readOnly = true;
  const s = sessions.create({ mode: "standard", project: "p1" });
  sessions.next({ sessionId: s.sessionId });
  const { existsSync } = await import("node:fs");
  assert.equal(existsSync(`${dir}/sessions.jsonl`), false);
});

test("BUG-117 新卡模式：有到期旧卡时也只出新卡；空新卡/额度用完说明原因", async () => {
  const { store, sessions } = await setup(); // c1/c2 都是到期旧卡
  const empty = sessions.create({ mode: "new", project: "p1" });
  assert.equal(empty.limit, 1, "新卡模式默认 1 张");
  const none = sessions.next({ sessionId: empty.sessionId });
  assert.equal(none.done, true);
  assert.match(none.reason, /当前没有可学的新卡/);

  store.appendCardEvent(
    cardFixture({ id: "n1", project: "p1", state: "new", reps: 0, front: "新题", due: NOW.toISOString() }),
    "card_created",
  );
  const s = sessions.create({ mode: "new", project: "p1", limit: 1 });
  const first = sessions.next({ sessionId: s.sessionId });
  assert.equal(first.done, false);
  assert.equal(first.card.cardId, "n1", "新卡模式不能被到期旧卡挤掉");

  store.config.newPerDay = 0;
  const blocked = sessions.create({ mode: "new", project: "p1" });
  const reason = sessions.next({ sessionId: blocked.sessionId });
  assert.equal(reason.done, true);
  assert.match(reason.reason, /每天的新卡额度设为 0，暂未开放新卡/);
  assert.doesNotMatch(reason.reason, /今天的新卡额度已用完/, "设置成 0 是未开放，不是今天已用完");
});
