// 配置：默认值、状态目录解析、config.json 读写。
// config.json 损坏时回退默认值并记警告，不拒绝启动（DESIGN §7.4）。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ERROR_CODES, ClError, fail } from "../contracts.mjs";
import { readPlan, updatePlan } from "./plan.mjs";

/** YYYY-MM-DD 必须是真实存在的日历日期（拒绝 02-31、13 月、平年 02-29）。 */
function isCalendarDate(iso) {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}

export const DEFAULT_CONFIG = Object.freeze({
  schemaVersion: 1,
  dayStartHour: 4,
  dailyCap: 20,
  newPerDay: 5,
  requestRetention: 0.9,
  fsrsParams: null,
  readOnly: false,
  project: { default: null, autoTag: "project/", artifactsDir: null },
  reminder: { enabled: true, time: "09:00", maxPerDay: 1 },
  pages: { enabled: true, syncFiles: true },
  goals: null,
  ui: { theme: "auto", mode: "auto", custom: null, veil: 45, backgroundFit: "cover" },
});

/** 可选主题；custom 使用 ui.custom 里的颜色。 */
export const THEME_NAMES = Object.freeze([
  "auto",
  "dsh",
  "glass",
  "nightgold",
  "paper",
  "bluehour",
  "snow",
  "autumn",
  "custom",
]);

export const CONFIG_FILE = "config.json";
export const STATE_DIR_ENV = "CONTINUE_LEARNING_STATE_DIR";
export const MARKER = ".continue-learning";
/** 工作区本地化时，知识库产物放在状态目录下的这个子目录。 */
export const ARTIFACTS_SUBDIR = "learning";

/** 全局目录与全局配置的实现都在 core/global.mjs；这里只做转发，保持旧调用点不变。 */
export {
  globalDir as globalStateDir,
  readGlobal,
  updateGlobal,
  setGlobalValue,
  saveGlobalBackground,
  readGlobalBackground,
  clearGlobalBackground,
  readLastProject,
  rememberLastProject,
  getWorkspaceEnabled,
  setWorkspaceEnabled,
  getSessionToggle,
  setSessionToggle,
  clearSessionToggle,
} from "./global.mjs";
import {
  LEGACY_SHARED_FILE,
  readGlobal,
  updateGlobal,
  expandHome,
} from "./global.mjs";
export { expandHome };

export const SHARED_CONFIG_FILE = LEGACY_SHARED_FILE;
/** 允许全局共享的配置键（其余一律跟随工作区）。 */
export const SHARED_KEYS = new Set(["ui.theme", "ui.mode", "ui.custom", "ui.veil", "ui.backgroundFit"]);

/** @returns {{ui?: Record<string, any>}} 全局外观（兼容旧调用点）。 */
export function readSharedConfig() {
  return { ui: readGlobal().appearance };
}

/** 合并写入全局外观（兼容旧调用点）。 */
export function writeSharedConfig(patch) {
  return { ui: updateGlobal({ appearance: patch?.ui ?? {} }).appearance };
}

/** 确保目录存在且可读写（0700）。 */
export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
  } catch {
    throw new Error("STATUS_DIR_UNWRITABLE");
  }
  return dir;
}

/**
 * 状态目录解析：插件配置/环境变量 → 工作区内的 `.continue-learning/` 目录本身；
 * 都没有时返回 null（不再回退全局目录，全局目录只放共享配置）。
 * @param {{env?: Record<string,string|undefined>, pluginConfig?: {stateDir?: string}, cwd?: string}} [opts]
 */
export function resolveStateDir(opts = {}) {
  const env = opts.env ?? process.env;
  const cwd = opts.cwd ?? process.cwd();

  const explicit = env[STATE_DIR_ENV] || opts.pluginConfig?.stateDir;
  if (explicit && String(explicit).trim()) return path.resolve(expandHome(String(explicit).trim()));

  const marker = path.join(cwd, MARKER);
  try {
    // 标记本身即状态目录：工作区内的 .continue-learning/ 既存状态，也存知识库产物。
    if (fs.statSync(marker).isDirectory()) {
      fs.accessSync(marker, fs.constants.R_OK | fs.constants.W_OK);
      return marker;
    }
  } catch {
    // 标记不可用：返回 null，由调用方按需在工作区初始化（不回落全局目录）。
  }
  return null;
}

