import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  readGlobal, setGlobalValue, readLastProject, rememberLastProject,
  saveGlobalBackground, readGlobalBackground, clearGlobalBackground, globalDir,
  getWorkspaceEnabled, setWorkspaceEnabled,
} from "../src/core/global.mjs";

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-global-"));
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = dir;
  return dir;
}

test("全局目录只存 global.json，默认外观为 auto", () => {
  const dir = tempDir();
  const global = readGlobal();
  assert.equal(global.appearance.theme, "auto");
  assert.equal(fs.existsSync(path.join(dir, "global.json")), false, "读取不应凭空创建文件");
});

test("setGlobalValue 写入 appearance 并落盘", () => {
  const dir = tempDir();
  setGlobalValue("appearance.theme", "bluehour");
  assert.equal(setGlobalValue("appearance.mode", "dark").appearance.theme, "bluehour");
  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, "global.json"), "utf8"));
  assert.equal(onDisk.appearance.theme, "bluehour");
  assert.equal(onDisk.appearance.mode, "dark");
});

test("旧版 shared.json 外观迁移，ui-state.json 最近项目不再迁移", () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, "shared.json"), JSON.stringify({ ui: { theme: "snow", veil: 30 } }));
  fs.writeFileSync(path.join(dir, "ui-state.json"), JSON.stringify({ project: "demo-project", at: new Date().toISOString() }));
  const global = readGlobal();
  assert.equal(global.appearance.theme, "snow");
  assert.equal(global.appearance.veil, 30);
  assert.equal(readLastProject(), null);
  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, "global.json"), "utf8"));
  assert.equal(onDisk.appearance.theme, "snow");
});

test("最近项目不再跨工作区记忆，旧接口只安全降级", () => {
  tempDir();
  assert.equal(rememberLastProject("demo-project", { now: new Date("2026-12-01T00:00:00Z") }), false);
  assert.equal(readLastProject({ now: new Date("2026-12-10T00:00:00Z") }), null);
  assert.equal(readLastProject({ now: new Date("2027-02-01T00:00:00Z") }), null);
  assert.equal(readGlobal().display?.lastProject, undefined);
});

test("背景图存在全局目录并可清除", () => {
  tempDir();
  assert.equal(readGlobalBackground(), null);
  const saved = saveGlobalBackground(Buffer.from([1, 2, 3]), "image/png");
  assert.equal(saved.bytes, 3);
  assert.equal(readGlobalBackground().bytes?.length ?? readGlobalBackground().buffer.length, 3);
  clearGlobalBackground();
  assert.equal(readGlobalBackground(), null);
  assert.equal(fs.existsSync(path.join(globalDir(), "background.bin")), false);
});

test("工作区启停登记在全局，默认 undefined", () => {
  tempDir();
  assert.equal(getWorkspaceEnabled("/tmp/proj-a"), undefined);
  setWorkspaceEnabled("/tmp/proj-a", false);
  assert.equal(getWorkspaceEnabled("/tmp/proj-a"), false);
  setWorkspaceEnabled("/tmp/proj-a", true);
  assert.equal(getWorkspaceEnabled("/tmp/proj-a"), true);
  assert.equal(getWorkspaceEnabled("/tmp/proj-b"), undefined, "登记按工作区隔离");
});

test("工作区启停登记不碰学习数据文件", () => {
  const dir = tempDir();
  setWorkspaceEnabled("/tmp/proj-c", true);
  const files = fs.readdirSync(dir);
  assert.deepEqual(files.sort(), ["global.json"]);
  assert.equal(getWorkspaceEnabled("/tmp/proj-c"), true);
});
