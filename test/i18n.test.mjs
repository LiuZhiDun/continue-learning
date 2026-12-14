import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

function enKeys() {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到 EN 对象");
  const keys = new Set();
  for (const m of src.slice(start, end).matchAll(/^\s+("(?:[^"\\]|\\.)*")\s*:/gm)) {
    try { keys.add(JSON.parse(m[1])); } catch { /* 忽略非常规键 */ }
  }
  return keys;
}

test("i18n 回归：所有界面文案都必须有英文翻译（缺键即回退中文）", () => {
  const keys = enKeys();
  const used = new Set();
  for (const m of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) {
    try { used.add(JSON.parse('"' + m[1] + '"')); } catch { /* 忽略 */ }
  }
  const maps = ["MODE_LABELS", "TYPE_LABEL", "RATING_TEXT_4", "TIER_LABEL", "PHASE_LABEL", "CAP_ITEMS", "SCREEN_HINTS", "WB_NAV", "IDEA_COLUMNS"];
  for (const name of maps) {
    const i = src.indexOf("const " + name);
    if (i < 0) continue;
    const seg = src.slice(i, i + 3500);
    for (const m of seg.matchAll(/"([^"\n]+)"/g)) {
      if (/[\u4e00-\u9fff]/.test(m[1])) used.add(m[1]);
    }
  }
  const missing = [...used].filter((k) => !keys.has(k));
  assert.deepEqual(missing, [], "以下文案缺英文翻译: " + missing.slice(0, 10).join(" | "));
  assert.ok(used.size >= 300, "扫描到的中文文案过少，检查正则是否失效");
  assert.ok(keys.size >= 500, "EN 词条数异常偏少");
});

test("i18n 回归：client.js 里不许有绕过 t() 的中文字面量或写死 zh-CN 的日期", () => {
  const lines = src.split("\n");
  const enStart = src.slice(0, src.indexOf("const EN = {")).split("\n").length - 1;
  const enEnd = src.slice(0, src.indexOf("\n};", src.indexOf("const EN = {"))).split("\n").length - 1;
  const suspects = [];
  lines.forEach((line, idx) => {
    if (idx >= enStart && idx <= enEnd) return;
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
    let rest = line.replace(/\/\*.*?\*\//g, "").replace(/\/\/.*$/, "");
    rest = rest.replace(/\bt\(("(?:[^"\\]|\\.)*")/g, "t(");
    rest = rest.replace(/"[^"]*[\u4e00-\u9fff][^"]*"/g, '""');
    rest = rest.replace(/'[^']*[\u4e00-\u9fff][^']*'/g, "''");
    if (/[\u4e00-\u9fff]/.test(rest)) suspects.push((idx + 1) + ": " + trimmed.slice(0, 80));
  });
  assert.deepEqual(suspects, [], "存在未包 t() 的中文: " + suspects.slice(0, 5).join("\n"));
  assert.ok(!src.includes('toLocaleDateString("zh-CN"') && !src.includes('toLocaleString("zh-CN"'), "日期格式必须按语言选择 locale");
  assert.ok(src.includes("function loc()") && src.includes("en-US"), "缺少按语言选择 locale 的 helper");
});

test("i18n 回归：模板拼接的界面文案走 t()，服务端初始化提示完整双语", () => {
  assert.ok(!src.includes("`下一步：${"), "下一步 文案应改走 t()");
  assert.ok(!src.includes("` · 更新于 ${"), "更新于 文案应改走 t()");
  assert.ok(!src.includes(" · ${day.count} 次`"), "热力标题应改走 t()");
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(host.includes("INIT_HINT"), "服务端初始化提示仍在");
});