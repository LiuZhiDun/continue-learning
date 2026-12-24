import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildToday } from "../src/core/today.mjs";
import { buildQueue } from "../src/core/queue.mjs";
import { cardFixture, NOW, tempStore } from "./helpers.mjs";

const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

function extractFunction(name, nextName) {
  const start = client.indexOf(`function ${name}(`);
  const end = client.indexOf(`function ${nextName}(`, start);
  assert.ok(start >= 0 && end > start, `找不到 ${name} 抽取边界`);
  return client.slice(start, end);
}

test("D03：今天屏圆环不再按 doneToday/(doneToday+due.total) 定量填充，只保留中性的「N 次 / 今天已复习」", () => {
  const todayStart = client.indexOf("function ScreenToday(");
  const startFn = client.indexOf("function ScreenStart(", todayStart);
  assert.ok(todayStart > 0 && startFn > todayStart, "找不到 ScreenToday 边界");
  const block = client.slice(todayStart, startFn);
  assert.ok(!block.includes("totalToday"), "今天屏不应再拼 doneToday + due.total 的混合总数");
  assert.ok(!block.includes("doneToday /"), "今天屏不应再计算 doneToday/(doneToday+due.total) 的比例");
  assert.ok(!/h\(Ring, \{[^}]*\bvalue\s*:/.test(block), "今天屏的 Ring 不再传定量 value");
  assert.ok(
    block.includes('h(Ring, { neutral: true, big: t("{0} 次", [doneToday]), small: t("今天已回忆"), help: ringHelp })'),
    "今天屏应为中性圆环：保留大数字「N 次」和中性小字「今天已回忆」，并附口径说明",
  );
  assert.ok(!block.includes('t("旧卡已过")'), "小字不再宣称旧卡已过");
});

test("D03：Ring 的中性模式不产生任何填充比例，其它屏的定量环保持原能力", () => {
  const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children });
  const Ring = new Function("h", `${extractFunction("Ring", "Tiles")}\nreturn Ring;`)(h);
  const help = "圆环只作装饰，不表示完成比例；这里显示今天已记录的回忆次数（含新卡首学、想再确认与重学记录）。";
  const neutral = Ring({ neutral: true, big: "3 次", small: "今天已回忆", help });
  assert.equal(neutral.tag, "div");
  assert.match(neutral.props.className, /\bcl-ring\b/);
  assert.match(neutral.props.className, /\bis-neutral\b/);
  assert.equal(neutral.props.style, undefined, "中性圆环不写入 --p 自定义属性，避免任何比例填充");
  const inner = neutral.children[0];
  assert.equal(inner.children[0].children[0], "3 次");
  const small = inner.children[1];
  assert.equal(small.children[0], "今天已回忆");
  assert.equal(small.children[1].props.className, "cl-help");
  assert.equal(small.children[1].props.title, help);
  assert.equal(small.children[1].props["aria-label"], help);

  const quantitative = Ring({ value: 0.5, big: "1 张", small: "今天串起" });
  assert.equal(quantitative.props.style["--p"], "0.5");
  assert.ok(!/\bis-neutral\b/.test(quantitative.props.className), "其它屏的定量环仍按原方式渲染");
});

test("D03：今日中性圆环的样式只用中性描边，不保留强调色进度弧", () => {
  const match = client.match(/\.cl-ring\.is-neutral\s*\{([^}]*)\}/);
  assert.ok(match, "缺少 .cl-ring.is-neutral 样式");
  const rule = match[1];
  assert.match(rule, /background:\s*transparent/);
  assert.match(rule, /box-shadow:\s*inset\s+0\s+0\s+0\s+1px\s+var\(--cl-border\)/);
  assert.ok(!/conic-gradient|--cl-accent/.test(rule), "中性圆环不得出现强调色或 conic 进度弧");
});

test("D03：口径说明有完整中英双语词条", () => {
  const zh = "圆环只作装饰，不表示完成比例；这里显示今天已记录的回忆次数（含新卡首学、想再确认与重学记录）。";
  const en = "The ring is decorative only and does not show a completion ratio; the number is how many recall records were logged today (including first recalls of new cards, another look, and relearning).";
  assert.ok(client.includes(`"${zh}": "${en}"`), "中文口径说明与英文词条必须成对存在");
});

test("D03：隔离 demo-project 复现旧混算，新口径下圆环与大数字不再受旧卡到期数影响", async () => {
  const { store } = await tempStore();
  store.config = { ...store.config, dayStartHour: 0, dailyCap: 10, newPerDay: 5 };
  const project = "demo-project";
  const due = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
  const created = new Date(NOW.getTime() - 3 * 86400000).toISOString();
  store.appendCardEvent(cardFixture({ id: "old-a", project, state: "review", due, createdAt: created }), "card_created");
  store.appendCardEvent(cardFixture({ id: "old-b", project, state: "review", due, createdAt: created }), "card_created");
  store.appendCardEvent(cardFixture({ id: "new-n", project, state: "new", due: NOW.toISOString(), createdAt: NOW.toISOString() }), "card_created");

  const read = (now) => {
    const today = buildToday(store, { project, now, dayStartHour: 0, dailyCap: 10, newPerDay: 5 });
    const queue = buildQueue(store, { project, now, dayStartHour: 0, dailyCap: 10, newPerDay: 5, mode: "standard" });
    return { doneToday: today.reviewedToday, dueTotal: queue.due.total };
  };

  let snap = read(NOW);
  assert.deepEqual(snap, { doneToday: 0, dueTotal: 2 }, "基线：2 张旧卡到期，今天还没有回忆记录");
  const oldRatio = (s) => (s.doneToday + s.dueTotal > 0 ? s.doneToday / (s.doneToday + s.dueTotal) : 0);
  assert.equal(oldRatio(snap), 0);

  store.appendReview({ id: "r1", cardId: "new-n", project, reviewedAt: NOW.toISOString(), rating: 5, reviewKind: "learn" });
  snap = read(new Date(NOW.getTime() + 1000));
  assert.deepEqual(snap, { doneToday: 1, dueTotal: 2 });
  assert.ok(Math.abs(oldRatio(snap) - 1 / 3) < 1e-9, "旧公式：只学了一张新卡、没碰旧卡，圆环就填到 1/3");

  const reviewedAt = new Date(NOW.getTime() + 2000);
  store.appendReview({ id: "r2", cardId: "old-a", project, reviewedAt: reviewedAt.toISOString(), rating: 1, reviewKind: "review" });
  store.appendCardEvent({ ...store.getCard("old-a"), due: new Date(NOW.getTime() + 5 * 60000).toISOString(), state: "learning" }, "card_updated");
  snap = read(reviewedAt);
  assert.deepEqual(snap, { doneToday: 2, dueTotal: 1 });
  assert.ok(Math.abs(oldRatio(snap) - 2 / 3) < 1e-9, "旧公式：新学一次加低分复习一次，圆环填到 2/3，暗示已完成大半");

  const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children });
  const Ring = new Function("h", `${extractFunction("Ring", "Tiles")}\nreturn Ring;`)(h);
  const ring = Ring({ neutral: true, big: `${snap.doneToday} 次`, small: "今天已复习" });
  assert.equal(ring.props.style, undefined, "新口径下圆环不接收 doneToday/due.total 的任何定量输入");
  assert.equal(ring.children[0].children[0].children[0], "2 次", "大数字仍如实显示今天已记录的回忆次数");
});
