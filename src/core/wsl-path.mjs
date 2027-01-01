// Windows 宿主上的 WSL 工作区路径归一化。
//
// DSH 0.4 的 WSL 远程工作区（Layer B）把会话 cwd 报成发行版内的 POSIX 路径
// （例如 /home/user/projects/demo-project），但插件宿主跑在 Windows 上。
// Windows 没有 / 根目录：直接交给 path.resolve/readyWithCwd 会落到当前盘符的
// C:\home\...，既登记错工作区，又会在错误位置建 .continue-learning。
// 这里把这类 cwd 映射回 Windows 可读的 \\wsl.localhost\<发行版>\... UNC 路径，
// 发行版名优先从 DSH 远程工作区标记读取，缺失时才退回 wsl.exe -l -q。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

/**
 * 是否为 POSIX 绝对路径（不把 // 开头的 UNC 写法算进来）。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPosixAbsolutePath(value) {
  const text = String(value ?? "");
  return text.startsWith("/") && !text.startsWith("//");
}

/**
 * 把发行版内的 POSIX 路径转成 Windows 侧可访问的 WSL UNC 路径。
 * @param {string} distro 发行版名（不含 wsl- 前缀）
 * @param {string} linuxPath 发行版内的 POSIX 绝对路径
 * @returns {string|null} UNC 路径；发行版或路径非法时返回 null
 */
export function posixToWslUnc(distro, linuxPath) {
  const name = String(distro ?? "").trim();
  if (name === "" || /[\\/]/.test(name)) return null;
  const raw = String(linuxPath ?? "").trim();
  if (!isPosixAbsolutePath(raw)) return null;
  const normalized = path.posix.normalize(raw);
  const parts = normalized.split("/").filter(Boolean);
  const rest = parts.join("\\");
  return rest === "" ? `\\\\wsl.localhost\\${name}` : `\\\\wsl.localhost\\${name}\\${rest}`;
}

/**
 * 去掉 POSIX 路径末尾斜杠并规范化，仅用于比较映射记录里的 remote cwd。
 * @param {string} value
 * @returns {string}
 */
function normalizeLinuxForCompare(value) {
  const normalized = path.posix.normalize(String(value ?? "").trim());
  return normalized !== "/" ? normalized.replace(/\/+$/, "") : normalized;
}

/**
 * 从 DSH 的 wsl-<发行版> 主机句柄里取出发行版名。
 * @param {unknown} host
 * @returns {string|null}
 */
function distroFromHost(host) {
  if (typeof host !== "string" || !/^wsl-/i.test(host)) return null;
  const distro = host.slice(4).trim();
  return distro === "" ? null : distro;
}

/**
 * 读取一个 JSON 文件；缺失或损坏时返回 null。
 * @param {string} file
 * @param {typeof fs.readFileSync} readFileSync
 * @returns {any}
 */
