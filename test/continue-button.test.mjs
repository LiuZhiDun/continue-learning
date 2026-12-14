import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientPath = path.join(here, "..", "client.js");
const src = fs.readFileSync(clientPath, "utf8");

test("预填优先用宿主输入动作（BUG-53：不再只靠 DOM 猜）", () => {
  assert.match(src, /conversation\.input\.overlay/);
  assert.match(src, /captureInsertion/);
  const prefill = src.slice(src.indexOf("const prefillComposer"), src.indexOf("const prefillComposer") + 1400);
  assert.match(prefill, /insertText\(text, span\)/);
});

test("enableHere 不再因 cwd 缺失静默返回（BUG-53）", () => {
  const start = src.indexOf("const enableHere");
  const body = src.slice(start, start + 1600);
  assert.match(body, /session\.sessionId/);
  assert.doesNotMatch(body, /if \(!session\.cwd\) return;/);
  assert.match(body, /sessionId: session\.sessionId/);
});

test("「打开对话开始」走 goChat 里的预填，不再只切视图（BUG-53）", () => {
  assert.match(src, /const goChat = \(text\) =>/);
  assert.match(src, /onClick: \(\) => goChat\(t\("开始学习"\)\)/);
});
