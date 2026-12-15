// 结构化计划（工作区级，`<state>/plan.json`）：目标 + 节点 DAG + 进度。
// 只做追加式修订：节点按 id upsert，不物理删除（可置 status=archived）。

import fs from "node:fs";
import path from "node:path";
import { ClError, ERROR_CODES } from "../contracts.mjs";
import { localIso } from "./time.mjs";

const PLAN_FILE = "plan.json";
const SCHEMA_VERSION = 1;
const KINDS = Object.freeze(["concept", "practice", "project", "review"]);
const STATUSES = Object.freeze(["todo", "active", "done", "archived"]);
/** 一次 upsert 超过 3 个节点视为高风险，需先提案预览再 confirm。 */
export const PLAN_NODE_CONFIRM_THRESHOLD = 3;

function planPath(store) {
  return path.join(store.dir, PLAN_FILE);
}

function emptyPlan() {
  return { schemaVersion: SCHEMA_VERSION, goal: null, diagnosis: null, nodes: [], updatedAt: null };
}

export function readPlan(store) {
  const file = planPath(store);
  if (!fs.existsSync(file)) return emptyPlan();
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      schemaVersion: SCHEMA_VERSION,
      goal: parsed.goal ?? null,
      diagnosis: parsed.diagnosis ?? null,
      nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
      updatedAt: parsed.updatedAt ?? null,
    };
  } catch (error) {
    throw new ClError(ERROR_CODES.STATE, `plan.json 无法解析（${error.message}）。请修复或从备份恢复，插件不会覆盖它。`);
  }
}