function readJson(file, readFileSync) {
  try {
    return JSON.parse(String(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}

/**
 * 在 DSH 的远程工作区标记与 WSL 迁移记录里，按 POSIX cwd 查找所属发行版。
 * 标记由 DSH 自己维护，是当前部署下最准确的映射来源；不读取会话或项目内容。
 * @param {string} posixCwd
 * @param {object} [options]
 * @param {string} [options.dshHome]
 * @param {typeof fs.readFileSync} [options.readFileSync]
 * @param {typeof fs.readdirSync} [options.readdirSync]
 * @returns {string|null}
 */
export function findWslDistroForCwd(posixCwd, options = {}) {
  const target = normalizeLinuxForCompare(posixCwd);
  if (target === "") return null;
  const dshHome = options.dshHome ?? process.env.DSH_HOME ?? path.join(os.homedir(), ".dsh");
  const readFileSync = options.readFileSync ?? fs.readFileSync;
  const readdirSync = options.readdirSync ?? fs.readdirSync;
  let best = null;
  let bestLength = -1;

  const consider = (rootCwd, host) => {
    if (typeof rootCwd !== "string") return;
    const root = normalizeLinuxForCompare(rootCwd);
    if (root === "") return;
    const isSame = target === root;
    const isChild = root === "/" ? target.startsWith("/") : target.startsWith(`${root}/`);
    if (!isSame && !isChild) return;
    const distro = distroFromHost(host);
    if (!distro) return;
    if (root.length > bestLength) {
      best = distro;
      bestLength = root.length;
    }
  };

  try {
    const storeDir = path.join(dshHome, "data", "client-ui-exec-host", "workspaces");
    for (const name of readdirSync(storeDir)) {
      if (!String(name).endsWith(".json")) continue;
      const marker = readJson(path.join(storeDir, String(name)), readFileSync);
      if (!marker || typeof marker.cwd !== "string") continue;
      consider(marker.cwd, marker.host);
    }
  } catch {
    /* 标记目录不存在或不可读时继续看迁移记录 */
  }

  try {
    const migration = readJson(path.join(dshHome, "data", "dsh-plugin-wsl-env", "workspace-migration.json"), readFileSync);
    for (const entry of Object.values(migration?.entries ?? {})) {
      if (!entry || typeof entry !== "object" || typeof entry.remoteCwd !== "string") continue;
      consider(entry.remoteCwd, entry.host);
    }
  } catch {
    /* 迁移记录不可读时退回 wsl.exe 列表 */
  }
  return best;
}

/**
 * 列出本机已安装的 WSL 发行版（兜底，仅在 DSH 映射记录未命中时调用）。
 * @param {object} [options]
 * @param {string} [options.wslPath]
 * @param {number} [options.timeout]
 * @param {typeof execFileSync} [options.execFileSync]
 * @returns {string[]}
 */
const WSL_DISTRO_CACHE_TTL_MS = 60_000;
const wslDistroCache = new Map();

/** 仅供测试：清空 wsl.exe 列表短缓存。 */
export function clearWslDistroCache() {
  wslDistroCache.clear();
}

export function listWslDistros(options = {}) {
  const wslPath = options.wslPath ?? "wsl.exe";
  const timeout = options.timeout ?? 5000;
  const exec = options.execFileSync ?? execFileSync;
  const ttl = Number.isFinite(options.cacheTtlMs) ? Math.max(0, options.cacheTtlMs) : WSL_DISTRO_CACHE_TTL_MS;
  const cacheKey = JSON.stringify([wslPath, timeout]);
  if (ttl > 0) {
    const cached = wslDistroCache.get(cacheKey);
    if (cached && Date.now() - cached.at < ttl) return [...cached.list];
  }
  let parsed = [];
  try {
    const stdout = exec(wslPath, ["-l", "-q"], {
      encoding: "utf8",
      timeout,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, WSL_UTF8: "1" },
    });
    parsed = String(stdout ?? "")
      .split(String.fromCharCode(0)).join("")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    parsed = [];
  }
  if (ttl > 0) wslDistroCache.set(cacheKey, { at: Date.now(), list: [...parsed] });
  return parsed;
}

/**
 * 在 Windows 宿主上把 WSL 会话报上来的 POSIX cwd 归一到 \\wsl.localhost UNC 路径。
 * 非 Windows、非 POSIX 绝对路径、盘符路径与已有 UNC 路径原样返回。
 * @param {string} dir 已由 normalizeWorkspaceCwd 归一的工作区目录
 * @param {object} [options]
 * @param {string} [options.platform]
 * @param {string} [options.dshHome]
 * @param {string} [options.distro] 显式指定发行版（测试/诊断用）
 * @param {() => string[]} [options.listDistros] 注入发行版列表
 * @param {(file: string) => boolean} [options.existsSync]
 * @param {typeof fs.readFileSync} [options.readFileSync]
 * @param {typeof fs.readdirSync} [options.readdirSync]
 * @returns {string}
 */
export function resolveHostWorkspaceCwd(dir, options = {}) {
  const platform = options.platform ?? process.platform;
  if (typeof dir !== "string") return dir;
  const trimmed = dir.trim();
  if (platform !== "win32" || !isPosixAbsolutePath(trimmed)) return trimmed;

  const distro = typeof options.distro === "string" && options.distro.trim() !== ""
    ? options.distro.trim()
    : findWslDistroForCwd(trimmed, options);
  if (distro) return posixToWslUnc(distro, trimmed) ?? trimmed;

  const listed = typeof options.listDistros === "function"
    ? options.listDistros(options)
    : listWslDistros(options);
  const exists = options.existsSync ?? fs.existsSync;
  for (const candidate of Array.isArray(listed) ? listed : []) {
    if (typeof candidate !== "string" || /^docker-desktop/i.test(candidate)) continue;
    const unc = posixToWslUnc(candidate, trimmed);
    if (!unc) continue;
    try {
      if (exists(unc)) return unc;
    } catch {
      /* 单个候选读不到就继续试下一个发行版 */
    }
  }
  return trimmed;
}

/**
 * 映射后仍是 Windows 宿主无法直接解析的 POSIX 绝对路径（映射失败）。
 * @param {string|null} dir
 * @param {{platform?: string}} [options]
 * @returns {boolean}
 */
export function isUnmappedPosixHostPath(dir, options = {}) {
  const platform = options.platform ?? process.platform;
  return platform === "win32" && typeof dir === "string" && isPosixAbsolutePath(dir.trim());
}
