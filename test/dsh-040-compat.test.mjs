import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

// 从真实 client.js 提取纯实现，用假的宿主对象驱动；不启动浏览器，也不依赖真实会话数据。
function loadClientInternals(names) {
  const start = src.indexOf("    const readSession = (");
  const end = src.indexOf("    const { useState, useEffect, useCallback, useRef } = React;", start);
  assert.ok(start >= 0 && end > start, "client.js 应保留可检视的会话与导航实现");
  return new Function("sessionsService", "workspacesService", "readStoredSessionId", "uiLog", `${src.slice(start, end)}\nreturn { ${names.join(", ")} };`);
}

const internals = () => loadClientInternals(["readSession", "clickConversationTab", "openLearningViewFromCommand"])(
  null, null, () => null, () => {},
);

function fakeTab(label, { visible = true, connected = true, disabled = false } = {}) {
  let clicks = 0;
  return {
    textContent: label,
    isConnected: connected,
    hidden: !visible,
    disabled,
    getAttribute(name) { return name === "aria-hidden" && !visible ? "true" : null; },
    getBoundingClientRect() { return visible ? { width: 104, height: 32 } : { width: 0, height: 0 }; },
    click() { clicks += 1; },
    get clicks() { return clicks; },
  };
}

function fakeDocument(tabs, selectorSeen = []) {
  return {
    querySelectorAll(selector) {
      selectorSeen.push(selector);
      return tabs;
    },
  };
}

test("DSH 0.4 会话快照缺少 cwd 时，从 workspaces.list 快照反查当前会话工作区", () => {
  const logs = [];
  const { readSession: read } = loadClientInternals(["readSession"])(
    null,
    {
      // DSH 0.4 的 WorkspaceController：list 是 WorkspaceSource，不是旧版的 workspaces()/items。
      list: {
        getSnapshot: () => ({
          items: [
            { workspaceId: "w-old", path: "/w/old", sessionIds: ["other-session"] },
            { workspaceId: "w-new", path: "/w/new", sessionIds: ["new-session"] },
          ],
        }),
      },
    },
    () => "stored-old-session",
    (event, detail) => logs.push({ event, detail }),
  );
  const snapshot = { ids: ["new-session"], byId: { "new-session": { id: "new-session", displayTitle: "新会话" } } };
  assert.deepEqual(
    read("new-session", snapshot),
    { sessionId: "new-session", cwd: "/w/new" },
    "显式会话没有 entry.cwd 时应匹配自己的工作区，不能串到旧会话",
  );
  assert.deepEqual(
    read("missing-session", { byId: { "missing-session": { id: "missing-session" } } }),
    { sessionId: "missing-session", cwd: null },
  );
  assert.ok(logs.some((entry) => entry.event === "session-workspace-lookup" && JSON.parse(entry.detail).hit === true));
});

test("workspaces 旧接口仍可用，列表项不带 snapshot.items 时保持原回退", () => {
  const { readSession: read } = loadClientInternals(["readSession"])(
    null,
    { workspaces: () => [{ path: "/w/legacy", sessionIds: ["legacy-session"] }], list: { getSnapshot: () => ({ items: [] }) } },
    () => null, () => {},
  );
  assert.deepEqual(
    read("legacy-session", { byId: { "legacy-session": {} } }),
    { sessionId: "legacy-session", cwd: "/w/legacy" },
  );
});

test("DSH 0.4 命令入口：layout 没有旧 openConversationView 时点中当前会话的学习标签", () => {
  const { openLearningViewFromCommand } = internals();
  const chat = fakeTab("对话");
  const hiddenLearning = fakeTab("持续学习", { visible: false });
  const visibleLearning = fakeTab("持续学习");
  const selectors = [];
  const doc = fakeDocument([chat, hiddenLearning, visibleLearning], selectors);
  const newLayout = { selectPanel() {}, openRightbar() {}, closeRightbar() {} };
  assert.equal(openLearningViewFromCommand(newLayout, doc, "持续学习"), "tab");
  assert.equal(chat.clicks, 0, "打开学习工作台不应误点对话标签");
  assert.equal(hiddenLearning.clicks, 0, "不可见或隐藏的标签不能点击");
  assert.equal(visibleLearning.clicks, 1);
  assert.deepEqual(selectors, ["[data-conversation-tabs] [role='tab']"]);
});

