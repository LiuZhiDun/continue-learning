// 本地检索：BM25 倒排 + 可插拔稀疏/哈希向量 + RRF 融合。纯计算、只读、不联网。
// 接口刻意保持可替换：embedder 换成真模型时，上层 searchDocs 不变（DESIGN §18）。

const CJK_RUN = /[\u4e00-\u9fff]+/g;
const WORD = /[a-z0-9_]+/g;

/** 分词：拉丁词/数字按词，中文按单字 + bigram（无词典时的稳定近似）。 */
export function tokenize(text) {
  const source = String(text ?? "").toLowerCase();
  const tokens = [];
  for (const match of source.matchAll(WORD)) tokens.push(match[0]);
  for (const match of source.matchAll(CJK_RUN)) {
    const run = match[0];
    for (let i = 0; i < run.length; i += 1) {
      tokens.push(run[i]);
      if (i + 1 < run.length) tokens.push(run.slice(i, i + 2));
    }
  }
  return tokens;
}

/** @param {Array<{id:string,text:string,kind?:string,meta?:object,tokens?:string[]}>} docs */
export function buildIndex(docs) {
  const list = (docs ?? []).map((doc, idx) => ({ ...doc, idx, tokens: doc.tokens ?? tokenize(doc.text) }));
  const df = new Map();
  const postings = new Map();
  let totalLength = 0;
  for (const doc of list) {
    totalLength += doc.tokens.length;
    const tf = new Map();
    for (const term of doc.tokens) tf.set(term, (tf.get(term) ?? 0) + 1);
    for (const [term, count] of tf) {
      df.set(term, (df.get(term) ?? 0) + 1);
      if (!postings.has(term)) postings.set(term, new Map());
      postings.get(term).set(doc.idx, count);
    }
  }
  return { docs: list, df, postings, avgdl: totalLength / (list.length || 1), n: list.length };
}

/** BM25 排序，返回按分数降序的 [{id, score}]。 */
export function bm25Rank(index, query, { k1 = 1.2, b = 0.75, tokens = null } = {}) {
  const queryTokens = tokens ?? tokenize(query);
  const scores = new Map();
  for (const term of new Set(queryTokens)) {
    const posting = index.postings.get(term);
    if (!posting) continue;
    const idf = Math.log(1 + (index.n - posting.size + 0.5) / (posting.size + 0.5));
    for (const [idx, tf] of posting) {
      const docLength = index.docs[idx].tokens.length;
      const denom = tf + k1 * (1 - b + (b * docLength) / (index.avgdl || 1));
      const score = idf * ((tf * (k1 + 1)) / (denom || 1));
      scores.set(idx, (scores.get(idx) ?? 0) + score);
    }
  }
  return [...scores.entries()]
    .map(([idx, score]) => ({ id: index.docs[idx].id, score }))
    .sort((a, b2) => b2.score - a.score);
}

function fnv1a(str, seed = 2166136261) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/** 可插拔 embedder：identity=稀疏原样；hashed=固定维度双哈希投影（无模型、无依赖）。 */
export const EMBEDDERS = {
  identity(tokens) {
    const vec = new Map();
    for (const token of tokens) vec.set(token, (vec.get(token) ?? 0) + 1);
    let norm = 0;
    for (const value of vec.values()) norm += value * value;
    norm = Math.sqrt(norm) || 1;
    for (const [key, value] of vec) vec.set(key, value / norm);
    return vec;
  },
  hashed(tokens, { dims = 256 } = {}) {
    const vec = new Float32Array(dims);
    for (const token of tokens) {
      vec[fnv1a(token) % dims] += 1;
      vec[fnv1a(token, 0x9e3779b9) % dims] += 0.5;
    }
    let norm = 0;
    for (const value of vec) norm += value * value;
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < dims; i += 1) vec[i] /= norm;
    return vec;
  },
};

/** @returns {Float32Array|Map<string,number>} */
export function embed(text, { kind = "hashed", dims = 256, tokens = null } = {}) {
  const fn = EMBEDDERS[kind];
  if (!fn) throw new Error(`unknown embedder: ${kind}`);
  return fn(tokens ?? tokenize(text), { dims });
}

