import fs from "node:fs";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";

export const NOW = new Date("2026-12-09T20:00:00+08:00");
export const DAY = 86400000;

// 所有测试把共享配置目录指到临时目录，避免写用户真实 ~/.continue-learning。
if (!process.env.CONTINUE_LEARNING_GLOBAL_DIR) {
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "cl-global-"));
}

export async function tempStore() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cl-test-"));
  const store = await openStore(dir, { fsync: false });
  return { dir, store };
}

export function cardFixture(overrides = {}) {
  return {
    v: 1,
    id: overrides.id ?? `card-${Math.random().toString(36).slice(2, 8)}`,
    project: "p1",
    front: "Q?",
    back: "A",
    criteria: [],
    tags: [],
    source: { kind: "note", ref: "n.md", title: "笔记" },
    form: "recall",
    answer: null,
    answerKind: "text",
    due: new Date(NOW.getTime() - DAY).toISOString(),
    stability: 1,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 1,
    reps: 1,
    lapses: 0,
    state: "review",
    createdAt: new Date(NOW.getTime() - 2 * DAY).toISOString(),
    updatedAt: new Date(NOW.getTime() - DAY).toISOString(),
    ratingSum: 3,
    ratingCount: 1,
    ...overrides,
  };
}
