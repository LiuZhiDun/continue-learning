import test from "node:test";
import assert from "node:assert/strict";
import { cohenKappa, ruleJudge, evaluateJudge, renderJudgeReport } from "../src/core/judge-eval.mjs";

test("Cohen's κ：完全一致为 1", () => {
  const result = cohenKappa([[0, 0], [0, 0], [1, 1], [1, 1]]);
  assert.equal(result.kappa, 1);
  assert.equal(result.n, 4);
});

test("Cohen's κ：随机水平接近 0", () => {
  const result = cohenKappa([[0, 0], [1, 1], [0, 1], [1, 0]]);
  assert.equal(result.kappa, 0);
});

test("空样本返回 null", () => {
  assert.deepEqual(cohenKappa([]), { kappa: null, observed: null, expected: null, n: 0 });
});

test("规则基线 judge 按判据覆盖给分", () => {
  assert.equal(ruleJudge({ criteria: ["终止条件"], answer: "要判断终止条件" }), 4);
  assert.equal(ruleJudge({ criteria: ["终止条件"], answer: "完全无关" }), 0);
  assert.equal(ruleJudge({ criteria: [], answer: "x" }), 3);
});

test("evaluateJudge 汇总一致率与混淆矩阵并渲染报告", () => {
  const samples = [
    { id: "s1", criteria: ["终止条件"], answer: "终止条件", humanRating: 4 },
    { id: "s2", criteria: ["工具"], answer: "工具回流", humanRating: 3 },
    { id: "s3", criteria: ["终止条件"], answer: "无关", humanRating: 0 },
  ];
  const result = evaluateJudge(samples);
  assert.equal(result.n, 3);
  assert.ok(result.kappa >= 0 && result.kappa <= 1);
  assert.ok(result.agreement >= 0 && result.agreement <= 1);
  const report = renderJudgeReport(result);
  assert.match(report, /κ/);
  assert.match(report, /判定/);
});


test("规则基线 judge 支持「必答：/加分：」判据前缀", () => {
  assert.equal(ruleJudge({ criteria: ["必答：终止条件"], answer: "要设置终止条件" }), 4);
  assert.equal(ruleJudge({ criteria: ["必答：终止条件"], answer: "必答：终止条件" }), 4);
  assert.equal(ruleJudge({ criteria: ["必答：终止条件"], answer: "必答" }), 0);
});
