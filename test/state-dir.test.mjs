import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveStateDir, ensureStateDir, defaultArtifactsDir, MARKER } from "../src/core/config.mjs";

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-state-"));
}

test("工作区标记目录即状态目录", () => {
  const cwd = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, env: {} });
  assert.equal(dir, path.join(cwd, MARKER));
});

test("无标记时不回落全局目录", () => {
  const cwd = tmp();
  assert.equal(resolveStateDir({ cwd, env: {} }), null);
});

test("显式 stateDir 优先于标记", () => {
  const cwd = tmp();
  const explicit = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, env: { CONTINUE_LEARNING_STATE_DIR: explicit } });
  assert.equal(dir, explicit);
});

test("本地化时知识库产物在工作区 learning/ 下（不再写入隐藏状态目录）", () => {
  const cwd = tmp();
  fs.mkdirSync(path.join(cwd, MARKER));
  const dir = resolveStateDir({ cwd, env: {} });
  assert.equal(defaultArtifactsDir(dir), path.join(cwd, "learning"));
  assert.equal(fs.existsSync(path.join(dir, "learning")), false, "不应再写入 <状态目录>/learning/");
  assert.equal(defaultArtifactsDir(path.join(tmp(), ".continue-learning-global")), null);
  assert.equal(defaultArtifactsDir(path.join(os.homedir(), ".continue-learning")), null, "主目录不作为工作区派生");
});

test("首次使用时初始化工作区标记且只建一次", () => {
  const cwd = tmp();
  assert.equal(resolveStateDir({ cwd, env: {} }), null);
  const dir = ensureStateDir(cwd);
  assert.equal(dir, path.join(cwd, MARKER));
  assert.ok(fs.statSync(dir).isDirectory());
  const again = ensureStateDir(cwd);
  assert.equal(again, dir);
  assert.equal(resolveStateDir({ cwd, env: {} }), dir);
});

test("知识库产物目录优先级：用户设置 > 工作区 learning/ > 工作区根", () => {
  const cwd = tmp();
  const state = ensureStateDir(cwd);
  assert.equal(defaultArtifactsDir(state, {}), path.join(cwd, "learning"));
  // 旧 project.artifacts 模式键已被移除，不再影响解析。
  assert.equal(defaultArtifactsDir(state, { project: { artifacts: "root" } }), path.join(cwd, "learning"));
  assert.equal(defaultArtifactsDir(state, { project: { artifacts: "workspace" } }), path.join(cwd, "learning"));
  // 显式用户设置优先于工作区默认。
  assert.equal(defaultArtifactsDir(state, { project: { artifactsDir: "~/learn/demo" } }), path.join(os.homedir(), "learn/demo"));
  const explicit = path.join(tmp(), "explicit-learning");
  assert.equal(defaultArtifactsDir(state, { project: { artifactsDir: explicit } }), explicit);
  // 工作区根已有知识库结构且不存在 learning/ 时落工作区根。
  const rootCwd = tmp();
  const rootState = ensureStateDir(rootCwd);
  fs.mkdirSync(path.join(rootCwd, "10-knowledge"));
  assert.equal(defaultArtifactsDir(rootState, {}), rootCwd);
  // 工作区已有 learning/ 时优先于工作区根。
  fs.mkdirSync(path.join(rootCwd, "learning"));
  assert.equal(defaultArtifactsDir(rootState, {}), path.join(rootCwd, "learning"));
  assert.equal(defaultArtifactsDir(rootState, { project: { artifactsDir: explicit } }), explicit);
});

test("统一目录入口：host 导出不再回退工作区根，旧协议文案已移除", () => {
  const src = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.match(src, /const dir = store\.artifactsDir \?\? null;/);
  assert.doesNotMatch(src, /entry\?\.dir \?\? defaultArtifactsDir/);
  assert.match(src, /setConfigValue\(store, \{ key: "project\.artifactsDir", value: explicitDir \}\)/);
  const start = src.indexOf("const PROMPT_TEXT");
  const end = src.indexOf("const SETTINGS_KEYS");
  const protocol = src.slice(start, end);
  assert.doesNotMatch(protocol, /project\.artifacts 决定/);
  assert.doesNotMatch(protocol, /状态目录下的 learning/);
  assert.doesNotMatch(protocol, /\.continue-learning\/learning\//);
});
