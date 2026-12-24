// 小体验清理第 4 项：cl_search_cards 零命中给可执行的下一步；有命中保持原回执。
// 走真实宿主 apply → 已注册的 cl_search_cards；临时工作区与全局目录隔离，不读真实学习数据。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-search-zero-hint-"));
const globalDir = path.join(root, "global");
const dir = path.join(root, "demo-project");
fs.mkdirSync(globalDir);
fs.mkdirSync(dir);
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(
  path.join(globalDir, "global.json"),
  JSON.stringify({ workspaces: { [dir]: { enabled: true } } }),
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { apply } = await import("../src/hosts/dsh/index.mjs");
const { openStore } = await import("../src/core/store.mjs");
const { cardFixture } = await import("./helpers.mjs");

const tools = new Map();
apply(
  {
    effect(fn) { fn(); return () => {}; },
    inject(_deps, fn) {
      fn({ tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
      return () => {};
    },
    logger: { info() {}, warn() {}, error() {} },
  },
  {},
);

const searchTool = tools.get("cl_search_cards");
const exec = { agent: { session: { id: "search-zero-hint", header: { cwd: dir } } } };
const renderText = (result) => searchTool.output.render({}, result).map((block) => block.text ?? "").join("\n");
const generalHint = "没有匹配的卡；可以换个关键词，或改用 cl_list_cards 查看已有卡后重试。";
const blankHint = "关键词为空；请填写要搜索的关键词，或改用 cl_list_cards 查看已有卡。";

const store = await openStore(path.join(dir, ".continue-learning"), { fsync: false });
for (const [id, project, front] of [
  ["search-a", "demo-project", "间隔重复是什么？"],
  ["search-b", "demo-project", "间隔效应与遗忘曲线"],
  ["search-other", "other-project", "其他项目的间隔练习"],
]) {
  store.appendCardEvent(
    cardFixture({
      id,
      project,
      front,
      back: "已有回归夹具",
      tags: ["检索"],
      criteria: ["必答：测试用"],
    }),
    "card_created",
  );
}

test("零命中（关键词无匹配）保留原三字段并给出换词、范围和列卡提示", async () => {
  const result = await searchTool.execute({ query: "量子纠缠", project: "demo-project" }, exec);
  assert.deepEqual(result, {
    query: "量子纠缠",
    total: 0,
    items: [],
    hint: generalHint,
  });
  assert.match(renderText(result), /"hint":\s*"没有匹配的卡/);
});

test("旧项目名/别名不再切分检索范围：仍按全工作区返回全量命中与来源标签", async () => {
  for (const args of [{ project: "missing-project" }, { project: "" }, { project: "default" }, { allProjects: true }]) {
    const result = await searchTool.execute({ query: "间隔", ...args }, exec);
    assert.equal(result.total, 3, JSON.stringify(args));
    assert.equal(result.items.length, 3);
    assert.equal(Object.hasOwn(result, "hint"), false);
    assert.deepEqual(new Set(result.items.map((item) => item.id)), new Set(["search-a", "search-b", "search-other"]));
  }
});

test("零命中（空白关键词）明确指出关键词为空", async () => {
  const result = await searchTool.execute({ query: "   ", project: "demo-project" }, exec);
  assert.deepEqual(result, {
    query: "   ",
    total: 0,
    items: [],
    hint: blankHint,
  });
});

test("有命中时回执完全保持原 shape，不附加 hint，旧来源标签保留作元数据", async () => {
  const result = await searchTool.execute({ query: "间隔", project: "demo-project" }, exec);
  assert.deepEqual(Object.keys(result).sort(), ["items", "query", "total"]);
  assert.equal(result.query, "间隔");
  assert.equal(result.total, 3);
  assert.equal(result.items.length, 3);
  assert.equal(Object.hasOwn(result, "hint"), false);
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item).sort(), ["front", "id", "project", "state", "tags"]);
    assert.equal(item.project, item.id === "search-other" ? "other-project" : "demo-project");
  }
  assert.doesNotMatch(renderText(result), /"hint"/);
});
