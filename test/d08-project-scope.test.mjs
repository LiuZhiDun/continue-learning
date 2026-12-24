// D08 单工作区契约：一个工作区只有一个学习项目。
// project / allProjects:true / "default" / 旧项目标签 / "" 都只是兼容别名：读=工作区全量，写忽略标签统一落工作区。
// 旧落盘字面 default/""/旧项目名只作来源元数据原样保留，不自动迁移/改写；新写入使用工作区保留键。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { storedProject, displayProject } from "../src/contracts.mjs";
import { cardFixture } from "./helpers.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d08-scope-"));
const globalDir = path.join(root, "global");
fs.mkdirSync(globalDir);
const wcwd = path.join(root, "workspace-x");
const stateDir = path.join(wcwd, ".continue-learning");
fs.mkdirSync(stateDir, { recursive: true });
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { openStore } = await import("../src/core/store.mjs");
const { apply } = await import("../src/hosts/dsh/index.mjs");
const tools = new Map();
const routes = new Map();
apply({
  effect(fn) { fn(); return () => {}; },
  inject(deps, fn) {
    if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition.fetch); return () => {}; } } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});
const exec = { agent: { session: { id: "d08-session", header: { cwd: wcwd } } } };
const call = (name, args, ex = exec) => tools.get(name).execute(args, ex);
const add = (project, front = project ?? "generic") => call("cl_add_cards", { cards: [{ front, back: "b", source: { kind: "self" } }], ...(project === undefined ? {} : { project }) });
const projectOf = async (result) => {
  const all = await call("cl_list_cards", { allProjects: true, limit: 100 });
  return all.items.find((item) => item.id === result.created[0])?.project;
};

test("D08 写入口：省略/default/旧项目标签/空串统一落当前工作区，不按传入标签切分", async () => {
  const a = await add(undefined, "omitted-first");
  assert.equal(await projectOf(a), "workspace-x");
  const p = await add("p1", "explicit-p1");
  assert.equal(await projectOf(p), "workspace-x", "旧项目标签不再创建独立项目");
  const bound = await add(undefined, "omitted-bound");
  assert.equal(await projectOf(bound), "workspace-x", "不再有会话绑定；同工作区唯一项目");
  const alias = await add("default", "alias-default");
  assert.equal(await projectOf(alias), "workspace-x", "输入 default 是工作区别名");
  const generic = await add("", "generic-x");
  assert.equal(await projectOf(generic), "workspace-x", "显式空串不再切出通用区，仍落工作区");

  const listed = await call("cl_list_cards", { limit: 50 });
  assert.deepEqual(listed.items.map((x) => x.front).sort(), ["alias-default", "explicit-p1", "generic-x", "omitted-bound", "omitted-first"].sort());
  assert.ok(listed.items.every((x) => x.project === "workspace-x"), "回执 project 统一展示工作区名，不暴露内部保留键");
});

test("D08 读入口：省略/default/旧标签/空串/allProjects 都是同一工作区全量；allProjects 写工具仍拒绝", async () => {
  const omitted = await call("cl_list_cards", { limit: 50 });
  const expected = ["alias-default", "explicit-p1", "generic-x", "omitted-bound", "omitted-first"].sort();
  assert.deepEqual(omitted.items.map((x) => x.front).sort(), expected);
  for (const args of [{ project: "default" }, { project: "p1" }, { project: "" }, { allProjects: true }, { allProjects: true, project: "p1" }]) {
    const listed = await call("cl_list_cards", { ...args, limit: 50 });
    assert.deepEqual(listed.items.map((x) => x.front).sort(), expected, JSON.stringify(args));
    assert.ok(listed.items.every((x) => x.project === "workspace-x"), `${JSON.stringify(args)} 回执统一展示工作区名`);
  }
  await assert.rejects(() => call("cl_add_cards", { allProjects: true, cards: [{ front: "no", source: { kind: "self" } }] }), /allProjects|只读汇总/);
  const writeWithLegacyLabel = await call("cl_add_cards", { project: "p1", cards: [{ front: "legacy-write", back: "b", source: { kind: "self" } }] });
  assert.equal(writeWithLegacyLabel.created.length, 1);
  assert.equal(await projectOf(writeWithLegacyLabel), "workspace-x", "写工具传入旧标签也只落工作区");
  const search = await call("cl_search_cards", { allProjects: true, query: "omitted" });
  assert.equal(search.total, 2);
  assert.equal(search.items.length, 2);
  assert.equal((await call("cl_search_cards", { query: "omitted" })).total, 2, "省略 project 与 allProjects 同范围");
  const errors = await call("cl_errors", { allProjects: true });
  assert.equal(typeof errors.total, "number");
  assert.equal(typeof (await call("cl_weekly", { allProjects: true })).totals.reviews, "number");
  const reminder = await call("cl_reminder", { project: "" });
  assert.equal(reminder.ok, true);
  assert.equal(reminder.project, "workspace-x", "提醒按工作区每天一条，空串不再指向通用区");
  assert.equal((await call("cl_reminder", { allProjects: true })).reason, "already", "allProjects 只读兼容别名不再报错");
});

