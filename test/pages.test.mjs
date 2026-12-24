import test from "node:test";
import assert from "node:assert/strict";
import { parseLinks, appendNoteToKnowledge, draftPage, findPageByContent, getPage, listPages, mergePages, reviewPage, backlinks, resolveLinks, pageMarkdown, pageRevisions } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { WORKSPACE_PROJECT_KEY } from "../src/contracts.mjs";

test("起草 → 发布需确认 → 发布后可搜到", async () => {
  const { store } = await tempStore();
  const draft = draftPage(store, { title: "RAG 是怎么工作的", project: "p1", body: "离线建库，在线检索。" });
  assert.equal(draft.status, "draft");
  assert.equal(draft.slug, "rag"); // 中文被去掉，只剩 ASCII
  assert.throws(() => reviewPage(store, { id: draft.id, action: "publish" }), /E_VALIDATE/);
  reviewPage(store, { id: draft.id, action: "publish", confirm: true });
  const page = getPage(store, { id: draft.id });
  assert.equal(page.status, "published");
  const found = listPages(store, { query: "离线" });
  assert.equal(found.total, 1);
});

test("中文标题自动得到稳定 slug；整个工作区共享唯一 slug 命名空间", async () => {
  const { store } = await tempStore();
  // 中文标题不再报错：ASCII 弱 slug 退化为稳定短哈希，同一标题永远同一个 slug。
  const zh = draftPage(store, { title: "中文标题", project: "p1", body: "x" });
  assert.match(zh.slug, /^p-[0-9a-f]{8}$/);
  assert.throws(() => draftPage(store, { title: "中文标题", project: "p1", body: "y" }), /E_CONFLICT/);
  const a = draftPage(store, { title: "A", slug: "rag", project: "p1", body: "1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  assert.throws(
    () => draftPage(store, { title: "B", slug: "rag", project: "p1", body: "2" }),
    /E_CONFLICT/,
  );
  // 旧标签只作历史来源，不再获得第二套 slug 命名空间。
  assert.throws(
    () => draftPage(store, { title: "C", slug: "rag", project: "p2", body: "3" }),
    /E_CONFLICT/,
  );
});

test("草稿每写一次修订号递增（BUG-4）", async () => {
  const { store } = await tempStore();
  const first = draftPage(store, { title: "修订号递增", slug: "d4", body: "第一版正文", project: "p4" });
  assert.equal(first.revision, 1);
  const second = draftPage(store, { id: first.id, title: "修订号递增", body: "第二版正文多了几个字", project: "p4" });
  assert.equal(second.revision, 2);
  assert.deepEqual(pageRevisions(store, first.id, 10).map((row) => row.revision), [1]);
  const third = draftPage(store, { id: first.id, title: "修订号递增", body: "第三版正文", project: "p4" });
  assert.equal(third.revision, 3);
  assert.deepEqual(pageRevisions(store, first.id, 10).map((row) => row.revision), [2, 1]); // BUG-82：最近版本在前
});

test("修订草稿替换旧草稿、驳回后可再改", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "A", slug: "a", project: "p1", body: "v1" });
  const b = draftPage(store, { id: a.id, title: "A", project: "p1", body: "v2" });
  assert.equal(getPage(store, { id: a.id }).body, "v2");
  assert.equal(b.revision, 2);
  reviewPage(store, { id: a.id, action: "reject", confirm: true });
  assert.equal(getPage(store, { id: a.id }).hasDraft, false);
  // 驳回的草稿也占修订号：再起草接续递增，不回到 1（BUG-4 口径）。
  const c = draftPage(store, { id: a.id, title: "A", project: "p1", body: "v3" });
  assert.equal(c.revision, 3);
});

test("合并页面：正文并入、mergedFrom 记血缘、原页保留", async () => {
  const { store } = await tempStore();
  const from = draftPage(store, { title: "旧页", slug: "old", project: "p1", body: "旧内容" });
  const into = draftPage(store, { title: "主页面", slug: "main", project: "p1", body: "主内容" });
  reviewPage(store, { id: from.id, action: "publish", confirm: true });
  reviewPage(store, { id: into.id, action: "publish", confirm: true });
  assert.throws(() => mergePages(store, { fromId: from.id, intoId: into.id }), /E_VALIDATE/);
  const merged = mergePages(store, { fromId: from.id, intoId: into.id, confirm: true });
  assert.deepEqual(merged.mergedFrom, [from.id]);
  const page = getPage(store, { id: into.id });
  assert.match(page.body, /旧内容/);
  assert.ok(getPage(store, { id: from.id }).status === "published");
});

test("链接与反向链接由正文派生", async () => {
  const { store } = await tempStore();
  const target = draftPage(store, { title: "Target", slug: "target", project: "p1", body: "目标页" });
  const source = draftPage(store, { title: "Source", slug: "source", project: "p1", body: "见 [[target]]" });
  reviewPage(store, { id: target.id, action: "publish", confirm: true });
  reviewPage(store, { id: source.id, action: "publish", confirm: true });
  const page = getPage(store, { id: target.id });
  assert.deepEqual(backlinks(store, page), [{ id: source.id, slug: "source", title: "Source" }]);
  const links = resolveLinks(store, getPage(store, { id: source.id }));
  assert.equal(links[0].pageId, target.id);
});

