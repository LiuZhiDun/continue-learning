import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWorkspaceCwd, resolveWorkspaceTarget } from "../src/core/workspace-resolve.mjs";

const registry = {
  "/w/a": { enabled: true },
  "/w/b": { enabled: false },
};

test("cwd 指向状态目录时还原成工作区根", () => {
  assert.equal(normalizeWorkspaceCwd("/w/a/.continue-learning"), "/w/a");
  assert.equal(normalizeWorkspaceCwd("/w/a/.continue-learning/"), "/w/a");
  assert.equal(normalizeWorkspaceCwd("/w/a"), "/w/a");
  assert.equal(normalizeWorkspaceCwd("  "), null);
  assert.equal(normalizeWorkspaceCwd(null), null);
});

test("没有绑定：按 cwd 判定启用状态", () => {
  assert.deepEqual(resolveWorkspaceTarget({ rawCwd: "/w/a", registry }), { dir: "/w/a", enabled: true, reason: "cwd" });
  assert.deepEqual(resolveWorkspaceTarget({ rawCwd: "/w/b", registry }), { dir: "/w/b", enabled: false, reason: "cwd" });
  assert.equal(resolveWorkspaceTarget({ registry }), null);
});

test("有绑定且没有 cwd：用绑定的工作区", () => {
  assert.deepEqual(resolveWorkspaceTarget({ boundDir: "/w/a", registry }), { dir: "/w/a", enabled: true, reason: "bound" });
});

test("绑定工作区被显式关闭时以关闭为准", () => {
  assert.deepEqual(resolveWorkspaceTarget({ rawCwd: "/w/b", boundDir: "/w/b", registry }), { dir: "/w/b", enabled: false, reason: "closed" });
});

test("cwd 指向别的工作区时绑定优先（不再各说各话）", () => {
  const out = resolveWorkspaceTarget({ rawCwd: "/w/b", boundDir: "/w/a", registry });
  assert.deepEqual(out, { dir: "/w/a", enabled: true, reason: "bound-over-cwd" });
  assert.equal(out.dir, "/w/a");
});

test("cwd 是状态目录也能和绑定对上", () => {
  const out = resolveWorkspaceTarget({ rawCwd: "/w/a/.continue-learning", boundDir: "/w/a", registry });
  assert.equal(out.reason, "bound");
  assert.equal(out.dir, "/w/a");
});
