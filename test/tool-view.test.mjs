import { test } from "node:test";
import assert from "node:assert/strict";
import { queueSummary } from "../src/core/tool-view.mjs";

test("cl_today：空库按可学数显示 0（不显示额度 5）", () => {
  const s = queueSummary({ due: { total: 0, overdue: 0 }, newQuota: 5, newAvailable: 0, newLearnable: 0, reviewedToday: 0, streak: { days: 0 } });
  assert.equal(s.freshQuota, 0);
  assert.equal(s.reviewedToday, 0);
  assert.equal(s.progress, null);
});

test("cl_today / cl_review_queue：优先可学新卡数", () => {
  assert.equal(queueSummary({ newQuota: 5, newAvailable: 2, newLearnable: 2 }).freshQuota, 2);
  assert.equal(queueSummary({ new: { quotaLeft: 5, available: 3, learnable: 3 } }).freshQuota, 3);
  assert.equal(queueSummary({ newQuota: 5 }).freshQuota, 5);
});

test("cl_goal：读取 today 嵌套的 due / reviewedToday / 进展 / 目标 / 连续天数", () => {
  const s = queueSummary({
    ok: true,
    goal: { title: "学习闭环最小验证", daysLeft: 7 },
    today: {
      due: { total: 4, overdue: 1 },
      newQuota: 5,
      newAvailable: 5,
      newLearnable: 5,
      reviewedToday: 1,
      createdToday: 12,
      notesToday: 10,
      streak: { days: 2 },
    },
  });
  assert.equal(s.due.total, 4);
  assert.equal(s.freshQuota, 5);
  assert.equal(s.reviewedToday, 1);
  assert.equal(s.streakDays, 2);
  assert.deepEqual(s.progress, { createdToday: 12, notesToday: 10 });
  assert.equal(s.goal.title, "学习闭环最小验证");
});