/** 余弦相似度；两侧都归一化时等于点积。支持 Float32Array 与 Map。 */
export function cosine(a, b) {
  if (a instanceof Float32Array && b instanceof Float32Array) {
    let dot = 0;
    for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
    return dot;
  }
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [key, value] of small) dot += value * (big.get(key) ?? 0);
  return dot;
}

/** Reciprocal Rank Fusion：多路排名融合，免调参。 */
export function fuseRRF(rankings, { k = 60, weights = null } = {}) {
  const scores = new Map();
  (rankings ?? []).forEach((ranking, index) => {
    const weight = weights?.[index] ?? 1;
    ranking.forEach((hit, rank) => {
      scores.set(hit.id, (scores.get(hit.id) ?? 0) + weight / (k + rank + 1));
    });
  });
  return [...scores.entries()].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/** 统一检索入口：mode = bm25 | vector | hybrid。 */
export function searchDocs({ docs, query, limit = 10, mode = "hybrid", embedder = "hashed", dims = 256 } = {}) {
  const text = String(query ?? "").trim();
  if (!text) return [];
  const index = buildIndex(docs);
  if (!index.n) return [];
  const bm25 = bm25Rank(index, text);
  if (mode === "bm25") {
    return bm25.slice(0, limit).map((hit) => ({ ...hit, bm25: hit.score, vector: null }));
  }
  const queryVec = embed(text, { kind: embedder, dims });
  const vector = index.docs
    .map((doc) => ({ id: doc.id, score: cosine(queryVec, embed(doc.text, { kind: embedder, dims, tokens: doc.tokens })) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score);
  if (mode === "vector") {
    return vector.slice(0, limit).map((hit) => ({ ...hit, bm25: null, vector: hit.score }));
  }
  const fused = fuseRRF([bm25, vector]);
  const bm25ById = new Map(bm25.map((hit) => [hit.id, hit.score]));
  const vectorById = new Map(vector.map((hit) => [hit.id, hit.score]));
  return fused
    .slice(0, limit)
    .map((hit) => ({ ...hit, bm25: bm25ById.get(hit.id) ?? null, vector: vectorById.get(hit.id) ?? null }));
}

/** 从 store 收集可检索文档：卡片整卡（front+back+criteria）与已发布页面。 */
export function collectDocuments(store, { project = null } = {}) {
  const docs = [];
  for (const card of store.listCards()) {
    if (project && (card.project ?? "default") !== project) continue;
    docs.push({
      id: card.id,
      kind: "card",
      text: [card.front, card.back, ...(card.criteria ?? [])].filter(Boolean).join("\n"),
      meta: { state: card.state, tags: card.tags ?? [], project: card.project ?? "default" },
    });
  }
  for (const page of store.publishedPages.values()) {
    if (project && (page.project ?? null) !== project) continue;
    docs.push({
      id: `page:${page.slug}`,
      kind: "page",
      text: [page.title, page.body, ...(page.tags ?? [])].filter(Boolean).join("\n"),
      meta: { slug: page.slug, kind: page.kind, project: page.project ?? null },
    });
  }
  return docs;
}

/** 评测：命中@k。 */
export function hitAtK(ranked, gold, k = 10) {
  const top = ranked.slice(0, k).map((hit) => hit.id);
  return gold.some((id) => top.includes(id));
}

/** 评测：MRR@k。 */
export function mrrAtK(ranked, gold, k = 10) {
  const top = ranked.slice(0, k).map((hit) => hit.id);
  for (let i = 0; i < top.length; i += 1) if (gold.includes(top[i])) return 1 / (i + 1);
  return 0;
}

/** 评测：nDCG@k（二元相关）。 */
export function ndcgAtK(ranked, gold, k = 10) {
  const top = ranked.slice(0, k).map((hit) => hit.id);
  let dcg = 0;
  top.forEach((id, index) => {
    if (gold.includes(id)) dcg += 1 / Math.log2(index + 2);
  });
  let idcg = 0;
  for (let i = 0; i < Math.min(gold.length, k); i += 1) idcg += 1 / Math.log2(i + 2);
  return idcg === 0 ? 0 : dcg / idcg;
}
