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

test("exportPages：format=okf 写 bundle 根 index.md / log.md，页面带 type", async () => {
  const store = await makeStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const draft = draftPage(store, { slug: "okf-one", title: "OKF 一页", body: "内容", project: "p1" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const dir = path.join(os.tmpdir(), `cl-okf-out-${Date.now()}`);
  const result = exportPages(store, { dir, project: "p1", format: "okf" });
  assert.equal(result.format, "okf");
  const index = fs.readFileSync(path.join(dir, "index.md"), "utf8");
  assert.match(index, /okf_version: "0\.3"/);
  assert.ok(index.includes("[[okf-one]]"), "index.md 应链到页面");
  assert.match(fs.readFileSync(path.join(dir, "log.md"), "utf8"), /export · \[\[okf-one\]\]/);
  // OKF bundle 按桶分文件（目录即结构）
  const page = fs.readFileSync(path.join(dir, "10-knowledge", "okf-one.md"), "utf8");
  assert.match(page, /\ntype: "concept"/);
});

test("exportPages：默认 md 格式不写 index/log（向后兼容）", async () => {
  const store = await makeStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const draft = draftPage(store, { slug: "plain", title: "普通页", body: "内容", project: "p1" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const dir = path.join(os.tmpdir(), `cl-md-out-${Date.now()}`);
  const result = exportPages(store, { dir, project: "p1" });
  assert.equal(result.format, "md");
  assert.equal(fs.existsSync(path.join(dir, "index.md")), false);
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
  exportPages(store, { dir, project: "p1", format: "okf" });
  const md = fs.readFileSync(path.join(dir, "cards", `${card.id}.md`), "utf8");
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

test("graphMermaidBy 按项目与标签分 subgraph 描边不越界（图谱多粒度）", async () => {
  const { draftPage, reviewPage, graphMermaidBy } = await import("../src/core/pages.mjs");
  const store = await makeStore();
  const draft = draftPage(store, { slug: "okf-plus", title: "多粒度页", project: "p2", tags: ["kb"], kind: "concept", body: "# 多粒度页\n\n- 要点\n" });
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const byProject = graphMermaidBy(store, { by: "project" });
  assert.match(byProject.mermaid, /subgraph g_p2\[/, "按项目缺失 p2 的分组");
  assert.equal(byProject.by, "project");
  assert.match(byProject.mermaid, /多粒度页/, "项目分组应包含页面标题节点");
  const byTag = graphMermaidBy(store, { by: "tag" });
  assert.match(byTag.mermaid, /subgraph g_kb\[/, "按标签缺失 kb 的分组");
  const byPage = graphMermaidBy(store, { by: "page" });
  assert.ok(Number.isInteger(byPage.nodes), "页面级沿用原有节点结构");
});
