import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const size = (rel) => statSync(path.join(ROOT, rel)).size;

test("面板渲染依赖随包 vendor，且宿主只开白名单路由", () => {
  for (const file of ["assets/vendor/markdown-it.min.js", "assets/vendor/mermaid.min.js"]) {
    assert.ok(size(file) > 100_000, `${file} 应已随包入库`);
  }
  for (const file of ["assets/vendor/markdown-it.LICENSE", "assets/vendor/mermaid.LICENSE"]) {
    assert.ok(size(file) > 500, `${file} 应保留许可文本`);
  }

  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.files.includes("assets/"), "npm 包装包要带 assets/");

  const host = read("src/hosts/dsh/index.mjs");
  assert.ok(host.includes("/api/continue-learning/vendor"), "宿主需要 vendor 只读路由");
  assert.ok(host.includes("VENDOR_FILES"), "vendor 路由必须有白名单");

  const client = read("client.js");
  assert.ok(client.includes("function renderMarkdown("), "页面正文走 markdown-it 渲染");
  assert.ok(client.includes("function paintMermaid("), "页内 Mermaid 需要渲染入口");
  const mdBodyUses = client.split("h(MdBody").length - 1;
  assert.ok(mdBodyUses >= 2, "预览与阅读都要用 MdBody 组件");
  assert.ok(!client.includes("mdHtml(bodyNow"), "阅读态不再用旧的正则渲染");
  assert.ok(!client.includes("mdHtml(text"), "编辑预览不再用旧的正则渲染");
});
