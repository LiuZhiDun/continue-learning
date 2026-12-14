import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseObsidianFlashcards } from "../src/core/obsidian.mjs";

function tempDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-obsidian-"));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
  return dir;
}

test("同一行只产出一张卡：:: 行不再同时作为原文与拆分候选（BUG-5）", () => {
  const dir = tempDir({ "a.md": "#flashcard\n问：RAG 是什么::检索增强生成\n" });
  const { candidates } = parseObsidianFlashcards({ dir });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].front, "问：RAG 是什么");
  assert.equal(candidates[0].back, "检索增强生成");
});

test("重复的 :: 行按 front+back 去重", () => {
  const dir = tempDir({ "a.md": "问题::答案\n问题::答案\n" });
  const { candidates } = parseObsidianFlashcards({ dir });
  assert.equal(candidates.length, 1);
});

test("#flashcard 后跟普通段落时正文进入背面", () => {
  const dir = tempDir({ "b.md": "#flashcard\n什么是 FSRS\n间隔重复调度算法\n" });
  const { candidates } = parseObsidianFlashcards({ dir });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].front, "什么是 FSRS");
  assert.match(candidates[0].back, /间隔重复调度算法/);
  assert.equal(candidates[0].source.kind, "note");
});
