// 上下文与回执瘦身：brief 视图只回进度/题面，cl_recall 默认不暴露答案/判据，context brief 按整段句界省略。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { buildContextBrief } from "../src/core/context-brief.mjs";
import { NOW, cardFixture, tempStore } from "./helpers.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-context-receipts-"));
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
const { setConfigValue } = await import("../src/core/config.mjs");
const { updatePlan } = await import("../src/core/plan.mjs");

const tools = new Map();
apply(
  {
    effect(fn) { fn(); return () => {}; },
    inject(deps, fn) {
      if (deps.includes("tools")) {
        fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
      }
      return () => {};
    },
    logger: { info() {}, warn() {}, error() {} },
  },
  {},
);

const exec = { agent: { session: { id: "context-receipts", header: { cwd: dir } } } };
const call = (name, args = {}) => tools.get(name).execute(args, exec);
const store = await openStore(path.join(dir, ".continue-learning"), { fsync: false });

setConfigValue(store, { key: "goals", value: { title: "当前目标", outcome: "当前成果", weeklyMinutes: 120 } });
updatePlan(store, {
  goal: { title: "当前目标", outcome: "当前成果" },
  nodes: [
    { id: "n1", title: "阶段一", kind: "concept", status: "active", summary: "这是一段很长的节点概述".repeat(8), dependsOn: ["n0"], tags: ["tag-long"] },
    { id: "n1.1", title: "小节一", kind: "practice", status: "done", summary: "子节点长概述".repeat(8), dependsOn: ["n1"], tags: ["tag-sub"] },
    { id: "n2", title: "归档节点", kind: "review", status: "archived", summary: "归档节点概述", tags: ["tag-old"] },
  ],
});
store.appendCardEvent(
  cardFixture({
    id: "ctx-card",
    project: "p1",
    front: "间隔重复是什么？",
    back: "答：间隔重复是把复习分散到间隔里",
    criteria: ["必答：分散到间隔"],
    tags: ["检索"],
  }),
  "card_created",
);

test("cl_plan 默认 full 兼容旧调用；view:brief 去归档节点并省略长字段", async () => {
  const full = await call("cl_plan");
  assert.equal(full.ok, true);
  assert.equal(full.view, "full");
  assert.equal(full.nodes.length, 3);
  assert.ok(full.nodes.some((node) => node.status === "archived"));
  assert.ok(full.nodes.some((node) => typeof node.summary === "string" && node.summary.length > 10));
  assert.ok(full.nodes.some((node) => Array.isArray(node.dependsOn)));
  assert.ok(full.nodes.some((node) => Array.isArray(node.tags)));
  assert.equal(full.activeNode?.id, "n1");

  const brief = await call("cl_plan", { view: "brief" });
  assert.equal(brief.ok, true);
  assert.equal(brief.view, "brief");
  assert.equal(brief.archivedCount, 1);
  assert.deepEqual(brief.nodes.map((node) => node.id), ["n1", "n1.1"]);
  assert.ok(brief.nodes.every((node) => Object.keys(node).sort().join(",") === "id,kind,status,title"));
  assert.deepEqual(brief.activeNode, { id: "n1", title: "阶段一", kind: "concept", status: "active" });
  assert.deepEqual(brief.progress, full.progress);
  assert.equal(brief.goal?.title, "当前目标");
  assert.ok(JSON.stringify(brief).length < JSON.stringify(full).length, "brief 应明显短于 full");

  const written = await call("cl_plan", { nodeId: "n1.1", status: "active", view: "brief" });
  assert.equal(written.ok, true);
  assert.equal(written.view, "brief");
  assert.equal(written.activeNode?.id, "n1.1");
  assert.ok(written.nodes.every((node) => !Object.hasOwn(node, "summary")));
});

test("cl_list_cards 默认 full 含 back；view:brief 不回 back 全文", async () => {
  const full = await call("cl_list_cards", { limit: 50 });
  assert.equal(full.view, "full");
  const fullCard = full.items.find((item) => item.id === "ctx-card");
  assert.ok(fullCard && typeof fullCard.back === "string" && fullCard.back.length > 0);
  assert.ok(full.items.every((item) => Object.hasOwn(item, "back")));

  const brief = await call("cl_list_cards", { limit: 50, view: "brief" });
  assert.equal(brief.view, "brief");
  assert.equal(brief.total, full.total);
  const briefCard = brief.items.find((item) => item.id === "ctx-card");
  assert.equal(briefCard.front, "间隔重复是什么？");
  assert.equal(briefCard.project, fullCard.project);
  assert.deepEqual(briefCard.tags, ["检索"]);
  assert.ok(brief.items.every((item) => !Object.hasOwn(item, "back")));
  assert.ok(JSON.stringify(brief).length < JSON.stringify(full).length);
});

test("cl_recall 默认 brief 只回题面并隐藏答案/判据；显式 full 回完整片段", async () => {
  const brief = await call("cl_recall", { query: "间隔重复" });
  assert.equal(brief.view, "brief");
  const card = brief.results.find((item) => item.id === "ctx-card");
  assert.ok(card, "应命中卡片");
  assert.equal(card.kind, "card");
  assert.equal(card.text, "间隔重复是什么？");
  assert.equal(card.answerHidden, true);
  assert.doesNotMatch(JSON.stringify(brief.results), /分散到间隔里/);
  assert.match(brief.hint, /view:"full"/);

  const full = await call("cl_recall", { query: "间隔重复", view: "full" });
  assert.equal(full.view, "full");
  const fullCard = full.results.find((item) => item.id === "ctx-card");
  assert.ok(fullCard, "full 也命中卡片");
  assert.match(fullCard.text, /分散到间隔里/);
  assert.equal(Object.hasOwn(fullCard, "answerHidden"), false);
});

test("cl_context_brief 超长时按整段省略，不截半句且仍 ≤300 字", async () => {
  const { store: local } = await tempStore();
  local.config.goals = { title: `目标${"很长".repeat(20)}`, scope: "p1", weeklyMinutes: 60, graceDays: 1, target: "2026-12-31" };
  local.saveConfig();
  for (let i = 0; i < 5; i += 1) {
    const id = `w${i}`;
    local.appendCardEvent(cardFixture({ id, project: "p1", front: `问题${i}：${"很长的题干内容".repeat(20)}` }), "card_created");
    for (let n = 0; n < 2; n += 1) {
      local.appendReview({
        v: 1, id: `r${i}-${n}`, cardId: id, sessionId: "s1", project: "p1",
        reviewedAt: new Date(NOW.getTime() - (i * 2 + n) * 60000).toISOString(), rating: 1, reviewKind: "review",
        answerSummary: "没想起来", errorType: "concept",
      });
    }
  }
  const brief = buildContextBrief(local, { project: "p1", now: NOW });
  assert.ok(brief.parts.join("；").length > 300, "夹具应超预算");
  assert.equal(brief.truncated, true);
  assert.ok(brief.text.length <= 300, `实际 ${brief.text.length} 字`);
  assert.match(brief.text, /；…（已省略/);
  assert.equal(brief.omittedParts, brief.parts.length - brief.parts.slice(0, brief.parts.length - brief.omittedParts).length);
  const kept = brief.parts.slice(0, brief.parts.length - brief.omittedParts);
  assert.ok(kept.length >= 1, "至少保留一整段");
  assert.ok(brief.text.startsWith(`${kept.join("；")}；…`), "保留段必须完整，不截半句");
  for (const part of brief.parts) assert.ok(part.length <= 300);
});
