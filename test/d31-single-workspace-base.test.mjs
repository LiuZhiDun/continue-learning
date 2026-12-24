import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WORKSPACE_PROJECT_KEY, projectForWrite, displayProject, isWorkspaceProject, projectMatches } from "../src/contracts.mjs";
import { loadConfig, MARKER } from "../src/core/config.mjs";
import { addCards } from "../src/core/cards.mjs";
import { Sessions } from "../src/core/sessions.mjs";
import { draftPage } from "../src/core/pages.mjs";
import { addIdea } from "../src/core/ideas.mjs";
import { cardInProject, reviewInProject } from "../src/core/queue.mjs";
import { collectDocuments } from "../src/core/retrieval.mjs";
import { tempStore, cardFixture } from "./helpers.mjs";

test("D31 归属键与旧字面 default/真实项目名不冲突，展示名来自工作区", () => {
  assert.equal(WORKSPACE_PROJECT_KEY, "\u0001default");
  assert.notEqual(WORKSPACE_PROJECT_KEY, "default");
  assert.equal(projectForWrite(undefined), WORKSPACE_PROJECT_KEY);
  assert.equal(projectForWrite(""), WORKSPACE_PROJECT_KEY);
  assert.equal(projectForWrite(null), WORKSPACE_PROJECT_KEY);
  assert.equal(projectForWrite("default"), WORKSPACE_PROJECT_KEY);
  assert.equal(projectForWrite("真实项目"), WORKSPACE_PROJECT_KEY);
  assert.equal(isWorkspaceProject(WORKSPACE_PROJECT_KEY), true);
  assert.equal(isWorkspaceProject("default"), false);
  assert.equal(displayProject(WORKSPACE_PROJECT_KEY, "demo-project"), "demo-project");
  assert.equal(displayProject("default", "demo-project"), "default");
});

test("D31 旧 project.default 不参与解析、不自动改写磁盘、不能再写入", async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "cl-d31-config-"));
  const dir = path.join(ws, MARKER);
  fs.mkdirSync(dir, { recursive: true });
  const raw = JSON.stringify({ schemaVersion: 1, dayStartHour: 5, project: { default: "旧默认项目", artifactsDir: null } });
  fs.writeFileSync(path.join(dir, "config.json"), raw);
  const { config } = loadConfig(dir);
  assert.equal(config.dayStartHour, 5);
  assert.equal(config.project.default, undefined);
  assert.equal(fs.readFileSync(path.join(dir, "config.json"), "utf8"), raw);
});

test("D31 新写入统一归属当前工作区，旧来源只读可见且不改写", async () => {
  const { store } = await tempStore();
  const wsKey = WORKSPACE_PROJECT_KEY;
  const c1 = { id: "owned-new", front: "新卡问", back: "新卡答", source: { kind: "self" } };
  addCards(store, { cards: [c1], mode: "create" });
  const owned = [...store.cards.values()].find((card) => card.front === "新卡问");
  assert.equal(owned.project, wsKey);

  const c2 = { id: "owned-with-old-arg", front: "旧卡问", back: "旧卡答", source: { kind: "self" } };
  addCards(store, { cards: [c2], mode: "create", project: "旧标签" });
  const legacy = [...store.cards.values()].find((card) => card.front === "旧卡问");
  assert.equal(legacy.project, wsKey, "显式旧标签参数也不能让新卡写回旧来源");

  // 直接从历史盘面构造一条旧来源记录：所有读取仍覆盖它，但不自动改写来源字段。
  store.appendCardEvent(cardFixture({ id: "legacy-old", project: "旧标签", front: "历史卡" }), "card_created");
  assert.equal(store.cards.get("legacy-old").project, "旧标签");
  assert.ok(store.listCards().some((card) => card.id === "legacy-old"));
  assert.equal(projectMatches("旧标签", "任意筛选"), true);
  assert.equal(cardInProject(store.cards.get("legacy-old"), "任意筛选"), true);
  assert.equal(reviewInProject({ project: "旧标签" }, "任意筛选"), true);
  assert.ok(collectDocuments(store, { project: "任意筛选" }).some((doc) => doc.id === "legacy-old"));

  const sessions = new Sessions({ store });
  const session = sessions.create({ mode: "standard", limit: 1 });
  assert.equal(session.project, wsKey);

  const page = draftPage(store, { title: "工作区知识页", body: "正文" });
  assert.equal(page.project, wsKey);
  const revised = draftPage(store, { id: page.id, title: page.title, body: "修订正文" });
  assert.equal(revised.project, wsKey);

  const idea = addIdea(store, { title: "工作区想法", body: "内容" });
  assert.equal(idea.project, wsKey);

  assert.equal(displayProject(wsKey, store.workspaceName), store.workspaceName);
  store.bindWorkspace({ project: "旧绑定", dir: "/tmp/old-kb", source: "/tmp/old-src" });
  assert.equal(store.workspaceBinding().dir, "/tmp/old-kb", "规范键无绑定时回退到本工作区旧绑定");
  store.bindWorkspace({ project: wsKey, dir: "/tmp/new-kb", source: "/tmp/new-src" });
  assert.equal(store.workspaceBinding().dir, "/tmp/new-kb", "规范键绑定优先");
});
