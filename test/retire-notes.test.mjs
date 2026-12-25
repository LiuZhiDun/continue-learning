import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { openStore } from "../src/core/store.mjs";
import { draftPage, reviewPage, getPage, graphMermaid, pageExportPath } from "../src/core/pages.mjs";
import { retireLearningNotes } from "../src/core/retire-notes.mjs";
import { exportState, EXPORT_FILES } from "../src/core/transfer.mjs";
import { cardFixture, tempStore } from "./helpers.mjs";

const RAW = "# 2026-12-25 20:00\n[project:demo-project] module1 已验收，3 题待建卡\n";

async function preparedStore() {
  const { dir, store } = await tempStore();
  const learning = path.join(dir, "learning");
  fs.mkdirSync(learning, { recursive: true });
  store.artifactsDir = learning;
  store.config = { ...store.config, project: { ...store.config.project, artifactsDir: learning } };
  store.saveConfig();
  return { dir, store, learning };
}

function addLegacyDraft(store, body = "## 2026-12-25 20:00\n旧随记正文") {
  return draftPage(store, {
    title: "学习笔记",
    slug: "learning-notes",
    body,
    sources: [{ kind: "note", ref: "learning_notes.md", title: "学习笔记" }],
  });
}

test("退休清理：预览不改盘；备份逐字节一致；旧随记与笔记页移除，其他卡片/复习/页面/导出不受影响；重复执行幂等", async () => {
  const { dir, store, learning } = await preparedStore();
  const card = cardFixture({ id: "card-stable", front: "稳定卡", createdAt: "2026-12-24T10:00:00+08:00", updatedAt: "2026-12-24T10:00:00+08:00" });
  store.appendCardEvent(card, "card_created");
  store.appendReview({ id: "review-stable", cardId: card.id, reviewedAt: "2026-12-25T09:00:00+08:00", rating: 3, durationMs: 1000 });
  const normal = draftPage(store, { title: "正常知识页", slug: "normal-page", tags: ["保留"], body: "普通知识页正文" });
  reviewPage(store, { id: normal.id, action: "publish", confirm: true });
  const legacy = addLegacyDraft(store);
  reviewPage(store, { id: legacy.id, action: "publish", confirm: true });
  const rawFile = path.join(store.dir, "learning_notes.md");
  fs.writeFileSync(rawFile, RAW, { mode: 0o600 });
  const legacyRel = path.relative(learning, pageExportPath(store, legacy)).replaceAll(path.sep, "/");
  assert.ok(legacyRel.startsWith("10-knowledge/"));
  assert.ok(fs.existsSync(pageExportPath(store, legacy)), "前置条件：旧页投影已存在");
  assert.ok(fs.existsSync(path.join(learning, legacyRel)));

  const before = {
    cards: fs.readFileSync(path.join(store.dir, "cards.jsonl")),
    reviews: fs.readFileSync(path.join(store.dir, "reviews.jsonl")),
    config: fs.readFileSync(path.join(store.dir, "config.json")),
    sessions: fs.existsSync(path.join(store.dir, "sessions.jsonl")) ? fs.readFileSync(path.join(store.dir, "sessions.jsonl")) : null,
    pageEvents: fs.readFileSync(path.join(store.dir, "pages.jsonl")),
    normal: structuredClone(store.publishedPages.get(normal.id)),
    normalProjection: fs.readFileSync(pageExportPath(store, normal)),
  };
  const backupsDir = path.join(store.dir, "backups");
  const backupCount = () => fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).filter((name) => fs.statSync(path.join(backupsDir, name)).isDirectory()).length : 0;
  const beforeBackups = backupCount();

  const preview = retireLearningNotes(store);
  assert.equal(preview.dryRun, true);
  assert.equal(preview.cleaned, false);
  assert.equal(preview.notesFile.exists, true);
  assert.deepEqual(preview.pages.map((p) => [p.id, p.slug, p.title, p.statuses]), [[legacy.id, "learning-notes", "学习笔记", ["published"]]]);
  assert.deepEqual(preview.projectedFiles, [legacyRel]);
  assert.equal(preview.backupDir, null);
  assert.equal(fs.readFileSync(rawFile, "utf8"), RAW, "预览不删原随记");
  assert.ok(store.publishedPages.has(legacy.id), "预览不墓碑页面");
  assert.equal(backupCount(), beforeBackups, "预览不产生备份目录");

  const result = retireLearningNotes(store, { dryRun: false });
  assert.equal(result.dryRun, false);
  assert.equal(result.cleaned, true);
  assert.equal(result.notesFile.exists, true, "预览值保留清理前事实；actual.cleaned 才是执行标记");
  assert.equal(fs.existsSync(rawFile), false, "原随记已移除");
  assert.ok(result.backupDir && fs.existsSync(result.backupDir));
  assert.deepEqual(fs.readFileSync(path.join(result.backupDir, "learning_notes.md")), Buffer.from(RAW), "留档与原随记逐字节一致");
  assert.match(result.backupNotesSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(result.pages, preview.pages);
  assert.ok(result.removed.includes(legacyRel), `投影回收记录应含 ${legacyRel}: ${JSON.stringify(result.removed)}`);
  assert.equal(fs.existsSync(path.join(learning, legacyRel)), false, "旧《学习笔记》投影已回收");
  assert.deepEqual(store.publishedPages.get(normal.id), before.normal, "其他页面的状态、正文、修订完全不变");
  assert.equal(fs.readFileSync(pageExportPath(store, normal)).toString(), before.normalProjection.toString(), "其他页投影逐字节不变");
  assert.throws(() => getPage(store, { id: legacy.id }), /E_NOT_FOUND/, "旧笔记页已从活跃视图移除");
  assert.deepEqual(fs.readFileSync(path.join(store.dir, "cards.jsonl")), before.cards, "卡片事件流逐字节不变");
  assert.deepEqual(fs.readFileSync(path.join(store.dir, "reviews.jsonl")), before.reviews, "复习事件流逐字节不变");
  assert.deepEqual(fs.readFileSync(path.join(store.dir, "config.json")), before.config, "配置逐字节不变");
  assert.equal(fs.existsSync(path.join(store.dir, "sessions.jsonl")), before.sessions !== null, "本用例未写会话文件，清理也不创建");
  const pageEventsAfter = fs.readFileSync(path.join(store.dir, "pages.jsonl"), "utf8");
  assert.ok(pageEventsAfter.startsWith(before.pageEvents.toString()), "旧页面事件只追加不抹除");
  const appended = pageEventsAfter.slice(before.pageEvents.toString().length).trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(appended.map((event) => [event.type, event.data.id]), [["page_deleted", legacy.id]], "只追加旧笔记页的墓碑事件");
  const manifest = JSON.parse(fs.readFileSync(path.join(learning, ".continue-learning-export.json"), "utf8"));
  assert.ok(!Object.keys(manifest.files).some((key) => key.includes("learning-notes")));
  assert.match(fs.readFileSync(path.join(learning, "graph.md"), "utf8"), /正常知识页/, "其他已发布页仍在图谱中");
  assert.doesNotMatch(fs.readFileSync(path.join(learning, "graph.md"), "utf8"), /\["学习笔记"\]/, "旧笔记节点已从图谱移除");
  const mermaid = graphMermaid(store).mermaid;
  assert.ok(mermaid.includes('["正常知识页"]'), "图谱保留其他已发布页");
  assert.equal(mermaid.includes('["学习笔记"]'), false, "图谱不再有旧笔记节点");
  assert.equal(backupCount(), beforeBackups + 1, "只在真正清理时产生一次留档备份");

  const repeated = retireLearningNotes(store, { dryRun: false });
  assert.equal(repeated.dryRun, false);
  assert.equal(repeated.cleaned, false);
  assert.equal(repeated.notesFile.exists, false);
  assert.deepEqual(repeated.pages, []);
  assert.equal(repeated.backupDir, null);
  assert.equal(backupCount(), beforeBackups + 1, "幂等重跑不再备份或写事件");
  assert.equal(fs.readFileSync(path.join(store.dir, "pages.jsonl"), "utf8"), pageEventsAfter);
  const reloaded = await openStore(dir, { fsync: false });
  assert.ok(!reloaded.publishedPages.has(legacy.id));
  assert.ok(reloaded.publishedPages.has(normal.id));
  assert.equal(reloaded.reviews.length, 1);
  assert.equal(reloaded.listCards().length, 1);

  const exported = exportState(reloaded, path.join(dir, "out-export"));
  assert.ok(!EXPORT_FILES.includes("learning_notes.md"));
  assert.ok(!exported.manifest.files.includes("learning_notes.md"));
  assert.ok(!fs.existsSync(path.join(exported.dir, "learning_notes.md")));
  assert.ok(exported.manifest.files.includes("pages.jsonl"));
});

