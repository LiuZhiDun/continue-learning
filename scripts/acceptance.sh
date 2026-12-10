#!/usr/bin/env bash
# M0 验收脚本：单测 + 核心流程冒烟（临时状态目录，不碰真实 ~/.continue-learning）。
set -euo pipefail
cd "$(dirname "$0")/.."

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
export CONTINUE_LEARNING_STATE_DIR="$TMP_DIR/state"

node --test test/contracts.test.mjs test/fsrs.test.mjs test/store.test.mjs test/queue.test.mjs test/sessions.test.mjs test/status.test.mjs test/e2e.test.mjs test/today.test.mjs test/plan.test.mjs test/diagnose.test.mjs test/ideas.test.mjs

node --input-type=module -e '
import assert from "node:assert/strict";
import { openStore } from "./src/core/store.mjs";
import { addCards } from "./src/core/cards.mjs";
import { Sessions } from "./src/core/sessions.mjs";
import { coachStatus } from "./src/core/status.mjs";

const store = await openStore(process.env.CONTINUE_LEARNING_STATE_DIR, { fsync: false });
const created = addCards(store, {
  cards: [{
    front: "React 的 useEffect 依赖数组为空时，回调执行几次？",
    back: "一次，仅在挂载后执行；卸载时清理。",
    source: { kind: "note", ref: "src/notes/react.md", title: "React 笔记" },
  }],
  project: "AgentKnowledgesTestCL",
});
assert.equal(created.created.length, 1);

const sessions = new Sessions({ store, now: () => new Date("2026-12-09T20:00:00+08:00") });
const s = sessions.create({ mode: "standard", project: "AgentKnowledgesTestCL" });
const next = sessions.next({ sessionId: s.sessionId });
assert.equal(next.done, false);
const result = sessions.review({ sessionId: s.sessionId, cardId: next.card.cardId, rating: 3, durationMs: 4200 });
assert.equal(result.state, "learning");
const finished = sessions.finish({ sessionId: s.sessionId });
assert.equal(finished.reviewed, 1);

const status = coachStatus(store, { now: new Date("2026-12-09T21:00:00+08:00"), project: "AgentKnowledgesTestCL" });
assert.equal(status.reviews, 1);
console.log("smoke: ok");
'
