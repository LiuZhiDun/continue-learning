import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolveWorkspaceTarget } from "../src/core/workspace-resolve.mjs";

const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

// 从真实 client.js 提取会话读取函数，用假的宿主快照驱动，避免只查源码字符串。
function loadReadSession() {
  const start = src.indexOf("    const readSession = (");
  const end = src.indexOf("    const { useState, useEffect, useCallback, useRef } = React;", start);
  assert.ok(start >= 0 && end > start, "client.js 应保留可检视的 readSession 实现");
  return new Function("sessionsService", "workspacesService", "readStoredSessionId", "uiLog", `${src.slice(start, end)}\nreturn readSession;`);
}

const registry = { "/w/new": { enabled: true }, "/w/old": { enabled: true }, "/w/closed": { enabled: false } };

test("新会话面板：显式 sessionId 与 useSessions 快照是权威来源，不回退旧存储", () => {
  const oldSnapshot = {
    current: "old-session",
    byId: { "old-session": { cwd: "/w/old" } },
  };
  const workspaces = { workspaces: () => [{ path: "/w/old", sessionIds: ["old-session"] }] };
  const read = loadReadSession()(
    { current: "old-session", list: { getSnapshot: () => oldSnapshot } },
    workspaces,
    () => "stored-old-session",
    () => {},
  );
  const realSnapshot = { byId: { "new-session": { cwd: "/w/new" } } };
  assert.deepEqual(
    read("new-session", realSnapshot),
    { sessionId: "new-session", cwd: "/w/new" },
    "真实 props 的会话和 cwd 必须压过服务里的旧 current 与 localStorage 旧 ID",
  );
  assert.deepEqual(
    read("new-session", { byId: {} }),
    { sessionId: "new-session", cwd: null },
    "显式会话的 cwd 尚未就绪时也不能串回旧会话的工作区",
  );
  assert.deepEqual(
    read(null, { current: "new-session", ...realSnapshot }),
    { sessionId: "new-session", cwd: "/w/new" },
    "旧宿主快照（current + byId）仍需兼容",
  );
});

test("新会话宿主判定：真实 cwd 压过过期绑定，缺 cwd 时才回退绑定", () => {
  assert.deepEqual(
    resolveWorkspaceTarget({ rawCwd: "/w/new", boundDir: "/w/old", registry }),
    { dir: "/w/new", enabled: true, reason: "cwd" },
  );
  assert.deepEqual(
    resolveWorkspaceTarget({ rawCwd: "/w/closed", boundDir: "/w/new", registry }),
    { dir: "/w/closed", enabled: false, reason: "cwd" },
  );
  assert.deepEqual(
    resolveWorkspaceTarget({ rawCwd: null, boundDir: "/w/old", registry }),
    { dir: "/w/old", enabled: true, reason: "bound" },
  );
});

test("新会话面板：槽位 props 透传到工作台、输入框开关与子页动作", () => {
  assert.match(src, /function Workbench\(\{[^}]*\buseSessions\b[^}]*\}\)/, "Workbench 要接收宿主 slot 的 useSessions");
  assert.match(src, /function ToggleButton\(\{[^}]*\buseSessions\b[^}]*\}\)/, "ToggleButton 要接收宿主 slot 的 useSessions");
  assert.ok((src.match(/useSessions: props\?\.useSessions/g) ?? []).length >= 3, "view、右侧栏、输入框开关都要接收真实 props.useSessions");
  assert.match(src, /readSession\(sessionId, sessionsSnapshot\)/, "Workbench 要用显式会话和实时快照读取上下文");
  assert.match(src, /useLearningState\(sessionId, notify, currentSession\.cwd\)/, "状态加载要消费真实 cwd，随快照变化重载");
  assert.match(src, /\[explicitSessionId, explicitCwd\]/, "显式 cwd 到达后要重新加载状态");
  assert.match(src, /session: currentSession/, "子页的写动作要沿用当前实例的真实会话上下文");
  const hook = src.slice(src.indexOf("    function useLearningState("), src.indexOf("    // 兼容旧调用点：统一走 prefillComposer"));
  assert.match(hook, /\(hasExplicitSession \? null : wbLastState\)/, "新会话没有自己的缓存时，不能先显示最近一次旧会话的状态");
  assert.equal((src.match(/key: typeof props\?\.sessionId === "string" && props\.sessionId !== "" \? props\.sessionId : "legacy"/g) ?? []).length, 3, "会话切换时三种宿主席位都要按真实会话重挂载，避免保留旧状态");
});

