import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveStateDir, ensureStateDir, defaultArtifactsDir, globalStateDir, MARKER } from "../src/core/config.mjs";

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-state-"));
}

test("工作区标记目录即状态目录", () => {
  const cwd = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, env: {} });
  assert.equal(dir, path.join(cwd, MARKER));
});

test("无标记时回落到全局目录", () => {
  const cwd = tmp();
  const dir = resolveStateDir({ cwd, env: {} });
  assert.equal(dir, globalStateDir());
});

test("显式 stateDir 优先于标记", () => {
  const cwd = tmp();
  const explicit = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, env: { CONTINUE_LEARNING_STATE_DIR: explicit } });
  assert.equal(dir, explicit);
});

test("本地化时学习产物在状态目录的 learning/ 下", () => {
  const cwd = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, env: {} });
  assert.equal(defaultArtifactsDir(dir), path.join(dir, "learning"));
  assert.equal(defaultArtifactsDir(path.join(tmp(), ".continue-learning-global")), null);
});

test("首次使用时初始化工作区标记且只建一次", () => {
  const cwd = tmp();
  assert.equal(resolveStateDir({ cwd, env: {} }), globalStateDir());
  const dir = ensureStateDir(cwd);
  assert.equal(dir, path.join(cwd, MARKER));
  assert.ok(fs.statSync(dir).isDirectory());
  const again = ensureStateDir(cwd);
  assert.equal(again, dir);
  assert.equal(resolveStateDir({ cwd, env: {} }), dir);
});

test("学习产物位置可选", () => {
  const cwd = tmp();
  const state = ensureStateDir(cwd);
  assert.equal(defaultArtifactsDir(state, {}), path.join(state, "learning"));
  assert.equal(defaultArtifactsDir(state, { project: { artifacts: "workspace" } }), path.join(cwd, "learning"));
  assert.equal(defaultArtifactsDir(state, { project: { artifacts: "root" } }), cwd);
  assert.equal(defaultArtifactsDir(state, { project: { artifactsDir: "~/learn/demo" } }), path.join(os.homedir(), "learn/demo"));
});
