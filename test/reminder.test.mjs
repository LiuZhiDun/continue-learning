import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue } from "../src/core/config.mjs";
import { reminderCheck } from "../src/core/status.mjs";
import { cardFixture, tempStore, NOW } from "./helpers.mjs";

test("每日提醒至多一次：首次投递，同日再调返回 already", async () => {
  const { dir, store } = await tempStore();
  store.appendCardEvent(cardFixture(), "card_created");
  const first = reminderCheck(store, { now: NOW });
  assert.equal(first.ok, true);
  assert.equal(first.due, 1);
  const second = reminderCheck(store, { now: NOW });
  assert.equal(second.ok, false);
  assert.equal(second.reason, "already");
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.reminderLog().length, 1);
});

test("静音与空库不打扰", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "reminder.enabled", value: false });
  assert.equal(reminderCheck(store, { now: NOW }).reason, "silent");

  const { store: empty } = await tempStore();
  setConfigValue(empty, { key: "newPerDay", value: 0 });
  assert.equal(reminderCheck(empty, { now: NOW }).reason, "empty");
});

test("只读模式下仍可投递提醒（提醒不写学习状态，属于可观察日志）", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "readOnly", value: true, confirm: true });
  store.appendCardEvent(cardFixture(), "card_created");
  const result = reminderCheck(store, { now: NOW });
  assert.equal(result.ok, true);
  assert.equal(result.due, 1);
});

test("空库但还有新卡额度时不打扰（可学=0）", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "newPerDay", value: 5 });
  const result = reminderCheck(store, { now: NOW });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "empty");
});
