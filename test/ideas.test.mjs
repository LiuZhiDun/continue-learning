import test from "node:test";
import assert from "node:assert/strict";
import { addIdea, listIdeas, updateIdea } from "../src/core/ideas.mjs";
import { draftPage, pageRevisions } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";

test("ideas：追加、过滤、改状态", async () => {
  const { store } = await tempStore();
  const a = addIdea(store, { title: "背景图应该整张铺底", body: "用 blob 会导致重复加载", project: "p", tags: ["ui"] });
  addIdea(store, { title: "另一个想法", project: "q" });
  assert.equal(listIdeas(store, { project: "p" }).length, 1);
  assert.equal(listIdeas(store).length, 2);
  const updated = updateIdea(store, { id: a.id, status: "verified" });
  assert.equal(updated.status, "verified");
  assert.equal(listIdeas(store, { project: "p", status: "verified" }).length, 1);
  assert.throws(() => updateIdea(store, { id: a.id, status: "maybe" }), /status 只能是/);
  assert.throws(() => updateIdea(store, { id: "nope", status: "done" }), /不存在/);
});

test("pages：更新时留下修订记录", async () => {
  const { store } = await tempStore();
  const first = draftPage(store, { title: "概念页", slug: "concept", body: "第一版", project: "p" });
  draftPage(store, { id: first.id, title: "概念页", slug: "concept", body: "第二版", project: "p" });
  const revisions = pageRevisions(store, first.id);
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].revision, 1);
  assert.equal(revisions[0].body, "第一版");
});

test("ideas：相同标题+正文不重复记（幂等）", async () => {
  const { store } = await tempStore();
  const a = addIdea(store, { title: "同一个想法", body: "同内容", project: "p" });
  const b = addIdea(store, { title: "同一个想法", body: "同内容", project: "p" });
  assert.equal(b.id, a.id);
  assert.equal(b.deduped, true);
  assert.equal(listIdeas(store).length, 1);
});
