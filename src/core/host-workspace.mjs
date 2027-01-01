// 宿主入口共享的工作区请求解析：把 Windows 宿主上的 WSL POSIX cwd 映射、
// 未映射守卫与客户端提示收敛在一处，避免路由、工具服务与图片入口各写一份。

import { ClError, ERROR_CODES } from "../contracts.mjs";
import { normalizeWorkspaceCwd, resolveWorkspaceTarget } from "./workspace-resolve.mjs";
import { isUnmappedPosixHostPath, resolveHostWorkspaceCwd } from "./wsl-path.mjs";

export const UNMAPPED_WSL_MESSAGE =
  "无法解析 WSL 工作区路径：当前工作在 Windows 宿主上，但会话 cwd 仍是 WSL 内的 POSIX 路径。请在 DSH 的 WSL 工作区里确认仍使用 wsl 环境后重试，或改用 Windows 本地工作区。";

/**
 * 归一化路径并把 Windows 宿主上的 WSL POSIX cwd 映射为 UNC。
 * @param {string|null|undefined} value
 * @param {object} [options]
 * @returns {string|null}
 */
export function normalizeHostWorkspaceCwd(value, options = {}) {
  const normalized = normalizeWorkspaceCwd(value);
  if (normalized === null) return null;
  return resolveHostWorkspaceCwd(normalized, options);
}

/**
 * 工具服务使用的 cwd 解析：未映射的 POSIX 路径必须 fail-closed，不能据此建目录。
 * @param {string|null|undefined} cwd
 * @param {object} [options]
 * @returns {{ cwd: string|null|undefined, unmapped: boolean }}
 */
export function resolveHostStateCwd(cwd, options = {}) {
  if (typeof cwd !== "string" || cwd.trim() === "") return { cwd, unmapped: false };
  const mapped = normalizeHostWorkspaceCwd(cwd, options);
  return { cwd: mapped, unmapped: isUnmappedPosixHostPath(mapped, options) };
}

/**
 * UI 路由的 cwdHint：映射成功返回 UNC/原路径，未映射返回 null。
 * @param {string|null|undefined} value
 * @param {object} [options]
 * @returns {string|null}
 */
export function resolveHostCwdHint(value, options = {}) {
  const mapped = normalizeHostWorkspaceCwd(typeof value === "string" ? value : null, options);
  return isUnmappedPosixHostPath(mapped, options) ? null : mapped;
}

/**
 * 图片路由的前置校验：缺少参数/非图片/未映射 POSIX 都返回 400。
 * @param {object} input
 * @param {string|null} input.cwd
 * @param {string|null} input.rel
 * @param {object} [input.options]
 * @returns {{ status: number, body?: string, cwd?: string }}
 */
export function resolveHostAssetRequest({ cwd, rel, options = {} } = {}) {
  if (!cwd || !rel) return { status: 400, body: "missing cwd/path" };
  if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(rel)) return { status: 400, body: "unsupported image type" };
  const mapped = normalizeHostWorkspaceCwd(cwd, options);
  if (mapped === null || isUnmappedPosixHostPath(mapped, options)) {
    return { status: 400, body: "unresolved workspace path" };
  }
  return { status: 200, cwd: mapped };
}

/**
 * 开关路由的拒绝分支：未映射 POSIX 路径直接返回 E_VALIDATE，不写登记也不建目录。
 * @param {{dir?: string|null, reason?: string}|null|undefined} context
 * @returns {{code: string, message: string}|null}
 */
export function workspaceToggleRejection(context) {
  if (!context || context.dir) return null;
  if (context.reason === "unmapped") return { code: ERROR_CODES.VALIDATE, message: UNMAPPED_WSL_MESSAGE };
  return null;
}

/**
 * UI 路由的工作区上下文解析（与 host 的 resolveContext 同行为，便于纯函数回归）。
 * @param {object} input
 * @param {{cwd?: string|null, sessionId?: string|null}} input.body
 * @param {string|null|undefined} [input.boundDir]
 * @param {boolean} [input.allowActivityFallback]
 * @param {string|(() => string|null)|null} [input.fallbackCwd]
 * @param {Record<string, {enabled?: boolean}>} [input.registry]
 * @param {(dir: string, options?: object) => Promise<any>} [input.readyWithCwd]
 * @param {boolean} [input.init]
 * @param {object} [input.wslOptions]
 * @returns {Promise<{dir: string|null, enabled: boolean, reason: string, entry: any}>}
 */
export async function resolveHostWorkspaceContext({
  body,
  boundDir = null,
  allowActivityFallback = false,
  fallbackCwd = null,
  registry = {},
  readyWithCwd = null,
  init = false,
  wslOptions = {},
} = {}) {
  let rawCwd = typeof body?.cwd === "string" && body.cwd.trim() !== ""
    ? normalizeHostWorkspaceCwd(body.cwd, wslOptions)
    : null;
  const sessionId = typeof body?.sessionId === "string" && body.sessionId !== "" ? body.sessionId : null;
  if (!rawCwd && !sessionId && allowActivityFallback) {
    const fallback = typeof fallbackCwd === "function" ? fallbackCwd() : fallbackCwd;
    if (typeof fallback === "string" && fallback.trim() !== "") rawCwd = normalizeHostWorkspaceCwd(fallback, wslOptions);
  }
  // raw cwd 始终优先；它若仍是无法映射的 POSIX 路径，必须拒绝而不是退回旧绑定。
  if (rawCwd !== null && isUnmappedPosixHostPath(rawCwd, wslOptions)) {
    return { dir: null, enabled: false, reason: "unmapped", entry: null };
  }
  let effectiveBound = null;
  if (rawCwd === null) {
    effectiveBound = normalizeHostWorkspaceCwd(boundDir, wslOptions);
    if (effectiveBound !== null && isUnmappedPosixHostPath(effectiveBound, wslOptions)) {
      return { dir: null, enabled: false, reason: "unmapped", entry: null };
    }
  } else if (typeof boundDir === "string" && boundDir.trim() !== "") {
    const mappedBound = normalizeHostWorkspaceCwd(boundDir, wslOptions);
    if (mappedBound !== null && !isUnmappedPosixHostPath(mappedBound, wslOptions)) effectiveBound = mappedBound;
  }
  const target = resolveWorkspaceTarget({ rawCwd, boundDir: effectiveBound, registry });
  if (!target) return { dir: null, enabled: false, reason: "none", entry: null };
  if (target.reason === "closed") return { ...target, entry: null };
  let entry = null;
  if (typeof readyWithCwd === "function") {
    try {
      entry = await readyWithCwd(target.dir, { init });
    } catch {
      entry = null;
    }
  }
  return { ...target, entry };
}

/**
 * 服务层把未映射 POSIX cwd 转成明确错误；成功时返回映射后的目录。
 * @param {string|null|undefined} cwd
 * @param {object} [options]
 * @returns {string|null|undefined}
 */
export function assertUsableHostCwd(cwd, options = {}) {
  const resolved = resolveHostStateCwd(cwd, options);
  if (resolved.unmapped) throw new ClError(ERROR_CODES.VALIDATE, UNMAPPED_WSL_MESSAGE);
  return resolved.cwd;
}
