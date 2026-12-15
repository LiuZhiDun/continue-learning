// 离线评测：检索黄金集 + 判分基线一致性。纯计算、只读、不联网，供脚本与测试共用。

import { searchDocs, hitAtK, mrrAtK, ndcgAtK } from "./retrieval.mjs";
import { evaluateJudge } from "./judge-eval.mjs";

/**
 * 检索黄金集评测：对每条 query 计算 hit@k / MRR@k / nDCG@k，并汇总平均值。
 * @param {{docs: Array<{id:string,text:string}>, queries: Array<{query:string,expect:string[]}>, mode?: "bm25"|"vector"|"hybrid", k?: number, embedder?: string}} input
 */
export function evaluateRecall({ docs, queries, mode = "hybrid", k = 3, embedder = "hashed" } = {}) {
  const list = Array.isArray(queries) ? queries : [];
  const rows = list.map((item) => {
    const ranked = searchDocs({ docs, query: item.query, limit: k, mode, embedder });
    return {
      query: item.query,
      expect: item.expect ?? [],
      top: ranked.map((hit) => hit.id),
      hitAtK: hitAtK(ranked, item.expect ?? [], k),
      mrrAtK: mrrAtK(ranked, item.expect ?? [], k),
      ndcgAtK: ndcgAtK(ranked, item.expect ?? [], k),
    };
  });
  const n = rows.length || 1;
  const avg = (key) => rows.reduce((sum, row) => sum + row[key], 0) / n;
  return {
    mode,
    k,
    queries: rows.length,
    recallAtK: rows.filter((row) => row.hitAtK).length / n,
    mrrAtK: avg("mrrAtK"),
    ndcgAtK: avg("ndcgAtK"),
    perQuery: rows,
  };
}

/**
 * 离线综合评估：检索黄金集 + 判分基线一致性 + 门槛检查。
 * @param {{docs?: array, queries?: array, judgeSamples?: array, mode?: string, k?: number, recallMin?: number, kappaMin?: number}} input
 */
export function runOfflineSuite({ docs = [], queries = [], judgeSamples = [], mode = "hybrid", k = 3, recallMin = 0.8, kappaMin = 0.6 } = {}) {
  const recall = evaluateRecall({ docs, queries, mode, k });
  const judgeSamplesList = Array.isArray(judgeSamples) ? judgeSamples : [];
  const judge = judgeSamplesList.length ? evaluateJudge(judgeSamplesList) : null;
  const checks = [
    { name: "recall@k ≥ 门槛", ok: recall.queries > 0 && recall.recallAtK >= recallMin, actual: recall.recallAtK, threshold: recallMin },
    { name: "MRR@k ≥ 0.5", ok: recall.queries > 0 && recall.mrrAtK >= 0.5, actual: recall.mrrAtK, threshold: 0.5 },
  ];
  if (judge && judge.kappa !== null) {
    checks.push({ name: "判分基线 κ ≥ 门槛", ok: judge.kappa >= kappaMin, actual: judge.kappa, threshold: kappaMin });
  }
  return { ok: checks.every((check) => check.ok), checks, recall, judge };
}
