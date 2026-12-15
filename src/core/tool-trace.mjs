// 工具调用 trace：每次调用落一行 JSONL，供面板看错误分布与延迟（workspace 级，不入库）。
import fs from "node:fs";
import path from "node:path";

export const TRACE_REL = path.join("runtime", "tool-trace.jsonl");

function tracePath(dir) {
  return path.join(dir, TRACE_REL);
}

/** @param {string} dir 状态目录 @param {{tool:string, ms:number, ok:boolean, code?:string|null, error?:string|null}} entry */
export function appendToolTrace(dir, entry) {
  try {
    fs.mkdirSync(path.join(dir, "runtime"), { recursive: true, mode: 0o700 });
    const line = JSON.stringify({
      at: new Date().toISOString(),
      tool: entry.tool,
      ms: Math.max(0, Math.round(entry.ms ?? 0)),
      ok: entry.ok !== false,
      code: entry.code ?? null,
      error: entry.error ? String(entry.error).slice(0, 200) : null,
    });
    fs.appendFileSync(tracePath(dir), `${line}\n`);
  } catch {
    // trace 是旁路，任何失败都不能影响工具本身。
  }
}

/** @param {string} dir @param {{limit?:number}} opts */
export function readToolTrace(dir, { limit = 500 } = {}) {
  const file = tracePath(dir);
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
  const out = [];
  for (const line of lines.slice(-limit)) {
    try { out.push(JSON.parse(line)); } catch { /* 损坏行跳过，不影响统计 */ }
  }
  return out;
}

export function summarizeToolTrace(entries) {
  const rows = entries ?? [];
  const byTool = new Map();
  const toolDurations = new Map();
  let errors = 0;
  const durations = [];
  const codes = new Map();
  for (const row of rows) {
    const tool = row.tool ?? "unknown";
    const item = byTool.get(tool) ?? { tool, calls: 0, errors: 0, totalMs: 0 };
    item.calls += 1;
    item.totalMs += Number(row.ms) || 0;
    if (!row.ok) {
      item.errors += 1;
      errors += 1;
      const code = row.code ?? "E_UNKNOWN";
      codes.set(code, (codes.get(code) ?? 0) + 1);
    }
    byTool.set(tool, item);
    const ms = Number(row.ms) || 0;
    if (!toolDurations.has(tool)) toolDurations.set(tool, []);
    toolDurations.get(tool).push(ms);
    durations.push(ms);
  }
  const sorted = [...durations].sort((a, b) => a - b);
  // 最近秩法：p=0.95 时取第 ceil(0.95*(n-1)) 个，小样本也稳。
  const percentile = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil((sorted.length - 1) * p))] : 0);
  const p95Of = (list) => {
    if (!list || !list.length) return 0;
    const arr = [...list].sort((a, b) => a - b);
    return arr[Math.min(arr.length - 1, Math.ceil((arr.length - 1) * 0.95))];
  };
  const byToolList = [...byTool.values()]
    .map((item) => {
      const p95 = p95Of(toolDurations.get(item.tool));
      return {
        ...item,
        avgMs: item.calls ? Math.round(item.totalMs / item.calls) : 0,
        errorRate: item.calls ? item.errors / item.calls : 0,
        p95,
      };
    })
    .sort((a, b) => b.calls - a.calls);
  // 最差组件：先看错误率，再看 p95；用于快速定位最需要关注的工具。
  const worst = [...byToolList]
    .sort((a, b) => b.errorRate - a.errorRate || b.p95 - a.p95 || b.calls - a.calls)
    .map((item) => ({ tool: item.tool, calls: item.calls, errors: item.errors, errorRate: item.errorRate, p95: item.p95 }))[0] ?? null;
  const recentErrors = rows.filter((row) => !row.ok).slice(-5).map((row) => ({ tool: row.tool, at: row.at, code: row.code, error: row.error }));
  return {
    total: rows.length,
    errors,
    errorRate: rows.length ? errors / rows.length : 0,
    p50: percentile(0.5),
    p95: percentile(0.95),
    byTool: byToolList,
    byCode: [...codes.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count),
    worst,
    recentErrors,
  };
}
