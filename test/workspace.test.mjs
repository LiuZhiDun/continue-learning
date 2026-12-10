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
