// 建卡/改卡/删卡：校验、去重、墓碑、批量上限。
// 只经工具调用，不直接暴露给 agent 的文件读写。

import {
  ERROR_CODES,
  FORMS,
  ANSWER_KINDS,
  assertSource,
  assertString,
  fail,
  projectForWrite,
  WORKSPACE_PROJECT_KEY,
  normalizeTags,
  truncate,
} from "../contracts.mjs";
import { emptyCardFields } from "./fsrs.mjs";
import { localIso } from "./time.mjs";
import { newId } from "./store.mjs";

export const MAX_CARDS_PER_CALL = 10;
/** 改期批量确认阈值：一次超过 5 张视为高风险，需先提案预览再 confirm。 */
export const RESCHEDULE_CONFIRM_THRESHOLD = 5;

/** 需要「外部事实」来源的 kind：这些来源必须有判据与引文，否则可靠性无从谈起。 */
export const EXTERNAL_FACT_KINDS = ["web", "skill", "preset"];

/** 证据强度三档：external-verified / external-unverified / self。 */
// 外部来源 = 有外部事实主张的 web/skill/preset；note/loose/node 等本地来源算 local（可核对，但不算外部证据）。
const EXTERNAL_KINDS = new Set(["web", "skill", "preset"]);

export const isExternalSource = (kind) => EXTERNAL_KINDS.has(kind ?? "");

/**
 * 判据分级：前缀「必答：/必答:/required:」或「加分：/加分:/bonus:」；无前缀按必答。
 * 只做字符串约定解析，不改卡片存储格式（criteria 仍是 string[]）。
 * @param {string} text
 * @returns {{level: "required"|"bonus", text: string}}
 */
export function criterionLevel(text) {
  const raw = String(text ?? "").trim();
  const match = /^(必答|加分|required|bonus)\s*[:：]\s*(.*)$/i.exec(raw);
  if (!match) return { level: "required", text: raw };
  const level = match[1].toLowerCase() === "加分" || match[1].toLowerCase() === "bonus" ? "bonus" : "required";
  return { level, text: match[2].trim() };
}

/** 把 criteria 拆成必答 / 加分两组（无前缀一律必答）。 */
export function parseCriteria(criteria) {
  const required = [];
  const bonus = [];
  for (const entry of criteria ?? []) {
    const parsed = criterionLevel(entry);
    if (!parsed.text) continue;
    if (parsed.level === "bonus") bonus.push(parsed.text);
    else required.push(parsed.text);
  }
  return { required, bonus };
}