test("退休清理：草稿、已驳回、已发布且有更新草稿的旧笔记页都被识别并仅墓碑移除", async () => {
  for (const variant of ["draft", "rejected", "published-newer-draft"]) {
    const { store } = await preparedStore();
    let legacy = addLegacyDraft(store);
    if (variant === "rejected") reviewPage(store, { id: legacy.id, action: "reject", confirm: true });
    if (variant === "published-newer-draft") reviewPage(store, { id: legacy.id, action: "publish", confirm: true });
    if (variant === "published-newer-draft") legacy = draftPage(store, { id: legacy.id, title: "学习笔记", body: "## 新草稿\n继续追加的正文" });
    fs.writeFileSync(path.join(store.dir, "learning_notes.md"), RAW);
    const expectedStatuses = variant === "draft" ? ["draft"] : variant === "rejected" ? ["rejected"] : ["published", "draft"];
    const preview = retireLearningNotes(store);
    assert.deepEqual(preview.pages[0]?.statuses ?? [], expectedStatuses, `${variant}: 预览识别活跃状态`);
    const result = retireLearningNotes(store, { dryRun: false });
    assert.equal(result.cleaned, true, variant);
    assert.ok(fs.existsSync(path.join(result.backupDir, "learning_notes.md")), `${variant}: 留档存在`);
    assert.ok(fs.existsSync(path.join(result.backupDir, "pages.jsonl")), `${variant}: 页面事件历史留档`);
    assert.equal(fs.existsSync(path.join(store.dir, "learning_notes.md")), false, `${variant}: 原随记移除`);
    for (const map of [store.publishedPages, store.draftPages, store.rejectedPages]) assert.equal(map.has(legacy.id), false, `${variant}: 三套活跃集合皆清除`);
    assert.equal(fs.existsSync(pageExportPath(store, legacy)), false, `${variant}: 旧页投影回收`);
    assert.ok(result.removed.some((item) => item.endsWith("10-knowledge/learning-notes.md")), `${variant}: 明细报告回收的投影`);
  }
});

