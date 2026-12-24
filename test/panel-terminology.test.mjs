import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

function enBlock() {
  const start = src.indexOf("const EN = {");
  const end = src.indexOf("\n};", start);
  assert.ok(start >= 0 && end > start, "找不到 EN 对象");
  return src.slice(start, end);
}

const enRow = (zh, en) => `${JSON.stringify(zh)}: ${JSON.stringify(en)}`;

test("术语回归：面板可见文案不再使用评判式旧术语", () => {
  assert.doesNotMatch(src, /判分|评分|打分|定档/, "client.js 仍有旧反馈术语");
  for (const oldEnglish of [
    "Grading note",
    "reviews graded",
    "ungraded browsing",
    "I grade from your answer",
    "Record a rating",
    "pick a rating yourself",
    "explain the rating",
    "covered by this rating",
  ]) {
    assert.ok(!src.includes(oldEnglish), `client.js 仍有旧英文反馈文案: ${oldEnglish}`);
  }
});

test("术语回归：对照说明、回忆程度和新反馈口径中英文同步", () => {
  const en = enBlock();
  const pairs = [
    [
      "间隔提取 · 回忆：今天在对话里记下的回忆次数（包括新卡首次回忆、旧卡回忆和想再确认后的再次回忆）；只看页面不记录的不计入。",
      "Spaced retrieval · recall: times logged today when you recalled in chat (first recalls of new cards, due-card reviews, and another look); viewing without recording doesn’t count.",
    ],
    ["对照说明", "Comparison notes"],
    ["记回忆感受", "Record how it felt"],
    [
      "一起对照来源、判据与参考要点，看看哪些想到了、哪些还可以补充；回忆感受由你记下",
      "Compare sources, criteria, and reference points together to see what came to mind and what you might add; you record how the recall felt.",
    ],
    ["这次对照覆盖的判据条数", "Number of criteria covered by this comparison"],
    [
      "闭卷回忆 → 作答 → 试着复述 → 一起对照来源、判据与参考要点，看看哪些还可以补充",
      "Closed-book recall → answer → restate in your own words → compare with sources, criteria, and reference points together to see what you might add",
    ],
    [
      "闭卷回想 → 作答 → 一起对照来源、判据与参考要点，看看哪些还可以补充；没想起来或想再听一遍，就先补讲再继续。",
      "Closed-book recall → answer → compare with sources, criteria, and reference points together to see what you might add; if it doesn’t come or you want to hear it again, re-explain first and continue.",
    ],
  ];
  for (const [zh, english] of pairs) {
    assert.ok(en.includes(enRow(zh, english)), `EN 缺少或错配: ${zh}`);
  }
  assert.ok(src.includes('t("对照说明")'), "卡片详情应对应新的「对照说明」标签");
  assert.ok(src.includes('["core", "记回忆感受", "一起对照来源、判据与参考要点，看看哪些想到了、哪些还可以补充；回忆感受由你记下", "这次按「想起了一部分」记"]'), "能力一览应说明对照反馈与回忆程度，同时保留原操作示例");
  assert.ok(src.includes('hint: "闭卷回忆 → 作答 → 试着复述 → 一起对照来源、判据与参考要点，看看哪些还可以补充"'), "出题反馈步骤应使用新反馈口径");
  assert.ok(src.includes('title: t("这次对照覆盖的判据条数")'), "判据条数提示应使用新术语");
  assert.ok(src.includes('if (id === "quiz") return "陪我过一遍：我先闭卷回忆，再一起对照来源、判据与参考要点，看看哪些想到了、哪些还可以补充";'), "出题按钮给对话的提示应使用新口径");
});
