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

test("icon.svg 含渐变、波纹与箭头", () => {
  const svg = readFileSync(join(root, "icon.svg"), "utf8");
  assert.match(svg, /<linearGradient/);
  assert.match(svg, /stroke="#6fd6ab"/);
  assert.match(svg, /fill="#fdf7ec"/);
});
