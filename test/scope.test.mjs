import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { tempStore } from "./helpers.mjs";

test("会话→项目绑定持久化并重放", async () => {
  const { dir, store } = await tempStore();
  store.bindScope({ sessionId: "s1", project: "AgentKnowledgesTestCL" });
  store.bindScope({ sessionId: "s1", project: "AgentKnowledgesTestCL" });
  store.bindScope({ sessionId: "s2", project: "hot100" });
  assert.equal(store.scopeProject("s1"), "AgentKnowledgesTestCL");

  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.scopeProject("s1"), "AgentKnowledgesTestCL");
  assert.equal(reloaded.scopeProject("s2"), "hot100");
  assert.equal(reloaded.scopeProject("missing"), null);
  assert.equal(fs.readFileSync(reloaded.scopePath, "utf8").trim().split("\n").length, 2);
});

test("非法绑定被拒绝", async () => {
  const { store } = await tempStore();
  assert.throws(() => store.bindScope({ sessionId: "", project: "p" }), /sessionId/);
  assert.throws(() => store.bindScope({ sessionId: "s", project: "" }), /project/);
});

test("会话绑定按工作区隔离：换工作区后不沿用（BUG-48）", async () => {
  const a = await tempStore();
  a.store.bindScope({ sessionId: "s-cross", project: "AgentKnowledgesTestCL" });
  assert.equal(a.store.scopeProject("s-cross"), "AgentKnowledgesTestCL", "同一工作区内仍可读到绑定");

  const b = await tempStore();
  b.store.bindScope({ sessionId: "s-other", project: "continue-learning" });
  assert.equal(b.store.scopeProject("s-cross"), null, "别的工作区绑定的会话不应该在这里生效");
  assert.equal(b.store.scopeProject("s-other"), "continue-learning");
});

test("旧的无目录绑定不生效（BUG-48）", async () => {
  const { dir } = await tempStore();
  fs.writeFileSync(
    path.join(dir, "scope.jsonl"),
    JSON.stringify({ v: 1, type: "scope_bound", at: "2026-12-11T00:00:00+08:00", data: { sessionId: "legacy", project: "AgentKnowledgesTestCL" } }) + "\n",
  );
  const store = await openStore(dir, { fsync: false });
  assert.equal(store.scopeProject("legacy"), null);
});
