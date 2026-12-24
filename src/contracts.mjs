// 契约层：错误码、枚举、校验与评分映射。
// 本文件不依赖任何宿主模块，core 与 hosts 都可引用。

export const ERROR_CODES = Object.freeze({
  VALIDATE: "E_VALIDATE",
  NOT_FOUND: "E_NOT_FOUND",
  STATE: "E_STATE",
  CONFLICT: "E_CONFLICT",
  STORE: "E_STORE",
  READ_ONLY: "E_READ_ONLY",
  LIMIT: "E_LIMIT",
  INTERNAL: "E_INTERNAL",
});

export class ClError extends Error {
  /** @param {string} code @param {string} message @param {{retryable?: boolean, details?: unknown}} [opts] */
  constructor(code, message, opts = {}) {
    super(`${code}: ${message}`);
    this.name = "ClError";
    this.code = code;
    this.retryable = Boolean(opts.retryable);
    this.details = opts.details ?? null;
  }
}

/** @param {string} code @param {string} message @param {unknown} [details] */
export function fail(code, message, details) {
  throw new ClError(code, message, { details });
}

/** @param {unknown} value */
export function isClError(value) {
  return value instanceof ClError;
}

export const STATES = Object.freeze(["new", "learning", "review", "relearning"]);
export const REVIEW_KINDS = Object.freeze(["learn", "relearn", "review"]);
export const MODES = Object.freeze(["light", "standard", "deep", "new"]);
export const FORMS = Object.freeze(["recall", "cloze", "choice", "code"]);
export const SOURCE_KINDS = Object.freeze([
  "note",
  "loose",
  "problem",
  "node",
  "discussion",
  "page",
  "skill",
  "preset",
  "web",
  "self",
]);
export const ERROR_TYPES = Object.freeze(["concept", "step", "boundary", "expression"]);
export const ANSWER_KINDS = Object.freeze(["text", "number", "choice", "cloze"]);

export const MODE_LIMITS = Object.freeze({ light: 3, standard: 8, deep: 1, new: 1 });
export const DAY_START_HOUR = 4;
export const DAILY_CAP = 20;
export const NEW_PER_DAY = 5;
export const REQUEST_RETENTION = 0.9;

/** 内部 0–5 评分映射到 ts-fsrs 的 1–4。 */
export function ratingToFsrs(rating) {
  if (rating <= 1) return 1; // Again
  if (rating === 2) return 2; // Hard
  if (rating <= 4) return 3; // Good
  return 4; // Easy
}

/** @param {unknown} rating @returns {number} */
export function assertRating(rating) {
  if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
    fail(ERROR_CODES.VALIDATE, "rating 必须是 0–5 的整数");
  }
  return rating;
}

/** 项目名规范化：空串/undefined/null → null。仅用于历史字段读兼容，不作为工作区筛选边界。 */
export function normalizeProject(project) {
  if (project === undefined || project === null) return null;
  const value = String(project).trim();
  return value === "" ? null : value;
}

// 单工作区单项目的唯一归属键。保留控制前缀不会与任何真实项目名/旧标签相撞；旧字面 default
// 与旧多项目字符串只作来源标记原样保留，不自动迁移或合并。保留键沿用 D08 已落盘的值。
export const WORKSPACE_PROJECT_KEY = "\u0001default";
/** 是否为当前工作区直属新写入（按保留键识别，不按可变的目录名识别）。 */
export function isWorkspaceProject(project) {
  return project === WORKSPACE_PROJECT_KEY;
}
/**
 * 核心层新写入的归属：未指定项目时一律落到当前工作区。
 * 单工作区所有新写入一律归工作区；任意传入 project 都不再成为新数据来源标签。
 */
export function projectForWrite(project) {
  return WORKSPACE_PROJECT_KEY;
}
/** 将解析后的项目名转为落盘键（default 与保留键都归为工作区归属）。 */
export function storedProject(project) {
  const value = normalizeProject(project);
  return value === "default" ? WORKSPACE_PROJECT_KEY : value;
}
/** 将落盘键还原成展示名；工作区归属显示当前目录名（兼容旧调用只传一个参数时仍显示 default）。 */
export function displayProject(project, workspaceName = "default") {
  if (project !== WORKSPACE_PROJECT_KEY) return project;
  return typeof workspaceName === "string" && workspaceName.trim() !== "" ? workspaceName.trim() : "default";
}
/**
 * 单工作区读口径（单一真相）：所有读路径均覆盖当前工作区全部记录，旧 project 仅是来源字段，
 * 不提供跨来源筛选，也不因调用方仍传了旧字符串而漏掉其他来源。
 */
export function projectMatches(_recordProject, _wanted) {
  return true;
}

/** @param {unknown} tags @returns {string[]} */
export function normalizeTags(tags) {
  if (tags === undefined || tags === null) return [];
  if (!Array.isArray(tags)) fail(ERROR_CODES.VALIDATE, "tags 必须是字符串数组");
  return tags.map((tag) => {
    const value = String(tag).trim();
    if (!value) fail(ERROR_CODES.VALIDATE, "tags 不允许空字符串");
    if (value.includes("::")) fail(ERROR_CODES.VALIDATE, "tag 不能包含 ::");
    return value;
  });
}

/** @param {unknown} source @returns {{kind: string, ref: string, title: string, hash?: string, anchor?: string}} */
export function assertSource(source) {
  if (!source || typeof source !== "object") {
    fail(ERROR_CODES.VALIDATE, "source 必填：{kind, ref, title}");
  }
  const kind = String(source.kind ?? "");
  if (!SOURCE_KINDS.includes(kind)) {
    fail(ERROR_CODES.VALIDATE, `source.kind 必须是 ${SOURCE_KINDS.join("/")} 之一`);
  }
  const ref = String(source.ref ?? "").trim();
  const title = String(source.title ?? "").trim();
  if (kind !== "self" && !ref) fail(ERROR_CODES.VALIDATE, "source.ref 必填（kind=self 除外）");
  const result = { kind, ref: ref || title, title: title || ref };
  if (source.hash) result.hash = String(source.hash);
  if (source.anchor) result.anchor = String(source.anchor);
  return result;
}

/** @param {unknown} text @param {number} max */
export function truncate(text, max) {
  const value = String(text ?? "").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}…`;
}

/** @param {unknown} value @param {string} name */
export function assertString(value, name, { max = 4000, required = true } = {}) {
  if (value === undefined || value === null) {
    if (required) fail(ERROR_CODES.VALIDATE, `${name} 必填`);
    return "";
  }
  const text = String(value);
  if (required && !text.trim()) fail(ERROR_CODES.VALIDATE, `${name} 不能为空`);
  if (text.length > max) fail(ERROR_CODES.VALIDATE, `${name} 超过 ${max} 字`);
  return text;
}

/** 分数是否算通过（用于首轮通过率）。 */
export function isPassing(rating) {
  return rating >= 3;
}
