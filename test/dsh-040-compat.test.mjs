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

function fakeMoreMenuHost(visibleLabels, foldedLabels, { footerLabels = [], asyncMenu = false } = {}) {
  const visibleTabs = visibleLabels.map((label) => fakeTab(label));
  let expanded = false;
  let desired = false;
  let pending = null;
  const flush = () => {
    if (!asyncMenu) { expanded = desired; return; }
    if (pending) return;
    pending = Promise.resolve().then(() => { pending = null; expanded = desired; });
  };
  const foldedItems = [...foldedLabels, ...footerLabels].map((label) => {
    const item = fakeTab(label);
    item.role = "menuitem";
    const click = item.click;
    // 宿主 EntryMenuContent 选中行时先 onDismiss 收起菜单，再执行打开动作。
    item.click = () => { click(); desired = false; flush(); };
    return item;
  });
  const launcher = {
    clicks: 0,
    isConnected: true,
    getBoundingClientRect() { return { width: 32, height: 32 }; },
    getAttribute(name) { return name === "aria-expanded" ? (expanded ? "true" : "false") : null; },
    click() { launcher.clicks += 1; desired = !desired; flush(); },
  };
  const tabList = {
    parentElement: {
      querySelector(selector) { return selector === '[aria-haspopup="menu"]' ? launcher : null; },
    },
    querySelector() { return null; },
  };
  const doc = {
    querySelector(selector) { return selector === "[data-conversation-tabs]" ? tabList : null; },
    querySelectorAll(selector) {
      if (selector === "[data-conversation-tabs] [role='tab']") return visibleTabs;
      if (selector === "[role='menuitem']") return expanded ? foldedItems : [];
      return [];
    },
  };
  const byLabel = (label) => foldedItems.find((item) => item.textContent === label);
  return { doc, visibleTabs, foldedItems, launcher, byLabel, isExpanded: () => expanded };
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

test("DSH 0.4 命令入口：layout 没有旧 openConversationView 时点中当前会话的学习标签", async () => {
  const { openLearningViewFromCommand } = internals();
  const chat = fakeTab("对话");
  const hiddenLearning = fakeTab("持续学习", { visible: false });
  const visibleLearning = fakeTab("持续学习");
  const selectors = [];
  const doc = fakeDocument([chat, hiddenLearning, visibleLearning], selectors);
  const newLayout = { selectPanel() {}, openRightbar() {}, closeRightbar() {} };
  assert.equal(await openLearningViewFromCommand(newLayout, doc, "持续学习"), "tab");
  assert.equal(chat.clicks, 0, "打开学习工作台不应误点对话标签");
  assert.equal(hiddenLearning.clicks, 0, "不可见或隐藏的标签不能点击");
  assert.equal(visibleLearning.clicks, 1);
  assert.deepEqual(selectors, ["[data-conversation-tabs] [role='tab']"]);
});

test("命令入口保留旧宿主 layout.openConversationView，新宿主找不到目标时安全失败", async () => {
  const { openLearningViewFromCommand } = internals();
  const calls = [];
  const oldLayout = { openConversationView(id) { calls.push(id); } };
  assert.equal(await openLearningViewFromCommand(oldLayout, fakeDocument([]), "持续学习"), "layout");
  assert.deepEqual(calls, ["continue-learning"]);
  const doc = fakeDocument([fakeTab("对话"), fakeTab("关系图")]);
  assert.equal(await openLearningViewFromCommand({ openConversationView: null }, doc, "持续学习"), "");
  const throwingLayout = { openConversationView() { throw new Error("removed"); } };
  assert.equal(await openLearningViewFromCommand(throwingLayout, fakeDocument([fakeTab("持续学习")]), "持续学习"), "tab");
  assert.equal(await openLearningViewFromCommand({}, null, "持续学习"), "");
});

test("某个页签点击报错时跳过它，不把异常抛给命令面板，并继续找到可用页签", async () => {
  const { openLearningViewFromCommand } = internals();
  const broken = fakeTab("持续学习");
  broken.click = () => { throw new Error("detached"); };
  const usable = fakeTab("持续学习");
  const selectorSeen = [];
  const doc = fakeDocument([fakeTab("对话"), broken, usable], selectorSeen);
  assert.equal(await openLearningViewFromCommand({}, doc, "持续学习"), "tab");
  assert.equal(usable.clicks, 1);
  assert.equal(selectorSeen.length, 1);
});

test("生产客户端不保留兼容排障时的临时页签诊断埋点", () => {
  for (const marker of ["conversation-tab-hit", "conversation-tab-miss", '"go-chat"', '"command-open-view"']) {
    assert.equal(src.includes(marker), false, `不应把临时诊断 ${marker} 带进部署包`);
  }
});

test("切回对话走真实 goChat：新版点会话标签，不向已改变的 openView 传旧 chat 参数；旧版仍用 openView", async () => {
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
  await current.goChat("开始学习");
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
  await oldGoChat("开始学习");
  assert.deepEqual(oldViewCalls, [["chat"]], "旧宿主仍兼容 openView('chat')");
  assert.deepEqual(oldPrompts, ["开始学习"]);
});

test("学习页签折叠进 More 菜单时，命令入口展开菜单并点中学习项", async () => {
  const { openLearningViewFromCommand } = internals();
  const host = fakeMoreMenuHost(["对话", "轨迹"], ["持续学习", "上下文"], { footerLabels: ["浏览插件", "创建插件"] });
  assert.equal(await openLearningViewFromCommand({}, host.doc, "持续学习"), "tab");
  assert.equal(host.launcher.clicks, 1);
  assert.equal(host.byLabel("持续学习").clicks, 1);
  assert.equal(host.byLabel("上下文").clicks, 0);
  assert.equal(host.byLabel("浏览插件").clicks, 0, "不能误点菜单底部的插件入口");
  assert.equal(host.byLabel("创建插件").clicks, 0);
});

test("More 菜单里找不到学习项时收起菜单并安全失败，不误点其他菜单项", async () => {
  const { openLearningViewFromCommand } = internals();
  const host = fakeMoreMenuHost(["对话"], ["上下文"], { footerLabels: ["浏览插件"] });
  assert.equal(await openLearningViewFromCommand({}, host.doc, "持续学习"), "");
  assert.equal(host.launcher.clicks, 2, "展开后找不到目标应再点一次收起菜单");
  assert.equal(host.isExpanded(), false);
  assert.ok(host.foldedItems.every((item) => item.clicks === 0));
});

test("goChat 不再假设对话页签固定且排在第一个：学习页签在前时仍点对话", async () => {
  const start = src.indexOf("      const goChat = (text) => {");
  const end = src.indexOf("      const enableHere = async", start);
  const { clickConversationTab } = internals();
  const loadGoChat = () => new Function("document", "openView", "clickConversationTab", "uiLog", "fillComposerPrompt", "notify", `${src.slice(start, end)}\nreturn goChat;`);
  const learning = fakeTab("持续学习");
  const chat = fakeTab("对话");
  const doc = fakeDocument([learning, chat]);
  const prompts = [];
  const viewCalls = [];
  const goChat = loadGoChat()(doc, (...args) => viewCalls.push(args), clickConversationTab, () => {}, (text) => prompts.push(text), () => {});
  await goChat("开始学习");
  assert.equal(chat.clicks, 1, "对话页签不在首位时仍应点中它");
  assert.equal(learning.clicks, 0, "不能因为学习页签排第一就误点");
  assert.equal(viewCalls.length, 0);
  assert.deepEqual(prompts, ["开始学习"]);
});

test("goChat 在对话页签折叠进 More 菜单时从菜单点回对话；菜单里也没有对话时安全失败", async () => {
  const start = src.indexOf("      const goChat = (text) => {");
  const end = src.indexOf("      const enableHere = async", start);
  const { clickConversationTab } = internals();
  const loadGoChat = () => new Function("document", "openView", "clickConversationTab", "uiLog", "fillComposerPrompt", "notify", `${src.slice(start, end)}\nreturn goChat;`);

  const folded = fakeMoreMenuHost(["持续学习", "轨迹"], ["对话", "上下文"]);
  const foldedGoChat = loadGoChat()(folded.doc, () => { throw new Error("不应调用 openView"); }, clickConversationTab, () => {}, () => {}, () => {});
  await foldedGoChat("开始学习");
  await Promise.resolve();
  assert.equal(folded.byLabel("对话").clicks, 1);
  assert.equal(folded.byLabel("上下文").clicks, 0);
  assert.equal(folded.visibleTabs[0].clicks, 0);
  assert.equal(folded.isExpanded(), false, "点完对话后菜单应收起");

  const missing = fakeMoreMenuHost(["持续学习"], ["上下文"]);
  const viewCalls = [];
  const prompts = [];
  const missingGoChat = loadGoChat()(missing.doc, (...args) => viewCalls.push(args), clickConversationTab, () => {}, (text) => prompts.push(text), () => {});
  await missingGoChat("开始学习");
  assert.equal(missing.visibleTabs[0].clicks, 0, "找不到对话时不能误点学习页签");
  assert.ok(missing.foldedItems.every((item) => item.clicks === 0));
  assert.deepEqual(viewCalls, [["chat"]], "找不到对话页签时仍保留旧宿主 openView('chat') 回退");
  assert.deepEqual(prompts, ["开始学习"]);
});

test("More 菜单在 click 后异步渲染（React 批处理）时，仍等待菜单项出现并点中目标", async () => {
  const start = src.indexOf("      const goChat = (text) => {");
  const end = src.indexOf("      const enableHere = async", start);
  const { clickConversationTab } = internals();
  const loadGoChat = () => new Function("document", "openView", "clickConversationTab", "uiLog", "fillComposerPrompt", "notify", `${src.slice(start, end)}\nreturn goChat;`);
  const host = fakeMoreMenuHost(["持续学习", "轨迹"], ["对话", "上下文"], { asyncMenu: true });
  const prompts = [];
  const goChat = loadGoChat()(host.doc, () => { throw new Error("不应调用 openView"); }, clickConversationTab, () => {}, (text) => prompts.push(text), () => {});
  await goChat("开始学习");
  assert.equal(host.byLabel("对话").clicks, 1, "应等待异步挂载的菜单项再点击对话");
  assert.equal(host.byLabel("上下文").clicks, 0);
  await Promise.resolve();
  assert.equal(host.isExpanded(), false, "异步菜单点完目标后应收起");
  assert.deepEqual(prompts, ["开始学习"]);
});

test("调用前由用户展开的 More 菜单里没有目标时，也会收起菜单并安全失败", async () => {
  const { openLearningViewFromCommand } = internals();
  const host = fakeMoreMenuHost(["对话"], ["上下文"]);
  host.launcher.click();
  assert.equal(host.isExpanded(), true, "模拟用户已展开菜单");
  assert.equal(await openLearningViewFromCommand({}, host.doc, "持续学习"), "");
  assert.equal(host.launcher.clicks, 2, "已展开且找不到目标时应再点一次收起");
  assert.equal(host.isExpanded(), false);
  assert.ok(host.foldedItems.every((item) => item.clicks === 0));
});

test("More 按钮只在页签行内查找，不会越界点击会话头或侧栏的其他菜单按钮", async () => {
  const { openLearningViewFromCommand } = internals();
  let outerClicks = 0;
  const outerButton = {
    click() { outerClicks += 1; },
    getAttribute(name) { return name === "aria-expanded" ? "false" : null; },
    getBoundingClientRect() { return { width: 24, height: 24 }; },
    isConnected: true,
  };
  const row = { querySelector(selector) { return selector === '[aria-haspopup="menu"]' ? null : null; }, parentElement: null };
  const tabList = { parentElement: row, querySelector() { return null; } };
  const doc = {
    querySelector(selector) { return selector === "[data-conversation-tabs]" ? tabList : null; },
    querySelectorAll() { return []; },
  };
  row.parentElement = {
    parentElement: null,
    querySelector(selector) { return selector === '[aria-haspopup="menu"]' ? outerButton : null; },
  };
  assert.equal(await openLearningViewFromCommand({}, doc, "持续学习"), "");
  assert.equal(outerClicks, 0, "不能在页签行之外误点其他菜单按钮");
});

test("兼容范围声明允许当前 DSH 0.4.0-rc.2 且保留旧版支持", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.version, "0.6.4", "兼容修复随 0.6.4 补丁版发布");
  assert.equal(pkg.engines.dsh, ">=0.2.1-rc.2 <0.5.0-0");
  assert.match(pkg.peerDependencies["@deepseek-ai/dsh-tools"], /\|\| \^0\.4\.0-rc\.2$/);
  assert.match(pkg.peerDependencies["@deepseek-ai/dsh-client-ui-primitives"], /\|\| \^0\.4\.0-rc\.2$/);
});