test("删除是墓碑：不再出现在发布列表", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "A", slug: "a", project: "p1", body: "x" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  reviewPage(store, { id: a.id, action: "delete", confirm: true });
  assert.equal(listPages(store, {}).total, 0);
  assert.throws(() => getPage(store, { id: a.id }), /E_NOT_FOUND/);
}, );

test("pageMarkdown 生成 Obsidian 兼容的 frontmatter 与正文", () => {
  const md = pageMarkdown({
    title: "Agent 是什么",
    project: "demo-project",
    tags: ["概念", "agent"],
    updatedAt: "2026-12-11T11:58:00+08:00",
    body: "- 一句话：LLM + 工具 + 循环\n- 见 [[agent-loop]]",
  });
  assert.equal(md.split("\n")[0], "---");
  assert.match(md, /^title: Agent 是什么$/m);
  assert.match(md, /^project: demo-project$/m);
  assert.match(md, /^tags: \[概念, agent\]$/m);
  assert.match(md, /^updated: 2026-12-11$/m);
  assert.ok(md.includes("[[agent-loop]]"));
});

test("slug 唯一：同项目草稿也占用 slug；按 slug 查询优先已发布", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "A", slug: "dup", project: "p1", body: "v1" });
  assert.throws(
    () => draftPage(store, { title: "B", slug: "dup", project: "p1", body: "v2" }),
    /E_CONFLICT/,
  );
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  draftPage(store, { id: a.id, title: "A", project: "p1", body: "v2" });
  const found = getPage(store, { slug: "dup", project: "p1" });
  assert.equal(found.status, "published");
  assert.equal(found.body, "v1");
});

test("findPageByContent：工作区同标题同正文可定位，历史标签不妨碍幂等", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "X", slug: "x", project: "p1", body: "同一段" });
  assert.equal(findPageByContent(store, { project: "p1", title: "X", body: "同一段" }).id, a.id);
  assert.equal(findPageByContent(store, { project: "p2", title: "X", body: "同一段" }).id, a.id);
});

test("修订已有页面时省略 project 不会把项目冲成 null（BUG-46）", async () => {
  const { store } = await tempStore();
  const created = draftPage(store, { title: "r46", body: "一", project: "proj-a" });
  const revised = draftPage(store, { id: created.id, title: "r46", body: "二" });
  assert.equal(revised.project, WORKSPACE_PROJECT_KEY);
  assert.equal(getPage(store, { id: created.id }).project, WORKSPACE_PROJECT_KEY);
  reviewPage(store, { id: created.id, action: "publish", confirm: true });
  const published = listPages(store, { project: "proj-a" }).items[0];
  assert.equal(published.project, WORKSPACE_PROJECT_KEY);
});


test("BUG-99 回归：parseLinks 忽略行内代码与围栏代码块里的 [[...]] 示例", async () => {
  assert.deepEqual(parseLinks("先读 [[runtimegate-42-tools]]，代码里的 `[[slug]]` 不算链接"), ["runtimegate-42-tools"]);
  assert.deepEqual(parseLinks("```\n[[fake-a]]\n```\n正文 [[real-b]]"), ["real-b"]);
});

test("appendNoteToKnowledge：笔记默认追加到知识库页草稿《学习笔记》", async () => {
  const { store } = await tempStore();
  const first = appendNoteToKnowledge(store, { text: "module1 已验收，3 题待建卡", project: "p1", at: "2026-12-15T10:00:00" });
  assert.equal(first.title, "学习笔记");
  assert.equal(first.slug, "learning-notes");
  assert.equal(first.status, "draft");
  const second = appendNoteToKnowledge(store, { text: "第二条笔记", project: "p1", at: "2026-12-15T11:30:00" });
  assert.equal(second.id, first.id, "同一项目复用同一页，不新建重复页");
  const page = getPage(store, { id: first.id });
  assert.match(page.body, /## 2026-12-15 10:00/);
  assert.match(page.body, /module1 已验收，3 题待建卡/);
  assert.match(page.body, /## 2026-12-15 11:30/);
  assert.match(page.body, /第二条笔记/);
  // 单工作区：旧 project 字符串只作来源标记，笔记仍进入同一工作区页，不再拆成两页。
  const other = appendNoteToKnowledge(store, { text: "别的项目笔记", project: "p2", at: "2026-12-15T12:00:00" });
  assert.equal(other.id, first.id, "当前工作区复用同一页《学习笔记》");
  assert.match(getPage(store, { id: other.id }).body, /module1/);
  assert.match(getPage(store, { id: other.id }).body, /别的项目笔记/);
  // 只读拒绝
  const { store: ro } = await tempStore();
  setConfigValue(ro, { key: "readOnly", value: true, confirm: true });
  assert.throws(() => appendNoteToKnowledge(ro, { text: "x", project: "p1" }), /E_READ_ONLY|只读/);
});