function writePlan(store, plan) {
  const file = planPath(store);
  const next = { ...plan, schemaVersion: SCHEMA_VERSION, updatedAt: localIso(new Date()) };
  // 原子写：写临时文件 → fsync → rename（与 config.saveConfig 同口径；PERF：覆盖写约 200ms+，临时文件+rename 约 20ms）。
  const tmp = `${file}.tmp-${process.pid}`;
  let fd;
  try {
    fd = fs.openSync(tmp, "w", 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(next, null, 2)}\n`);
    fs.fsyncSync(fd);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
  return next;
}

function validateNode(input, index) {
  const invalid = (message) => new ClError(ERROR_CODES.VALIDATE, `nodes[${index}] ${message}`);
  if (input === null || typeof input !== "object") throw invalid("必须是对象");
  const title = String(input.title ?? "").trim();
  if (!title || title.length > 80) throw invalid("title 必须是 1–80 字");
  const kind = String(input.kind ?? "concept");
  if (!KINDS.includes(kind)) throw invalid(`kind 必须是 ${KINDS.join(" / ")}`);
  const status = String(input.status ?? "todo");
  if (!STATUSES.includes(status)) throw invalid(`status 必须是 ${STATUSES.join(" / ")}`);
  const dependsOn = Array.isArray(input.dependsOn) ? input.dependsOn.map(String) : [];
  const tags = Array.isArray(input.tags) ? input.tags.map((tag) => String(tag).trim()).filter(Boolean) : [];
  const node = {
    id: input.id ? String(input.id) : null,
    title,
    kind,
    status,
    summary: input.summary == null ? "" : String(input.summary).slice(0, 300),
    dependsOn,
    tags,
  };
  if (input.cards != null) {
    const cards = Number(input.cards);
    if (!Number.isInteger(cards) || cards < 0) throw invalid("cards 必须是非负整数");
    node.cards = cards;
  }
  return node;
}

/**
 * 修订计划：upsert 节点 / 改状态 / 写目标与诊断。
 * @param {ReturnType<import("./store.mjs").Store>} store
 * @param {{goal?: object|null, diagnosis?: object|null, nodes?: Array<object>, nodeId?: string, status?: string}} input
 */
export function updatePlan(store, input = {}) {
  const plan = readPlan(store);
  if (input.goal !== undefined) plan.goal = input.goal;
  if (input.diagnosis !== undefined) plan.diagnosis = input.diagnosis;

  if (Array.isArray(input.nodes) && input.nodes.length > 0) {
    const upserts = input.nodes.map(validateNode);
    const byId = new Map(plan.nodes.map((node) => [node.id, node]));
    for (const node of upserts) {
      const id = node.id ?? `n${byId.size + 1}-${Date.now().toString(36)}`;
      const previous = byId.get(id);
      byId.set(id, {
        ...(previous ?? {}),
        ...node,
        id,
        order: previous?.order ?? byId.size,
      });
      delete byId.get(id).order;
    }
    plan.nodes = [...byId.values()];
  }

  if (input.nodeId) {
    const node = plan.nodes.find((entry) => entry.id === input.nodeId);
    if (!node) throw new ClError(ERROR_CODES.NOT_FOUND, `计划节点 ${input.nodeId} 不存在`);
    const status = String(input.status ?? "");
    if (!STATUSES.includes(status)) throw new ClError(ERROR_CODES.VALIDATE, `status 必须是 ${STATUSES.join(" / ")}`);
    node.status = status;
  }

  return writePlan(store, plan);
}

/** 高风险变更判定：一次写入 >3 个节点，或任何归档操作。 */
export function planChangeRisk(input = {}) {
  const reasons = [];
  const nodes = Array.isArray(input.nodes) ? input.nodes : [];
  if (nodes.length > PLAN_NODE_CONFIRM_THRESHOLD) reasons.push(`批量写入 ${nodes.length} 个节点`);
  if (input.status === "archived") reasons.push("归档节点");
  if (nodes.some((node) => node && node.status === "archived")) reasons.push("节点含 archived");
  return { risky: reasons.length > 0, reasons };
}

/** 高风险计划变更的提案预览：只读，不写盘。 */
export function proposePlanChange(store, input = {}) {
  const plan = readPlan(store);
  const risk = planChangeRisk(input);
  const nodes = Array.isArray(input.nodes) ? input.nodes : [];
  const upsertIds = nodes.map((node) => node?.id).filter(Boolean);
  const existingIds = new Set(plan.nodes.map((node) => node.id));
  const summary = {
    currentNodes: plan.nodes.length,
    upsertNodes: nodes.length,
    newNodes: nodes.filter((node) => node?.id && !existingIds.has(String(node.id))).length,
    updatedNodes: upsertIds.filter((id) => existingIds.has(String(id))).length,
    statusChange: input.nodeId ? { nodeId: input.nodeId, from: plan.nodes.find((n) => n.id === input.nodeId)?.status ?? null, to: input.status ?? null } : null,
    goalChange: input.goal !== undefined,
    reasons: risk.reasons,
  };
  return {
    ok: true,
    proposal: true,
    requiresConfirm: true,
    summary,
    message: `高风险计划变更（${risk.reasons.join("、")}）：请先向用户展示变更摘要，确认后带 confirm:true 重调 cl_plan`,
  };
}

/** 视图：节点完成度、当前节点、下一节点。 */
export function planViewOf(plan) {
  const done = plan.nodes.filter((node) => node.status === "done").length;
  const active = plan.nodes.find((node) => node.status === "active") ?? null;
  return {
    ...plan,
    progress: { done, total: plan.nodes.length, percent: plan.nodes.length === 0 ? 0 : Math.round((done / plan.nodes.length) * 100) },
    activeNode: active,
  };
}

export function planView(store) {
  return planViewOf(readPlan(store));
}

/** 按节点 id 取标签过滤（节点 tags + 节点 id），供会话出卡用。 */
export function nodeTagFilter(store, nodeId) {
  const plan = readPlan(store);
  const node = plan.nodes.find((entry) => entry.id === nodeId);
  if (!node) throw new ClError(ERROR_CODES.NOT_FOUND, `计划节点 ${nodeId} 不存在；先用 cl_plan 建节点`);
  return [node.id, ...(node.tags ?? [])];
}
