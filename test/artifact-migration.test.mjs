import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanupArtifactsDir, draftPage, exportPages, migrateArtifactsDir, migratePageAssets, reviewPage } from "../src/core/pages.mjs";
import { openStore } from "../src/core/store.mjs";

async function workspaceStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-artifacts-"));
  const stateDir = path.join(root, ".continue-learning");
  fs.mkdirSync(stateDir, { recursive: true });
  const store = await openStore(stateDir, { fsync: false });
  store.workspaces.set("p1", { dir: root });
  return { root, stateDir, store };
}

const read = (file) => fs.readFileSync(file, "utf8");

test("配图迁移：旧知识库图片复制到状态目录 assets，正文改写且发布/草稿状态保留", async () => {
  const { root, stateDir, store } = await workspaceStore();
  store.artifactsDir = path.join(root, "knowledge");
  const oldAssets = path.join(stateDir, "learning", "assets");
  fs.mkdirSync(oldAssets, { recursive: true });
  fs.writeFileSync(path.join(oldAssets, "loop.svg"), "<svg>loop</svg>");
  const page = draftPage(store, {
    title: "旧图示",
    slug: "legacy-diagram",
    project: "p1",
    body: "# 旧图\n\n![](<.continue-learning/learning/assets/loop.svg>)\n\n![](missing.svg)",
  });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const revised = draftPage(store, {
    id: page.id,
    title: "旧图示",
    slug: "legacy-diagram",
    project: "p1",
    body: "# 草稿\n\n![](<.continue-learning/learning/assets/loop.svg>)",
  });
  assert.equal(store.draftPages.get(page.id).revision, 2);
  const beforeRevision = store.publishedPages.get(page.id).revision;
  const result = migratePageAssets(store);
  assert.equal(store.publishedPages.get(page.id).revision, beforeRevision + 1);
  assert.equal(result.dryRun, false);
  assert.equal(result.warnings.some((w) => w.reason === "missing-file" && w.slug === "legacy-diagram"), true);
  assert.equal(fs.existsSync(path.join(stateDir, "assets", "loop.svg")), true);
  assert.equal(fs.readFileSync(path.join(stateDir, "assets", "loop.svg"), "utf8"), "<svg>loop</svg>");
  assert.match(store.publishedPages.get(page.id).body, /!\[\]\(\.continue-learning\/assets\/loop\.svg\)/);
  assert.match(store.draftPages.get(revised.id).body, /!\[\]\(\.continue-learning\/assets\/loop\.svg\)/);
  // 修订史保留旧正文，可追溯。
  const revisions = read(path.join(stateDir, "page-revisions.jsonl"));
  assert.match(revisions, /learning\/assets\/loop\.svg/);
  // 发布与草稿态都保留，投影同步到知识库目录。
  assert.equal(store.publishedPages.has(page.id), true);
  assert.equal(store.draftPages.has(page.id), true);
  const exported = read(path.join(root, "knowledge", "10-knowledge", "legacy-diagram.md"));
  assert.match(exported, /\.\.\/assets\/loop\.svg/);
  assert.equal(fs.existsSync(path.join(root, "knowledge", "assets", "loop.svg")), true);
});

test("目录清理：只删未改的导出产物，保留手改冲突、未知文件与 .trash-export 备份", async () => {
  const { root, stateDir, store } = await workspaceStore();
  const oldOut = path.join(root, "old-knowledge");
  const pageA = draftPage(store, { title: "A 页", slug: "page-a", project: "p1", body: "正文 A\n\n![](.continue-learning/assets/a.svg)" });
  const pageB = draftPage(store, { title: "B 页", slug: "page-b", project: "p1", body: "正文 B" });
  reviewPage(store, { id: pageA.id, action: "publish", confirm: true });
  reviewPage(store, { id: pageB.id, action: "publish", confirm: true });
  fs.mkdirSync(path.join(stateDir, "assets"), { recursive: true });
  fs.writeFileSync(path.join(stateDir, "assets", "a.svg"), "<svg>A</svg>");
  exportPages(store, { dir: oldOut, force: true, prune: false });
  // 单页同步/发布写过的 page 日志也算插件生成日志，清理旧目录时应一起删除。
  fs.appendFileSync(path.join(oldOut, "log.md"), "- 2026-12-16T16:00:00+08:00 · page · [[page-a]] · r1\n");
  // 手改导出页 → 冲突保留
  fs.writeFileSync(path.join(oldOut, "10-knowledge", "page-b.md"), "用户手改内容");
  // 用户自己的文件 → 保留
  fs.writeFileSync(path.join(oldOut, "10-knowledge", "user-notes.md"), "我的笔记");
  fs.mkdirSync(path.join(oldOut, ".trash-export", "keep"), { recursive: true });
  fs.writeFileSync(path.join(oldOut, ".trash-export", "keep", "backup.md"), "备份");
  const result = cleanupArtifactsDir(oldOut, { sourceAssetsDir: path.join(stateDir, "assets") });
  assert.equal(fs.existsSync(path.join(oldOut, "10-knowledge", "page-a.md")), false);
  assert.equal(fs.existsSync(path.join(oldOut, "10-knowledge", "page-b.md")), true);
  assert.equal(read(path.join(oldOut, "10-knowledge", "page-b.md")), "用户手改内容");
  assert.equal(fs.existsSync(path.join(oldOut, "10-knowledge", "user-notes.md")), true);
  assert.equal(fs.existsSync(path.join(oldOut, "index.md")), false);
  assert.equal(fs.existsSync(path.join(oldOut, "log.md")), false);
  assert.equal(fs.existsSync(path.join(oldOut, "graph.md")), false);
  assert.equal(fs.existsSync(path.join(oldOut, ".continue-learning-export.json")), false);
  assert.equal(fs.existsSync(path.join(oldOut, "assets", "a.svg")), false);
  assert.equal(fs.existsSync(path.join(oldOut, ".trash-export", "keep", "backup.md")), true);
  assert.equal(result.conflicts.some((c) => c.path === "10-knowledge/page-b.md" && c.reason === "modified"), true);
  assert.equal(result.removed.includes("10-knowledge/page-a.md"), true);
});

test("更换知识库目录：已发布页自动导出到新目录并清理旧目录", async () => {
  const { root, stateDir, store } = await workspaceStore();
  const oldOut = path.join(root, "old-out");
  const newOut = path.join(root, "new-out");
  store.artifactsDir = oldOut;
  const page = draftPage(store, { title: "目录迁移", slug: "move-me", project: "p1", body: "内容 ![](.continue-learning/assets/a.svg)" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  fs.mkdirSync(path.join(stateDir, "assets"), { recursive: true });
  fs.writeFileSync(path.join(stateDir, "assets", "a.svg"), "<svg>A</svg>");
  exportPages(store, { dir: oldOut, merge: true, force: true, prune: false });
  assert.equal(fs.existsSync(path.join(oldOut, "10-knowledge", "move-me.md")), true);
  store.artifactsDir = newOut;
  const migration = migrateArtifactsDir(store, oldOut);
  assert.equal(migration.to, newOut);
  assert.equal(migration.exported, 1);
  assert.equal(fs.existsSync(path.join(newOut, "10-knowledge", "move-me.md")), true);
  assert.equal(fs.existsSync(path.join(newOut, "assets", "a.svg")), true);
  assert.match(read(path.join(newOut, "10-knowledge", "move-me.md")), /\.\.\/assets\/a\.svg/);
  assert.equal(fs.existsSync(path.join(oldOut, "10-knowledge", "move-me.md")), false);
  assert.equal(fs.existsSync(path.join(oldOut, ".continue-learning-export.json")), false);
});