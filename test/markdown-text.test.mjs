import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

test("正文渲染交给官方 MarkdownText，插件不自带渲染库（BUG-28）", () => {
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

test("知识页图示用图片表达，协议里不鼓励 mermaid 代码块（BUG-28）", () => {
  const host = read("src/hosts/dsh/index.mjs");
  assert.match(host, /图示用工作区里的 SVG\/PNG 图片/);
  assert.ok(!/```mermaid.*面板/.test(host.split("PROMPT_TEXT")[1] ?? ""), "协议不应要求面板渲染 mermaid");
});

test("页内图片要走宿主 /api/file 的绝对地址，否则官方 MarkdownText 会整张丢弃（BUG-85）", () => {
  const client = read("client.js");
  const match = /function assetUrl\(cwd, src\) \{[\s\S]*?\n {4}\}/.exec(client);
  assert.ok(match, "应保留 assetUrl 入口");
  const body = match[0];
  assert.ok(body.includes("window.location.origin"), "assetUrl 必须基于页面 origin");
  assert.ok(body.includes('"/api/file?path="'), "assetUrl 必须走宿主 /api/file");
  assert.ok(!body.includes("/api/continue-learning/asset?"), "assetUrl 不应再引用插件自己的 asset 路由");
  const helper = /function workspaceAbsolutePath\(([\s\S]*?)\n {4}\}/.exec(client);
  assert.ok(helper, "应保留 workspaceAbsolutePath 辅助函数");
  assert.ok(helper[0].includes("cwd"), "workspaceAbsolutePath 需要把相对路径拼到 cwd 上");
});