test("命令入口保留旧宿主 layout.openConversationView，新宿主找不到目标时安全失败", () => {
  const { openLearningViewFromCommand } = internals();
  const calls = [];
  const oldLayout = { openConversationView(id) { calls.push(id); } };
  assert.equal(openLearningViewFromCommand(oldLayout, fakeDocument([]), "持续学习"), "layout");
  assert.deepEqual(calls, ["continue-learning"]);
  const doc = fakeDocument([fakeTab("对话"), fakeTab("关系图")]);
  assert.equal(openLearningViewFromCommand({ openConversationView: null }, doc, "持续学习"), "");
  const throwingLayout = { openConversationView() { throw new Error("removed"); } };
  assert.equal(openLearningViewFromCommand(throwingLayout, fakeDocument([fakeTab("持续学习")]), "持续学习"), "tab");
  assert.equal(openLearningViewFromCommand({}, null, "持续学习"), "");
});

test("某个页签点击报错时跳过它，不把异常抛给命令面板，并继续找到可用页签", () => {
  const { openLearningViewFromCommand } = internals();
  const broken = fakeTab("持续学习");
  broken.click = () => { throw new Error("detached"); };
  const usable = fakeTab("持续学习");
  const selectorSeen = [];
  const doc = fakeDocument([fakeTab("对话"), broken, usable], selectorSeen);
  assert.equal(openLearningViewFromCommand({}, doc, "持续学习"), "tab");
  assert.equal(usable.clicks, 1);
  assert.equal(selectorSeen.length, 1);
});

test("生产客户端不保留兼容排障时的临时页签诊断埋点", () => {
  for (const marker of ["conversation-tab-hit", "conversation-tab-miss", '"go-chat"', '"command-open-view"']) {
    assert.equal(src.includes(marker), false, `不应把临时诊断 ${marker} 带进部署包`);
  }
});

test("切回对话走真实 goChat：新版点会话标签，不向已改变的 openView 传旧 chat 参数；旧版仍用 openView", () => {
  const start = src.indexOf("      const goChat = (text) => {");
  const end = src.indexOf("      const enableHere = async", start);
  assert.ok(start >= 0 && end > start, "client.js 应保留 goChat 实现");
  const { clickConversationTab } = internals();
  const loadGoChat = () => new Function("document", "openView", "clickConversationTab", "uiLog", "fillComposerPrompt", "notify", `${src.slice(start, end)}\nreturn goChat;`);

  const createNewHost = () => {
    const chat = fakeTab("对话");
    const learning = fakeTab("持续学习");
    const prompts = [];
    const viewCalls = [];
    const doc = fakeDocument([chat, learning]);
    const goChat = loadGoChat()(
      doc,
      (...args) => { viewCalls.push(args); throw new Error("openView(view, focus): focus is required"); },
      clickConversationTab, () => {}, (text) => prompts.push(text),
      () => {},
    );
    return { goChat, chat, learning, prompts, viewCalls };
  };

  const current = createNewHost();
  current.goChat("开始学习");
  assert.equal(current.chat.clicks, 1, "新版应点击当前会话的「对话」标签");
  assert.equal(current.learning.clicks, 0);
  assert.deepEqual(current.prompts, ["开始学习"], "切回对话后仍把起步话放进输入框");
  assert.equal(current.viewCalls.length, 0, "新版不能继续调用已不再负责切换标签的 openView");

  const oldPrompts = [];
  const oldViewCalls = [];
  const oldGoChat = loadGoChat()(
    fakeDocument([]),
    (...args) => oldViewCalls.push(args),
    clickConversationTab, () => {}, (text) => oldPrompts.push(text),
    () => {},
  );
  oldGoChat("开始学习");
  assert.deepEqual(oldViewCalls, [["chat"]], "旧宿主仍兼容 openView('chat')");
  assert.deepEqual(oldPrompts, ["开始学习"]);
});

test("兼容范围声明允许当前 DSH 0.4.0-rc.2 且保留旧版支持", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.version, "0.6.4", "兼容修复随 0.6.4 补丁版发布");
  assert.equal(pkg.engines.dsh, ">=0.2.1-rc.2 <0.5.0-0");
  assert.match(pkg.peerDependencies["@deepseek-ai/dsh-tools"], /\|\| \^0\.4\.0-rc\.2$/);
  assert.match(pkg.peerDependencies["@deepseek-ai/dsh-client-ui-primitives"], /\|\| \^0\.4\.0-rc\.2$/);
});
