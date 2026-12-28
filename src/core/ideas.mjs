// 想法：append-only `ideas.jsonl`。想法不是知识点，是"值得记一笔、以后再验证"的段落：
// 状态 open → verified（被证实/已实现）/ refuted（被证伪）/ done（不必再跟进）。

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ClError, ERROR_CODES, projectForWrite, projectMatches } from "../contracts.mjs";
import { localIso } from "./time.mjs";

const IDEAS_FILE = "ideas.jsonl";
export const IDEA_STATUSES = Object.freeze(["open", "verified", "refuted", "done"]);

function ideasPath(store) {
  return path.join(store.dir, IDEAS_FILE);
}

function appendIdeaEvent(store, event) {
  fs.appendFileSync(ideasPath(store), `${JSON.stringify(event)}\n`, { mode: 0o600 });
}

/** 读全部想法（按 id 去重，保留最新状态）。 */
export function readIdeas(store) {
  const file = ideasPath(store);
  if (!fs.existsSync(file)) return [];
  const byId = new Map();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      throw new ClError(ERROR_CODES.STATE, `ideas.jsonl 有一行无法解析（${file}）。请修复后再试，插件不会覆盖它。`);
    }
    if (event.type === "idea_added" || event.type === "idea_updated") {
      byId.set(event.idea.id, event.idea);
    } else if (event.type === "idea_deleted") {
      byId.delete(event.id);
    }
  }
  return [...byId.values()].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

/** 工作区范围内的有效想法（不含墓碑）；省略/null/空串 = 当前工作区全部来源，字符串仅旧标签筛选。 */
function ideasInScope(store, project) {
  return readIdeas(store)
    .filter((idea) => projectMatches(idea.project, project));
}

export function listIdeas(store, { project = null, status = null, limit = 20 } = {}) {
  return ideasInScope(store, project)
    .filter((idea) => !status || idea.status === status)
    .slice(0, Math.max(1, Math.min(100, limit)));
}

// 线索只做保守的「关键词重叠」：中文取相邻两字，英文/数字取词；常见虚词不作为依据。
// 这不是语义模型，也不写入标签或图谱；宁可不提示，也不把泛泛而谈当成关联。
const KEYWORD_STOP_BIGRAMS = new Set([
  "一个", "一些", "一种", "一次", "一定", "一直", "一起", "一样", "一边", "一般", "一边",
  "我们", "你们", "他们", "它们", "自己", "这个", "那个", "这些", "那些", "这样", "那样", "这里", "那里",
  "什么", "怎么", "怎样", "为什", "为何", "可以", "可能", "能够", "需要", "就是", "不是", "只是", "还是",
  "也是", "都是", "没有", "如果", "因为", "所以", "但是", "然而", "然后", "而且", "或者", "以及", "并且",
  "此外", "另外", "比如", "例如", "其实", "当然", "已经", "曾经", "正在", "将要", "应该", "必须", "不妨",
  "不如", "不要", "不会", "不能", "只有", "只要", "还有", "有关", "对于", "关于", "通过", "进行", "成为",
  "作为", "觉得", "知道", "看到", "发现", "认为", "今天", "明天", "昨天", "时候", "现在", "以前", "以后",
  "之后", "之前", "当时", "其中", "之一", "方面", "问题", "地方", "东西", "事情", "方式", "办法",
]);
const KEYWORD_STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "will", "would", "can", "could",
  "should", "have", "has", "had", "not", "but", "you", "your", "yours", "its", "into", "about", "when", "then",
  "than", "they", "them", "their", "there", "here", "what", "which", "who", "how", "why", "also", "just", "more",
  "most", "very", "been", "being", "some", "any", "our", "ours", "is", "to", "of", "in", "on", "at", "as", "by",
  "or", "if", "an", "do", "does", "did", "done", "be", "we", "us", "me", "my", "he", "she", "his", "her",
]);