export function evidenceTier(card) {
  const kind = card?.source?.kind ?? "self";
  if (kind === "self") return "self";
  if (!EXTERNAL_KINDS.has(kind)) return "local";
  const evidence = card?.evidence ?? {};
  const hasQuote = typeof evidence.quote === "string" && evidence.quote.trim() !== "";
  const hasUrl = (typeof evidence.url === "string" && /^https?:\/\//i.test(evidence.url)) ||
    (kind === "web" && /^https?:\/\//i.test(card?.source?.ref ?? ""));
  return hasQuote && hasUrl ? "external-verified" : "external-unverified";
}

function normalizeEvidence(input) {
  if (input === undefined) return undefined;
  if (!input || typeof input !== "object") fail(ERROR_CODES.VALIDATE, "evidence 必须是对象 {url, quote, fetchedAt}");
  const evidence = {};
  if (input.url !== undefined) evidence.url = assertString(input.url, "evidence.url", { max: 1000 });
  if (input.quote !== undefined) evidence.quote = assertString(input.quote, "evidence.quote", { max: 2000 });
  if (input.fetchedAt !== undefined) evidence.fetchedAt = assertString(input.fetchedAt, "evidence.fetchedAt", { max: 40 });
  if (!evidence.url && !evidence.quote) {
    fail(ERROR_CODES.VALIDATE, "evidence 至少要有 url（可打开链接）或 quote（引文原文），否则不算证据");
  }
  return evidence;
}

const clone = (value) => JSON.parse(JSON.stringify(value));

function normalizeFront(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function bigrams(text) {
  const result = new Set();
  for (let i = 0; i < text.length - 1; i += 1) result.add(text.slice(i, i + 2));
  return result;
}

/** 粗略相似度（Sørensen–Dice），用于同项目重复建卡提示。 */
export function frontSimilarity(a, b) {
  const left = bigrams(normalizeFront(a));
  const right = bigrams(normalizeFront(b));
  if (left.size === 0 || right.size === 0) return 0;
  let overlap = 0;
  for (const gram of left) if (right.has(gram)) overlap += 1;
  return (2 * overlap) / (left.size + right.size);
}

function validateCreate(input) {
  if (!input || typeof input !== "object") fail(ERROR_CODES.VALIDATE, "每张卡必须是对象");
  const front = assertString(input.front, "front", { max: 500 });
  const source = assertSource(input.source);
  const result = {
    front,
    back: input.back ? assertString(input.back, "back", { max: 2000, required: false }) : "",
    criteria: Array.isArray(input.criteria)
      ? input.criteria.map((item) => assertString(item, "criteria[]", { max: 300 }))
      : [],
    tags: normalizeTags(input.tags),
    source,
  };
  if (input.form !== undefined) {
    if (!FORMS.includes(input.form)) fail(ERROR_CODES.VALIDATE, `form 必须是 ${FORMS.join("/")}`);
    result.form = input.form;
  }
  if (input.answer !== undefined) {
    result.answer = assertString(input.answer, "answer", { max: 1000 });
    const kind = input.answerKind ?? "text";
    if (!ANSWER_KINDS.includes(kind)) fail(ERROR_CODES.VALIDATE, `answerKind 必须是 ${ANSWER_KINDS.join("/")}`);
    result.answerKind = kind;
  }
  const evidence = normalizeEvidence(input.evidence);
  if (evidence) result.evidence = evidence;
  if (input.form === undefined) delete result.form;
  return result;
}

/**
 * @param {import("./store.mjs").Store} store
 * @param {{cards: object[], mode?: string, project?: string|null, sessionId?: string, confirm?: boolean}} args
 */
export function addCards(store, args) {
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入卡片");
  const mode = args.mode ?? "create";
  if (!["create", "update", "delete"].includes(mode)) {
    fail(ERROR_CODES.VALIDATE, "mode 必须是 create/update/delete");
  }
  const input = Array.isArray(args.cards) ? args.cards : [];
  if (input.length === 0) fail(ERROR_CODES.VALIDATE, "cards 不能为空");
  if (input.length > MAX_CARDS_PER_CALL) {
    fail(ERROR_CODES.VALIDATE, `一次最多 ${MAX_CARDS_PER_CALL} 张卡`);
  }
  const project = projectForWrite(args.project);
  const now = store.now();
  const nowIso = localIso(now);
  const created = [];
  const updated = [];
  const deleted = [];
  const skipped = [];
  const warnings = [];

  if (mode === "delete") {
    if (args.confirm !== true) fail(ERROR_CODES.VALIDATE, "删除必须带 confirm: true");
    let backedUp = false;
    for (const item of input) {
      const id = item?.id;
      if (!id) {
        skipped.push({ id: null, reason: "缺少 id" });
        continue;
      }
      const card = store.getCard(id);
      if (!card) {
        skipped.push({ id, reason: store.deleted.has(id) ? "已删除（幂等）" : "不存在" });
        continue;
      }
      if (!backedUp) {
        store.backup("delete");
        backedUp = true;
      }
      store.appendCardDeleted(id);
      deleted.push(id);
    }
    return { created, updated, deleted, skipped, warnings };
  }

  if (mode === "update") {
    for (const item of input) {
      const id = item?.id;
      const card = id ? store.getCard(id) : null;
      if (!card) {
        skipped.push({ id: id ?? null, reason: "不存在" });
        continue;
      }
      const next = clone(card);
      if (item.front !== undefined) next.front = assertString(item.front, "front", { max: 500 });
      if (item.back !== undefined) next.back = assertString(item.back, "back", { max: 2000, required: false });
      if (item.criteria !== undefined) {
        next.criteria = Array.isArray(item.criteria)
          ? item.criteria.map((entry) => assertString(entry, "criteria[]", { max: 300 }))
          : [];
        if (next.criteria.length === 0) {
          warnings.push({ id: next.id, front: next.front, issues: ["这张卡没有对照要点（criteria），后续回顾只能按 back/source 对照"] });
        }
      }
      if (item.evidence !== undefined) {
        const evidence = normalizeEvidence(item.evidence);
        if (evidence) next.evidence = evidence;
        else delete next.evidence;
      }
      if (item.tags !== undefined) next.tags = normalizeTags(item.tags);
      if (item.source !== undefined) next.source = assertSource(item.source);
      if (evidenceTier(next) === "external-unverified" && item.evidence === undefined) {
        warnings.push({ id: next.id, front: next.front, issues: ["外部来源仍缺证据（evidence.url + evidence.quote）"] });
      }
      next.updatedAt = nowIso;
      store.appendCardEvent(next, "card_updated");
      updated.push(id);
    }
    return { created, updated, deleted, skipped, warnings };
  }

  // create
  for (const item of input) {
    const fields = validateCreate(item);
    if (EXTERNAL_FACT_KINDS.includes(fields.source.kind) && (fields.criteria ?? []).length === 0) {
      fail(
        ERROR_CODES.VALIDATE,
        `来源是 ${fields.source.kind}（外部事实）时必须给 criteria 对照要点：没有对照要点，只能凭印象回顾，难以核对来源`,
      );
    }
    const duplicate = store
      .listCards()
      .find((card) => frontSimilarity(card.front, fields.front) > 0.9);
    if (duplicate) {
      skipped.push({ front: fields.front, reason: `疑似重复：${duplicate.id}` });
      continue;
    }
    const tags = [...fields.tags];
    if (project && project !== WORKSPACE_PROJECT_KEY && !tags.includes(`project/${project}`)) tags.push(`project/${project}`);
    const card = {
      id: newId(),
      ...fields,
      tags,
      project,
      createdAt: nowIso,
      updatedAt: nowIso,
      sessionId: args.sessionId ?? undefined,
      ...emptyCardFields(now),
      ratingSum: 0,
      ratingCount: 0,
    };
    if (card.sessionId === undefined) delete card.sessionId;
    store.appendCardEvent(card, "card_created");
    created.push(card.id);
    const issues = [];
    if ((card.criteria ?? []).length === 0) {
      issues.push("没有对照要点（criteria）：回顾只能按 back/source 对照，建议补上「可以想到什么」");
    }
    if ((card.source?.kind ?? "self") === "self") {
      issues.push("来源是自评（self）：可靠性有限，补到真实资料/页面后用 update 升级来源");
    }
    if (evidenceTier(card) === "external-unverified") {
      issues.push("外部来源缺证据（evidence.url + evidence.quote）：这只是一句转述，建议补上引文与链接");
    }
    if (issues.length) warnings.push({ id: card.id, front: card.front, issues });
  }
  return { created, updated, deleted, skipped, warnings };
}

/** 给 agent 的卡片视图：不暴露 stability/difficulty。 */
export function cardView(card) {
  const view = {
    cardId: card.id,
    front: card.front,
    due: card.due,
    reps: card.reps,
    lapses: card.lapses,
    source: card.source,
  };
  if (card.back) view.back = card.back;
  if (card.criteria?.length) view.criteria = card.criteria;
  if (card.evidence) view.evidence = card.evidence;
  view.sourceTier = evidenceTier(card);
  if (card.form) view.form = card.form;
  if (card.project) view.project = card.project;
  return view;
}

export { truncate };

/**
 * 改期（M2，P1）：due 为 ISO 日期/时间；skipLearning=true 表示"今天先不学"，推到下一个学习日的 dayStartHour。
 * @param {import("./store.mjs").Store} store
 * @param {{cardIds: string[], due?: string, skipLearning?: boolean}} input
 */
function rescheduleTarget(store, { due, skipLearning }) {
  if (!due && !skipLearning) fail(ERROR_CODES.VALIDATE, "due 与 skipLearning 至少给一个");
  if (skipLearning) {
    const now = new Date();
    const dayStartHour = store.config.dayStartHour ?? 4;
    const base = new Date(now);
    if (now.getHours() >= dayStartHour) base.setDate(base.getDate() + 1);
    base.setHours(dayStartHour, 0, 0, 0);
    return base;
  }
  const target = new Date(due);
  if (Number.isNaN(target.getTime())) fail(ERROR_CODES.VALIDATE, "due 不是合法时间（ISO 格式）");
  return target;
}

/** 批量改期超过阈值时的高风险提案预览：只读，不写盘。 */
export function proposeReschedule(store, { cardIds, due, skipLearning = false }) {
  const ids = [...new Set(cardIds ?? [])].filter(Boolean).slice(0, 50);
  if (ids.length === 0) fail(ERROR_CODES.VALIDATE, "cardIds 不能为空");
  const target = rescheduleTarget(store, { due, skipLearning });
  const readOnly = store.config?.readOnly === true;
  const items = ids.map((cardId) => {
    const exists = Boolean(store.getCard(cardId));
    return { cardId, exists, writable: exists && !readOnly };
  });
  const dueIso = localIso(target);
  const writable = items.filter((item) => item.writable).length;
  const missing = items.filter((item) => !item.exists).length;
  const blockedReadOnly = readOnly ? items.filter((item) => item.exists).length : 0;
  const detail = missing ? `，${missing} 张不存在不会改动` : "";
  const message = readOnly
    ? `当前是只读模式，不能改期：请求 ${items.length} 张，可写 0 张；未写入任何卡片。`
    : writable > 0
      ? `将把 ${writable} 张卡改期到 ${dueIso}（共请求 ${items.length} 张${detail}）：请先把清单给用户确认，再带 confirm:true 重调 cl_reschedule`
      : `请求 ${items.length} 张，可写 0 张：没有找到可改期的卡（${missing} 张不存在）；未写入任何卡片。`;
  return {
    ok: true,
    proposal: true,
    requiresConfirm: true,
    count: items.length,
    writable,
    items,
    due: dueIso,
    summary: { requested: items.length, changes: writable, missing, blockedReadOnly, due: dueIso },
    message,
  };
}

export function rescheduleCards(store, { cardIds, due, skipLearning = false }) {
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未改期");
  const ids = [...new Set(cardIds ?? [])].filter(Boolean).slice(0, 50);
  if (ids.length === 0) fail(ERROR_CODES.VALIDATE, "cardIds 不能为空");
  const target = rescheduleTarget(store, { due, skipLearning });
  // 先确认整批都存在，避免写到一半才发现缺失卡而留下部分改期。
  for (const cardId of ids) {
    if (!store.getCard(cardId)) fail(ERROR_CODES.NOT_FOUND, `卡片不存在：${cardId}`);
  }
  const results = [];
  for (const cardId of ids) {
    const card = store.getCard(cardId);
    const next = { ...card, due: localIso(target), updatedAt: localIso(new Date()) };
    store.appendCardEvent(next, "card_updated");
    results.push({ cardId, due: next.due });
  }
  return { rescheduled: results.length, items: results };
}
