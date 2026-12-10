import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * 全局「界面记忆」：只存最近使用的项目名，用于 UI 在拿不到会话/工作区时的展示兜底。
 * 学习数据仍完全跟随工作区；这里不存任何卡片、复习或配置。
 */

/** @param {{home?:string, env?:Record<string,string>}} [options] */
export function uiMemoryPath(options = {}) {
  const home = options.home
    ?? (options.env?.HOME || options.env?.USERPROFILE)
    ?? os.homedir();
  return path.join(home, ".continue-learning", "ui-state.json");
}

/** @param {string} project @param {{home?:string, now?:Date}} [options] */
export function rememberProject(project, options = {}) {
  const value = typeof project === "string" ? project.trim() : "";
  if (value === "") return false;
  const file = uiMemoryPath(options);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const payload = JSON.stringify({ v: 1, project: value, at: (options.now ?? new Date()).toISOString() });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, payload, { mode: 0o600 });
    fs.renameSync(tmp, file);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {{home?:string, now?:Date, maxAgeMs?:number}} [options]
 * @returns {string|null}
 */
export function lastProject(options = {}) {
  const file = uiMemoryPath(options);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  const project = typeof parsed?.project === "string" ? parsed.project.trim() : "";
  if (project === "") return null;
  const at = Date.parse(parsed?.at ?? "");
  const maxAgeMs = options.maxAgeMs ?? 30 * 24 * 60 * 60 * 1000;
  if (Number.isFinite(at)) {
    const now = (options.now ?? new Date()).getTime();
    if (now - at > maxAgeMs) return null;
  }
  return project;
}
