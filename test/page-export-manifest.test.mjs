// 九项修复回归：manifest 增量导出/冲突/prune、projectionHealth、pageQuality、graphMermaidBy(tag)、面板链接与目录显示。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tempStore } from "./helpers.mjs";

const freshDir = (label) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), `cl-${label}-`)), "out");

test("exportPages merge：未变跳过、变更更新、log 只追加变更页、manifest 记录哈希", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const a = draftPage(store, { slug: "page-a", title: "页 A", body: "第一版", project: "p1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const b = draftPage(store, { slug: "page-b", title: "页 B", body: "保持", project: "p1" });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  const dir = freshDir("manifest");
  const first = exportPages(store, { dir, project: "p1" });
  assert.equal(first.pages, 2);
  assert.equal(fs.existsSync(path.join(dir, ".continue-learning-export.json")), true);
  const manifest1 = JSON.parse(fs.readFileSync(path.join(dir, ".continue-learning-export.json"), "utf8"));
  assert.equal(Object.keys(manifest1.files).length, 2);
  assert.ok(manifest1.files["10-knowledge/page-a.md"].hash);
  const log1 = fs.readFileSync(path.join(dir, "log.md"), "utf8");

  // 修改 A 并发布、新增 C
  draftPage(store, { id: a.id, title: "页 A", body: "第二版内容", project: "p1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const c = draftPage(store, { slug: "page-c", title: "页 C", body: "新页", project: "p1" });
  reviewPage(store, { id: c.id, action: "publish", confirm: true });

  const second = exportPages(store, { dir, project: "p1", merge: true });
  assert.deepEqual(second.files.sort(), ["page-a", "page-c"]);
  assert.deepEqual(second.skipped, ["page-b"]);
  assert.match(fs.readFileSync(path.join(dir, "10-knowledge", "page-a.md"), "utf8"), /第二版内容/);
  const log2 = fs.readFileSync(path.join(dir, "log.md"), "utf8");
  assert.ok(log2.startsWith(log1), "log.md 只追加不覆盖");
  assert.match(log2, /export · \[\[page-a\]\]/);
  assert.match(log2, /export · \[\[page-c\]\]/);
  assert.equal((log2.match(/export · \[\[page-b\]\]/g) ?? []).length, 1, "跳过的页不重复写 log");
  const index = fs.readFileSync(path.join(dir, "index.md"), "utf8");
  assert.equal((index.match(/\[\[page-a\]\]/g) ?? []).length, 1, "index 不重复");

  const third = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(third.pages, 0, "无变化时不再写页");
  assert.deepEqual(third.skipped.sort(), ["page-a", "page-b", "page-c"]);
});

test("exportPages 冲突保护：手改文件默认不覆盖并备份，force 才覆盖", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const p = draftPage(store, { slug: "hand", title: "手改页", body: "原始正文", project: "p1" });
  reviewPage(store, { id: p.id, action: "publish", confirm: true });
  const dir = freshDir("conflict");
  exportPages(store, { dir, project: "p1" });
  const file = path.join(dir, "10-knowledge", "hand.md");
  fs.writeFileSync(file, "用户手改内容\n");
  draftPage(store, { id: p.id, title: "手改页", body: "新正文", project: "p1" });
  reviewPage(store, { id: p.id, action: "publish", confirm: true });

  const conflict = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(conflict.conflicts.length, 1);
  assert.equal(conflict.conflicts[0].slug, "hand");
  assert.match(fs.readFileSync(file, "utf8"), /用户手改内容/, "冲突时保留用户手改文件");
  const backup = path.join(dir, conflict.conflicts[0].backup);
  assert.equal(fs.existsSync(backup), true, "手改文件备份到 .trash-export");

  const forced = exportPages(store, { dir, project: "p1", merge: true, force: true });
  assert.deepEqual(forced.files, ["hand"]);
  assert.match(fs.readFileSync(file, "utf8"), /新正文/);
  assert.equal(forced.conflicts.length, 0);
});

test("exportPages prune：已删除/取消发布页的旧投影移入 .trash-export", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const keep = draftPage(store, { slug: "keep", title: "保留", body: "x", project: "p1" });
  reviewPage(store, { id: keep.id, action: "publish", confirm: true });
  const gone = draftPage(store, { slug: "gone", title: "删除", body: "y", project: "p1" });
  reviewPage(store, { id: gone.id, action: "publish", confirm: true });
  const dir = freshDir("prune");
  exportPages(store, { dir, project: "p1" });
  const goneFile = path.join(dir, "10-knowledge", "gone.md");
  assert.equal(fs.existsSync(goneFile), true);
  reviewPage(store, { id: gone.id, action: "delete", confirm: true });

  const result = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(fs.existsSync(goneFile), false, "已删除页的投影应被回收");
  assert.equal(result.removed.some((item) => item.slug === "gone"), true);
  const trashed = path.join(dir, result.removed[0].to);
  assert.equal(fs.existsSync(trashed), true, "旧投影进入 .trash-export");
  assert.equal(fs.existsSync(path.join(dir, "10-knowledge", "keep.md")), true);

  const keepOld = draftPage(store, { slug: "no-prune", title: "保留旧", body: "z", project: "p1" });
  reviewPage(store, { id: keepOld.id, action: "publish", confirm: true });
  exportPages(store, { dir, project: "p1", merge: true });
  reviewPage(store, { id: keepOld.id, action: "delete", confirm: true });
  const kept = exportPages(store, { dir, project: "p1", merge: true, prune: false });
  assert.equal(kept.removed.length, 0);
  assert.equal(fs.existsSync(path.join(dir, "10-knowledge", "no-prune.md")), true, "prune:false 保留旧投影");
});

test("pageHealth：磁盘投影缺失/过期/残留/根脚手架检查", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages, pageHealth } = await import("../src/core/pages.mjs");
  const a = draftPage(store, { slug: "disk-a", title: "磁盘 A", body: "正文", project: "p1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const b = draftPage(store, { slug: "disk-b", title: "磁盘 B", body: "正文", project: "p1" });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  const dir = freshDir("projhealth");
  exportPages(store, { dir, project: "p1" });
  store.artifactsDir = dir;
  let health = pageHealth(store, { project: "p1" });
  assert.equal(health.totals.projectionMissing, 0);
  assert.equal(health.totals.projectionOutdated, 0);
  assert.equal(health.totals.projectionStale, 0);
  assert.deepEqual(health.projection.rootMissing, []);

  fs.unlinkSync(path.join(dir, "10-knowledge", "disk-a.md"));
  fs.writeFileSync(path.join(dir, "10-knowledge", "disk-b.md"), "hand edit");
  fs.writeFileSync(path.join(dir, "10-knowledge", "stray-old.md"), "---\nproject: \"p1\"\n---\nold");
  health = pageHealth(store, { project: "p1" });
  assert.equal(health.totals.projectionMissing, 1);
  assert.equal(health.projection.missing[0].slug, "disk-a");
  assert.equal(health.totals.projectionOutdated, 1);
  assert.equal(health.projection.outdated[0].slug, "disk-b");
  assert.equal(health.totals.projectionStale, 1);
  assert.equal(health.projection.stale[0].path, "10-knowledge/stray-old.md");
});

test("pageQuality：缺图给轻量提示，Python 伪代码为可选不告警，不阻断", async () => {
  const { pageQuality } = await import("../src/core/pages.mjs");
  const bare = pageQuality({ body: "## 小节一\n文字\n## 小节二\n文字" });
  assert.equal(bare.images, 0);
  assert.equal(bare.pythonBlocks, 0);
  assert.ok(bare.warnings.some((w) => w.includes("图示")));
  assert.ok(!bare.warnings.some((w) => w.includes("Python")), "缺 Python 伪代码不应告警");
  const noPython = pageQuality({ body: "## 一\n![](a.svg)\n## 二\n![](b.svg)" });
  assert.equal(noPython.pythonBlocks, 0);
  assert.equal(noPython.warnings.length, 0, "没有 Python 但有图示不应告警");
  const optional = pageQuality({ body: "## 一\n![](a.svg)\n```python\nprint(1)\n```\n## 二\n![](b.svg)" });
  assert.equal(optional.images, 2);
  assert.equal(optional.pythonBlocks, 1);
  assert.equal(optional.warnings.length, 0, "只有 1 段 Python 不应告警");
});

test("graphMermaidBy(tag)：多标签进各自分组、无空组、解析实线/未解析虚线；graphMindmap 透传 by", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, graphMermaidBy, graphMindmap } = await import("../src/core/pages.mjs");
  const a = draftPage(store, { slug: "ga", title: "A", project: "p1", tags: ["x", "y"], body: "见 [[gb]] 与 [[missing]]" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const b = draftPage(store, { slug: "gb", title: "B", project: "p1", tags: ["y"], body: "B" });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  const graph = graphMermaidBy(store, { project: "p1", by: "tag" });
  assert.match(graph.mermaid, /subgraph g_x\[/);
  assert.match(graph.mermaid, /subgraph g_y\[/);
  assert.equal((graph.mermaid.match(/subgraph /g) ?? []).length, 2, "不产生空标签组");
  assert.equal((graph.mermaid.match(/n_ga\["A"\]/g) ?? []).length, 2, "多标签页进入两个标签组");
  assert.match(graph.mermaid, /n_ga --> n_gb/, "已解析链接用实线");
  assert.match(graph.mermaid, /n_ga -\.-> n_missing/, "未解析链接用虚线");
  const mind = graphMindmap(store, { project: "p1", title: "标签图", by: "tag" });
  assert.match(mind, /type: mindmap/);
  assert.match(mind, /subgraph g_x\[/);
});

test("host/client 回归：learningDefault 用实际产物目录、导出/健康协议与 P10 知识库互链可视化已接入", () => {
  const host = fs.readFileSync(path.join(process.cwd(), "src/hosts/dsh/index.mjs"), "utf8");
  const client = fs.readFileSync(path.join(process.cwd(), "client.js"), "utf8");
  assert.ok(host.includes("learningDefault: store.artifactsDir ?? null"), "面板显示实际知识库目录");
  assert.ok(!host.includes("learningDefault: workspaceDir ?? workspaceDirCandidate"), "不再显示工作区占位目录");
  assert.ok(host.includes("quality,"), "页面写入返回质量提示");
  assert.ok(host.includes("panelHint"), "页面操作返回面板提示");
  assert.ok(host.includes("pageGraphMindmap(store, { project: selected, title: args.title ?? \"知识图谱\", by })"), "cl_graph(dir) 透传 by");
  assert.ok(client.includes("linkifyWikiLinks"), "正文 wikilink 可解析");
  assert.ok(client.includes("#cl-page-"), "wikilink 点击跳转");
  assert.ok(client.includes("jumpPage"), "面板支持页面跳转");
  assert.ok(client.includes("投影缺失"), "健康页展示磁盘投影");
  const pagesBlock = client.slice(client.indexOf("function ScreenPages("), client.indexOf("function ScreenErrors("));
  const graphBlock = pagesBlock.slice(pagesBlock.indexOf('if (tab === "relations") {'), pagesBlock.indexOf('// tab === "health"'));
  assert.ok(graphBlock.includes('className: "clp-map-edges"') && graphBlock.includes('className: "clp-map-node"'), "关系图直接在只读面板绘制一跳局部图");
  assert.ok(graphBlock.includes("互相照亮") && graphBlock.includes("单向的提及"), "图形之外提供完整文字关系，不只依赖视觉");
  assert.ok(graphBlock.includes("未解析") && graphBlock.includes("只画已发布页"), "明确草稿、建议与未解析链接不混入正式关系");
  assert.ok(graphBlock.includes("jumpPage(hub.slug)") && !graphBlock.includes("fetch("), "知识库互链可点开页面且保持只读");
});

test("增量导出幂等：无变化时不重写 index/graph/log/.cards/manifest，单页与整包口径一致", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPage, exportPages } = await import("../src/core/pages.mjs");
  const { addCards } = await import("../src/core/cards.mjs");
  addCards(store, { project: "p1", cards: [{ front: "幂等卡", back: "A", source: { kind: "self" } }] });
  const a = draftPage(store, { slug: "idem-a", title: "幂等 A", body: "正文 A", project: "p1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const b = draftPage(store, { slug: "idem-b", title: "幂等 B", body: "正文 B", project: "p1" });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  const dir = freshDir("idempotent");
  // 迁移场景：首次整包导出不传 project；之后 UI 单页/整包导出按页面项目范围维护根索引，应保持一致。
  exportPages(store, { dir });
  const index0 = fs.readFileSync(path.join(dir, "index.md"), "utf8");
  assert.doesNotMatch(index0, /title: "p1"/, "根索引不按历史标签拆项目");
  assert.match(index0, /\[\[idem-a\]\]/);
  assert.equal(fs.existsSync(path.join(dir, ".cards")), true);

  const listFiles = (root) => {
    const out = [];
    const walk = (current) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const abs = path.join(current, entry.name);
        if (entry.isDirectory()) walk(abs);
        else out.push(abs);
      }
    };
    walk(root);
    return out.sort();
  };
  const snapshot = () => {
    const map = new Map();
    for (const file of listFiles(dir)) {
      map.set(path.relative(dir, file), {
        content: fs.readFileSync(file, "utf8"),
        mtimeMs: fs.statSync(file).mtimeMs,
      });
    }
    return map;
  };
  const old = new Date("2020-01-01T00:00:00Z");
  for (const file of listFiles(dir)) fs.utimesSync(file, old, old);
  const baseline = snapshot();

  const single = exportPage(store, store.publishedPages.get(a.id), { dir });
  assert.equal(single.status, "skipped");
  const mergeP1 = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(mergeP1.pages, 0);
  const mergeAll = exportPages(store, { dir, merge: true });
  assert.equal(mergeAll.pages, 0);

  const after = snapshot();
  assert.deepEqual([...after.keys()], [...baseline.keys()], "不产生多余文件");
  for (const [rel, before] of baseline) {
    assert.equal(after.get(rel).content, before.content, `${rel} 内容不变`);
    assert.equal(after.get(rel).mtimeMs, before.mtimeMs, `${rel} 无变化时不重写`);
  }
});

test("投影统一 assets 与隐藏 .cards：旧桶内图片/旧 cards 在 merge 时归档清理", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const p = draftPage(store, { slug: "asset-page", title: "图示页", body: "![](media/a.svg)", project: "p1" });
  const rootDir = path.join(store.dir, "ws-assets");
  fs.mkdirSync(path.join(rootDir, "media"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "media", "a.svg"), "<svg/>");
  store.workspaces.set("p1", { dir: rootDir });
  reviewPage(store, { id: p.id, action: "publish", confirm: true });
  const dir = freshDir("assets");
  exportPages(store, { dir, project: "p1" });
  assert.equal(fs.existsSync(path.join(dir, "assets", "a.svg")), true, "图片统一写根 assets");
  assert.equal(fs.existsSync(path.join(dir, "10-knowledge", "a.svg")), false, "桶目录不再放图片副本");
  assert.equal(fs.existsSync(path.join(dir, ".cards")), true, "卡片导出到隐藏 .cards");
  assert.equal(fs.existsSync(path.join(dir, "cards")), false, "不再新建可见 cards 目录");
  // 模拟旧版导出残留
  fs.writeFileSync(path.join(dir, "10-knowledge", "legacy.svg"), "<svg/>");
  fs.mkdirSync(path.join(dir, "cards"), { recursive: true });
  fs.writeFileSync(path.join(dir, "cards", "old-card.md"), "old");
  const result = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(fs.existsSync(path.join(dir, "10-knowledge", "legacy.svg")), false);
  assert.equal(fs.existsSync(path.join(dir, "cards")), false);
  assert.ok(result.removed.some((item) => item.kind === "legacy-image"));
  assert.ok(result.removed.some((item) => item.kind === "legacy-card"));
});

test("录屏验收回归：趋势热力尺寸/收尾连续天数/设置目标与目录/水印提示条与工具诊断隐藏", () => {
  const client = fs.readFileSync(path.join(process.cwd(), "client.js"), "utf8");
  assert.ok(client.includes("max-width: 336px"), "热力图限制在紧凑宽度");
  assert.ok(client.includes('className: "cl-path-input"'), "知识库目录左对齐单行输入");
  assert.ok(client.includes("data.todayPlan?.streak?.current ?? data.plan?.streak?.current"), "收尾连续天数回退到 todayPlan");
  assert.ok(client.includes("const goalTitle = data.goal?.title ?? data.goalMeta?.title"), "设置页显示真实学习主旨");
  assert.ok(client.includes("if (lastPointer.y < height * 0.55) return null;"), "上半屏点击提示条回退底部不遮标题");
  assert.ok(client.includes("data.ui?.debugUiLog === true && data.toolTrace"), "错误与延迟默认隐藏");
  assert.ok(client.includes("按天看近 7 天与最近 28 天的学习、复习节奏"), "趋势文案与 7/28 天一致");
});

test("单页导出是知识库导出的子集：共用 manifest/根索引/日志/图谱/.cards，后续整包跳过未变页", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPage, exportPages } = await import("../src/core/pages.mjs");
  const dir = freshDir("single-compat");
  store.artifactsDir = dir;
  const a = draftPage(store, { slug: "compat-a", title: "兼容 A", body: "见 [[compat-b]]", project: "p1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const b = draftPage(store, { slug: "compat-b", title: "兼容 B", body: "B 正文", project: "p1" });
  reviewPage(store, { id: b.id, action: "publish", confirm: true });
  fs.rmSync(dir, { recursive: true, force: true });

  const first = exportPage(store, store.publishedPages.get(a.id));
  assert.equal(first.status, "written");
  assert.equal(fs.existsSync(path.join(dir, "10-knowledge", "compat-a.md")), true);
  assert.equal(fs.existsSync(path.join(dir, "index.md")), true);
  assert.equal(fs.existsSync(path.join(dir, "graph.md")), true);
  assert.equal(fs.existsSync(path.join(dir, "log.md")), true);
  assert.equal(fs.existsSync(path.join(dir, ".cards")), true);
  const manifest1 = JSON.parse(fs.readFileSync(path.join(dir, ".continue-learning-export.json"), "utf8"));
  assert.ok(manifest1.files["10-knowledge/compat-a.md"].hash);
  const index1 = fs.readFileSync(path.join(dir, "index.md"), "utf8");
  assert.match(index1, /\[\[compat-a\]\]/);
  assert.match(index1, /\[\[compat-b\]\]/);
  const graph1 = fs.readFileSync(path.join(dir, "graph.md"), "utf8");
  assert.match(graph1, /n_compat_a/);
  assert.match(graph1, /n_compat_b/);
  const log1 = fs.readFileSync(path.join(dir, "log.md"), "utf8");
  assert.match(log1, /export · \[\[compat-a\]\]/);
  assert.doesNotMatch(log1, /export · \[\[compat-b\]\]/);

  const second = exportPage(store, store.publishedPages.get(b.id));
  assert.equal(second.status, "written");
  assert.match(fs.readFileSync(path.join(dir, "log.md"), "utf8"), /export · \[\[compat-b\]\]/);
  const repeat = exportPage(store, store.publishedPages.get(a.id));
  assert.equal(repeat.status, "skipped");
  assert.equal((fs.readFileSync(path.join(dir, "log.md"), "utf8").match(/export · \[\[compat-a\]\]/g) ?? []).length, 1);

  const full = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(full.pages, 0);
  assert.deepEqual(full.skipped.sort(), ["compat-a", "compat-b"]);
  assert.equal((fs.readFileSync(path.join(dir, "log.md"), "utf8").match(/export · \[\[compat-a\]\]/g) ?? []).length, 1);

  const fileA = path.join(dir, "10-knowledge", "compat-a.md");
  fs.writeFileSync(fileA, "用户手改\n");
  draftPage(store, { id: a.id, title: "兼容 A", body: "见 [[compat-b]]，已更新", project: "p1" });
  reviewPage(store, { id: a.id, action: "publish", confirm: true });
  const conflict = exportPage(store, store.publishedPages.get(a.id));
  assert.equal(conflict.status, "conflict");
  assert.ok(conflict.conflict?.backup);
  assert.match(fs.readFileSync(fileA, "utf8"), /用户手改/);
  const forced = exportPage(store, store.publishedPages.get(a.id), { force: true });
  assert.equal(forced.status, "written");
  assert.match(fs.readFileSync(fileA, "utf8"), /已更新/);

  const d = draftPage(store, { slug: "compat-draft", title: "草稿", body: "draft body", project: "p1" });
  const draftFile = path.join(dir, "10-knowledge", "compat-draft.md");
  fs.rmSync(draftFile, { force: true });
  const draftRes = exportPage(store, d);
  assert.equal(draftRes.status, "written");
  assert.equal(fs.existsSync(draftFile), true);
  const after = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(fs.existsSync(draftFile), true);
  assert.equal(after.removed.length, 0);
});

test("宿主与工具接入单页导出：页面详情导出与 cl_page_export(slug) 走同一 exportPage 管线", () => {
  const host = fs.readFileSync(path.join(process.cwd(), "src/hosts/dsh/index.mjs"), "utf8");
  assert.ok(host.includes("exportPage(entry.store, page"));
  assert.ok(host.includes("exportPage(store, page"));
  assert.ok(host.includes('slug: { type: "string"'));
  assert.ok(host.includes('view: { type: "string", enum: ["published", "draft"]'));
  assert.ok(host.includes("知识库导出的子集"));
});
