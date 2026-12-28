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
  assert.ok(client.includes('title: fmtTime(updated)'), "草稿更新时间悬停要带秒");
  assert.ok(client.includes('title: fmtTime(info.page.updatedAt)'), "详情最近修订悬停要带秒");
  assert.ok(client.includes('title: fmtTime(row.at ?? "")'), "修订记录悬停要带秒");
  assert.ok(client.includes("function clpShortTime("), "新知识库列表用紧凑的分钟级时间，扫读更清爽");
  assert.ok(!client.includes("String(page.updatedAt).slice(0, 10)"), "页面更新时间不再截成日期");
  assert.ok(!client.includes('String(entry.at ?? "").slice(0, 10)'), "修订时间不再截成日期");
});
