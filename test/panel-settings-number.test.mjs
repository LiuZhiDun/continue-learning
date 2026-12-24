import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

function t(key, vars = []) {
  return String(key).replace(/\{(\d+)\}/g, (_, index) => String(vars[Number(index)] ?? ""));
}

function loadIntegerSettingInput() {
  const start = src.indexOf("function integerSettingInput(");
  assert.ok(start >= 0, "找不到设置页整数字段校验 helper integerSettingInput");
  const end = src.indexOf("\nfunction ", start + 1);
  assert.ok(end > start, "integerSettingInput 必须是独立的顶层 helper");
  return new Function("t", `${src.slice(start, end)}\nreturn integerSettingInput;`)(t);
}

test("设置数字输入：空值、纯空白不是 0，必须提示并拒绝", () => {
  const validate = loadIntegerSettingInput();
  for (const raw of ["", "   "]) {
    for (const [label, min, max] of [["一天开始于（点）", 0, 23], ["每日总上限（次）", 1, 500], ["每天新卡（张）", 0, 100]]) {
      const result = validate(raw, label, min, max);
      assert.equal(result.ok, false, `${label} 的空输入必须被拒绝`);
      assert.equal(Object.hasOwn(result, "value"), false);
      assert.match(result.error, new RegExp(label));
      assert.match(result.error, /不能为空/);
      assert.match(result.error, new RegExp(`${min}–${max}`));
    }
  }
});

test("设置数字输入：小数和非整数不截断，必须提示并拒绝", () => {
  const validate = loadIntegerSettingInput();
  for (const raw of ["2.9", "2.0", "8.5", "1e2", "abc", "NaN", "Infinity"]) {
    const result = validate(raw, "一天开始于（点）", 0, 23);
    assert.equal(result.ok, false, `${JSON.stringify(raw)} 不是整数字面量，必须被拒绝`);
    assert.match(result.error, /必须是整数/);
    assert.match(result.error, /0–23/);
  }
});

test("设置数字输入：按后端同一范围拒绝越界值", () => {
  const validate = loadIntegerSettingInput();
  const cases = [
    ["一天开始于（点）", 0, 23, ["-1", "24", "999"], ["0", "23"]],
    ["每日总上限（次）", 1, 500, ["0", "-1", "501"], ["1", "500"]],
    ["每天新卡（张）", 0, 100, ["-1", "101"], ["0", "100"]],
  ];
  for (const [label, min, max, bad, good] of cases) {
    for (const raw of bad) {
      const result = validate(raw, label, min, max);
      assert.equal(result.ok, false, `${raw} 应被拒绝`);
      assert.match(result.error, /超出范围/);
      assert.match(result.error, new RegExp(`${min}–${max}`));
    }
    for (const raw of good) {
      const result = validate(raw, label, min, max);
      assert.equal(result.ok, true, `${raw} 应可保存`);
      assert.equal(result.value, Number(raw));
      assert.equal(Number.isInteger(result.value), true);
      assert.equal(Object.hasOwn(result, "error"), false);
    }
  }
  const spaced = validate(" 8 ", "一天开始于（点）", 0, 23);
  assert.deepEqual(spaced, { ok: true, value: 8 });
});

test("设置数字输入：输入框失焦先校验，非法时不发保存请求并就地提示", () => {
  assert.match(src, /function integerSettingInput\(raw, label, min, max\)/);
  const settingsStart = src.indexOf("    function ScreenSettings(");
  const settingsEnd = src.indexOf("\n    const NAV_GROUP_STARTERS", settingsStart);
  assert.ok(settingsStart >= 0 && settingsEnd > settingsStart);
  const screen = src.slice(settingsStart, settingsEnd);
  assert.ok(screen.includes("const checked = integerSettingInput(event.target.value, label, min, max);"));
  assert.ok(screen.includes("if (!checked.ok)"));
  assert.match(screen, /setNumberErrors\(\(prev\) => \(\{ \.\.\.prev, \[key\]: checked\.error \}\)\)/);
  assert.ok(screen.indexOf("if (!checked.ok)") < screen.indexOf("save(key, checked.value)"), "必须先校验再保存");
  assert.ok(screen.includes("save(key, checked.value)"), "只把通过校验的整数值交给保存");
  assert.ok(!screen.includes("Math.trunc(next)"), "不得静默截断小数");
  assert.ok(!screen.includes("const next = Number(event.target.value)"), "不得直接 Number() 空值转成 0");
  assert.match(screen, /role: "alert"/);
  assert.match(screen, /"aria-invalid": fieldError \? "true" : undefined/);
  assert.match(screen, /"aria-describedby": fieldError \? errorId : undefined/);
  assert.match(screen, /disabled: config\.readOnly === true \|\| busy === key/);
});

test("设置数字输入：三种校验提示同步英文，不出现评判性禁词", () => {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  const en = src.slice(start, end);
  assert.ok(en.includes('"{0}不能为空，请输入 {1}–{2} 的整数。": "{0} cannot be empty. Enter a whole number from {1} to {2}."'));
  assert.ok(en.includes('"{0}必须是整数，请输入 {1}–{2} 的整数。": "{0} must be a whole number from {1} to {2}."'));
  assert.ok(en.includes('"{0}超出范围，请输入 {1}–{2} 的整数。": "{0} is out of range. Enter a whole number from {1} to {2}."'));
  const helperStart = src.indexOf("function integerSettingInput(");
  const helperEnd = src.indexOf("\nfunction ", helperStart + 1);
  const helper = src.slice(helperStart, helperEnd);
  for (const banned of ["考试", "得分", "正确率", "及格", "排名"]) assert.ok(!helper.includes(banned));
});
