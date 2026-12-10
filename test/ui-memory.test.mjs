import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { lastProject, rememberProject, uiMemoryPath } from "../src/core/ui-memory.mjs";

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-ui-memory-"));
}

test("rememberProject 写入后 lastProject 能读回", () => {
  const home = tempHome();
  assert.equal(lastProject({ home }), null);
  assert.equal(rememberProject("hot100", { home }), true);
  assert.equal(lastProject({ home }), "hot100");
});

test("lastProject 过期后返回 null", () => {
  const home = tempHome();
  rememberProject("hot100", { home, now: new Date("2026-12-01T00:00:00Z") });
  assert.equal(lastProject({ home, now: new Date("2026-12-10T00:00:00Z") }), "hot100");
  assert.equal(lastProject({ home, now: new Date("2027-02-01T00:00:00Z") }), null);
});

test("空项目名不写入", () => {
  const home = tempHome();
  assert.equal(rememberProject("  ", { home }), false);
  assert.equal(fs.existsSync(uiMemoryPath({ home })), false);
});