/**
 * 首次真正用到学习功能时，才在工作区里初始化 `.continue-learning/`（只建一次，不覆盖）。
 * @param {string} cwd 工作区根
 */
export function ensureStateDir(cwd) {
  const dir = path.join(cwd, MARKER);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
  } catch {
    throw new Error("STATUS_DIR_UNWRITABLE");
  }
  return dir;
}

const ROOT_KNOWLEDGE_MARKERS = Object.freeze([
  "00-index",
  "10-knowledge",
  "20-projects",
  "30-problems",
  "90-reviews",
  ".continue-learning-export.json",
]);

/**
 * 统一解析知识库产物目录（只有这一处推导 + project.artifactsDir 用户设置）：
 * 优先级：用户设置 project.artifactsDir > <工作区>/learning/ > <工作区>/（根已建知识库结构）。
 * 状态目录不是 <工作区>/.continue-learning（或工作区就是用户主目录）时返回 null。
 * @param {string} stateDir
 * @param {object} [config]
 */
export function defaultArtifactsDir(stateDir, config = {}) {
  const resolved = path.resolve(stateDir);
  const explicit = config?.project?.artifactsDir;
  if (explicit && String(explicit).trim()) return path.resolve(expandHome(String(explicit).trim()));
  if (path.basename(resolved) !== MARKER) return null;
  const workspace = path.dirname(resolved);
  if (path.resolve(workspace) === path.resolve(os.homedir())) return null;
  const learningDir = path.join(workspace, ARTIFACTS_SUBDIR);
  try {
    if (fs.statSync(learningDir).isDirectory()) return learningDir;
  } catch {
    // 还不存在：继续判断工作区根是否已是知识库结构
  }
  if (ROOT_KNOWLEDGE_MARKERS.some((name) => fs.existsSync(path.join(workspace, name)))) return workspace;
  return learningDir;
}

/** @param {string} dir */
export function loadConfig(dir) {
  const file = path.join(dir, CONFIG_FILE);
  const warnings = [];
  let parsed = null;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT") {
      warnings.push(`config.json 读取失败，使用默认值：${error.message}`);
    }
  }
  const config = structuredClone(DEFAULT_CONFIG);
  if (parsed && typeof parsed === "object") {
    for (const [key, value] of Object.entries(parsed)) {
      if (key === "schemaVersion") continue;
      if (value !== undefined) config[key] = value;
    }
    if (Number(parsed.schemaVersion) !== 1) {
      warnings.push(`config.schemaVersion=${parsed.schemaVersion} 与当前实现不一致，按默认值继续`);
    }
  }
  // project 配置规范化：产物目录统一由 project.artifactsDir + 工作区推导，移除旧 artifacts 模式键与废弃键。
  const rawProject = isPlainObject(config.project) ? config.project : {};
  config.project = {
    default: rawProject.default ?? DEFAULT_CONFIG.project.default,
    autoTag: rawProject.autoTag ?? DEFAULT_CONFIG.project.autoTag,
    artifactsDir: rawProject.artifactsDir ?? DEFAULT_CONFIG.project.artifactsDir,
  };
  if (Object.prototype.hasOwnProperty.call(rawProject, "artifacts")) {
    const legacyMode = rawProject.artifacts;
    let migratedRoot = false;
    if (legacyMode === "root" && !config.project.artifactsDir) {
      const resolved = path.resolve(dir);
      if (path.basename(resolved) === MARKER) {
        config.project.artifactsDir = path.dirname(resolved);
        migratedRoot = true;
        warnings.push(`project.artifacts=root 已迁移为 project.artifactsDir（${config.project.artifactsDir}）`);
      }
    }
    if (!migratedRoot) {
      warnings.push(`project.artifacts=${legacyMode} 已移除，目录统一按 project.artifactsDir > <工作区>/learning/ > <工作区>/ 解析`);
    }
  }
  // pages 配置规范化：只保留当前有效键，丢弃已移除的历史键。
  config.pages = isPlainObject(config.pages)
    ? {
        enabled: config.pages.enabled ?? DEFAULT_CONFIG.pages.enabled,
        syncFiles: config.pages.syncFiles ?? DEFAULT_CONFIG.pages.syncFiles,
      }
    : { ...DEFAULT_CONFIG.pages };
  // 外观只从 global.json 读取（见 global.mjs），工作区配置里不再合并全局外观。
  return { config, warnings, exists: parsed !== null };
}

