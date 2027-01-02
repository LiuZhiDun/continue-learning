// 结构化计划（工作区级，`<state>/plan.json`）：目标 + 节点 DAG + 进度。
// 只做追加式修订：节点按 id upsert，不物理删除（可置 status=archived）。

import fs from "node:fs";
import path from "node:path";
import { ClError, ERROR_CODES } from "../contracts.mjs";
import { localIso } from "./time.mjs";

const PLAN_FILE = "plan.json";
const SCHEMA_VERSION = 2;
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
  // 数据格式迁移（v1 → v2：节点新增可选 order）：覆盖前先备份旧文件；备份失败则 fail-closed，不覆盖原文件。
  if (fs.existsSync(file)) {
    let previousVersion = null;
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      previousVersion = raw?.schemaVersion ?? 1;
    } catch {
      previousVersion = null;
    }
    if (previousVersion !== null && previousVersion !== SCHEMA_VERSION) {
      const backup = `${file}.v${previousVersion}.bak`;
      if (!fs.existsSync(backup)) {
        try {
          fs.copyFileSync(file, backup);
        } catch (error) {
          throw new ClError(ERROR_CODES.STATE, `plan.json 迁移备份失败（${error.message}）。为避免数据丢失，本次不写入。`);
        }
      }
    }
  }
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

