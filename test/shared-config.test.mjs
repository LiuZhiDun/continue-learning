import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { readGlobal, globalDir, GLOBAL_CONFIG_FILE } from "../src/core/global.mjs";

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-shared-"));
}

test("外观配置写进全局 global.json，不写工作区 config.json", async () => {
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = tmp();
  const a = await openStore(tmp());
  setConfigValue(a, { key: "ui.theme", value: "bluehour" });
  assert.equal(fs.existsSync(path.join(a.dir, "config.json")), false, "工作区不应出现 config.json");
  assert.equal(readGlobal().appearance.theme, "bluehour");
  assert.ok(fs.existsSync(path.join(globalDir(), GLOBAL_CONFIG_FILE)));
  const b = await openStore(tmp());
  assert.equal(readGlobal().appearance.theme, "bluehour", "全局文件是唯一来源");
  assert.equal(b.config.ui.theme ?? "auto", "auto", "工作区 config 不携带外观");
  assert.equal(b.config.readOnly, false);
});

test("非 ui 配置仍跟随工作区", async () => {
  process.env.CONTINUE_LEARNING_GLOBAL_DIR = tmp();
  const a = await openStore(tmp());
  setConfigValue(a, { key: "dailyCap", value: 7 });
  const local = JSON.parse(fs.readFileSync(path.join(a.dir, "config.json"), "utf8"));
  assert.equal(local.dailyCap, 7);
  assert.equal(fs.existsSync(path.join(a.dir, "global.json")), false);
});