/** @param {string} dir @param {object} config */
export function saveConfig(dir, config) {
  const file = path.join(dir, CONFIG_FILE);
  const tmp = `${file}.tmp`;
  const payload = JSON.stringify({ ...config, schemaVersion: 1 }, null, 2) + "\n";
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const fd = fs.openSync(tmp, "w", 0o600);
    try {
      fs.writeFileSync(fd, payload);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } catch (error) {
    throw new ClError(ERROR_CODES.STORE, `写入 config.json 失败：${error.message}`);
  }
  return file;
}

/** 只读 + 写盘保护。 */
export function assertWritable(config) {
  if (config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入任何文件");
}

/** 可写配置键与校验（DESIGN §7.4；cl_settings_set 是唯一写入口）。 */
export const SETTINGS_SPEC = Object.freeze({
  readOnly: { kind: "boolean", sensitive: true },
  dayStartHour: { kind: "int", min: 0, max: 23 },
  dailyCap: { kind: "int", min: 1, max: 500 },
  newPerDay: { kind: "int", min: 0, max: 100 },
  requestRetention: { kind: "number", min: 0.7, max: 0.97 },
  "project.default": { kind: "project" },
  "project.artifactsDir": { kind: "path", min: 1, max: 400 },
  "pages.syncFiles": { kind: "boolean" },
  "reminder.enabled": { kind: "boolean" },
  guidance: { kind: "enum", values: ["quiet", "standard", "proactive"] },
  "ui.theme": { kind: "enum", values: THEME_NAMES },
  "ui.mode": { kind: "enum", values: ["auto", "light", "dark"] },
  "ui.custom": { kind: "customTheme" },
  "ui.veil": { kind: "int", min: 0, max: 90 },
  "ui.backgroundFit": { kind: "enum", values: ["cover", "contain"] },
  goals: { kind: "goals" },
});

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** @param {any} value @param {string} key @param {object} spec */
function validateSetting(key, value, spec) {
  const invalid = (message) => new ClError(ERROR_CODES.VALIDATE, `${key} ${message}`);
  switch (spec.kind) {
    case "boolean":
      if (typeof value !== "boolean") throw invalid("必须是 true/false");
      return value;
    case "int":
      if (!Number.isInteger(value) || value < spec.min || value > spec.max) {
        throw invalid(`必须是 ${spec.min}–${spec.max} 的整数`);
      }
      return value;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value) || value < spec.min || value > spec.max) {
        throw invalid(`必须是 ${spec.min}–${spec.max} 之间的数字`);
      }
      return value;
    case "string": {
      const textValue = String(value ?? "").trim();
      if (!textValue || textValue.length > (spec.max ?? 64)) throw invalid("必须是 1–64 字符的字符串");
      if (textValue.includes("/") || textValue.includes("\\") || textValue === "." || textValue === "..") {
        throw invalid("不能包含路径分隔符");
      }
      return textValue;
    }
    case "path": {
      // 目录路径：允许绝对路径与分隔符；空串表示清空（由调用方转成 null）；拒绝 NUL 与「..」穿越段。
      const textValue = String(value ?? "").trim();
      if (textValue === "") return "";
      if (textValue.length > (spec.max ?? 400)) throw invalid("必须是 1–400 字符的目录路径");
      if (textValue.includes("\u0000")) throw invalid("不能包含空字符");
      if (textValue.split(/[\\/]+/).some((part) => part === "..")) throw invalid("不能包含 .. 这一段");
      return textValue;
    }
    case "project":
      if (value === null) return null;
      if (typeof value !== "string" || !value.trim() || value.length > 64) {
        throw invalid("必须是项目名（≤64 字符）或 null");
      }
      return value.trim();
    case "enum": {
      const textValue = String(value ?? "").trim();
      if (!spec.values.includes(textValue)) throw invalid(`必须是 ${spec.values.join(" / ")} 之一`);
      return textValue;
    }
    case "customTheme": {
      if (value === null) return null;
      if (!isPlainObject(value)) throw invalid("必须是 {bg,surface,text,accent} 对象或 null");
      const hex = /^#[0-9a-fA-F]{6}$/;
      const out = {};
      for (const name of ["bg", "surface", "text", "accent"]) {
        if (value[name] == null) continue;
        if (typeof value[name] !== "string" || !hex.test(value[name])) {
          throw invalid(`${name} 必须是 #rrggbb；缺省项忽略`);
        }
        out[name] = value[name].toLowerCase();
      }
      return out;
    }
    case "goals": {
      if (value === null) return null;
      if (!isPlainObject(value)) throw invalid("必须是对象或 null");
      const title = String(value.title ?? "").trim();
      if (!title || title.length > 80) throw invalid("title 必须是 1–80 字符");
      const goal = { title };
      if (value.target != null) {
        const target = String(value.target);
        // 仅显式空串等价于未设置：用于清除已有截止日期（BUG-162）；
        // 纯空白和日历上不存在的日期都按非法值拒绝，避免静默清除或日期回卷。
        if (target !== "") {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(target) || !isCalendarDate(target)) {
            throw invalid("target 必须是 YYYY-MM-DD；null 或空串表示清除截止日期");
          }
          goal.target = target;
        }
      }
      if (value.scope != null) {
        const scope = String(value.scope).trim();
        if (scope.length > 64) throw invalid("scope 必须 ≤64 字符");
        goal.scope = scope;
      }
      if (value.outcome != null) {
        const outcome = String(value.outcome).trim();
        if (outcome.length > 200) throw invalid("outcome 必须 ≤200 字符");
        goal.outcome = outcome;
      }
      if (value.weeklyMinutes != null) {
        const weekly = Number(value.weeklyMinutes);
        if (!Number.isInteger(weekly) || weekly < 15 || weekly > 1400) {
          throw invalid("weeklyMinutes 必须是 15–1400 的整数（每周可用分钟）");
        }
        goal.weeklyMinutes = weekly;
      }
      if (value.when != null) {
        const when = String(value.when).trim();
        if (!when || when.length > 40) throw invalid("when 必须是 1–40 字（例如「工作日晚 8 点」）");
        goal.when = when;
      }
      if (value.graceDays != null) {
        const grace = Number(value.graceDays);
        if (!Number.isInteger(grace) || grace < 0 || grace > 7) {
          throw invalid("graceDays 必须是 0–7 的整数（断签宽限天数）");
        }
        goal.graceDays = grace;
      }
      return goal;
    }
    default:
      throw invalid("不是可写配置键");
  }
}

