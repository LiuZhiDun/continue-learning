import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue, DEFAULT_CONFIG } from "../src/core/config.mjs";
import { tempStore } from "./helpers.mjs";

test("工作区绑定持久化并可按项目读取", async () => {
  const { dir, store } = await tempStore();
  store.bindWorkspace({ project: "demo-project", dir: "E:\\projects\\demo-project" });
  assert.equal(store.workspaceFor("demo-project"), "E:\\projects\\demo-project");
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.workspaceFor("demo-project"), "E:\\projects\\demo-project");
  assert.equal(reloaded.workspaceFor("nope"), null);
});

test("已移除的 project.subdir 不再是可配置键", async () => {
  const { store } = await tempStore();
  assert.equal("subdir" in DEFAULT_CONFIG.project, false);
  assert.throws(() => setConfigValue(store, { key: "project.subdir", value: "学习资料" }), /未知配置键/);
});

test("会话绑定与最近项目回退", async () => {
  const { store } = await tempStore();
  store.bindScope({ sessionId: "s1", project: "demo-project" });
  store.bindScope({ sessionId: "s2", project: "demo-project-2" });
  assert.equal(store.scopeProject("s1"), "demo-project");
  assert.equal(store.recentProject(), "demo-project-2");
});

test("workspace 绑定可带源码目录", async () => {
  const { dir, store } = await tempStore();
  store.bindWorkspace({ project: "demo-project", dir: "E:\\learn\\demo-project", source: "E:\\projects\\demo-project" });
  const entry = store.workspaceEntry("demo-project");
  assert.equal(entry.dir, "E:\\learn\\demo-project");
  assert.equal(entry.source, "E:\\projects\\demo-project");
  const reloaded = await openStore(dir, { fsync: false });
  assert.deepEqual(reloaded.workspaceEntry("demo-project"), { dir: "E:\\learn\\demo-project", source: "E:\\projects\\demo-project" });
});

test("页面按桶导出（split + merge 跳过已存在）", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const page = draftPage(store, { title: "RAG 检索", project: "p1", body: "离线建库" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const target = await import("node:fs").then((m) => m.mkdtempSync("/tmp/cl-export-"));
  const first = exportPages(store, { dir: target, project: "p1", split: true, merge: true });
  assert.equal(first.pages, 1);
  assert.ok(first.files[0]);
  const { existsSync } = await import("node:fs");
  assert.ok(existsSync(`${target}/10-knowledge/${page.slug}.md`));
  const second = exportPages(store, { dir: target, project: "p1", split: true, merge: true });
  assert.equal(second.pages, 0);
  assert.equal(second.skipped.length, 1);
});

test("最近活动提示只写一次、可读回、readOnly 不写", async () => {
  const { store } = await tempStore();
  store.recordActivity("demo-project");
  const hint = store.readActivity();
  assert.equal(hint.project, "demo-project");
  assert.ok(typeof hint.at === "string" && hint.at.length >= 10);
  store.recordActivity("default");
  assert.equal(store.readActivity().project, "demo-project");
  store.config.readOnly = true;
  store.recordActivity("other");
  assert.equal(store.readActivity().project, "demo-project");
});
