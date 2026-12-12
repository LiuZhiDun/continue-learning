// 全局插件配置（跨工作区共享）：外观、语言、显示记忆、背景图、调试开关。
// 只有这里的东西不随工作区隔离；学习数据（卡片/复习/页面）永远在工作区状态目录。
// 文件：~/.continue-learning/global.json；背景图：background.bin + background.json。

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { ERROR_CODES, ClError } from "../contracts.mjs";

export const GLOBAL_DIR_NAME = ".continue-learning";
export const GLOBAL_CONFIG_FILE = "global.json";
export const GLOBAL_SCHEMA_VERSION = 1;
export const BACKGROUND_BIN = "background.bin";
export const BACKGROUND_META = "background.json";
/** 旧版遗留文件：shared.json（外观）与 ui-state.json（最近项目），首次读取时迁移。 */
export const LEGACY_SHARED_FILE = "shared.json";
export const LEGACY_UI_STATE_FILE = "ui-state.json";

export const DEFAULT_APPEARANCE = Object.freeze({
  theme: "auto",
  mode: "auto",
  custom: null,
  veil: 45,
  backgroundFit: "cover",
});

export const DEFAULT_GLOBAL = Object.freeze({
  schemaVersion: GLOBAL_SCHEMA_VERSION,
  appearance: DEFAULT_APPEARANCE,
  language: "zh",
  display: { lastProject: null, lastProjectAt: null },
  debug: { uiLog: false },
  workspaces: {},
  // 座位按钮是全局项：工作区还没解析出来时，先按会话记住开关，解析出目录后再落进 workspaces。
  sessionToggles: {},
});

/** 允许写进全局配置的键（其余一律跟随工作区）。 */
export const GLOBAL_KEYS = new Set([
  "appearance.theme",
  "appearance.mode",
  "appearance.custom",
  "appearance.veil",
  "appearance.backgroundFit",
  "language",
  "debug.uiLog",
]);

/** 全局目录（`~/.continue-learning/`）。 */
export function globalDir() {
  const override = process.env.CONTINUE_LEARNING_GLOBAL_DIR;
  if (override && String(override).trim()) return path.resolve(expandHome(String(override).trim()));
  return path.join(os.homedir(), GLOBAL_DIR_NAME);
}

/** @param {string} value */
export function expandHome(value) {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/") || value.startsWith("~\\")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

function configPath() {
  return path.join(globalDir(), GLOBAL_CONFIG_FILE);
}

function deepMerge(base, patch) {
  const next = { ...base };
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      next[key] = deepMerge(base?.[key] && typeof base[key] === "object" ? base[key] : {}, value);
    } else if (value !== undefined) {
      next[key] = value;
    }
  }
  return next;
}

function normalize(raw) {
  const base = structuredClone(DEFAULT_GLOBAL);
  const merged = deepMerge(base, raw && typeof raw === "object" ? raw : {});
  merged.appearance = { ...structuredClone(DEFAULT_APPEARANCE), ...(merged.appearance ?? {}) };
  merged.display = { ...structuredClone(DEFAULT_GLOBAL.display), ...(merged.display ?? {}) };
  merged.debug = { ...structuredClone(DEFAULT_GLOBAL.debug), ...(merged.debug ?? {}) };
  merged.workspaces = merged.workspaces && typeof merged.workspaces === "object" && !Array.isArray(merged.workspaces)
    ? merged.workspaces
    : {};
  merged.sessionToggles = merged.sessionToggles && typeof merged.sessionToggles === "object" && !Array.isArray(merged.sessionToggles)
    ? merged.sessionToggles
    : {};
  merged.schemaVersion = GLOBAL_SCHEMA_VERSION;
  return merged;
}

/** 迁移旧文件（shared.json / ui-state.json），返回合并后的对象；有迁移时会写回。 */
function migrateLegacy(global) {
  let changed = false;
  const sharedFile = path.join(globalDir(), LEGACY_SHARED_FILE);
  if (fs.existsSync(sharedFile)) {
    try {
      const shared = JSON.parse(fs.readFileSync(sharedFile, "utf8"));
      const ui = shared?.ui ?? {};
      for (const key of Object.keys(DEFAULT_APPEARANCE)) {
        if (ui[key] !== undefined) {
          global.appearance[key] = ui[key];
          changed = true;
        }
      }
    } catch {
      /* 旧文件损坏：忽略，不阻塞启动 */
    }
  }
  const stateFile = path.join(globalDir(), LEGACY_UI_STATE_FILE);
  if (fs.existsSync(stateFile)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(stateFile, "utf8"));
      if (legacy?.lastProject || legacy?.project) {
        global.display.lastProject = legacy.lastProject ?? legacy.project;
        global.display.lastProjectAt = legacy.at ?? new Date().toISOString();
        changed = true;
      }
    } catch {
      /* 同上 */
    }
  }
  return changed;
}

/** @returns {typeof DEFAULT_GLOBAL} */
export function readGlobal() {
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(configPath(), "utf8"));
  } catch {
    raw = null;
  }
  const global = normalize(raw);
  const changed = raw === null ? migrateLegacy(global) : false;
  if (changed) writeGlobal(global);
  return global;
}

