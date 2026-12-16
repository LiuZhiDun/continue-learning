import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/core/store.mjs";
import { setConfigValue, loadConfig, defaultArtifactsDir, MARKER } from "../src/core/config.mjs";
import { goalStatus } from "../src/core/status.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

test("设置项校验并持久化", async () => {
  const { dir, store } = await tempStore();
  setConfigValue(store, { key: "dayStartHour", value: 5 });
  setConfigValue(store, { key: "project.default", value: "p1" });
  setConfigValue(store, { key: "goals", value: { title: "系统设计冲刺", target: "2026-12-31", scope: "p1" } });
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.config.dayStartHour, 5);
  assert.equal(reloaded.config.project.default, "p1");
  assert.deepEqual(reloaded.config.goals, { title: "系统设计冲刺", target: "2026-12-31", scope: "p1" });
});

test("提示模式三档与非法值", async () => {
  const { dir, store } = await tempStore();
  setConfigValue(store, { key: "guidance", value: "quiet" });
  const reloaded = await openStore(dir, { fsync: false });
  assert.equal(reloaded.config.guidance, "quiet");
  assert.throws(() => setConfigValue(store, { key: "guidance", value: "loud" }), /quiet \/ standard \/ proactive|只能是/);
});

test("非法设置被拒绝", async () => {
  const { store } = await tempStore();
  assert.throws(() => setConfigValue(store, { key: "dayStartHour", value: 25 }), /0–23/);
  assert.throws(() => setConfigValue(store, { key: "dayStartHour", value: 5.5 }), /0–23/);
  assert.throws(() => setConfigValue(store, { key: "newPerDay", value: -1 }), /0–100/);
  assert.throws(() => setConfigValue(store, { key: "goals", value: { title: "" } }), /1–80/);
  assert.throws(() => setConfigValue(store, { key: "goals", value: { title: "x", target: "12/31" } }), /YYYY-MM-DD/);
  assert.throws(() => setConfigValue(store, { key: "nope", value: 1 }), /未知配置键/);
  assert.throws(() => setConfigValue(store, { key: "project.artifacts", value: "state" }), /未知配置键/);
});

test("readOnly 敏感项需要 confirm，且只读时只能关掉自己", async () => {
  const { store } = await tempStore();
  assert.throws(() => setConfigValue(store, { key: "readOnly", value: true }), /confirm/);
  setConfigValue(store, { key: "readOnly", value: true, confirm: true });
  assert.equal(store.config.readOnly, true);
  assert.throws(() => setConfigValue(store, { key: "dailyCap", value: 30 }), /只读/);
  setConfigValue(store, { key: "readOnly", value: false });
  assert.equal(store.config.readOnly, false);
  setConfigValue(store, { key: "dailyCap", value: 30 });
  assert.equal(store.config.dailyCap, 30);
});

test("目标进度由卡与复习派生", async () => {
  const { store } = await tempStore();
  setConfigValue(store, { key: "goals", value: { title: "系统设计冲刺", target: "2026-12-31", scope: "p1" } });
  store.appendCardEvent(cardFixture({ id: "c1", project: "p1" }), "card_created");
  store.appendReview({
    v: 1, id: "r1", cardId: "c1", sessionId: "s1", project: "p1",
    reviewedAt: "2026-12-09T10:00:00+08:00", rating: 3, reviewKind: "learn", durationMs: 5000,
  });
  const goal = goalStatus(store, { now: new Date("2026-12-09T20:00:00+08:00") });
  assert.equal(goal.title, "系统设计冲刺");
  assert.equal(goal.daysLeft, 22);
  assert.equal(goal.cards, 1);
  assert.equal(goal.doneThisWeek, 1);
  assert.equal(goalStatus(await (async () => {
    const { store: fresh } = await tempStore();
    return fresh;
  })(), { now: new Date() }), null);
});

test("项目列表按最近活动倒序", async () => {
  const { store } = await tempStore();
  store.appendCardEvent(cardFixture({ id: "old", project: "p-old", updatedAt: "2026-12-01T10:00:00+08:00" }), "card_created");
  store.appendCardEvent(cardFixture({ id: "new", project: "p-new", updatedAt: "2026-12-09T10:00:00+08:00" }), "card_created");
  store.appendReview({
    v: 1, id: "r2", cardId: "new", sessionId: "s1", project: "p-new",
    reviewedAt: "2026-12-09T11:00:00+08:00", rating: 3, reviewKind: "learn", durationMs: 5000,
  });
  const projects = store.listProjects({ limit: 5 });
  assert.equal(projects[0].project, "p-new");
  assert.equal(projects[0].reviews, 1);
  assert.equal(projects[1].project, "p-old");
});

