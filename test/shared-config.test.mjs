import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue, readSharedConfig, globalStateDir, SHARED_CONFIG_FILE } from "../src/core/config.mjs";

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-shared-"));
}

test("ui 配置写进全局 shared.json，不写工作区 config.json", async () => {
  try {
    const dirA = tmp();
    const dirB = tmp();
    process.env.CONTINUE_LEARNING_GLOBAL_DIR = tmp();
    const a = await openStore(dirA);
    setConfigValue(a, { key: "ui.theme", value: "bluehour" });
    // 工作区配置里不出现 ui
    const localFile = path.join(dirA, "config.json");
    assert.equal(fs.existsSync(localFile), false);
    // 全局 shared.json 里有
    const shared = readSharedConfig();
    assert.equal(shared.ui.theme, "bluehour");
    // 另一个工作区读到同一份 ui
    const b = await openStore(dirB);
    assert.equal(b.config.ui.theme, "bluehour");
    // 数据互不影响
    assert.equal(b.config.readOnly, false);
    assert.ok(fs.existsSync(path.join(globalStateDir(), SHARED_CONFIG_FILE)));
  } finally {
    // env 由 helpers 统一指向临时目录
  }
});

test("非 ui 配置仍跟随工作区", async () => {
  try {
    process.env.CONTINUE_LEARNING_GLOBAL_DIR = tmp();
    const a = await openStore(tmp());
    setConfigValue(a, { key: "dailyCap", value: 7 });
    const local = JSON.parse(fs.readFileSync(path.join(a.dir, "config.json"), "utf8"));
    assert.equal(local.dailyCap, 7);
    assert.equal(readSharedConfig().ui, undefined);
  } finally {
    // env 由 helpers 统一指向临时目录
  }
});