/** 原子写入整个全局配置。 */
export function writeGlobal(next) {
  const dir = globalDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = configPath();
  const tmp = `${file}.tmp`;
  const payload = JSON.stringify({ ...normalize(next), schemaVersion: GLOBAL_SCHEMA_VERSION }, null, 2) + "\n";
  fs.writeFileSync(tmp, payload, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/** 合并写入（支持 appearance.* 等一层嵌套键）。 */
export function updateGlobal(patch) {
  const current = readGlobal();
  const next = deepMerge(current, patch);
  writeGlobal(next);
  return normalize(next);
}

/** 写单个全局键，key 形如 appearance.theme / language / debug.uiLog。 */
export function setGlobalValue(key, value) {
  if (!GLOBAL_KEYS.has(key)) throw new ClError(ERROR_CODES.VALIDATE, `不是全局配置键：${key}`);
  const [head, ...rest] = key.split(".");
  if (!rest.length) return updateGlobal({ [head]: value });
  const nested = { [head]: { [rest.join(".")]: value } };
  return updateGlobal(nested);
}

/* ---------------- 工作区启停（全局登记，数据仍在工作区） ---------------- */

/** 规范化工作区路径作为登记键。 */
function workspaceKey(dir) {
  return path.resolve(String(dir));
}

/**
 * 该工作区是否被用户显式启用/关闭。
 * @returns {boolean|undefined} true=明确开启，false=明确关闭，undefined=使用默认（有状态目录即视为启用）。
 */
export function getWorkspaceEnabled(dir) {
  if (!dir) return undefined;
  const entry = readGlobal().workspaces?.[workspaceKey(dir)];
  return entry && typeof entry.enabled === "boolean" ? entry.enabled : undefined;
}

/** 记录工作区启停；只写全局登记，不碰学习数据。 */
export function setWorkspaceEnabled(dir, enabled) {
  if (!dir) throw new ClError(ERROR_CODES.VALIDATE, "缺少工作区目录，无法记录启停状态");
  updateGlobal({ workspaces: { [workspaceKey(dir)]: { enabled: Boolean(enabled), at: new Date().toISOString() } } });
  return Boolean(enabled);
}

/** 座位按钮的按会话开关（工作区未解析时先存这里）。 */
export function getSessionToggle(sessionId) {
  if (!sessionId) return undefined;
  const value = readGlobal().sessionToggles?.[sessionId];
  return typeof value === "boolean" ? value : undefined;
}

/** 记录按会话的开关；不依赖工作区是否存在。 */
export function setSessionToggle(sessionId, enabled) {
  if (!sessionId) throw new ClError(ERROR_CODES.VALIDATE, "缺少会话 id，无法记录开关状态");
  updateGlobal({ sessionToggles: { [sessionId]: Boolean(enabled) } });
  return Boolean(enabled);
}

/** 工作区解析出来后清掉临时开关。 */
export function clearSessionToggle(sessionId) {
  if (!sessionId) return;
  const global = readGlobal();
  if (!(sessionId in (global.sessionToggles ?? {}))) return;
  const next = { ...global.sessionToggles };
  delete next[sessionId];
  writeGlobal({ ...global, sessionToggles: next });
}

/** 读单个全局键。 */
export function getGlobalValue(key) {
  const global = readGlobal();
  return key.split(".").reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), global);
}

/* ---------------- 背景图（全局） ---------------- */

export function saveGlobalBackground(buffer, mime) {
  const dir = globalDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, BACKGROUND_BIN), buffer, { mode: 0o600 });
  const savedAt = Date.now();
  fs.writeFileSync(path.join(dir, BACKGROUND_META), JSON.stringify({ mime, savedAt }), { mode: 0o600 });
  return { bytes: buffer.length, mime, savedAt };
}

export function readGlobalBackground() {
  try {
    const dir = globalDir();
    const file = path.join(dir, BACKGROUND_BIN);
    if (!fs.existsSync(file)) return null;
    const metaFile = path.join(dir, BACKGROUND_META);
    const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, "utf8")) : {};
    return { buffer: fs.readFileSync(file), mime: meta.mime ?? "image/png", savedAt: meta.savedAt ?? 0 };
  } catch {
    return null;
  }
}

export function clearGlobalBackground() {
  const dir = globalDir();
  for (const name of [BACKGROUND_BIN, BACKGROUND_META]) {
    try {
      fs.rmSync(path.join(dir, name), { force: true });
    } catch {
      /* 忽略 */
    }
  }
}

/* ---------------- 显示记忆（全局，仅用于 UI 兜底） ---------------- */

export function readLastProject({ maxAgeMs = 30 * 24 * 60 * 60 * 1000, now = new Date() } = {}) {
  const display = readGlobal().display ?? {};
  const project = typeof display.lastProject === "string" ? display.lastProject.trim() : "";
  if (project === "") return null;
  const at = Date.parse(display.lastProjectAt ?? "");
  if (Number.isFinite(at) && now.getTime() - at > maxAgeMs) return null;
  return project;
}

export function rememberLastProject(project, { now = new Date() } = {}) {
  const value = typeof project === "string" ? project.trim() : "";
  if (value === "") return false;
  updateGlobal({ display: { lastProject: value, lastProjectAt: now.toISOString() } });
  return true;
}
