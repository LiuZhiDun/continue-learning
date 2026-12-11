import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

test("正文渲染交给官方 MarkdownText，插件不自带渲染库（D28）", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.ok(!existsSync(path.join(ROOT, "assets")), "不应再随包 assets/");
  assert.ok(!pkg.files.includes("assets/"), "npm 包不应带 assets/");
  assert.equal(pkg.exports["./assets/*"], undefined, "不应再导出 assets/*");
  assert.ok(
    (pkg.dsh.client.external ?? []).includes("@deepseek-ai/dsh-client-ui-primitives"),
    "官方 primitives 应声明为 external 模块",
  );

  const client = read("client.js");
  assert.ok(client.includes('require("@deepseek-ai/dsh-client-ui-primitives")'));
  assert.ok(client.includes("MarkdownText"));
  assert.ok(!client.includes("markdownIt"), "不应再动态加载 markdown-it");
  assert.ok(!client.includes("mermaid.min.js"), "不应再加载 mermaid 运行时");

  const host = read("src/hosts/dsh/index.mjs");
  assert.ok(!host.includes("/api/continue-learning/vendor"), "宿主不应再有 vendor 路由");
  assert.ok(!host.includes("vendorInfoHandler"), "宿主不应再有 vendor-info 处理器");
});

test("知识页图示用图片表达，协议里不鼓励 mermaid 代码块（D28）", () => {
  const host = read("src/hosts/dsh/index.mjs");
  assert.match(host, /图示用工作区里的 SVG\/PNG 图片/);
  assert.ok(!/```mermaid.*面板/.test(host.split("PROMPT_TEXT")[1] ?? ""), "协议不应要求面板渲染 mermaid");
});