/** @param {string} text @returns {Map<string, number>} 关键词 → 基础权重（中文两字1；英文越长略高） */
export function ideaKeywords(text) {
  const normalized = String(text ?? "").normalize("NFKC").toLowerCase();
  const words = new Map();
  for (const match of normalized.matchAll(/[a-z0-9][a-z0-9_+#-]*/g)) {
    const word = match[0];
    if (word.length < 2 || /^\d+$/.test(word) || KEYWORD_STOP_WORDS.has(word)) continue;
    words.set(word, word.length >= 6 ? 3 : word.length >= 4 ? 2 : 1);
  }
  for (const match of normalized.matchAll(/\p{Script=Han}+/gu)) {
    const chars = Array.from(match[0]);
    for (let index = 0; index + 1 < chars.length; index += 1) {
      const bigram = chars[index] + chars[index + 1];
      if (!KEYWORD_STOP_BIGRAMS.has(bigram)) words.set(bigram, 1);
    }
  }
  return words;
}

/**
 * 把相邻命中的中文两字片段接回原句里的连续短语，英文则保留完整词。
 * 仅用于线索的可读展示；原始 `matchedKeywords` 仍保留，不推断词义、不改权重。
 */
function readablePhrases(evidence, sources) {
  const found = new Map();
  const trailingParticles = new Set(Array.from("的地得之了着过吗呢吧啊呀嘛"));
  const fillerChars = new Set(Array.from("的了之里地得着过吗呢吧啊呀嘛和与及或而并且把被在从到向于以为所是有"));
  const add = (phrase, weight) => {
    const length = Array.from(phrase).length;
    if (length < 2 || Array.from(phrase).every((char) => fillerChars.has(char))) return;
    found.set(phrase, (found.get(phrase) ?? 0) + weight);
  };
  for (const { text, isTitle } of sources) {
    const normalized = String(text ?? "").normalize("NFKC").toLowerCase();
    const sourceWeight = isTitle ? 1.5 : 1;
    for (const match of normalized.matchAll(/\p{Script=Han}+/gu)) {
      const chars = Array.from(match[0]);
      let index = 0;
      while (index + 1 < chars.length) {
        if (!evidence.has(chars[index] + chars[index + 1])) {
          index += 1;
          continue;
        }
        let end = index;
        while (end + 2 < chars.length && evidence.has(chars[end + 1] + chars[end + 2])) end += 1;
        let weight = 0;
        for (let at = index; at <= end; at += 1) weight += evidence.get(chars[at] + chars[at + 1]) ?? 0;
        const phrase = chars.slice(index, end + 2);
        while (phrase.length > 2 && trailingParticles.has(phrase[phrase.length - 1])) phrase.pop();
        add(phrase.join(""), weight * sourceWeight);
        index = end + 1;
      }
    }
    for (const match of normalized.matchAll(/[a-z0-9][a-z0-9_+#-]*/g)) {
      if (evidence.has(match[0])) add(match[0], evidence.get(match[0]) * sourceWeight);
    }
  }
  return [...found.entries()]
    .sort((a, b) => b[1] - a[1] || Array.from(b[0]).length - Array.from(a[0]).length || a[0].localeCompare(b[0]))
    .filter(([phrase], index, entries) => !entries.some(([other], otherIndex) =>
      otherIndex !== index && Array.from(other).length > Array.from(phrase).length && other.includes(phrase)))
    .slice(0, 4).map(([phrase]) => phrase);
}

/**
 * 只读线索：从当前工作区想法里挑出与页面的标题/正文有关键词重叠的 open 想法，最多两条。
 * 标题之间权重最高，标题—正文次之，正文之间仅做弱证据；至少达到 4 分才展示，避免把通用词当关联。
 * 返回原想法的浅拷贝，附 `matchedKeywords` 原始证据与 `matchedPhrases` 可读短语；不改想法、不写标签或关系。
 * @param {{title?:string, body?:string}|null} page
 * @param {Array<object>} ideas 完整想法列表（含非 open 也可，函数只取 open）
 * @param {{limit?:number}} [options]
 * @returns {Array<object>}
 */
export function relatedIdeasForPage(page, ideas, { limit = 2 } = {}) {
  const pageTitle = ideaKeywords(page?.title);
  const pageBody = ideaKeywords(page?.body);
  if (!pageTitle.size && !pageBody.size) return [];
  const cap = Math.max(1, Math.min(5, Math.trunc(Number(limit)) || 2));
  const ranked = [];
  for (const idea of Array.isArray(ideas) ? ideas : []) {
    if (!idea || idea.status !== "open" || !String(idea.title ?? "").trim()) continue;
    const ideaTitle = ideaKeywords(idea.title);
    const ideaBody = ideaKeywords(idea.body);
    const evidence = new Map();
    const add = (term, amount) => evidence.set(term, (evidence.get(term) ?? 0) + amount);
    for (const [term, weight] of pageTitle) {
      if (ideaTitle.has(term)) add(term, weight * 3);
      if (ideaBody.has(term)) add(term, weight * 2);
    }
    for (const [term, weight] of pageBody) {
      if (ideaTitle.has(term)) add(term, weight * 2);
      if (ideaBody.has(term)) add(term, weight);
    }
    const score = [...evidence.values()].reduce((sum, value) => sum + value, 0);
    if (score < 4) continue;
    const matchedKeywords = [...evidence.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([term]) => term);
    const matchedPhrases = readablePhrases(evidence, [
      { text: idea.title, isTitle: true },
      { text: idea.body, isTitle: false },
      { text: page?.title, isTitle: true },
      { text: page?.body, isTitle: false },
    ]);
    ranked.push({ idea, score, matchedKeywords, matchedPhrases });
  }
  ranked.sort((a, b) => b.score - a.score || b.matchedKeywords.length - a.matchedKeywords.length
    || String(b.idea.updatedAt ?? "").localeCompare(String(a.idea.updatedAt ?? "")) || String(a.idea.id ?? "").localeCompare(String(b.idea.id ?? "")));
  return ranked.slice(0, cap).map(({ idea, matchedKeywords, matchedPhrases }) => ({ ...idea, matchedKeywords, matchedPhrases }));
}

/**
 * 想法全量口径：total 按 project + status 过滤并**不截断**；counts 是该项目各状态的全量计数（不受 status 过滤影响）。
 * @returns {{total: number, counts: Record<string, number>}}
 */
export function ideasOverview(store, { project = null, status = null } = {}) {
  const scoped = ideasInScope(store, project);
  const counts = Object.fromEntries(IDEA_STATUSES.map((key) => [key, 0]));
  for (const idea of scoped) {
    if (Object.hasOwn(counts, idea.status)) counts[idea.status] += 1;
  }
  const total = status ? scoped.filter((idea) => idea.status === status).length : scoped.length;
  return { total, counts };
}

export function addIdea(store, input = {}) {
  if (store.config.readOnly) throw new ClError(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入想法");
  const title = String(input.title ?? "").trim();
  if (!title || title.length > 120) throw new ClError(ERROR_CODES.VALIDATE, "title 必须是 1–120 字");
  const body = String(input.body ?? "").trim().slice(0, 2000);
  const project = projectForWrite(input.project);
  const existing = readIdeas(store).find(
    (entry) =>
      projectMatches(entry.project, project) &&
      entry.title === title &&
      (entry.body ?? "") === body,
  );
  if (existing) return { ...existing, deduped: true };
  const idea = {
    id: crypto.randomUUID(),
    title,
    body,
    project,
    tags: Array.isArray(input.tags) ? input.tags.map(String).slice(0, 6) : [],
    source: input.source ?? { kind: "self" },
    status: "open",
    createdAt: localIso(store.now()),
    updatedAt: localIso(store.now()),
  };
  appendIdeaEvent(store, { type: "idea_added", idea });
  return idea;
}

export function updateIdea(store, { id, status, body } = {}) {
  if (store.config.readOnly) throw new ClError(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入想法");
  const idea = readIdeas(store).find((entry) => entry.id === id);
  if (!idea) throw new ClError(ERROR_CODES.NOT_FOUND, `想法 ${id} 不存在`);
  const next = { ...idea };
  if (status !== undefined) {
    const value = String(status);
    if (!IDEA_STATUSES.includes(value)) throw new ClError(ERROR_CODES.VALIDATE, `status 只能是 ${IDEA_STATUSES.join(" / ")}`);
    next.status = value;
  }
  if (body !== undefined) next.body = String(body).slice(0, 2000);
  next.updatedAt = localIso(store.now());
  appendIdeaEvent(store, { type: "idea_updated", idea: next });
  return next;
}

export function deleteIdea(store, { id } = {}) {
  if (store.config.readOnly) throw new ClError(ERROR_CODES.READ_ONLY, "当前是只读模式，未删除想法");
  const target = String(id ?? "").trim();
  if (!target) throw new ClError(ERROR_CODES.VALIDATE, "删除想法需要提供 id");
  const idea = readIdeas(store).find((entry) => entry.id === target);
  if (!idea) throw new ClError(ERROR_CODES.NOT_FOUND, `想法 ${target} 不存在`);
  const deletedAt = localIso(store.now());
  appendIdeaEvent(store, { type: "idea_deleted", id: target, deletedAt });
  return { ...idea, deletedAt };
}
