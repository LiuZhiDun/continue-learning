/**
 * 工作区判定（单一来源）。
 *
 * 「这个会话到底属于哪个工作区、它启用了没有」只在 resolveWorkspaceTarget 里判一次：
 * 宿主路由、状态接口、开关按钮、页面详情都从这里取结论，不再各自推导。
 *
 * 规则（按优先级）：
 * 1. 客户端给的 cwd 先归一化（…/.continue-learning 还原成工作区根）；
 * 2. 有会话绑定：绑定优先——除非「cwd 正是绑定的那个工作区且它被显式关闭」，才以关闭为准；
 * 3. 没有绑定：有 cwd 就按 cwd，没 cwd 就是无工作区（不做宿主级最近工作区兜底）。
 *
 * @param {object} input
 * @param {string|null} [input.rawCwd] 客户端上报的 cwd（可能为空、可能是状态目录）
 * @param {string|null} [input.boundDir] 该会话已绑定的工作区目录（由调用方用绑定记录解析）
 * @param {Record<string, {enabled?: boolean}>} [input.registry] 全局 workspaces 登记
 * @returns {null | {dir: string, enabled: boolean, reason: "cwd" | "bound" | "bound-over-cwd" | "closed"}}
 */
export function resolveWorkspaceTarget({ rawCwd = null, boundDir = null, registry = {} } = {}) {
  const cwd = normalizeWorkspaceCwd(rawCwd);
  const bound = normalizeWorkspaceCwd(boundDir);
  const enabledOf = (dir) => dir !== null && registry?.[dir]?.enabled === true;

  if (bound) {
    if (cwd === null) return { dir: bound, enabled: enabledOf(bound), reason: "bound" };
    if (cwd === bound) {
      // 显式关闭过这个工作区：以关闭为准（即使会话仍绑定着它）。
      if (registry?.[bound]?.enabled === false) return { dir: bound, enabled: false, reason: "closed" };
      return { dir: bound, enabled: enabledOf(bound), reason: "bound" };
    }
    // 客户端 cwd 指向别的工作区：会话绑定优先，避免面板与开关各说各话。
    return { dir: bound, enabled: enabledOf(bound), reason: "bound-over-cwd" };
  }

  if (cwd === null) return null;
  return { dir: cwd, enabled: enabledOf(cwd), reason: "cwd" };
}

/**
 * 把「可能被当成工作区传上来的状态目录」还原成工作区根。
 *
 * @param {string|null} [dir]
 * @returns {string|null}
 */
export function normalizeWorkspaceCwd(dir) {
  if (typeof dir !== "string" || dir.trim() === "") return null;
  const trimmed = dir.trim().replace(/[\\/]+$/, "");
  if (trimmed === "") return null;
  const base = trimmed.replace(/[\\/]+$/, "");
  const name = base.split(/[\\/]/).pop();
  if (name === ".continue-learning") {
    const parent = base.slice(0, base.length - ".continue-learning".length).replace(/[\\/]+$/, "");
    return parent === "" ? null : parent;
  }
  return base;
}
