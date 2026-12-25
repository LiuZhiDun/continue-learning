import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d15-host-"));
const globalDir = path.join(root, "global");
fs.mkdirSync(globalDir);
const wcwd = path.join(root, "workspace-x");
fs.mkdirSync(path.join(wcwd, ".continue-learning"), { recursive: true });
delete process.env.CONTINUE_LEARNING_STATE_DIR;
process.env.CONTINUE_LEARNING_GLOBAL_DIR = globalDir;
fs.writeFileSync(path.join(globalDir, "global.json"), JSON.stringify({ workspaces: { [wcwd]: { enabled: true } } }));
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") return { url: "data:text/javascript,export const defineTool=(definition)=>definition;", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { apply } = await import("../src/hosts/dsh/index.mjs");
const tools = new Map();
const routes = new Map();
apply({
  effect(fn) { fn(); return () => {}; },
  inject(deps, fn) {
    if (deps.includes("tools")) fn({ effect: (register) => register(), tools: { register(definition) { tools.set(definition.name, definition); return () => {}; } } });
    if (deps.includes("connection")) fn({ effect: (register) => register(), connection: { fetch: { register(definition) { routes.set(definition.path, definition); return () => {}; } } } });
    return () => {};
  },
  logger: { info() {}, warn() {}, error() {} },
}, {});
const exec = { agent: { session: { id: "d15-session", header: { cwd: wcwd } } } };
const call = (name, args, ex = exec) => tools.get(name).execute(args, ex);
const add = (front, ex = exec, extra = {}) => call("cl_add_cards", { cards: [{ front, back: "b", source: { kind: "self" } }], ...extra }, ex);

function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const name of fs.readdirSync(d).sort()) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (!p.includes(`${path.sep}runtime${path.sep}`)) out[path.relative(root, p)] = { mtimeMs: st.mtimeMs, body: fs.readFileSync(p, "utf8") };
    }
  };
  walk(dir);
  return out;
}

test("D15 host：提醒按工作区每日一条，project/allProjects 只是兼容别名且不再相互抑制", async () => {
  await add("workspace-card");
  const other = { agent: { session: { id: "d15-other", header: { cwd: wcwd } } } };
  await add("p1-card", other, { project: "p1" });
  const first = await call("cl_reminder", { project: "p1" });
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(first.project, "workspace-x", "旧项目标签不再把提醒切成另一项目");
  assert.equal((await call("cl_reminder", {})).reason, "already");
  assert.equal((await call("cl_reminder", { project: "p1" })).reason, "already");
  assert.equal((await call("cl_reminder", { allProjects: true })).reason, "already", "allProjects 是只读兼容别名，不再拒绝");
});

test("D15 host：cl_stage_review 严格只读，不写 lastStageAt/活动/最近项目，响应文件零变化", async () => {
  const added = await add("stage-card");
  const made = await call("cl_start_session", { mode: "deep", project: "workspace-x" });
  let next = await call("cl_next_card", { sessionId: made.sessionId });
  while (!next.done && next.card.cardId !== added.created[0]) next = await call("cl_next_card", { sessionId: made.sessionId, skip: true });
  assert.equal(next.done, false);
  await call("cl_record_review", { sessionId: made.sessionId, rating: 3, answerSummary: "测试只读阶段回顾" });
  const before = snapshot(wcwd);
  const review = await call("cl_stage_review", { project: "workspace-x" });
  assert.ok(review.reviewed >= 1);
  assert.ok(review.reviewedEvents >= 1);
  assert.deepEqual(snapshot(wcwd), before, "阶段回顾不得改写任何状态文件（含 lastStageAt、活动与最近项目）");

  // BUG-167：真实调用阶段回顾之后，闭环自检不能把它当未完成项或继续催做。
  const check = await call("cl_loop_check", { project: "workspace-x" });
  for (const id of ["stage", "maintain"]) {
    const stage = check.stages.find((item) => item.id === id);
    assert.equal(stage.readOnly, true);
    assert.equal(stage.done, null);
  }
  assert.notEqual(check.next?.readOnly, true, "下一步应是仍有学习事实可留下的步骤");
  assert.doesNotMatch(check.sentence, /九步都走过|下一步：阶段回顾|下一步：维护知识库/);
  assert.match(tools.get("cl_loop_check").description, /不记为完成、不阻塞下一步/);
  const rendered = tools.get("cl_loop_check").output.render({}, check).map((part) => part.text ?? "").join("\n");
  assert.match(rendered, /阶段回顾（只读检查，可随时进行，不计完成）/);
  assert.match(rendered, /维护知识库（只读检查，可随时进行，不计完成）/);
  assert.doesNotMatch(rendered, /九步都走过了/);
  // BUG-167：七项都留下真实记录时，宿主使用完成态标题与收束句，两个只读检查仍是空心标记。
  const completed = {
    ...check,
    complete: true,
    next: null,
    stages: check.stages.map((stage) => (stage.readOnly ? stage : { ...stage, done: true })),
  };
  const renderedComplete = tools.get("cl_loop_check").output.render({}, completed).map((part) => part.text ?? "").join("\n");
  assert.match(renderedComplete, /^## 自学闭环：留下过学习记录的七项都已齐$/m);
  assert.equal((renderedComplete.match(/✅/g) ?? []).length, 7, "七个有记录的步骤都显示完成");
  assert.equal((renderedComplete.match(/◻/g) ?? []).length, 2, "两个只读检查不计完成，也不显示成已完成");
  assert.match(renderedComplete, /有持久学习记录的七项都已完成；阶段回顾和维护知识库可以随时进行，不计完成。接下来按自己的节奏继续就好。/);
  assert.doesNotMatch(renderedComplete, /九步都走过了/);
  assert.deepEqual(snapshot(wcwd), before, "闭环自检必须继续严格只读");
});
