import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { addCards } from "../src/core/cards.mjs";
import { buildQueue } from "../src/core/queue.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { coachStatus } from "../src/core/status.mjs";
import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const NOW = new Date("2026-12-09T20:00:00+08:00");

test("M0 端到端：建卡 → 会话 → 评分 → 统计", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-e2e-"));
  const store = await openStore(dir, { fsync: false });

  const batch = addCards(store, {
    project: "demo-project",
    cards: [
      {
        front: "React 的 useEffect 依赖数组为空时，回调执行几次？",
        back: "一次，仅在挂载后执行。",
        criteria: ["挂载后执行一次", "卸载时清理"],
        tags: ["React", "来源/面试题"],
        source: { kind: "note", ref: "AI编程面试题/React.md", title: "React 面试题" },
      },
      {
        front: "Agent 工具调用的容错通常包含哪几层？",
        back: "参数校验、失败重试、降级返回。",
        source: { kind: "note", ref: "Agent面试题/LLM工具调用.md", title: "LLM 工具调用面试题" },
      },
    ],
  });
  assert.equal(batch.created.length, 2);

  const sessions = new Sessions({ store, now: () => NOW });
  const s = sessions.create({ mode: "standard", project: "demo-project" });
  const queue = buildQueue(store, { now: NOW, project: "demo-project", mode: "standard" });
  assert.equal(queue.items.length, 2);

  const first = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: first.card.cardId, rating: 4, durationMs: 8000 });
  const second = sessions.next({ sessionId: s.sessionId });
  sessions.review({ sessionId: s.sessionId, cardId: second.card.cardId, rating: 2, errorType: "concept" });
  const done = sessions.finish({ sessionId: s.sessionId });
  assert.equal(done.reviewed, 2);

  const reloaded = await openStore(dir, { fsync: false });
  const status = coachStatus(reloaded, { now: NOW, project: "demo-project" });
  assert.equal(status.reviews, 2);
  assert.equal(status.firstReviewPassRate, 0.5);
  assert.equal(status.errorTypes.concept, 1);
});

test("建卡时缺 criteria 或 self 来源会返回 warnings", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-warn-"));
  const store = await openStore(dir, { fsync: false });
  const batch = addCards(store, {
    project: "p1",
    cards: [
      { front: "没有判据的卡", back: "x", source: { kind: "self" } },
      { front: "有判据的卡", back: "y", criteria: ["能说出核心差别"], source: { kind: "web", ref: "https://e.com/a", title: "A" } },
    ],
  });
  const warnings = batch.warnings ?? [];
  const issues = warnings.flatMap((w) => w.issues ?? []);
  assert.ok(issues.some((w) => w.includes("criteria")));
  assert.ok(issues.some((w) => w.includes("self")));
  // 第二张是 web 来源但没有 evidence —— 现在会多一条「外部来源缺证据」提醒。
  assert.ok(issues.some((w) => w.includes("缺证据")));
  assert.equal(warnings.length, 2);
});

test("工具说明引导：章/节内学习用 cl_start_session(nodeId)，cl_add_cards 不推进章节进度", () => {
  const host = readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes("直接 cl_add_cards 建的卡不绑定学习路径节点、不推进章节进度"), "cl_add_cards 说明需要写清不推进章节进度");
  assert.ok(host.includes("cl_start_session({nodeId})"), "需要指引用 cl_start_session({nodeId}) 限定章/节出卡");
  assert.ok(host.includes("已有学习路径时在章/节内学习请用 cl_start_session({nodeId}) 限定出卡范围"), "host 提示词需要同步这条引导");
  assert.ok(!host.includes("不绑定学习路径单元、不推进单元进度"), "工具说明不再混用旧术语「单元」");
});

test("cl_goal 启动提问改为按项目/诉求智能拟题（不再写死 Agent 选项）", () => {
  const host = readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(!host.includes("const GOAL_QUESTIONS"), "不应再保留写死的固定问题/选项常量");
  assert.ok(!host.includes("Agent 的基本概念与原理"), "不应再写死 Agent 主题选项");
  assert.ok(host.includes("GOAL_ASK_FIELDS"), "应返回字段约束供宿主结合项目与诉求拟题");
  assert.ok(host.includes("结合当前项目/工作区与用户诉求，自行设计贴合主题的题目与选项"), "应引导按项目/诉求智能出题");
});
