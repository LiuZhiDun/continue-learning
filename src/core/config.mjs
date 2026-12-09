// 配置：默认值、状态目录解析、config.json 读写。
// config.json 损坏时回退默认值并记警告，不拒绝启动（DESIGN §7.4）。

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { ERROR_CODES, ClError, fail } from "../contracts.mjs";

export const DEFAULT_CONFIG = Object.freeze({
  schemaVersion: 1,
  dayStartHour: 4,
  dailyCap: 20,
  newPerDay: 5,
  requestRetention: 0.9,
  fsrsParams: null,
  readOnly: false,
  project: { default: null, autoTag: "project/" },
  reminder: { enabled: true, time: "09:00", maxPerDay: 1 },
  pages: { enabled: true, exportDir: null },
});

export const CONFIG_FILE = "config.json";
export const STATE_DIR_ENV = "CONTINUE_LEARNING_STATE_DIR";
export const MARKER = ".continue-learning";

/** @param {string} value */
export function expandHome(value) {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/") || value.startsWith("~\\")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

/**
 * 状态目录三级解析：插件配置/环境变量 → 项目内标记 → ~/.continue-learning。
 * @param {{env?: Record<string,string|undefined>, pluginConfig?: {stateDir?: string}, cwd?: string, homedir?: string}} [opts]
 */
export function resolveStateDir(opts = {}) {
  const env = opts.env ?? process.env;
  const cwd = opts.cwd ?? process.cwd();
  const home = opts.homedir ?? os.homedir();

  const explicit = env[STATE_DIR_ENV] || opts.pluginConfig?.stateDir;
  if (explicit && String(explicit).trim()) return path.resolve(expandHome(String(explicit).trim()));

  const marker = path.join(cwd, MARKER);
  try {
    if (fs.existsSync(marker)) {
      fs.accessSync(cwd, fs.constants.W_OK);
      return cwd;
    }
  } catch {
    // 标记存在但不可写：退回默认目录。
  }
  return path.join(home, ".continue-learning");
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
