import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { draftPage, exportPages, reviewPage, obsidianMarkdown, syncPageFile, writePageExport } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";

const read = (file) => fs.readFileSync(file, "utf8");

test("页面投影：草稿与发布都写进知识库目录，只写不回读", async () => {
  const { dir, store } = await tempStore();
  const artifacts = path.join(dir, "learning");
  store.artifactsDir = artifacts;
  const page = draftPage(store, { title: "Agent 101", slug: "agent-101", project: "p1", body: "# Agent 101\n\n正文第一版。" });
  const file = path.join(artifacts, "10-knowledge", "agent-101.md");
  assert.equal(fs.existsSync(file), true);
  const first = read(file);
  assert.match(first, /^---\n/);
  assert.match(first, /title: "Agent 101"/);
  assert.match(first, /status: "draft"/);
  assert.match(first, /revision: 1/);
  assert.match(first, /source: continue-learning/);
  assert.match(first, /正文第一版。/);

  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const second = read(file);
  assert.match(second, /status: "published"/);
  // 外部改动不会回流到 state：state 仍是 canonical
  fs.writeFileSync(file, second.replace("正文第一版。", "外部改过的正文"));
  assert.equal(store.publishedPages.get(page.id).body.includes("正文第一版。"), true);
});

test("页面投影：pages.syncFiles=false 与只读模式都不写盘", async () => {
  const { dir, store } = await tempStore();
  const artifacts = path.join(dir, "learning");
  store.artifactsDir = artifacts;
  store.config.pages.syncFiles = false;
  draftPage(store, { title: "No Sync", slug: "no-sync", project: "p1", body: "x" });
  assert.equal(fs.existsSync(path.join(artifacts, "10-knowledge", "no-sync.md")), false);

  store.config.pages.syncFiles = true;
  store.config.readOnly = true;
  assert.equal(syncPageFile(store, { id: "ro", slug: "read-only", title: "RO", body: "y" }), null);
  assert.equal(fs.existsSync(path.join(artifacts, "10-knowledge", "read-only.md")), false);
});

test("页面投影：分桶 index → 00-index，problem 标签 → 30-problems", async () => {
  const { dir, store } = await tempStore();
  store.artifactsDir = path.join(dir, "learning");
  const index = draftPage(store, { title: "Index Page", slug: "index-page", project: "p1", body: "目录", kind: "index" });
  assert.equal(fs.existsSync(path.join(dir, "learning", "00-index", `${index.slug}.md`)), true);
  const problem = draftPage(store, { title: "P 1", slug: "p-1", project: "p1", body: "题", tags: ["problem/array"] });
  assert.equal(fs.existsSync(path.join(dir, "learning", "30-problems", `${problem.slug}.md`)), true);
});

test("obsidianMarkdown：frontmatter 合法、[[wikilink]] 原样保留", () => {
  const md = obsidianMarkdown({
    id: "id-1",
    title: "标题: 带冒号",
    slug: "title-colon",
    kind: "concept",
    project: null,
    status: "draft",
    revision: 2,
    createdAt: "2026-12-11T10:00:00+08:00",
    updatedAt: "2026-12-11T11:00:00+08:00",
    tags: ["a", "b"],
    body: "见 [[other-page]] 与 #tag",
  });
  assert.match(md, /title: "标题: 带冒号"/);
  assert.match(md, /project: ""/);
  assert.match(md, /tags: \["a", "b"\]/);
  assert.match(md, /\[\[other-page\]\]/);
  assert.equal(md.endsWith("\n"), true);
});

test("syncPageFile：没有产物目录时安静返回 null", async () => {
  const { store } = await tempStore();
  store.artifactsDir = null;
  const file = syncPageFile(store, { id: "x", slug: "x", title: "X", body: "y" });
  assert.equal(file, null);
});

test("页面投影：本地图片复制到根 assets 并改写为相对链接（BUG-86）", async () => {
  const { dir, store } = await tempStore();
  const root = path.join(dir, "ws");
  const artifacts = path.join(root, "learning");
  fs.mkdirSync(path.join(root, "media"), { recursive: true });
  fs.writeFileSync(path.join(root, "media", "loop.svg"), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  store.artifactsDir = artifacts;
  store.workspaces.set("p1", { dir: root });
  draftPage(store, {
    title: "图示页",
    slug: "diagram",
    project: "p1",
    body: "# 图示\n\n![](media/loop.svg)\n\n远程 ![](https://example.com/x.png)",
  });
  const text = read(path.join(artifacts, "10-knowledge", "diagram.md"));
  assert.match(text, /!\[\]\(\.\.\/assets\/loop\.svg\)/);
  assert.match(text, /https:\/\/example\.com\/x\.png/);
  assert.equal(fs.existsSync(path.join(artifacts, "assets", "loop.svg")), true);
});

test("页面导出：统一按桶落盘，图片一并复制到导出目录（BUG-86）", async () => {
  const { dir, store } = await tempStore();
  const root = path.join(dir, "ws");
  fs.mkdirSync(path.join(root, "media"), { recursive: true });
  fs.writeFileSync(path.join(root, "media", "loop.svg"), "<svg/>");
  store.artifactsDir = path.join(root, "learning");
  store.workspaces.set("p1", { dir: root });
  const page = draftPage(store, {
    title: "导出页",
    slug: "exported",
    project: "p1",
    body: "![](media/loop.svg)",
  });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const target = path.join(dir, "out");
  exportPages(store, { dir: target, project: "p1" });
  assert.match(read(path.join(target, "10-knowledge", "exported.md")), /!\[\]\(\.\.\/assets\/loop\.svg\)/);
  assert.equal(fs.existsSync(path.join(target, "assets", "loop.svg")), true);
});

test("面板导出：md 里的图片落地到导出目录并改写（BUG-86）", async () => {
  const { dir, store } = await tempStore();
  const root = path.join(dir, "ws");
  fs.mkdirSync(path.join(root, "media"), { recursive: true });
  fs.writeFileSync(path.join(root, "media", "loop.svg"), "<svg/>");
  store.artifactsDir = path.join(root, "learning");
  store.workspaces.set("p1", { dir: root });
  const page = draftPage(store, {
    title: "面板导出页",
    slug: "panel-export",
    project: "p1",
    body: `![](${path.join(root, "media", "loop.svg")})`,
  });
  const out = path.join(dir, "pages");
  const file = writePageExport(store, page, out);
  assert.equal(file, path.join(out, "panel-export.md"));
  assert.match(read(file), /!\[\]\(assets\/loop\.svg\)/);
  assert.equal(fs.existsSync(path.join(out, "assets", "loop.svg")), true);
});

test("页面导出：merge 模式跳过已存在文件、补写缺失文件", async () => {
  const { dir, store } = await tempStore();
  const target = path.join(dir, "bundle");
  fs.mkdirSync(path.join(target, "10-knowledge"), { recursive: true });
  fs.writeFileSync(path.join(target, "10-knowledge", "keep.md"), "keep");
  const drafted = draftPage(store, { title: "导出页", slug: "export-me", project: "p1", body: "正文" });
  reviewPage(store, { id: drafted.id, action: "publish", confirm: true });
  const result = exportPages(store, { dir: target, project: "p1", merge: true });
  assert.equal(fs.readFileSync(path.join(target, "10-knowledge", "keep.md"), "utf8"), "keep");
  assert.equal(result.files.includes("export-me"), true);
  assert.equal(fs.existsSync(path.join(target, "index.md")), true);
});
