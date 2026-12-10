import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codeMap } from "../src/core/code-map.mjs";

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-code-map-"));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "src", "app.js"),
    ["export function boot() {", "  return 1;", "}", "", "class Runner {", "}"].join("\n"),
  );
  fs.writeFileSync(
    path.join(dir, "solver.py"),
    ["import os", "", "class Solution:", "    def two_sum(self, nums, target):", "        pass"].join("\n"),
  );
  return dir;
}

test("codeMap 扫描多语言符号并带行号", () => {
  const dir = workspace();
  const value = codeMap(dir, { depth: 2, symbols: true });
  const js = value.symbols.find((item) => item.file === path.join("src", "app.js"));
  assert.ok(js);
  assert.equal(js.language, "JavaScript");
  assert.ok(js.hits.some((hit) => hit.name === "boot" && hit.line === 1));
  const py = value.symbols.find((item) => item.file === "solver.py");
  assert.ok(py.hits.some((hit) => hit.name === "Solution"));
  assert.equal(value.symbols.some((item) => item.language === "Python"), true);
});

test("codeMap lang 只扫描指定语言", () => {
  const dir = workspace();
  const value = codeMap(dir, { symbols: true, lang: "python" });
  assert.equal(value.lang, "Python");
  assert.equal(value.symbols.length, 1);
  assert.equal(value.symbols[0].file, "solver.py");
});

test("codeMap 未符号扫描时不返回符号；未知语言报 E_VALIDATE", () => {
  const dir = workspace();
  const value = codeMap(dir, {});
  assert.equal(value.symbols, null);
  assert.throws(() => codeMap(dir, { lang: "brainfuck" }), /E_VALIDATE/);
});
