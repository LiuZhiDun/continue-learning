import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildToday, forecastDue } from "../src/core/today.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const local = (y, m, d, h = 0, min = 0, sec = 0, ms = 0) => new Date(y, m - 1, d, h, min, sec, ms);

function seed(store, rows) {
  for (const row of rows) {
    store.appendCardEvent(cardFixture({ state: "review", project: "p", ...row }), "card_created");
  }
}

test("D09：只有逾期卡时 due.total/overdue 与 today.forecast 首日一致，旧标签不隐藏，不再出现 7 桶全 0", async () => {
  const { store } = await tempStore();
  const now = local(2026, 12, 10, 10, 0);
  seed(store, [
    { id: "overdue-1", due: local(2026, 12, 8, 10, 0).toISOString() },
    { id: "overdue-2", due: local(2026, 12, 9, 3, 59, 59, 999).toISOString() },
    { id: "overdue-3", due: local(2026, 12, 10, 3, 0).toISOString() },
    { id: "new-overdue-ignored", state: "new", due: local(2026, 12, 9, 10, 0).toISOString() },
    { id: "other-project", project: "q", due: local(2026, 12, 9, 10, 0).toISOString() },
  ]);

  const forecast = forecastDue(store, { now, project: "p", days: 7, dayStartHour: 4 });
  assert.equal(forecast[0].day, "2026-12-10");
  assert.equal(forecast[0].count, 4, "过去逾期全部归入首日；不含新卡，但旧 project 标签 q 的逾期仍计入");
  assert.equal(forecast.reduce((sum, bucket) => sum + bucket.count, 0), 4);
  assert.ok(forecast.slice(1).every((bucket) => bucket.count === 0));

  const today = buildToday(store, { now, project: "p", dayStartHour: 4 });
  assert.equal(today.due.total, 4);
  assert.equal(today.due.overdue, 4);
  assert.deepEqual(today.forecast, forecast, "today.forecast 与 forecastDue 同源");
  assert.equal(today.forecast[0].count, today.due.total);
});

test("D09：按逻辑日归桶的恰好边界（dayStartHour=4，day1 起点/末桶末尾/窗外）", async () => {
  const { store } = await tempStore();
  const now = local(2026, 12, 10, 10, 0);
  seed(store, [
    { id: "past", due: local(2026, 12, 9, 3, 59, 59, 999).toISOString() },
    { id: "today-start", due: local(2026, 12, 10, 4, 0).toISOString() },
    { id: "one-ms-before-day1", due: local(2026, 12, 11, 3, 59, 59, 999).toISOString() },
    { id: "day1-start", due: local(2026, 12, 11, 4, 0).toISOString() },
    { id: "day6-end", due: local(2026, 12, 16, 23, 59, 59, 999).toISOString() },
    { id: "day7-start", due: local(2026, 12, 17, 4, 0).toISOString() },
    { id: "far", due: local(2026, 12, 20, 10, 0).toISOString() },
    { id: "new", state: "new", due: local(2026, 12, 10, 5, 0).toISOString() },
  ]);

  const buckets = forecastDue(store, { now, project: "p", days: 7, dayStartHour: 4 });
  assert.deepEqual(buckets.map((bucket) => bucket.day), [
    "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16",
  ]);
  assert.deepEqual(buckets.map((bucket) => bucket.count), [3, 1, 0, 0, 0, 0, 1]);

  const today = buildToday(store, { now, project: "p", dayStartHour: 4 });
  assert.equal(today.due.total, 2, "到期：past + today-start");
  assert.equal(today.due.overdue, 1, "逾期只算早于今天逻辑日起点");
  assert.deepEqual(today.forecast, buckets);
});

test("D09：跨日 + dayStartHour=6 时 7 桶从逻辑日（非日历日）起算", async () => {
  const { store } = await tempStore();
  const now = local(2026, 12, 10, 2, 0); // 日历已是 12-10，但 dayStartHour=6 时逻辑日仍是 12-09
  seed(store, [
    { id: "before-start", due: local(2026, 12, 9, 5, 59, 59, 999).toISOString() },
    { id: "at-start", due: local(2026, 12, 9, 6, 0).toISOString() },
    { id: "before-midnight-cut", due: local(2026, 12, 10, 5, 59, 59, 999).toISOString() },
    { id: "next-logical-day", due: local(2026, 12, 10, 6, 0).toISOString() },
    { id: "last-bucket", due: local(2026, 12, 15, 23, 0).toISOString() },
    { id: "outside", due: local(2026, 12, 16, 6, 0).toISOString() },
  ]);

  const buckets = forecastDue(store, { now, project: "p", days: 7, dayStartHour: 6 });
  assert.equal(buckets[0].day, "2026-12-09");
  assert.equal(buckets[1].day, "2026-12-10");
  assert.equal(buckets[6].day, "2026-12-15");
  assert.deepEqual(buckets.map((bucket) => bucket.count), [3, 1, 0, 0, 0, 0, 1]);

  const today = buildToday(store, { now, project: "p", dayStartHour: 6 });
  assert.equal(today.due.total, 2);
  assert.equal(today.due.overdue, 1);
  assert.deepEqual(today.forecast, buckets);
});

test("D09：面板 future7 直接复用 forecastDue 的逻辑日归桶（不再自行用毫秒取整分桶）", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(host, /import \{ buildToday, forecastDue \} from "\.\.\/\.\.\/core\/today\.mjs";/);
  const block = host.slice(host.indexOf("const future7 = (() => {"), host.indexOf("const bg = globalUiStore.readBackground()"));
  assert.ok(block.length > 0, "future7 定义仍在");
  assert.match(block, /forecastDue\(store, \{ now, project, dayStartHour, cards: scopedCards \}\)/);
  assert.match(block, /\.map\(\(bucket, index\) => index === 0/);
  assert.match(block, /date: bucket\.day/);
  assert.doesNotMatch(block, /Math\.ceil\(|endToday/);
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.match(client, /const list = data\.future7 \?\? \[\];/);
  assert.match(client, /h\("span", null, t\("现在该复习"\)\), h\("span", null, t\("现在及今天稍后"\)\)/);
  assert.match(client, /首柱高度 = 现在该复习 \{0\} 张（逾期 \{1\} 张 \+ 今天已到点 \{2\} 张）\+ 今天稍后该复习 \{3\} 张/);
});
