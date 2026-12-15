// 判分评测：一致性（κ）、混淆矩阵、规则基线 judge。不读宿主内容、不联网。
import { tokenize } from "./retrieval.mjs";
import { criterionLevel } from "./cards.mjs";

/** Cohen's κ：pairs = [[human, judge], ...]，取值 0–5。 */
export function cohenKappa(pairs) {
  const rows = (pairs ?? []).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
  if (!rows.length) return { kappa: null, observed: null, expected: null, n: 0 };
  const n = rows.length;
  let agree = 0;
  const byA = new Map();
  const byB = new Map();
  for (const [a, b] of rows) {
    if (a === b) agree += 1;
    byA.set(a, (byA.get(a) ?? 0) + 1);
    byB.set(b, (byB.get(b) ?? 0) + 1);
  }
  const observed = agree / n;
  let expected = 0;
  for (const [value, count] of byA) expected += (count / n) * ((byB.get(value) ?? 0) / n);
  const kappa = expected === 1 ? 1 : (observed - expected) / (1 - expected);
  return { kappa: Math.round(kappa * 1000) / 1000, observed: Math.round(observed * 1000) / 1000, expected: Math.round(expected * 1000) / 1000, n };
}

/** 规则基线 judge：判据关键词覆盖率 → 0–5。它只是评测对标，不是真判分。 */
export function ruleJudge(sample) {
  // 判据可能带「必答：/加分：」前缀；匹配时只看正文，避免前缀词干扰基线。
  const criteria = (sample?.criteria ?? [])
    .map((item) => criterionLevel(item).text)
    .filter(Boolean);
  const answer = String(sample?.answer ?? "").toLowerCase();
  if (!criteria.length) return 3;
  let hit = 0;
  for (const criterion of criteria) {
    // 只认 ≥2 字的词 / bigram：单字命中率过高，会把噪声答案抬上去。
    const all = tokenize(criterion).filter((term) => /[\u4e00-\u9fff]/.test(term) || term.length >= 2);
    const terms = all.filter((term) => term.length >= 2);
    const found = terms.some((term) => answer.includes(term));
    if (found) hit += 1;
  }
  const ratio = hit / criteria.length;
  if (ratio >= 0.99) return 4;
  if (ratio >= 0.66) return 3;
  if (ratio >= 0.33) return 2;
  if (ratio > 0) return 1;
  return 0;
}

/** 对比人工评分与 judge 评分，输出 κ、一致率与混淆矩阵。 */
export function evaluateJudge(samples, { judge = ruleJudge } = {}) {
  const rows = (samples ?? []).map((sample) => {
    const human = Number(sample.humanRating);
    const machine = Number(judge(sample));
    return { id: sample.id, human, judge: machine, delta: machine - human };
  });
  const pairs = rows.map((row) => [row.human, row.judge]);
  const agreement = rows.length ? rows.filter((row) => row.human === row.judge).length / rows.length : 0;
  const confusion = new Map();
  for (const row of rows) {
    const key = `${row.human}->${row.judge}`;
    confusion.set(key, (confusion.get(key) ?? 0) + 1);
  }
  return {
    rows,
    ...cohenKappa(pairs),
    agreement: Math.round(agreement * 1000) / 1000,
    confusion: [...confusion.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count),
  };
}

/** 生成可直接贴进文档的 Markdown 报告。 */
export function renderJudgeReport(result, { title = "判分一致性评测" } = {}) {
  const lines = [`# ${title}`, "", `- 样本：${result.n}`, `- κ：${result.kappa}`, `- 一致率：${Math.round(result.agreement * 100)}%`, "", "| 人工 → judge | 次数 |", "|---|---|"];
  for (const row of result.confusion) lines.push(`| ${row.key} | ${row.count} |`);
  lines.push("", `判定：${result.kappa >= 0.6 ? "可参考" : result.kappa >= 0.4 ? "偏弱，仅作基线" : "不可依赖，先校准判据"}`);
  return `${lines.join("\n")}\n`;
}
