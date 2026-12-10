import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { tempStore } from "./helpers.mjs";
import { readGlobal } from "../src/core/global.mjs";

test("主题设置写入全局配置，不写工作区", async () => {
  const { dir, store } = await tempStore();
  setConfigValue(store, { key: "ui.theme", value: "bluehour" });
  setConfigValue(store, { key: "ui.mode", value: "dark" });
  setConfigValue(store, { key: "ui.custom", value: { bg: "#070e20", accent: "#f0a96b" } });
  const appearance = readGlobal().appearance;
  assert.equal(appearance.theme, "bluehour");
  assert.equal(appearance.mode, "dark");
  assert.deepEqual(appearance.custom, { bg: "#070e20", accent: "#f0a96b" });
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.config.ui?.theme ?? "auto", "auto");
  assert.equal(reloaded.config.ui?.custom ?? null, null);
});

test("非法主题设置被拒绝", async () => {
  const { store } = await tempStore();
  assert.throws(() => setConfigValue(store, { key: "ui.theme", value: "neon" }), /之一/);
  assert.throws(() => setConfigValue(store, { key: "ui.mode", value: "auto2" }), /之一/);
  assert.throws(() => setConfigValue(store, { key: "ui.custom", value: { bg: "blue" } }), /#rrggbb/);
  setConfigValue(store, { key: "ui.custom", value: null });
  assert.equal(readGlobal().appearance.custom, null);
});

test("背景图存取与只读保护", async () => {
  const { store } = await tempStore();
  const bytes = Buffer.from([137, 80, 78, 71, 1, 2, 3]);
  store.saveBackground(bytes, "image/png");
  const read = store.readBackground();
  assert.ok(read);
  assert.deepEqual([...read.buffer], [...bytes]);
  assert.equal(read.mime, "image/png");
  store.clearBackground();
  assert.equal(store.readBackground(), null);
  setConfigValue(store, { key: "readOnly", value: true, confirm: true });
  assert.throws(() => store.saveBackground(bytes, "image/png"), /只读/);
});
