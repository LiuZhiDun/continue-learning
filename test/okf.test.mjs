// OKF v0.3 导出守卫（P1）：type 必填、bundle 根 index.md/log.md、来源渲染成 # Citations。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpHome = () => fs.mkdtempSync(path.join(os.tmpdir(), "cl-okf-"));

async function makeStore() {
  process.env.HOME = tmpHome();
  const { openStore } = await import("../src/core/store.mjs");
  return openStore(path.join(process.env.HOME, ".continue-learning"));
}

test("obsidianMarkdown：frontmatter 以 type 开头，带 aliases 与 # Citations", async () => {
  const { obsidianMarkdown } = await import("../src/core/pages.mjs");
  const md = obsidianMarkdown({
    id: "p1",
    slug: "demo",
    title: "示例页",
    kind: "concept",
    body: "正文 [[other]]",
    sources: [{ kind: "web", title: "OKF 规范", url: "https://okf.md/spec" }],
  });
  const frontmatter = md.split("---")[1];
  assert.match(frontmatter, /^[\s\S]*?\ntype: "concept"/, "OKF 要求 type 必填");
  assert.match(frontmatter, /aliases: \["示例页"\]/, "Obsidian 别名应有 title");
  assert.match(md, /# Citations\n\n- OKF 规范 — https:\/\/okf\.md\/spec/, "来源应渲染成 Citations");
  assert.ok(md.includes("[[other]]"), "[[wikilink]] 原样保留");
});

test("exportPages：统一知识包，写根 index.md / log.md，页面按桶落盘且带 type", async () => {
  const store = await makeStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const draft = draftPage(store, { slug: "okf-one", title: "OKF 一页", body: "内容", project: "p1" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const dir = path.join(os.tmpdir(), `cl-okf-out-${Date.now()}`);
  const result = exportPages(store, { dir, project: "p1" });
  assert.equal(result.format, undefined, "导出只有一种格式，不再返回 format");
  const index = fs.readFileSync(path.join(dir, "index.md"), "utf8");
  assert.match(index, /okf_version: "0\.3"/);
  assert.ok(index.includes("[[okf-one]]"), "index.md 应链到页面");
  assert.match(fs.readFileSync(path.join(dir, "log.md"), "utf8"), /export · \[\[okf-one\]\]/);
  // OKF bundle 按桶分文件（目录即结构）
  const page = fs.readFileSync(path.join(dir, "10-knowledge", "okf-one.md"), "utf8");
  assert.match(page, /\ntype: "concept"/);
});

test("导出统一：不再有 md/okf 两套，默认也写 index/log 与桶目录", async () => {
  const store = await makeStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const draft = draftPage(store, { slug: "plain", title: "普通页", body: "内容", project: "p1" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const dir = path.join(os.tmpdir(), `cl-md-out-${Date.now()}`);
  exportPages(store, { dir, project: "p1" });
  assert.equal(fs.existsSync(path.join(dir, "index.md")), true, "任何导出都生成根 index.md");
  assert.equal(fs.existsSync(path.join(dir, "log.md")), true, "任何导出都生成根 log.md");
  assert.equal(fs.existsSync(path.join(dir, "10-knowledge", "plain.md")), true, "页面按桶落盘");
});

test("面板与工具不再暴露 format（导出只有一套）", async () => {
  const host = fs.readFileSync(path.join(process.cwd(), "src/hosts/dsh/index.mjs"), "utf8");
  const client = fs.readFileSync(path.join(process.cwd(), "client.js"), "utf8");
  const toolStart = host.indexOf('name: "cl_page_export"');
  const toolBlock = host.slice(toolStart, toolStart + 900);
  assert.ok(!toolBlock.includes("format:"), "cl_page_export 不应再有 format 参数");
  assert.ok(host.includes("pageExportPath(entry.store, page)"), "单页导出落点走 pageExportPath（知识库目录）");
  assert.ok(client.includes("导出知识包"), "面板统一叫「导出知识包」");
  assert.ok(!client.includes('format="okf"'), "面板不再拼 format=okf 指令");
});

test("exportPages(format=okf)：卡片导出带 sources/verified 信任字段", async () => {
  const store = await makeStore();
  const { addCards } = await import("../src/core/cards.mjs");
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const draft = draftPage(store, { slug: "trust", title: "信任页", body: "x", project: "p1" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  addCards(store, { cards: [{
    front: "什么是 OKF？",
    back: "开放知识格式",
    criteria: ["type 必填", "index/log 必写"],
    source: { kind: "web", ref: "https://okf.md/spec", title: "OKF 规范" },
    evidence: { url: "https://okf.md/spec", quote: "type 必填" },
  }], project: "p1" });
  const card = [...store.cards.values()][0];
  card.sourceTier = "external-verified";
  const dir = path.join(os.tmpdir(), `cl-okf-card-${Date.now()}`);
  exportPages(store, { dir, project: "p1" });
  const cardFile = fs.readdirSync(path.join(dir, ".cards")).find((name) => name.includes(card.id.slice(0, 8)));
  assert.ok(cardFile, "卡片导出文件名应含 id 前 8 位");
  const md = fs.readFileSync(path.join(dir, ".cards", cardFile), "utf8");
  assert.match(md, /type: card/);
  assert.match(md, /sources:/);
  assert.match(md, /verified:/, "已核实来源应写 verified");
  assert.match(md, /type 必填/, "证据引文进 Citations");
});

test("graphMindmap：包成 OKF type: mindmap", async () => {
  const store = await makeStore();
  const { draftPage, reviewPage, graphMindmap } = await import("../src/core/pages.mjs");
  const draft = draftPage(store, { slug: "g-one", title: "图页", body: "[[g-two]]", project: "p1" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const md = graphMindmap(store, { project: "p1" });
  assert.match(md, /type: mindmap/);
  assert.match(md, /```mermaid/);
});

test("graphMermaidBy 保留项目/标签/页面粒度；旧标签不成为第二项目分组", async () => {
  const { draftPage, reviewPage, graphMermaidBy } = await import("../src/core/pages.mjs");
  const store = await makeStore();
  const draft = draftPage(store, { slug: "okf-plus", title: "多粒度页", project: "p2", tags: ["kb"], kind: "concept", body: "# 多粒度页\n\n- 要点\n" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const byProject = graphMermaidBy(store, { by: "project" });
  assert.match(byProject.mermaid, /subgraph g_/, "按项目仍输出工作区分组");
  assert.doesNotMatch(byProject.mermaid, /g_p2/, "旧 p2 来源不再新建项目分组");
  assert.equal(byProject.by, "project");
  assert.match(byProject.mermaid, /多粒度页/, "项目分组应包含页面标题节点");
  const byTag = graphMermaidBy(store, { by: "tag" });
  assert.match(byTag.mermaid, /subgraph g_kb\[/, "按标签缺失 kb 的分组");
  const byPage = graphMermaidBy(store, { by: "page" });
  assert.ok(Number.isInteger(byPage.nodes), "页面级沿用原有节点结构");
});

test("卡片导出命名规范：<id前8位>-<标题短名>.md，保留中文、清洗非法字符、兜底 card", async () => {
  const { cardExportFileName } = await import("../src/core/pages.mjs");
  const id = "0dd48371-2616-454c-b321-ca6345d9f393";
  assert.equal(cardExportFileName({ id, front: "这个仓库里 src/core 负责什么？" }), "0dd48371-这个仓库里-src-core-负责什么？.md");
  assert.equal(cardExportFileName({ id, front: "a/b:c*d?e\"f<g>h|i  j" }), "0dd48371-a-b-c-d-e-f-g-h-i-j.md");
  assert.equal(cardExportFileName({ id, front: "   " }), "0dd48371-card.md");
  assert.equal(cardExportFileName({ id, front: "很长".repeat(30) }), "0dd48371-" + "很长".repeat(12) + ".md");
  assert.equal(cardExportFileName({ id, front: "- 前后空格  -" }), "0dd48371-前后空格.md");
  assert.equal(cardExportFileName({ id, front: "插件在什么条件下才会把 42 个 `cl_*` 工具注册给宿主？" }), "0dd48371-插件在什么条件下才会把-42-个-cl_-工具注.md");
});
