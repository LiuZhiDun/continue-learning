import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setImmediate as yieldImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

// 取出 Workbench 里真实的背景加载 effect，用最小 hooks 驱动；
// 只模拟「提交 → effect → 是否有 setState 调度下一次提交」，不引入 React 依赖。
function backgroundEffectBody() {
  const anchor = src.indexOf("        const want = Boolean(data?.ui?.background);");
  assert.ok(anchor >= 0, "找不到背景加载 effect 的主体");
  const hook = src.lastIndexOf("useEffect(() => {", anchor);
  const open = src.indexOf("{", hook);
  const close = src.indexOf("\n      }, [data?.ui?.background, data?.ui?.backgroundSavedAt, bgTick]);", anchor);
  assert.ok(hook >= 0 && open >= 0 && close > open, "找不到背景加载 effect 的完整边界");
  return src.slice(open + 1, close);
}

// bgBlobUrl / bgKey 是 Workbench 模块内的变量，跨渲染保留；每次调用 run 相当于一次提交。
function loadBackgroundRuntime({ fetchImpl, revoke = () => {} }) {
  const body = backgroundEffectBody();
  return new Function(
    "fetch",
    "URL",
    "uiLog",
    `let bgBlobUrl = null;
     let bgKey = 0;
     return {
       run(data, setBgTick) { ${body} },
       snapshot() { return { bgBlobUrl, bgKey }; },
     };`,
  )(fetchImpl, { revokeObjectURL: revoke }, () => {});
}

// 返回下一次 tick；undefined 表示这次提交没有安排新的渲染。
function commit(runtime, data, state) {
  let next;
  runtime.run(data, (update) => {
    state.updates += 1;
    next = typeof update === "function" ? update(state.tick) : update;
  });
  if (next !== undefined) state.tick = next;
  return next !== undefined;
}

function flush() {
  return yieldImmediate();
}

test("BUG-165：没有背景图时，背景 effect 不应反复 setState 触发自身", () => {
  const runtime = loadBackgroundRuntime({
    fetchImpl: () => { throw new Error("无背景时不应请求背景"); },
  });
  const state = { tick: 0, updates: 0 };
  const data = { ui: { background: false, backgroundSavedAt: 0 } };
  let settled = false;
  for (let renders = 0; renders < 20; renders += 1) {
    if (!commit(runtime, data, state)) { settled = true; break; }
  }
  assert.equal(settled, true, `背景 effect 未收敛：20 次提交内更新了 ${state.updates} 次`);
  assert.equal(state.updates, 0, "无背景时不需要为了清空底图而触发重渲染");
  assert.equal(state.tick, 0);
});

test("BUG-165：背景图正常加载只触发一次刷新，清除后只再刷新一次并撤销旧 URL", async () => {
  const revoked = [];
  let calls = 0;
  const runtime = loadBackgroundRuntime({
    fetchImpl: async () => {
      calls += 1;
      return { json: async () => ({ ok: true, value: { data: "blob:mock-background" } }) };
    },
    revoke: (url) => revoked.push(url),
  });
  const state = { tick: 0, updates: 0 };
  const withBackground = { ui: { background: true, backgroundSavedAt: 1730000000000 } };
  const withoutBackground = { ui: { background: false, backgroundSavedAt: 0 } };

  commit(runtime, withBackground, state);
  await flush();
  assert.equal(calls, 1);
  assert.equal(state.updates, 1, "加载成功后只安排一次刷新以显示底图");
  assert.equal(runtime.snapshot().bgBlobUrl, "blob:mock-background");
  // 刷新后的提交命中缓存，不再请求、不再 setState。
  assert.equal(commit(runtime, withBackground, state), false);
  assert.equal(calls, 1);
  assert.equal(state.updates, 1);

  // 清除背景后的第一次提交撤销旧 URL 并刷新一次，下一次提交必须静止。
  assert.equal(commit(runtime, withoutBackground, state), true);
  assert.deepEqual(revoked, ["blob:mock-background"]);
  assert.equal(runtime.snapshot().bgBlobUrl, null);
  assert.equal(state.updates, 2);
  assert.equal(commit(runtime, withoutBackground, state), false);
  assert.equal(state.updates, 2, "已清空底图后不应继续 setState");
});
