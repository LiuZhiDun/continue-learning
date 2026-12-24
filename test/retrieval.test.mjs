import test from "node:test";
import assert from "node:assert/strict";
import {
  tokenize, buildIndex, bm25Rank, embed, cosine, fuseRRF, searchDocs,
  collectDocuments, hitAtK, mrrAtK, ndcgAtK,
} from "../src/core/retrieval.mjs";

const docs = [
  { id: "c1", text: "用一句话描述 Agent 的运转循环：推理、感知环境、执行、再推理，判断是否退出循环。" },
  { id: "c2", text: "为什么「工具」对 Agent 是决定性的？工具把意图变成行动，结果回流上下文。" },
  { id: "c3", text: "什么是 ReAct？Re + Act，推理与行动交替。" },
  { id: "c4", text: "CSS 盒模型包含 margin border padding content。" },
];

test("tokenize 给中文单字与 bigram、拉丁词", () => {
  const tokens = tokenize("Agent 运转循环 ReAct");
  assert.ok(tokens.includes("agent"));
  assert.ok(tokens.includes("运"));
  assert.ok(tokens.includes("运转"));
  assert.ok(tokens.includes("react"));
});

test("BM25 把与查询最相关的卡排前面", () => {
  const ranked = bm25Rank(buildIndex(docs), "运转循环 退出条件");
  assert.equal(ranked[0].id, "c1");
});

test("embed hashed 归一化且同文本余弦为 1", () => {
  const a = embed("Agent 运转循环");
  const b = embed("Agent 运转循环");
  let norm = 0;
  for (const value of a) norm += value * value;
  assert.ok(Math.abs(Math.sqrt(norm) - 1) < 1e-6);
  assert.ok(Math.abs(cosine(a, b) - 1) < 1e-6);
});

test("identity embedder 用稀疏向量也能算余弦", () => {
  const a = embed("工具 反馈", { kind: "identity" });
  const b = embed("工具 结果", { kind: "identity" });
  const sim = cosine(a, b);
  assert.ok(sim > 0 && sim < 1);
});

test("RRF 融合两路排名", () => {
  const fused = fuseRRF([[{ id: "x" }, { id: "y" }], [{ id: "y" }, { id: "x" }]]);
  assert.deepEqual(fused.map((hit) => hit.id), ["x", "y"]);
});

test("searchDocs 支持 bm25 / vector / hybrid", () => {
  const bm = searchDocs({ docs, query: "ReAct", mode: "bm25" });
  assert.equal(bm[0].id, "c3");
  const vec = searchDocs({ docs, query: "盒模型", mode: "vector" });
  assert.equal(vec[0].id, "c4");
  const hybrid = searchDocs({ docs, query: "工具 行动 反馈", mode: "hybrid", limit: 2 });
  assert.ok(hybrid.length > 0);
  assert.ok(hybrid[0].bm25 !== null || hybrid[0].vector !== null);
});

test("空查询与空文档返回空结果", () => {
  assert.deepEqual(searchDocs({ docs, query: "  " }), []);
  assert.deepEqual(searchDocs({ docs: [], query: "x" }), []);
});

test("评测指标：hit / mrr / ndcg", () => {
  const ranked = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.equal(hitAtK(ranked, ["b"], 1), false);
  assert.equal(hitAtK(ranked, ["b"], 2), true);
  assert.equal(mrrAtK(ranked, ["c"], 3), 1 / 3);
  assert.equal(ndcgAtK(ranked, ["c"], 3), 1 / Math.log2(4));
});

test("collectDocuments 收整个工作区的卡片与已发布页面，旧标签不裁剪语料", () => {
  const fake = {
    listCards: () => [
      { id: "c1", front: "问题 A", back: "答案 A", criteria: ["要点"], project: "p1", state: "review", tags: ["t"] },
      { id: "c2", front: "问题 B", back: "答案 B", criteria: [], project: "p2", state: "new", tags: [] },
    ],
    publishedPages: new Map([
      ["p1/a", { slug: "a", title: "页面 A", body: "正文", tags: [], project: "p1", kind: "concept" }],
      ["p1/b", { slug: "b", title: "页面 B", body: "正文", tags: [], project: null, kind: "concept" }],
    ]),
  };
  const all = collectDocuments(fake);
  assert.equal(all.length, 4);
  const only = collectDocuments(fake, { project: "p1" });
  assert.deepEqual(only.map((doc) => doc.id).sort(), ["c1", "c2", "page:a", "page:b"]);
  assert.match(only[0].text, /问题 A\n答案 A\n要点/);
});
