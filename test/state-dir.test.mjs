import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveStateDir, defaultArtifactsDir, MARKER } from "../src/core/config.mjs";

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-state-"));
}

test("工作区标记目录即状态目录", () => {
  const cwd = tmp();
  const home = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, homedir: home, env: {} });
  assert.equal(dir, path.join(cwd, MARKER));
});

test("无标记时回退全局目录", () => {
  const cwd = tmp();
  const home = tmp();
  const dir = resolveStateDir({ cwd, homedir: home, env: {} });
  assert.equal(dir, path.join(home, ".continue-learning"));
});

test("显式 stateDir 优先于标记", () => {
  const cwd = tmp();
  const home = tmp();
  const explicit = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, homedir: home, env: { CONTINUE_LEARNING_STATE_DIR: explicit } });
  assert.equal(dir, explicit);
});

test("本地化时学习产物在状态目录的 learning/ 下", () => {
  const cwd = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, homedir: tmp(), env: {} });
  assert.equal(defaultArtifactsDir(dir), path.join(dir, "learning"));
  assert.equal(defaultArtifactsDir(path.join(tmp(), ".continue-learning-global")), null);
});
