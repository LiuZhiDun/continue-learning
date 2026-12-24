/**
 * 工作区判定（单一来源）。
 *
 * 「这个会话到底属于哪个工作区、它启用了没有」只在 resolveWorkspaceTarget 里判一次：
 * 宿主路由、状态接口、开关按钮、页面详情都从这里取结论，不再各自推导。
 *
 * 规则（按优先级）：
 * 1. 客户端给的 cwd 先归一化（…/.continue-learning 还原成工作区根）；
 * 2. 有真实 cwd 就按当前 cwd 判定；旧会话绑定不能把真实会话带到别的工作区；
 * 3. 只有 cwd 缺失时，才用旧会话绑定解析；两者都没有就是无工作区（不做宿主级最近工作区兜底）。
 *
 * @param {object} input
 * @param {string|null} [input.rawCwd] 客户端上报的 cwd（可能为空、可能是状态目录）
 * @param {string|null} [input.boundDir] 该会话已绑定的工作区目录（由调用方用绑定记录解析）
 * @param {Record<string, {enabled?: boolean}>} [input.registry] 全局 workspaces 登记
 * @returns {null | {dir: string, enabled: boolean, reason: "cwd" | "bound" | "closed"}}
 */
export function resolveWorkspaceTarget({ rawCwd = null, boundDir = null, registry = {} } = {}) {
  const cwd = normalizeWorkspaceCwd(rawCwd);
  const bound = normalizeWorkspaceCwd(boundDir);
  const enabledOf = (dir) => dir !== null && registry?.[dir]?.enabled === true;

  if (cwd !== null) {
    // 保留旧日志里的 closed 原因，便于区分显式关闭的同一工作区；
    // 是否关闭只看真实的 cwd，与另一个目录的过期绑定无关。
    if (cwd === bound && registry?.[cwd]?.enabled === false) return { dir: cwd, enabled: false, reason: "closed" };
    return { dir: cwd, enabled: enabledOf(cwd), reason: "cwd" };
  }

  if (bound) return { dir: bound, enabled: enabledOf(bound), reason: "bound" };
  return null;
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
