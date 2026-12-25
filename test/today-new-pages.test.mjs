import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { draftPage, reviewPage } from "../src/core/pages.mjs";
import { buildToday } from "../src/core/today.mjs";
import { localIso } from "../src/core/time.mjs";
import { queueSummary } from "../src/core/tool-view.mjs";
import { tempStore } from "./helpers.mjs";

// 用本地时间构造，明确跨过 dayStartHour=4 的逻辑日边界（不依赖运行机器时区）。
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute, 0, 0);

test("今日新建知识页：首次创建才计数，按逻辑日边界、重启保留，修订/发布/驳回/删除不重复计数也不回扣", async () => {
  const { dir, store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 4, readOnly: false };
  let now = at(25, 3, 59);
  store.now = () => now;

  // 03:59 仍属于前一个学习逻辑日；即使今天修订/发布，也不计入今天新建。
  const early = draftPage(store, { title: "昨日旧页", body: "旧内容" });
  now = at(25, 10, 0);
  assert.equal(buildToday(store, { now }).pagesCreatedToday, 0, "逻辑日开始前创建的页面不计入今天");
  draftPage(store, { id: early.id, title: "昨日旧页", body: "今天只修订旧页" });
  reviewPage(store, { id: early.id, action: "publish", confirm: true });
  assert.equal(buildToday(store, { now }).pagesCreatedToday, 0, "只修订、发布旧页不能算成今天新建页");

  now = at(25, 4, 0);
  const boundary = draftPage(store, { title: "逻辑日边界页", body: "04:00 属于今天" });
  now = at(25, 4, 5);
  draftPage(store, { id: boundary.id, title: "逻辑日边界页", body: "同日继续修订" });
  draftPage(store, { id: boundary.id, title: "逻辑日边界页", body: "同日再修订" });
  assert.equal(buildToday(store, { now }).pagesCreatedToday, 1, "04:00 计入今天；同一页同日多次修订只算一个新建页");

  now = at(25, 5, 0);
  const published = draftPage(store, { title: "当天发布页", body: "先草稿" });
  reviewPage(store, { id: published.id, action: "publish", confirm: true });
  now = at(25, 5, 5);
  draftPage(store, { id: published.id, title: "当天发布页", body: "发布后又产生新草稿" });
  reviewPage(store, { id: published.id, action: "publish", confirm: true });

  now = at(25, 6, 0);
  const rejected = draftPage(store, { title: "当天驳回页", body: "先驳回" });
  reviewPage(store, { id: rejected.id, action: "reject", confirm: true });
  now = at(25, 6, 5);
  draftPage(store, { id: rejected.id, title: "当天驳回页", body: "驳回后再次起草并发布" });
  reviewPage(store, { id: rejected.id, action: "publish", confirm: true });

  now = at(25, 7, 0);
  const deleted = draftPage(store, { title: "当天删除页", body: "稍后删除" });
  reviewPage(store, { id: deleted.id, action: "delete", confirm: true });

  now = at(25, 10, 0);
  const today = buildToday(store, { now });
  assert.equal(today.pagesCreatedToday, 4, "今天首次新建 4 页：边界页、当天发布页、曾驳回页、后来删除页");
  assert.equal(today.createdToday, 0);
  assert.equal(today.reviewedToday, 0);
  assert.equal(Object.hasOwn(today, "notesToday"), false, "已退休的随记计数不再返回");
  assert.deepEqual(queueSummary({ ...today }).progress, { createdToday: 0, pagesCreatedToday: 4 });

  // 模拟关闭后重新打开：从 pages.jsonl 重放仍得到相同计数，且不依赖内存里的临时累加。
  const reopened = await openStore(dir, { fsync: false });
  reopened.now = () => now;
  assert.equal(buildToday(reopened, { now }).pagesCreatedToday, 4, "重启重放 page 事件后仍按首次创建时刻统计");

  now = at(26, 4, 0);
  reopened.now = () => now;
  assert.equal(buildToday(reopened, { now }).pagesCreatedToday, 0, "下一个逻辑日不继承昨天的计数");
  now = at(26, 4, 1);
  reopened.now = () => now;
  draftPage(reopened, { title: "次日新页", body: "新的一天" });
  assert.equal(buildToday(reopened, { now }).pagesCreatedToday, 1, "次日新建独立计数，旧页不回算");
});

test("今日新建知识页：坏 createdAt 不拖垮今日视图，回退事件时间；连事件时间也缺失则跳过并等后续有效事件", async () => {
  const { dir, store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 4, readOnly: false };
  const now = at(25, 10, 0);
  store.now = () => now;

  // 首次写入时 createdAt 损坏，但事件本身带合法 at：回退到事件时间，仍计入今天。
  store.appendPageEvent("page_drafted", { id: "bad-created-at", title: "坏创建时间", body: "x", createdAt: "not-a-date" }, { at: localIso(at(25, 4, 30)) });
  assert.equal(store.pageCreatedAt.get("bad-created-at"), localIso(at(25, 4, 30)));
  assert.equal(buildToday(store, { now }).pagesCreatedToday, 1, "坏 createdAt 应回退到事件 at，不能占位成坏值");

  // 模拟外部损坏的旧 JSONL：第一条页面事件既无 createdAt 也无 at，稍后才有合法 createdAt 的修订。
  const rawEvent = { v: 2, type: "page_drafted", data: { page: { id: "missing-both-times", title: "缺时间旧页", body: "x" } } };
  fs.appendFileSync(path.join(dir, "pages.jsonl"), JSON.stringify(rawEvent) + "\n");
  const reopened = await openStore(dir, { fsync: false });
  reopened.now = () => now;
  assert.equal(reopened.pageCreatedAt.has("missing-both-times"), false, "两个时间都无效时不登记，留给后续有效事件");
  assert.equal(buildToday(reopened, { now }).pagesCreatedToday, 1, "缺时间的损坏事件不影响其他页面计数");

  // 即使运行中 Map 被异常写入坏字符串，今日也只跳过坏项，不抛错。
  reopened.pageCreatedAt.set("corrupted-map-entry", "still-not-a-date");
  assert.doesNotThrow(() => buildToday(reopened, { now }));
  assert.equal(buildToday(reopened, { now }).pagesCreatedToday, 1);

  reopened.appendPageEvent("page_drafted", { id: "missing-both-times", title: "缺时间旧页", body: "后续修复事件带合法 createdAt", createdAt: localIso(at(25, 6, 0)) }, { at: localIso(at(25, 10, 0)) });
  assert.equal(reopened.pageCreatedAt.get("missing-both-times"), localIso(at(25, 6, 0)), "后续事件应补登记首次有效 createdAt");
  assert.equal(buildToday(reopened, { now }).pagesCreatedToday, 2);
});