function validateNode(input, index, previous = null) {
  const invalid = (message) => new ClError(ERROR_CODES.VALIDATE, `nodes[${index}] ${message}`);
  if (input === null || typeof input !== "object") throw invalid("必须是对象");
  const title = input.title === undefined ? (previous?.title ?? "") : String(input.title).trim();
  if (!title || title.length > 80) throw invalid("title 必须是 1–80 字");
  const kind = input.kind === undefined ? (previous?.kind ?? "concept") : String(input.kind);
  if (!KINDS.includes(kind)) throw invalid(`kind 必须是 ${KINDS.join(" / ")}`);
  const status = input.status === undefined ? (previous?.status ?? "todo") : String(input.status);
  if (!STATUSES.includes(status)) throw invalid(`status 必须是 ${STATUSES.join(" / ")}`);
  const dependsOn = input.dependsOn === undefined
    ? (Array.isArray(previous?.dependsOn) ? previous.dependsOn.map(String) : [])
    : (Array.isArray(input.dependsOn) ? input.dependsOn.map(String) : []);
  const tags = input.tags === undefined
    ? (Array.isArray(previous?.tags) ? previous.tags.map((tag) => String(tag).trim()).filter(Boolean) : [])
    : (Array.isArray(input.tags) ? input.tags.map((tag) => String(tag).trim()).filter(Boolean) : []);
  const summary = input.summary === undefined
    ? (previous?.summary == null ? "" : String(previous.summary).slice(0, 300))
    : (input.summary == null ? "" : String(input.summary).slice(0, 300));
  const node = {
    id: input.id ? String(input.id) : null,
    title,
    kind,
    status,
    summary,
    dependsOn,
    tags,
  };
  if (input.cards !== undefined) {
    const cards = Number(input.cards);
    if (!Number.isInteger(cards) || cards < 0) throw invalid("cards 必须是非负整数");
    node.cards = cards;
  } else if (previous?.cards != null) {
    node.cards = previous.cards;
  }
  if (input.order !== undefined && input.order !== null && Number.isFinite(Number(input.order))) node.order = Number(input.order);
  else if (previous && Number.isFinite(Number(previous.order))) node.order = Number(previous.order);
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
    const byId = new Map(plan.nodes.map((node) => [node.id, node]));
    input.nodes.forEach((raw, index) => {
      const rawId = raw && raw.id ? String(raw.id) : null;
      const previous = rawId ? byId.get(rawId) : null;
      const node = validateNode(raw, index, previous);
      const id = node.id ?? `n${byId.size + 1}-${Date.now().toString(36)}`;
      byId.set(id, { ...(previous ?? {}), ...node, id });
    });
    plan.nodes = [...byId.values()];
    // 已存在用户自定义顺序时，新节点默认排到末尾；已有节点保留原 order。
    if (plan.nodes.some((node) => Number.isFinite(Number(node.order)))) {
      let max = 0;
      for (const node of plan.nodes) if (Number.isFinite(Number(node.order)) && Number(node.order) > max) max = Number(node.order);
      for (const node of plan.nodes) if (!Number.isFinite(Number(node.order))) node.order = (max += 1);
    }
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

function naturalKey(id) {
  return String(id ?? "").toLowerCase().replace(/(\d+)/g, (digits) => digits.padStart(12, "0"));
}

function naturalCompare(a, b) {
  const left = naturalKey(a);
  const right = naturalKey(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * 路径显示顺序：用户拖动保存过 order 时按 order 升序，否则按节点 id 自然排序
 * （n1 → n1.1 → n1.1b → n1.2 → n2；避免存储顺序把 n1.6 排到 n1.1 前）。
 */
export function orderPlanNodes(nodes) {
  const list = Array.isArray(nodes) ? [...nodes] : [];
  const hasOrder = list.some((node) => Number.isFinite(Number(node?.order)));
  return list.sort((a, b) => {
    if (hasOrder) {
      const ao = Number.isFinite(Number(a?.order)) ? Number(a.order) : Number.POSITIVE_INFINITY;
      const bo = Number.isFinite(Number(b?.order)) ? Number(b.order) : Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
    }
    return naturalCompare(a?.id, b?.id);
  });
}

/** 保存用户在路径图里拖动后的节点顺序（必须包含当前全部节点，且不重复）。 */
export function reorderPlan(store, ids) {
  const plan = readPlan(store);
  const order = Array.isArray(ids) ? ids.map(String) : null;
  const existingIds = plan.nodes.map((node) => node.id);
  if (!order || order.length !== existingIds.length || new Set(order).size !== order.length || !order.every((id) => existingIds.includes(id))) {
    throw new ClError(ERROR_CODES.VALIDATE, "ids 必须恰好包含当前全部计划节点，且不能重复");
  }
  const byId = new Map(plan.nodes.map((node) => [node.id, node]));
  plan.nodes = order.map((id, index) => ({ ...byId.get(id), order: index }));
  const written = writePlan(store, plan);
  return planViewOf(written, store.config.goals ?? null);
}

/**
 * 当前目标能展示的诊断：新诊断带 goalTitle/goalOutcome，旧记录没有绑定信息。
 * 没有目标时保持原行为；有目标时只认与当前目标标题、成果一致的快照，避免旧主题串台。
 * 读取不销毁原记录，只影响对外视图。
 */
export function diagnosisForGoal(diagnosis, goal) {
  if (diagnosis == null) return null;
  if (!goal) return diagnosis;
  const bound = diagnosis.goalTitle === String(goal.title ?? "")
    && String(diagnosis.goalOutcome ?? "") === String(goal.outcome ?? "");
  return bound ? diagnosis : null;
}

/** 视图：节点完成度、当前节点、下一节点；nodes 按用户/自然顺序排列。 */
export function planViewOf(plan, goal = null) {
  const nodes = orderPlanNodes(plan.nodes);
  const activeNodes = nodes.filter((node) => node.status !== "archived");
  // 完成度只统计可执行的叶子节点：阶段/章节等容器节点只用于分组，不进入分母，
  // 否则「阶段本身」会被当成单元计入（如 3 阶段 + 8 单元显示成 11 个单元）。
  const leafNodes = planLeafNodes(activeNodes);
  const done = leafNodes.filter((node) => node.status === "done").length;
  // 当前节点优先取活跃叶子（章/节），避免容器节点（阶段、含子节点的章）抢占标题与下一步。
  const active = leafNodes.find((node) => node.status === "active")
    ?? activeNodes.find((node) => node.status === "active")
    ?? null;
  return {
    ...plan,
    diagnosis: diagnosisForGoal(plan.diagnosis ?? null, goal),
    nodes,
    progress: { done, total: leafNodes.length, percent: leafNodes.length === 0 ? 0 : Math.round((done / leafNodes.length) * 100) },
    activeNode: active,
  };
}

/**
 * 活跃节点的叶子集合：父子关系与面板路径树一致，只按最长合法 id 前缀判定；
 * dependsOn 只是学习前置条件，不参与层级。有子节点的容器不计入完成度；
 * 全部有子节点时兜底返回全部节点。
 */
export function planLeafNodes(nodes) {
  const list = Array.isArray(nodes) ? nodes.filter((node) => node && node.id != null) : [];
  const ids = list.map((node) => String(node.id));
  const hasChild = new Set();
  for (const node of list) {
    const id = String(node.id);
    let parent = null;
    for (const pid of ids) {
      if (!pid || pid === id || !id.startsWith(pid)) continue;
      const rest = id.slice(pid.length);
      const valid =
        /^\.[A-Za-z0-9_-]+$/.test(rest)
        || /^[A-Za-z]\d*$/.test(rest)
        || (/^\d+$/.test(rest) && /[A-Za-z]$/.test(pid));
      if (valid && (!parent || pid.length > parent.length)) parent = pid;
    }
    if (parent) hasChild.add(parent);
  }
  const leaves = list.filter((node) => !hasChild.has(String(node.id)));
  return leaves.length ? leaves : list;
}

export function planView(store) {
  return planViewOf(readPlan(store), store.config.goals ?? null);
}

function briefNode(node) {
  if (!node) return null;
  return { id: node.id, title: node.title, kind: node.kind, status: node.status };
}

/**
 * 精简计划视图：保留进度、当前节点与未归档节点的大纲，省略节点概述/依赖/标签等长字段。
 * 只用于读回执与日常写入确认；完整结构仍由 planViewOf 返回。
 */
export function briefPlanView(view) {
  const allNodes = Array.isArray(view?.nodes) ? view.nodes : [];
  const activeNodes = allNodes.filter((node) => node && node.status !== "archived");
  return {
    version: view?.version ?? null,
    updatedAt: view?.updatedAt ?? null,
    goal: view?.goal ?? null,
    diagnosis: view?.diagnosis ?? null,
    progress: view?.progress ?? { done: 0, total: 0, percent: 0 },
    activeNode: briefNode(view?.activeNode),
    nodes: activeNodes.map(briefNode),
    archivedCount: allNodes.length - activeNodes.length,
  };
}

/** 按节点 id 取标签过滤（节点 tags + 节点 id），供会话出卡用。 */
export function nodeTagFilter(store, nodeId) {
  const plan = readPlan(store);
  const node = plan.nodes.find((entry) => entry.id === nodeId);
  if (!node) throw new ClError(ERROR_CODES.NOT_FOUND, `计划节点 ${nodeId} 不存在；先用 cl_plan 建节点`);
  return [node.id, ...(node.tags ?? [])];
}
