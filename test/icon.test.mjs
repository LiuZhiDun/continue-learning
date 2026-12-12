import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderMark, replaceMark } from "../scripts/sync-icon.mjs";

const root = join(import.meta.dirname, "..");

test("client.js 的 Mark 与 icon.svg 保持同步", () => {
  const svg = readFileSync(join(root, "icon.svg"), "utf8");
  const client = readFileSync(join(root, "client.js"), "utf8");
  const expected = replaceMark(client, renderMark(svg));
  assert.equal(expected, client, "图标漂移：执行 node scripts/sync-icon.mjs 重新生成");
});

test("icon.svg 是书 + 向上波浪箭头的单色线稿", () => {
  const svg = readFileSync(join(root, "icon.svg"), "utf8");
  assert.match(svg, /viewBox="0 0 16 16"/);
  assert.match(svg, /stroke="#35c56b"/);
  assert.equal((svg.match(/<path /g) || []).length, 5, "两页 + 书脊 + 波浪箭头 + 箭头尖");
  assert.doesNotMatch(svg, /<rect/);
  assert.doesNotMatch(svg, /<linearGradient/);
});
