import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// 顶栏固定显示当前工作区名：是只读标识，不是项目选择器或可点击按钮。
const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");

const h = (type, props, ...children) => ({
  type,
  props: props ?? {},
  children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false),
});

function textOf(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!node || typeof node !== "object") return "";
  return (node.children ?? []).map(textOf).join("");
}

const safeStart = src.indexOf("    function safeDisplayLabel(");
const start = src.indexOf("    function WorkspaceIdentity(");
assert.ok(start > safeStart, "client.js 应提供共享的 WorkspaceIdentity 顶栏工作区标识");
const end = src.indexOf("\n    function ", start + 1);
const render = new Function(
  "h",
  "t",
  `${src.slice(safeStart, src.indexOf("\n    // D12：", safeStart))}\n${src.slice(start, end)}\nreturn WorkspaceIdentity;`,
)(h, (key) => key, undefined);

const english = (key) => (key === "当前工作区" ? "Current workspace" : key);
const renderEn = new Function(
  "h",
  "t",
  `${src.slice(safeStart, src.indexOf("\n    // D12：", safeStart))}\n${src.slice(start, end)}\nreturn WorkspaceIdentity;`,
)(h, english, undefined);

test("顶栏工作区标识固定只读，中英文都显示清洗后的当前工作区名", () => {
  const zh = render({ data: { project: " demo-project " } });
  assert.equal(zh.type, "span");
  assert.equal(zh.props.className, "cl-workspace-id");
  assert.equal(zh.props.onClick, undefined);
  assert.equal(zh.props.tabIndex, undefined);
  assert.equal(zh.props.role, undefined);
  assert.equal(textOf(zh), "当前工作区 · demo-project");
  assert.equal(zh.props.title, "当前工作区 · demo-project");

  const en = renderEn({ data: { project: "demo-project" } });
  assert.equal(textOf(en), "Current workspace · demo-project");
});

test("顶栏工作区标识无名称或名称含控制字符时只留固定文本，不出现悬空分隔符或内部键", () => {
  for (const project of [undefined, null, "", "   ", "bad\u0000key", "line\nbreak", "c1\u0085control", "\u0001default"]) {
    const node = render({ data: { project } });
    assert.equal(textOf(node), "当前工作区");
    assert.equal(node.props.title, "当前工作区");
    assert.ok(!textOf(node).includes("·"), "无有效名称时不显示悬空分隔符");
    assert.ok(Array.from(textOf(node)).every((ch) => ch.codePointAt(0) >= 0x20), "不回显控制字符");
  }
});

test("窄版和桌面版顶栏都在刷新、全局设置前渲染同一固定工作区文本", () => {
  const uses = [...src.matchAll(/h\(WorkspaceIdentity, \{ data \}\)/g)];
  assert.equal(uses.length, 2, "紧凑顶栏与桌面顶栏都应各渲染一次 WorkspaceIdentity");
  for (const use of uses) {
    const controls = src.slice(use.index, use.index + 430);
    assert.match(controls, /t\("刷新"\)/, "工作区标识应和刷新按钮同一组");
    assert.match(controls, /t\("全局设置"\)/, "工作区标识应和全局设置按钮同一组");
  }
  assert.ok(!/function WorkspaceIdentity[\s\S]*?<select|<button|onClick/.test(src.slice(start, end)), "固定文本不提供下拉或点击切换");
});
