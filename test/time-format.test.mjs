import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const client = readFileSync(path.join(ROOT, "client.js"), "utf8");

test("面板时间展示精确到秒", () => {
  assert.ok(client.includes("function fmtTime("), "需要统一的秒级时间格式化");
  assert.ok(client.includes("fmtTime(page.updatedAt)"), "页面更新时间要带秒");
  assert.ok(client.includes("fmtTime(entry.at)"), "修订时间要带秒");
  assert.ok(!client.includes("String(page.updatedAt).slice(0, 10)"), "页面更新时间不再截成日期");
  assert.ok(!client.includes('String(entry.at ?? "").slice(0, 10)'), "修订时间不再截成日期");
});
