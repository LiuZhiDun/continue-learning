import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

test("路径页：完成状态归 cl_plan，不再承诺复习会自动推进", () => {
  const oldClaims = [
    "完成度会随复习自动更新",
    "进度随学习与复习自动更新",
    "章节完成度会随复习自动更新",
  ];
  for (const claim of oldClaims) assert.ok(!src.includes(claim), `仍残留错误承诺：${claim}`);
  const start = src.indexOf("    function ScreenPath(");
  const end = src.indexOf("\n    function ScreenHint(", start);
  assert.ok(start >= 0 && end > start);
  const screen = src.slice(start, end);
  assert.ok(screen.includes('t("拖动节点可调整同一分支内的顺序；完成状态由对话里的 cl_plan 更新。")'));
  assert.ok(screen.includes('t("完成状态由 cl_plan 更新，复习不会自动标记完成；排序只影响展示顺序。")'));
  assert.ok(screen.includes('t("路径由 cl_plan 维护；完成状态只在 cl_plan 显式更新时变化。")'));
});

test("路径页：三处说明的英文不再承诺 review 自动完成", () => {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  const en = src.slice(start, end);
  assert.ok(en.includes('"拖动节点可调整同一分支内的顺序；完成状态由对话里的 cl_plan 更新。": "Drag nodes to reorder within a branch; completion status is updated by cl_plan in chat."'));
  assert.ok(en.includes('"完成状态由 cl_plan 更新，复习不会自动标记完成；排序只影响展示顺序。": "Completion status is updated by cl_plan; reviews do not mark nodes complete automatically, and ordering only affects display."'));
  assert.ok(en.includes('"路径由 cl_plan 维护；完成状态只在 cl_plan 显式更新时变化。": "The path is maintained by cl_plan; completion changes only when cl_plan explicitly updates it."'));
  for (const claim of ["progress updates as you review", "Progress updates with learning and reviews", "chapter completion updates automatically with reviews"]) {
    assert.ok(!en.includes(claim), `英文仍残留自动更新承诺：${claim}`);
  }
});
