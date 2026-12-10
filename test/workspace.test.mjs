import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue, DEFAULT_CONFIG } from "../src/core/config.mjs";
import { tempStore } from "./helpers.mjs";

test("工作区绑定持久化并可按项目读取", async () => {
  const { dir, store } = await tempStore();
  store.bindWorkspace({ project: "hot100", dir: "E:\\projects\\hot100" });
  assert.equal(store.workspaceFor("hot100"), "E:\\projects\\hot100");
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.workspaceFor("hot100"), "E:\\projects\\hot100");
  assert.equal(reloaded.workspaceFor("nope"), null);
});

test("project.subdir 可配置且拒绝路径分隔符", async () => {
  const { store } = await tempStore();
  assert.equal(DEFAULT_CONFIG.project.subdir, ".learning");
  setConfigValue(store, { key: "project.subdir", value: "学习资料" });
  assert.equal(store.config.project.subdir, "学习资料");
  assert.throws(() => setConfigValue(store, { key: "project.subdir", value: "a/b" }), /路径分隔符/);
  assert.throws(() => setConfigValue(store, { key: "project.subdir", value: ".." }), /路径分隔符/);
});

test("会话绑定与最近项目回退", async () => {
  const { store } = await tempStore();
  store.bindScope({ sessionId: "s1", project: "hot100" });
  store.bindScope({ sessionId: "s2", project: "cognition-unlimited" });
  assert.equal(store.scopeProject("s1"), "hot100");
  assert.equal(store.recentProject(), "cognition-unlimited");
});

test("workspace 绑定可带源码目录", async () => {
  const { dir, store } = await tempStore();
  store.bindWorkspace({ project: "hot100", dir: "E:\\learn\\hot100", source: "E:\\projects\\hot100" });
  const entry = store.workspaceEntry("hot100");
  assert.equal(entry.dir, "E:\\learn\\hot100");
  assert.equal(entry.source, "E:\\projects\\hot100");
  const reloaded = await openStore(dir, { fsync: false });
  assert.deepEqual(reloaded.workspaceEntry("hot100"), { dir: "E:\\learn\\hot100", source: "E:\\projects\\hot100" });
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
  store.recordActivity("hot100");
  const hint = store.readActivity();
  assert.equal(hint.project, "hot100");
  assert.ok(typeof hint.at === "string" && hint.at.length >= 10);
  store.recordActivity("default");
  assert.equal(store.readActivity().project, "hot100");
  store.config.readOnly = true;
  store.recordActivity("other");
  assert.equal(store.readActivity().project, "hot100");
});
