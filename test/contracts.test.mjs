import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY_START_HOUR,
  ERROR_CODES,
  ClError,
  assertRating,
  assertSource,
  isPassing,
  normalizeProject,
  ratingToFsrs,
  truncate,
} from "../src/contracts.mjs";

test("rating 0–5 映射 FSRS 1–4", () => {
  assert.equal(ratingToFsrs(0), 1);
  assert.equal(ratingToFsrs(1), 1);
  assert.equal(ratingToFsrs(2), 2);
  assert.equal(ratingToFsrs(3), 3);
  assert.equal(ratingToFsrs(4), 3);
  assert.equal(ratingToFsrs(5), 4);
});

test("评分越界报 E_VALIDATE", () => {
  assert.throws(() => assertRating(6), (error) => error instanceof ClError && error.code === ERROR_CODES.VALIDATE);
  assert.throws(() => assertRating(1.5), ClError);
});

test("来源校验：无来源用 self，note 必须带 ref", () => {
  assert.equal(assertSource({ kind: "self" }).kind, "self");
  // 文档早先承诺的 skill/preset 与新增的 web 都要能通过校验（BUG-14）。
  for (const kind of ["skill", "preset", "web"]) {
    assert.equal(assertSource({ kind, ref: "x", title: "X" }).kind, kind);
  }
  assert.throws(() => assertSource({ kind: "note" }), ClError);
  assert.throws(() => assertSource({ kind: "unknown" }), ClError);
  assert.equal(assertSource({ kind: "note", ref: "a.md", title: "A" }).title, "A");
});

test("项目归一：空串与 null 都是通用区", () => {
  assert.equal(normalizeProject(""), null);
  assert.equal(normalizeProject(undefined), null);
  assert.equal(normalizeProject("p"), "p");
});

test("常量与工具", () => {
  assert.equal(DAY_START_HOUR, 4);
  assert.equal(truncate("abcdef", 4), "abc…");
  assert.equal(isPassing(3), true);
  assert.equal(isPassing(2), false);
});