/**
 * 写一个配置项并持久化；readOnly 是敏感项，设为 true 需 confirm。
 * @param {ReturnType<import("./store.mjs").Store>} store
 * @param {{key: string, value: any, confirm?: boolean}} input
 */
function uiPatch(key, parsed) {
  return { [key.slice(3)]: parsed };
}

/** 内部状态用：合并写 config（loop 进度等，不走用户设置校验）。 */
export function patchConfig(store, patch) {
  if (store.config.readOnly) throw new ClError(ERROR_CODES.READ_ONLY, "当前是只读模式，只能把 readOnly 关掉");
  const next = { ...structuredClone(store.config), ...patch, schemaVersion: 1 };
  saveConfig(store.dir, next);
  store.config = next;
  store.artifactsDir = defaultArtifactsDir(store.dir, next);
  return next;
}

export function setConfigValue(store, { key, value, confirm = false }) {
  const spec = Object.prototype.hasOwnProperty.call(SETTINGS_SPEC, key) ? SETTINGS_SPEC[key] : null;
  if (!spec) throw new ClError(ERROR_CODES.VALIDATE, `未知配置键：${key}`);
  if (store.config.readOnly && key !== "readOnly") {
    throw new ClError(ERROR_CODES.READ_ONLY, "当前是只读模式，只能把 readOnly 关掉");
  }
  const previousGoal = store.config.goals ?? null;
  const parsed = validateSetting(key, value, spec);
  if (spec.sensitive && parsed === true && confirm !== true) {
    throw new ClError(ERROR_CODES.VALIDATE, `${key}=true 是敏感项，需要 confirm: true`);
  }
  if (SHARED_KEYS.has(key)) {
    // 外观/语言是全局配置：只写 ~/.continue-learning/global.json，绝不再落工作区 store。
    updateGlobal({ appearance: uiPatch(key, parsed) });
    return { ok: true, key, value: parsed };
  }
  const next = structuredClone(store.config);
  delete next.ui;
  if (key === "project.default") {
    next.project = { ...next.project, default: parsed };
  } else if (key === "project.artifactsDir") {
    const raw = parsed === null || parsed === "" ? null : String(parsed).trim();
    // 知识库目录必须是绝对路径：相对路径会落到进程 cwd，和面板显示的位置对不上。
    if (raw !== null && !path.isAbsolute(raw) && !path.win32.isAbsolute(raw)) {
      fail(ERROR_CODES.VALIDATE, "project.artifactsDir 必须是绝对路径（例如 D:\\notes\\learning 或 /home/you/learning）");
    }
    // 路径合法性之外，还要保证落点可用：不存在就建，存在就必须是文件夹。
    if (raw !== null && path.isAbsolute(raw)) {
      try {
        if (fs.existsSync(raw) && !fs.statSync(raw).isDirectory()) {
          fail(ERROR_CODES.VALIDATE, `知识库目录不是文件夹：${raw}（换一个目录，或先把同名文件挪走）`);
        }
        fs.mkdirSync(raw, { recursive: true });
      } catch (error) {
        if (error?.code && String(error.code).startsWith("E_")) throw error;
        fail(ERROR_CODES.VALIDATE, `无法创建知识库目录 ${raw}：${error?.message ?? error}。检查父目录是否存在、当前账号是否有写权限`);
      }
    }
    next.project = { ...next.project, artifactsDir: raw };
  } else if (key === "reminder.enabled") {
    next.reminder = { ...next.reminder, enabled: parsed };
  } else if (key.startsWith("ui.")) {
    next.ui = { ...next.ui, [key.slice(3)]: parsed };
  } else if (key.includes(".")) {
    // 其余带点键一律写进嵌套对象（如 pages.syncFiles），否则面板读不到。
    const [head, leaf] = key.split(".");
    next[head] = { ...(next[head] ?? {}), [leaf]: parsed };
  } else {
    next[key] = parsed;
  }
  next.schemaVersion = 1;
  saveConfig(store.dir, next);
  store.config = next;
  store.artifactsDir = defaultArtifactsDir(store.dir, next);
  // 目标是学习主旨的身份边界：换标题/成果（或清除目标）后，旧目标的诊断不能再与
  // 新目标并排显示。只调期限、预算、宽限等不丢诊断；首次从无目标创建也保留。
  if (key === "goals" && previousGoal) {
    const identityChanged = parsed === null
      || parsed.title !== previousGoal.title
      || String(parsed.outcome ?? "") !== String(previousGoal.outcome ?? "");
    if (identityChanged && readPlan(store).diagnosis != null) updatePlan(store, { diagnosis: null });
  }
  return { ok: true, key, value: parsed };
}
