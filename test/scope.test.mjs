import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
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
