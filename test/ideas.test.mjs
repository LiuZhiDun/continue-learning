import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { addIdea, deleteIdea, listIdeas, updateIdea } from "../src/core/ideas.mjs";
import { draftPage, pageRevisions } from "../src/core/pages.mjs";
import { tempStore } from "./helpers.mjs";

test("ideas：追加、工作区全量可见、改状态", async () => {
  const { store } = await tempStore();
  const a = addIdea(store, { title: "背景图应该整张铺底", body: "用 blob 会导致重复加载", project: "p", tags: ["ui"] });
  addIdea(store, { title: "另一个想法", project: "q" });
  assert.equal(listIdeas(store, { project: "p" }).length, 2, "显式旧标签不隐藏其他来源");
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

test("ideas：删除写墓碑并从列表隐藏（append-only）", async () => {
  const { store } = await tempStore();
  const a = addIdea(store, { title: "旧想法", body: "待删", project: "p" });
  const b = addIdea(store, { title: "留下的想法", body: "保留", project: "p" });
  const deleted = deleteIdea(store, { id: a.id });
  assert.equal(deleted.id, a.id);
  assert.ok(deleted.deletedAt);
  assert.deepEqual(listIdeas(store, { project: "p" }).map((idea) => idea.id), [b.id]);
  const lines = fs.readFileSync(path.join(store.dir, "ideas.jsonl"), "utf8").trim().split("\n");
  assert.equal(lines.length, 3);
  assert.equal(JSON.parse(lines[2]).type, "idea_deleted");
  assert.equal(JSON.parse(lines[2]).id, a.id);
  assert.throws(() => deleteIdea(store, { id: a.id }), /不存在/);
  assert.throws(() => updateIdea(store, { id: a.id, status: "done" }), /不存在/);
  assert.throws(() => deleteIdea(store, { id: " " }), /需要提供 id/);
  const c = addIdea(store, { title: "旧想法", body: "待删", project: "p" });
  assert.notEqual(c.id, a.id);
});
