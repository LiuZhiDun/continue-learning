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
      "间隔提取 · 回忆：今天对照来源、判据与参考要点指出差距并记录回忆程度的次数，不含只看不评。",
      "Spaced retrieval · recall: times today when you compared your answer with the sources, criteria, and reference points, pointed out gaps, and recorded a recall level; looking without recording doesn't count.",
    ],
    ["对照说明", "Comparison notes"],
    ["记回忆程度", "Record recall level"],
    [
      "对照来源、判据与参考要点指出差距；你也可以自己记下回忆程度",
      "Point out gaps against the sources, criteria, and reference points; you can also record your own recall level.",
    ],
    ["这次对照覆盖的判据条数", "Number of criteria covered by this comparison"],
    [
      "闭卷回忆→作答→复述意思→逐条对照来源、判据与参考要点→指出差距",
      "Closed-book recall → answer → restate in your own words → compare each source, criterion, and reference point → point out gaps",
    ],
    [
      "闭卷回想 → 作答 → 对照来源、判据与参考要点 → 指出差距；答错或忘了，再补讲并确认。",
      "Closed-book recall → answer → compare with sources, criteria, and reference points → point out gaps; after a miss, re-explain and confirm.",
    ],
  ];
  for (const [zh, english] of pairs) {
    assert.ok(en.includes(enRow(zh, english)), `EN 缺少或错配: ${zh}`);
  }
  assert.ok(src.includes('t("对照说明")'), "卡片详情应对应新的「对照说明」标签");
  assert.ok(src.includes('["core", "记回忆程度", "对照来源、判据与参考要点指出差距；你也可以自己记下回忆程度", "这次按「有点卡」记"]'), "能力一览应说明对照反馈与回忆程度，同时保留原操作示例");
  assert.ok(src.includes('hint: "闭卷回忆→作答→复述意思→逐条对照来源、判据与参考要点→指出差距"'), "出题反馈步骤应使用新反馈口径");
  assert.ok(src.includes('title: t("这次对照覆盖的判据条数")'), "判据条数提示应使用新术语");
  assert.ok(src.includes('if (id === "quiz") return "出一道题检验我：我先闭卷回忆，再对照来源、判据与参考要点指出差距";'), "出题按钮给对话的提示应使用新口径");
});
