// D31 单工作区对外展示：图/导出只显示可读工作区名，旧标签保留来源但不泄漏内部键或控制字符。
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WORKSPACE_PROJECT_KEY } from "../src/contracts.mjs";
import { openStore } from "../src/core/store.mjs";
import {
  draftPage, reviewPage, exportPages, pageHealth, graphMermaid, graphMermaidBy, graphMindmap,
  obsidianMarkdown, pageMarkdown, renderObsidianPage,
} from "../src/core/pages.mjs";
import { addIdea, readIdeas } from "../src/core/ideas.mjs";

async function workspaceStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d31-labels-"));
  const workspace = path.join(root, "workspace-x");
  const stateDir = path.join(workspace, ".continue-learning");
  fs.mkdirSync(stateDir, { recursive: true });
  const store = await openStore(stateDir, { fsync: false });
  return { root, workspace, store };
}

function legacyPublishedPage(project, title, slug, body = "旧页正文") {
  const now = new Date().toISOString();
  const page = {
    id: crypto.randomUUID(), slug, kind: "concept", project, title, tags: [], body,
    cardIds: [], sources: [], status: "draft", revision: 1, createdAt: now, updatedAt: now,
  };
  return page;
}

function hasLeakedKey(text) {
  return text.includes(WORKSPACE_PROJECT_KEY) || text.includes("\\u0001");
}

function hasControlText(text, { allowNewline = false } = {}) {
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (allowNewline && code === 10) continue;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029) return true;
  }
  return false;
}