// 可执行回归：调用真实 ToggleButton 返回的点击处理器，而不是只查源码字符串。
// 旧版没有 sessionId 参数；槽位接线后点击回调里再声明同名 const 会触发 TDZ ReferenceError。
function loadToggleButtonHarness() {
  const start = src.indexOf("    function ToggleButton(");
  const end = src.indexOf("\n    function apply(ctx)", start);
  assert.ok(start >= 0 && end > start, "client.js 应保留可检视的 ToggleButton 实现");
  const componentSource = src.slice(start, end);
  return function mount({ sessionId, snapshot, initialEnabled = true }) {
    const calls = [];
    const events = [];
    const logs = [];
    const slots = { enabled: initialEnabled, busy: false };
    let cursor = 0;
    const useState = (initial) => {
      const key = cursor === 0 ? "enabled" : "busy";
      cursor += 1;
      if (!(key in slots)) slots[key] = initial;
      return [slots[key], (next) => { slots[key] = typeof next === "function" ? next(slots[key]) : next; }];
    };
    const useEffect = (effect) => {
      // 点击不依赖挂载 effect 的请求：直接让它返回清理函数，避免模拟网络初始化。
      const cleanup = effect();
      return cleanup;
    };
    const useRef = (value) => ({ current: value });
    const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children });
    const t = (key, args) => key.replace(/\{(\d+)\}/g, (_, i) => String(args?.[i] ?? ""));
    const fetch = async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return { status: 200, json: async () => ({ ok: true, value: { cwd: snapshot.byId[sessionId].cwd, enabled: false } }) };
    };
    const window = {
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent(event) { events.push(event); return true; },
    };
    const BookMark = function BookMark() { return null; };
    const ensureSeatStyle = () => {};
    const readSession = loadReadSession()(
      { current: "stale-session", list: { getSnapshot: () => ({ byId: {} }) } },
      null,
      () => "stored-old-session",
      (event, detail) => logs.push({ event, detail }),
    );
    class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
    const factory = new Function(
      "h", "useState", "useEffect", "useRef", "readSession", "uiLog", "fetch", "window", "ensureSeatStyle", "BookMark", "t", "CustomEvent",
      `${componentSource}\nreturn ToggleButton;`,
    );
    const ToggleButton = factory(h, useState, useEffect, useRef, readSession, (event, detail) => logs.push({ event, detail }), fetch, window, ensureSeatStyle, BookMark, t, FakeCustomEvent);
    const props = { sessionId, useSessions: (selector) => selector({ byId: { [sessionId]: snapshot.byId[sessionId] } }) };
    const render = () => { cursor = 0; return ToggleButton(props); };
    return { render, calls, events, logs, slots };
  };
}

test("输入框开关：显式新会话点击能成功关闭当前工作区，不因同名变量报错", async () => {
  const ui = loadToggleButtonHarness()({
    sessionId: "new-session",
    snapshot: { byId: { "new-session": { cwd: "/w/Agent" } } },
  });
  const button = ui.render();
  assert.equal(button.tag, "button");
  assert.equal(button.props["data-on"], "1", "工作区当前已启用时按钮应显示开启");
  await assert.doesNotReject(async () => { await button.props.onClick(); }, "点击处理器必须实际执行到 POST /toggle，不能抛 ReferenceError");
  const toggleCalls = ui.calls.filter((call) => call.url === "/api/continue-learning/toggle");
  assert.equal(toggleCalls.length, 1, "一次点击只发送一次开关请求");
  assert.deepEqual(toggleCalls[0].body, { cwd: "/w/Agent", sessionId: "new-session", enabled: false }, "关闭请求必须带当前真实会话和工作区，而不是旧会话");
  assert.equal(ui.render().props["data-on"], "0", "服务端成功后开关必须更新为关闭");
  assert.equal(ui.events.some((event) => event.type === "cl-enabled-changed" && event.detail.cwd === "/w/Agent" && event.detail.enabled === false), true);
});