test("退休清理：只读拒绝；备份内容校验失败时 fail-closed，原随记与旧页完全不动", async () => {
  const { store } = await preparedStore();
  const legacy = addLegacyDraft(store);
  reviewPage(store, { id: legacy.id, action: "publish", confirm: true });
  const rawFile = path.join(store.dir, "learning_notes.md");
  fs.writeFileSync(rawFile, RAW);
  store.config.readOnly = true;
  assert.throws(() => retireLearningNotes(store, { dryRun: false }), /E_READ_ONLY|只读/);
  assert.equal(fs.readFileSync(rawFile, "utf8"), RAW);
  assert.ok(store.publishedPages.has(legacy.id));
  assert.equal(retireLearningNotes(store).dryRun, true, "只读仍可预览");
  store.config.readOnly = false;

  const original = store.backup.bind(store);
  store.backup = (label, opts) => {
    const dir = original(label, opts);
    fs.writeFileSync(path.join(dir, "learning_notes.md"), "损坏的备份");
    return dir;
  };
  assert.throws(() => retireLearningNotes(store, { dryRun: false }), /备份校验失败.*未删除任何旧随记/);
  assert.equal(fs.readFileSync(rawFile, "utf8"), RAW, "备份不一致时不能删原随记");
  assert.ok(store.publishedPages.has(legacy.id), "备份失败时旧页保持原样");
  assert.equal(fs.readFileSync(path.join(store.dir, "pages.jsonl"), "utf8").includes('"type":"page_deleted"'), false, "未追加墓碑");
});

test("退休清理：关闭 pages.syncFiles 时只清理随记与旧页，不顺带导出其他页或改写知识库", async () => {
  const { store, learning } = await preparedStore();
  store.config = { ...store.config, pages: { ...(store.config.pages ?? {}), syncFiles: false } };
  store.saveConfig();
  const normal = draftPage(store, { title: "关闭自动同步时保留页", slug: "keep-no-sync", body: "不应被顺带导出" });
  reviewPage(store, { id: normal.id, action: "publish", confirm: true });
  const legacy = addLegacyDraft(store);
  reviewPage(store, { id: legacy.id, action: "publish", confirm: true });
  const rawFile = path.join(store.dir, "learning_notes.md");
  fs.writeFileSync(rawFile, RAW);
  const before = fs.readdirSync(learning);
  assert.deepEqual(before, [], "前置条件：关闭同步后没有任何投影");
  const result = retireLearningNotes(store, { dryRun: false });
  assert.equal(result.cleaned, true);
  assert.deepEqual(result.removed, []);
  assert.deepEqual(fs.readdirSync(learning), before, "不能借清理顺带导出正常页、卡片、根索引或 manifest");
  assert.equal(fs.existsSync(rawFile), false, "旧随记本身已备份并移除");
});