test("D31 graph by=project：规范 key→workspaceName，旧标签/标题安全清洗，页面与旧标签仍覆盖", async () => {
  const { store } = await workspaceStore();
  const fresh = draftPage(store, { title: "新页", slug: "new-page", body: "见 [[old-page]]" });
  assert.equal(fresh.project, WORKSPACE_PROJECT_KEY);
  reviewPage(store, { id: fresh.id, action: "publish", confirm: true });
  const legacy = legacyPublishedPage('old"\u0007tag', "旧页 <A&B>", "old-page");
  store.appendPageEvent("page_drafted", legacy);
  reviewPage(store, { id: legacy.id, action: "publish", confirm: true });

  const graph = graphMermaidBy(store, { by: "project" });
  assert.equal(graph.groups, 2, "规范工作区与历史旧标签各自保留分组");
  assert.equal(graph.nodes, 2, "新页与历史旧标签页面都含入");
  assert.match(graph.mermaid, /subgraph g_workspace_x\["workspace-x"\]/);
  assert.match(graph.mermaid, /n_new_page\["新页"\]/);
  assert.match(graph.mermaid, /n_old_page\["旧页 &lt;A&amp;B&gt;"\]/, "旧页标题与分组标签转义而非拼断 Mermaid");
  assert.match(graph.mermaid, /subgraph g_[^\n]+\["old&quot; tag"\]/);
  assert.equal(hasLeakedKey(graph.mermaid), false);
  assert.equal(hasControlText(graph.mermaid, { allowNewline: true }), false, "标签无控制字符（换行除外）");
  assert.equal((graph.mermaid.match(/^ {2}subgraph /gm) ?? []).length, 2, "两个分组各有唯一安全 id");
  assert.equal(new Set(graph.mermaid.match(/subgraph (g_[a-z0-9_]+)\[/g) ?? []).size, 2);

  const mind = graphMindmap(store, { by: "project" });
  assert.equal(hasLeakedKey(mind), false);
  assert.match(mind, /subgraph g_workspace_x\["workspace-x"\]/);
  assert.match(mind, /n_old_page\["旧页 &lt;A&amp;B&gt;"\]/);
  assert.equal(hasControlText(mind, { allowNewline: true }), false);

  const pageView = graphMermaid(store, { project: WORKSPACE_PROJECT_KEY });
  assert.equal(pageView.project, "workspace-x", "回执 project 不返回保留哨兵");
  assert.equal(hasLeakedKey(pageView.mermaid), false);
  assert.match(pageView.mermaid, /n_new_page --> n_old_page/);
});

test("D31 graph/export：graph.md、根索引、页 frontmatter、manifest 无内部 key，旧标签保留可读值", async () => {
  const { root, store } = await workspaceStore();
  const fresh = draftPage(store, { title: "新页", slug: "new-page", body: "正文" });
  reviewPage(store, { id: fresh.id, action: "publish", confirm: true });
  const legacy = legacyPublishedPage('old"\u0007tag', "旧页", "old-page");
  store.appendPageEvent("page_drafted", legacy);
  reviewPage(store, { id: legacy.id, action: "publish", confirm: true });

  const dir = path.join(root, "bundle");
  const result = exportPages(store, { dir, by: "project" });
  assert.equal(result.pages, 2);
  const graphMd = fs.readFileSync(path.join(dir, "graph.md"), "utf8");
  assert.equal(hasLeakedKey(graphMd), false);
  assert.equal(hasControlText(graphMd, { allowNewline: true }), false);
  assert.match(graphMd, /subgraph g_workspace_x\["workspace-x"\]/);
  assert.match(graphMd, /n_old_page\["旧页"\]/);

  const indexMd = fs.readFileSync(path.join(dir, "index.md"), "utf8");
  assert.equal(hasLeakedKey(indexMd), false);
  assert.match(indexMd, /^title: "workspace-x"$/m, "根索引标题用可读工作区名");
  const newMd = fs.readFileSync(path.join(dir, "10-knowledge", "new-page.md"), "utf8");
  assert.equal(hasLeakedKey(newMd), false);
  assert.match(newMd, /^project: "workspace-x"$/m, "新页 frontmatter 对外用 workspaceName");
  const oldMd = fs.readFileSync(path.join(dir, "10-knowledge", "old-page.md"), "utf8");
  assert.match(oldMd, /^project: "old\\" tag"$/m, "历史旧标签保留但清洗控制字符");
  assert.equal(oldMd.includes("\u0007"), false);
  const manifestText = fs.readFileSync(path.join(dir, ".continue-learning-export.json"), "utf8");
  assert.equal(hasLeakedKey(manifestText), false);
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.files["10-knowledge/new-page.md"].project, "workspace-x");
  assert.equal(manifest.files["10-knowledge/old-page.md"].project, 'old" tag');

  assert.match(obsidianMarkdown(fresh, { workspaceName: "workspace-x" }), /^project: "workspace-x"$/m);
  assert.match(renderObsidianPage(store, fresh), /^project: "workspace-x"$/m);
  assert.equal(hasLeakedKey(pageMarkdown(fresh, { workspaceName: "workspace-x" })), false);
  assert.match(pageMarkdown(fresh, { workspaceName: "workspace-x" }), /^project: workspace-x$/m);
});

test("D31 pageHealth：默认项目口径也能报规范新页删除后的残留，导出回收后清零", async () => {
  const { root, store } = await workspaceStore();
  const dir = path.join(root, "bundle");
  const page = draftPage(store, { title: "待删页", slug: "to-delete", body: "正文" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  exportPages(store, { dir, merge: true });
  store.artifactsDir = dir;
  let health = pageHealth(store);
  assert.equal(health.totals.projectionStale, 0);

  reviewPage(store, { id: page.id, action: "delete", confirm: true });
  for (const project of [undefined, null]) {
    health = pageHealth(store, { project });
    assert.equal(health.totals.projectionStale, 1, `project=${String(project)} 应看到规范键残留`);
    assert.deepEqual(health.projection.stale.map((item) => item.slug), ["to-delete"]);
    assert.equal(health.projection.stale[0].inManifest, true);
  }
  const cleaned = exportPages(store, { dir, merge: true });
  assert.equal(cleaned.removed.some((item) => item.slug === "to-delete"), true);
  health = pageHealth(store);
  assert.equal(health.totals.projectionStale, 0, "merge 回收后健康检查清零");
});

test("D31 ideas：历史旧标签的同标题同正文 capture 不再重复建想法", async () => {
  const { store } = await workspaceStore();
  const now = new Date().toISOString();
  fs.writeFileSync(path.join(store.dir, "ideas.jsonl"), `${JSON.stringify({
    type: "idea_added",
    idea: { id: "legacy-idea", title: "同一想法", body: "同一正文", project: "old-project", tags: [], status: "open", createdAt: now, updatedAt: now },
  })}\n`);
  const added = addIdea(store, { title: "同一想法", body: "同一正文" });
  assert.equal(added.id, "legacy-idea");
  assert.equal(added.deduped, true);
  assert.equal(readIdeas(store).length, 1, "跨历史来源仍按同一工作区去重");
});