test("知识库目录允许绝对路径与分隔符（BUG-51）", async () => {
  const { store } = await tempStore();
  const os = await import("node:os");
  const fs = await import("node:fs");
  const pathMod = await import("node:path");
  const root = fs.mkdtempSync(pathMod.join(os.tmpdir(), "cl-abs-"));
  const absDir = pathMod.join(root, "my-learning");
  setConfigValue(store, { key: "project.artifactsDir", value: absDir });
  assert.equal(store.config.project.artifactsDir, absDir);
  setConfigValue(store, { key: "project.artifactsDir", value: "E:\\projects\\demo-project\\my-learning" });
  assert.equal(store.config.project.artifactsDir, "E:\\projects\\demo-project\\my-learning");
  setConfigValue(store, { key: "project.artifactsDir", value: "" });
  assert.equal(store.config.project.artifactsDir, null);
  // BUG-79：相对路径会落到进程 cwd，必须拒绝（面板与工具同一口径）。
  assert.throws(
    () => setConfigValue(store, { key: "project.artifactsDir", value: "relative/dir" }),
    (error) => error?.code === "E_VALIDATE",
  );
  assert.equal(store.config.project.artifactsDir, null);
});

test("知识库目录拒绝 .. 穿越段（BUG-51）", async () => {
  const { store } = await tempStore();
  assert.throws(() => setConfigValue(store, { key: "project.artifactsDir", value: "../outside" }), /\.\./);
  assert.throws(() => setConfigValue(store, { key: "project.artifactsDir", value: "a/../b" }), /\.\./);
});

test("知识库目录：不存在则创建，同名文件则拒绝", async () => {
  const { store } = await tempStore();
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cl-dir-"));
  const target = path.join(root, "nested", "learning");
  setConfigValue(store, { key: "project.artifactsDir", value: target });
  assert.equal(fs.existsSync(target), true, "不存在的目录应被创建");
  const blocker = path.join(root, "file-as-dir");
  fs.writeFileSync(blocker, "x", "utf8");
  assert.throws(() => setConfigValue(store, { key: "project.artifactsDir", value: blocker }), /不是文件夹/);
});

test("已移除的 pages.exportDir 与 project.subdir 读取时丢弃且不再迁移", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const pathMod = await import("node:path");
  const { loadConfig } = await import("../src/core/config.mjs");
  const root = fs.mkdtempSync(pathMod.join(os.tmpdir(), "cl-mig-"));
  const dir = pathMod.join(root, "state");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(pathMod.join(dir, "config.json"), JSON.stringify({
    schemaVersion: 1,
    project: { subdir: ".learning" },
    pages: { enabled: true, syncFiles: true, exportDir: "/tmp/legacy-export" },
  }), "utf8");
  const { config, warnings } = loadConfig(dir);
  assert.equal(config.project.artifactsDir, null);
  assert.equal("subdir" in config.project, false, "旧键应被丢弃");
  assert.equal("exportDir" in config.pages, false, "旧键应被丢弃");
  assert.equal(warnings.some((w) => w.includes("pages.exportDir")), false, "不再提示迁移");
});

test("知识库目录设置即时刷新统一 artifactsDir，清除后回到工作区默认", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const pathMod = await import("node:path");
  const root = fs.mkdtempSync(pathMod.join(os.tmpdir(), "cl-artifacts-"));
  const stateDir = pathMod.join(root, MARKER);
  fs.mkdirSync(stateDir, { recursive: true });
  const store = await openStore(stateDir, { fsync: false });
  assert.equal(store.artifactsDir, pathMod.join(root, "learning"));
  const target = pathMod.join(root, "custom-learning");
  setConfigValue(store, { key: "project.artifactsDir", value: target });
  assert.equal(store.artifactsDir, target);
  setConfigValue(store, { key: "project.artifactsDir", value: "" });
  assert.equal(store.artifactsDir, pathMod.join(root, "learning"));
});

test("旧 project.artifacts 键迁移/移除并统一到 project.artifactsDir", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const pathMod = await import("node:path");
  const root = fs.mkdtempSync(pathMod.join(os.tmpdir(), "cl-legacy-artifacts-"));
  const stateDir = pathMod.join(root, MARKER);
  fs.mkdirSync(stateDir, { recursive: true });
  const configFile = pathMod.join(stateDir, "config.json");
  fs.writeFileSync(configFile, JSON.stringify({
    schemaVersion: 1,
    project: { artifacts: "root", artifactsDir: null },
  }), "utf8");
  const rootRes = loadConfig(stateDir);
  assert.equal(rootRes.config.project.artifactsDir, root);
  assert.equal("artifacts" in rootRes.config.project, false);
  assert.ok(rootRes.warnings.some((w) => w.includes("project.artifacts=root")));
  assert.equal(defaultArtifactsDir(stateDir, rootRes.config), root);
  fs.writeFileSync(configFile, JSON.stringify({ schemaVersion: 1, project: { artifacts: "state" } }), "utf8");
  const stateRes = loadConfig(stateDir);
  assert.equal("artifacts" in stateRes.config.project, false);
  assert.equal(stateRes.config.project.artifactsDir, null);
  assert.ok(stateRes.warnings.some((w) => w.includes("project.artifacts=state")));
  assert.equal(defaultArtifactsDir(stateDir, stateRes.config), pathMod.join(root, "learning"));
});
