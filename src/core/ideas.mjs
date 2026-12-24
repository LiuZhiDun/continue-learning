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