test("D08 /state：省略/project 标签/空串/allProjects 都返回同一工作区状态，不回传内部哨兵", async () => {
  const route = routes.get("/api/continue-learning/state");
  const r1 = await (await route({ json: async () => ({ cwd: wcwd, sessionId: "d08-session" }) })).json();
  assert.equal(r1.ok, true);
  const r2 = await (await route({ json: async () => ({ cwd: wcwd, project: "", sessionId: "d08-session" }) })).json();
  assert.equal(r2.ok, true);
  const r3 = await (await route({ json: async () => ({ cwd: wcwd, project: "p1", sessionId: "d08-session" }) })).json();
  assert.equal(r3.ok, true);
  for (const value of [r1.value, r2.value, r3.value]) {
    assert.equal(value.project, "workspace-x", "状态只展示工作区名");
    assert.deepEqual(value.projects, ["workspace-x"], "projects 只有当前工作区");
    assert.equal(value.scope.source, "workspace");
    assert.equal(JSON.stringify(value).includes(String.fromCharCode(1)), false, "不回传内部控制字符");
  }
  assert.equal(r1.value.ui.lastProject, null, "不再写/回放最近项目");
  assert.equal(r1.value.config.projectDefault, null, "不再写/回放默认项目");
});

test("D08 旧数据保留：不自动迁移/改写 default 与空串，新写入真实 default 工作区使用保留键", async () => {
  const dir = path.join(root, "legacy", ".continue-learning");
  fs.mkdirSync(dir, { recursive: true });
  const created = "2026-12-20T00:00:00.000Z";
  const cardsPath = path.join(dir, "cards.jsonl");
  const originalCards = [
    JSON.stringify({ v: 2, type: "card_created", at: created, data: { card: cardFixture({ id: "old-default", project: "default", createdAt: created, updatedAt: created }) } }),
    JSON.stringify({ v: 2, type: "card_created", at: created, data: { card: cardFixture({ id: "old-empty", project: "", createdAt: created, updatedAt: created }) } }),
    JSON.stringify({ v: 2, type: "card_created", at: created, data: { card: cardFixture({ id: "old-real", project: "real-p", createdAt: created, updatedAt: created }) } }),
  ].join("\n") + "\n";
  fs.writeFileSync(cardsPath, originalCards);
  const configPath = path.join(dir, "config.json");
  const originalConfig = JSON.stringify({ schemaVersion: 1, project: { default: "default" } });
  fs.writeFileSync(configPath, originalConfig);
  const store = await openStore(dir, { fsync: false });
  assert.deepEqual(store.listCards().map((c) => [c.id, c.project]), [["old-default", "default"], ["old-empty", ""], ["old-real", "real-p"]], "旧标签只作来源标记，不改写也不合并");
  assert.equal(fs.readFileSync(cardsPath, "utf8"), originalCards, "打开旧库不写 cards.jsonl");
  assert.equal(fs.readFileSync(configPath, "utf8"), originalConfig, "打开旧库不改写 config.json");
  assert.equal(fs.existsSync(path.join(dir, "backups")), false, "未自动迁移，不应产生迁移备份");
  assert.equal(displayProject(storedProject("p1")), "p1");
  const key = storedProject("default");
  assert.notEqual(key, "default");
  assert.notEqual(key, null);
  assert.equal(displayProject(key), "default");
  store.appendCardEvent(cardFixture({ id: "real-default", project: key, createdAt: created, updatedAt: created }), "card_created");
  assert.equal(store.listCards().filter((c) => c.project === key).length, 1);
  assert.equal(store.listCards().filter((c) => c.project === null).length, 0);
});
