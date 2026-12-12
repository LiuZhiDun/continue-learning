import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  getSessionToggle, setSessionToggle, clearSessionToggle, readGlobal,
} from "../src/core/global.mjs";

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-session-toggle-"));
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = dir;
  return dir;
}

test("会话开关是全局项：没有任何工作区也能记", () => {
  const dir = tempDir();
  assert.equal(getSessionToggle("session-a"), undefined);
  setSessionToggle("session-a", true);
  assert.equal(getSessionToggle("session-a"), true, "无工作区时应按会话记住");
  assert.deepEqual(readGlobal().workspaces, {}, "会话开关不写工作区登记");
  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, "global.json"), "utf8"));
  assert.equal(onDisk.sessionToggles["session-a"], true);
});

test("关掉后再关是幂等的，两个会话互不影响", () => {
  tempDir();
  setSessionToggle("session-a", false);
  setSessionToggle("session-a", false);
  setSessionToggle("session-b", true);
  assert.equal(getSessionToggle("session-a"), false);
  assert.equal(getSessionToggle("session-b"), true);
});

test("工作区解析出来后可清掉会话开关", () => {
  tempDir();
  setSessionToggle("session-c", true);
  clearSessionToggle("session-c");
  assert.equal(getSessionToggle("session-c"), undefined);
  assert.deepEqual(readGlobal().sessionToggles, {});
});

test("缺少会话 id 时不静默成功", () => {
  tempDir();
  assert.throws(() => setSessionToggle("", true));
  assert.equal(getSessionToggle(""), undefined);
});

test("宿主：无 cwd 时按会话记开关，解析到目录后落地（D56 源码守卫）", () => {
  const src = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.match(src, /getSessionToggle\(body\.sessionId\)/, "状态路由应读会话开关");
  assert.match(src, /setSessionToggle\(body\.sessionId, enabled\)/, "toggle 无 cwd 时应写会话开关");
  assert.match(src, /clearSessionToggle\(body\.sessionId\)/, "落地后应清掉会话开关");
  assert.match(src, /toggle-materialized/, "落地应留日志");
  assert.doesNotMatch(src, /toggle-missing-cwd[\s\S]{0,400}?缺少工作区目录（cwd），无法启用或关闭持续学习/, "不再用「缺少 cwd」直接拒绝");
});
