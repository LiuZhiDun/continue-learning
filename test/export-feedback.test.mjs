import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as toolView from "../src/core/tool-view.mjs";
import { tempStore } from "./helpers.mjs";

const { formatExportHint } = toolView;
const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
const freshDir = (label) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), `cl-${label}-`)), "out");

function clientFunction(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n(?:async )?function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return new Function(`${src.slice(start, start + 1 + next)}\nreturn ${name};`)();
}

test("⑫ cl_page_export 空跑不再报「导出完成」：全跳过且无冲突/回收时明确无需导出", () => {
  const hint = formatExportHint({ pages: 0, skipped: ["a", "b"], conflicts: [], removed: [], bundleFiles: [] });
  assert.doesNotMatch(hint, /导出完成/, "没有写入任何页时不能报导出完成");
  assert.match(hint, /无需导出/, "应直接告知无需导出");
  assert.match(hint, /跳过 2 页/, "应保留跳过页数");
  assert.match(hint, /未写入任何文件/, "应说明没有写盘");
  assert.match(hint, /不用重复调用 cl_page_export/, "应阻止 agent 再次空跑");
});

test("⑫ 没有任何可导出页时同样不误报完成", () => {
  const hint = formatExportHint({ pages: 0, skipped: [], conflicts: [], removed: [], bundleFiles: [] });
  assert.doesNotMatch(hint, /导出完成/);
  assert.match(hint, /无需导出/);
  assert.match(hint, /没有可导出的页面或变化/);
  assert.match(hint, /未写入任何文件/);
});

test("⑫ 有实际写入时仍报告写出、跳过页数与附属文件（最多预览 4 个）并刷新提示", () => {
  const hint = formatExportHint({
    pages: 2,
    skipped: ["c"],
    conflicts: [],
    removed: [],
    bundleFiles: ["assets/fig.svg", "index.md", "log.md", "graph.md", ".continue-learning-export.json"],
  });
  assert.match(
    hint,
    /^导出完成：写出 2 页，跳过 1 页，更新附属文件 5 个（assets\/fig\.svg、index\.md、log\.md、graph\.md 等）；面板「知识库 → 页面\/健康」会自动刷新。$/,
  );
});

test("⑫ 有冲突或回收旧投影时仍准确报告，不当作无变化", () => {
  const conflict = formatExportHint({
    pages: 0,
    skipped: ["a"],
    conflicts: [{ path: "10-knowledge/a.md" }],
    removed: [],
    bundleFiles: ["index.md"],
  });
  assert.match(conflict, /^导出完成：写出 0 页，跳过 1 页，冲突 1 处（已备份，未覆盖），更新附属文件 1 个（index\.md）/);
  assert.doesNotMatch(conflict, /无需导出/);
  const removed = formatExportHint({ pages: 0, skipped: ["a"], conflicts: [], removed: [{ path: "old.md" }], bundleFiles: [] });
  assert.match(removed, /^导出完成：写出 0 页，跳过 1 页，回收旧投影 1 个/);
  assert.doesNotMatch(removed, /无需导出/);
});

test("⑫ 仅写出附属文件时不报无需导出；缺少真实写盘清单时也不谎称未写入", () => {
  const auxOnly = formatExportHint({ pages: 0, skipped: ["a"], conflicts: [], removed: [], bundleFiles: ["index.md", "graph.md"] });
  assert.doesNotMatch(auxOnly, /无需导出|未写入任何文件/);
  assert.match(auxOnly, /^导出完成：写出 0 页，跳过 1 页，更新附属文件 2 个（index\.md、graph\.md）/);
  const untracked = formatExportHint({ pages: 0, skipped: ["a"], conflicts: [], removed: [] });
  assert.doesNotMatch(untracked, /无需导出|未写入任何文件/, "没有 bundleFiles 证据就不能断言空跑");
  assert.match(untracked, /^导出完成：写出 0 页，跳过 1 页/);
});

test("⑫ exportPages 全跳过且确实零写入：bundleFiles 为空，提示无需导出", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const page = draftPage(store, { slug: "steady", title: "不变页", body: "正文", project: "p1" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const dir = freshDir("export-noop");
  const first = exportPages(store, { dir, project: "p1" });
  assert.equal(first.pages, 1);
  assert.ok(first.bundleFiles.includes("index.md"));
  const second = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(second.pages, 0);
  assert.deepEqual(second.skipped, ["steady"]);
  assert.deepEqual(second.bundleFiles, [], "页面、根文件、卡片与 manifest 均未写入");
  assert.equal(
    formatExportHint(second),
    "无需导出：跳过 1 页（没有需要写入的变化），未写入任何文件；不用重复调用 cl_page_export。",
  );
});

test("⑫ exportPages 零页全新目录：真实写出的 index/graph/manifest 计入 bundleFiles，不称未写入", async () => {
  const { store } = await tempStore();
  const { exportPages } = await import("../src/core/pages.mjs");
  const dir = freshDir("export-empty");
  const result = exportPages(store, { dir, project: "p1" });
  assert.equal(result.pages, 0);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(result.bundleFiles, ["index.md", "graph.md", ".continue-learning-export.json"]);
  for (const rel of result.bundleFiles) assert.equal(fs.existsSync(path.join(dir, rel)), true, `${rel} 应真实存在`);
  const hint = formatExportHint(result);
  assert.doesNotMatch(hint, /无需导出|未写入任何文件/);
  assert.match(hint, /^导出完成：写出 0 页，更新附属文件 3 个（index\.md、graph\.md、\.continue-learning-export\.json）/);
});

test("⑫ exportPages 页面全跳过但根 index.md 被删：重写入计入 bundleFiles，不称无需导出", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const page = draftPage(store, { slug: "steady", title: "不变页", body: "正文", project: "p1" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const dir = freshDir("export-index-repair");
  exportPages(store, { dir, project: "p1" });
  fs.unlinkSync(path.join(dir, "index.md"));
  const result = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(result.pages, 0);
  assert.deepEqual(result.skipped, ["steady"]);
  assert.deepEqual(result.bundleFiles, ["index.md"]);
  assert.equal(fs.existsSync(path.join(dir, "index.md")), true);
  const hint = formatExportHint(result);
  assert.doesNotMatch(hint, /无需导出|未写入任何文件/);
  assert.match(hint, /^导出完成：写出 0 页，跳过 1 页，更新附属文件 1 个（index\.md）/);
});

test("⑫ exportPages 页面全跳过但有新卡待投影：.cards 写入计入 bundleFiles，不称无需导出", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const { addCards } = await import("../src/core/cards.mjs");
  const page = draftPage(store, { slug: "steady", title: "不变页", body: "正文", project: "p1" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const dir = freshDir("export-cards");
  exportPages(store, { dir, project: "p1" });
  const batch = addCards(store, {
    project: "p1",
    cards: [{ front: "新收的卡", source: { kind: "note", ref: "n.md", title: "笔记" } }],
  });
  assert.equal(batch.created.length, 1);
  const result = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(result.pages, 0);
  assert.deepEqual(result.skipped, ["steady"]);
  assert.equal(result.bundleFiles.length, 1);
  assert.match(result.bundleFiles[0], /^\.cards\/.+\.md$/);
  assert.equal(fs.existsSync(path.join(dir, ...result.bundleFiles[0].split("/"))), true);
  const hint = formatExportHint(result);
  assert.doesNotMatch(hint, /无需导出|未写入任何文件/);
  assert.match(hint, /^导出完成：写出 0 页，跳过 1 页，更新附属文件 1 个（\.cards\//);
});

test("⑫ 本地图片：无变化重跑零写入；图片缺失或更新才计入附属文件", async () => {
  const { store } = await tempStore();
  const { draftPage, reviewPage, exportPages } = await import("../src/core/pages.mjs");
  const sourceImage = path.join(store.dir, "fig.svg");
  fs.writeFileSync(sourceImage, "<svg>v1</svg>");
  const page = draftPage(store, { slug: "img-page", title: "图页", body: "![](fig.svg)", project: "p1" });
  reviewPage(store, { id: page.id, action: "publish", confirm: true });
  const dir = freshDir("export-image");
  const first = exportPages(store, { dir, project: "p1" });
  assert.equal(first.pages, 1);
  assert.ok(first.bundleFiles.includes("assets/fig.svg"));
  const exportedImage = path.join(dir, "assets", "fig.svg");
  assert.equal(fs.readFileSync(exportedImage, "utf8"), "<svg>v1</svg>");
  const second = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(second.pages, 0);
  assert.deepEqual(second.skipped, ["img-page"]);
  assert.deepEqual(second.bundleFiles, [], "图片内容一致时不覆盖，重跑才是真的零写入");
  assert.match(formatExportHint(second), /^无需导出：跳过 1 页/);
  fs.unlinkSync(exportedImage);
  const repaired = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(repaired.pages, 0);
  assert.deepEqual(repaired.bundleFiles, ["assets/fig.svg"]);
  assert.match(formatExportHint(repaired), /^导出完成：写出 0 页，跳过 1 页，更新附属文件 1 个（assets\/fig\.svg）/);
  fs.writeFileSync(sourceImage, "<svg>v2</svg>");
  const updated = exportPages(store, { dir, project: "p1", merge: true });
  assert.equal(updated.pages, 0);
  assert.deepEqual(updated.skipped, ["img-page"]);
  assert.deepEqual(updated.bundleFiles, ["assets/fig.svg"]);
  assert.equal(fs.readFileSync(exportedImage, "utf8"), "<svg>v2</svg>");
});

test("⑫ 宿主统一使用 tool-view 的 formatExportHint，三处结果仍带 panelHint", () => {
  assert.match(host, /import \{[^}]*\bformatExportHint\b[^}]*\} from "\.\.\/\.\.\/core\/tool-view\.mjs";/);
  assert.doesNotMatch(host, /function formatExportHint\(/);
  assert.equal((host.match(/panelHint: formatExportHint\(result\)/g) ?? []).length, 3);
});

test("BUG-161 面板导出空跑由真实写盘判定：只有零页面/零冲突/零回收且 bundleFiles 为空数组才算无写入", () => {
  assert.equal(typeof toolView.isExportNoop, "function", "tool-view 应导出统一的零写入判定");
  assert.equal(toolView.isExportNoop({ pages: 0, skipped: ["a"], conflicts: [], removed: [], bundleFiles: [] }), true);
  assert.equal(toolView.isExportNoop({ pages: 0, skipped: ["a"], conflicts: [], removed: [] }), false, "没有写盘清单不能断言零写入");
  assert.equal(toolView.isExportNoop({ pages: 0, skipped: ["a"], conflicts: [], removed: [], bundleFiles: ["index.md"] }), false, "根文件真实写入不算空跑");
  assert.equal(toolView.isExportNoop({ pages: 1, skipped: [], conflicts: [], removed: [], bundleFiles: [] }), false, "页面写入不算空跑");
  assert.equal(toolView.isExportNoop({ pages: 0, skipped: ["a"], conflicts: [{}], removed: [], bundleFiles: [] }), false, "冲突备份有写盘");
  assert.equal(toolView.isExportNoop({ pages: 0, skipped: ["a"], conflicts: [], removed: [{}], bundleFiles: [] }), false, "回收旧投影有写盘");
});

test("BUG-161 面板 toast：noop 用新文案并含路径，其余成功/旧宿主回退「已导出到」；中英双语齐全", () => {
  const toast = clientFunction("panelExportToast");
  const zh = (text, args = []) => String(text).replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? "");
  const dict = {
    "已导出到 {0}": "Exported to {0}",
    "无需导出：没有需要写入的变化（{0}）": "Nothing to export: no changes to write ({0})",
  };
  const en = (text, args = []) => String(dict[text] ?? text).replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? "");
  assert.equal(toast({ export: { noop: true } }, "D:/kb", zh), "无需导出：没有需要写入的变化（D:/kb）");
  assert.equal(toast({ export: { noop: true } }, "D:/kb", en), "Nothing to export: no changes to write (D:/kb)");
  assert.equal(toast({ export: { noop: false } }, "D:/kb", zh), "已导出到 D:/kb");
  assert.equal(toast({ export: { noop: false } }, "D:/kb", en), "Exported to D:/kb");
  assert.equal(toast({}, "D:/kb", zh), "已导出到 D:/kb", "旧宿主缺 export 字段时保持原提示");
  assert.equal(toast({ export: {} }, "D:/kb", zh), "已导出到 D:/kb", "旧宿主缺 noop 字段时不能误报无需导出");
  assert.ok(src.includes('"无需导出：没有需要写入的变化（{0}）": "Nothing to export: no changes to write ({0})"'), "新中文文案需有英文翻译");
});

test("BUG-161 面板导出成功按 noop 选择 toast，失败仍走原有 mark 错误提示；宿主导出响应带真实 noop", () => {
  const start = src.indexOf("const exportPage = async (slug) => {");
  const end = src.indexOf("const pageCounts = data.pageCounts ?? null;", start);
  assert.ok(start > 0 && end > start);
  const fn = src.slice(start, end);
  assert.match(fn, /onToast\?\.\(panelExportToast\(value, target, t\)\)/, "成功分支需按本次导出的 noop 选择提示");
  assert.match(fn, /catch \(error\) \{\s*mark\(slug, String\(error\?\.message \?\? error\)\);\s*\}/, "失败分支保持 mark 提示");
  assert.ok(fn.indexOf('onToast?.(') > fn.indexOf("setDetail((prev) =>"), "成功 toast 应在导出请求成功之后触发");
  assert.match(host, /import \{[^}]*\bisExportNoop\b[^}]*\} from "\.\.\/\.\.\/core\/tool-view\.mjs";/);
  const routeStart = host.indexOf("const pageExportHandler = async (request) => {");
  const routeEnd = host.indexOf("const assetHandler =", routeStart);
  assert.ok(routeStart > 0 && routeEnd > routeStart);
  const route = host.slice(routeStart, routeEnd);
  assert.match(route, /export:\s*\{[^}]*\bstatus:\s*result\.status\b[^}]*\bnoop:\s*isExportNoop\(result\)/s, "成功响应 export 应保留 status 并新增由真实结果计算的 noop");
});

test("BUG-161 导出按钮请求中显示「导出中…」并保持禁用，完成后恢复「导出这页」", () => {
  const at = src.indexOf('className: "clp-btn clp-btn-sm", disabled: busy[slug] === "export", onClick: () => exportPage(slug)');
  assert.ok(at > 0, "页面详情应保留导出按钮");
  const button = src.slice(at, src.indexOf("\n", at));
  assert.match(button, /disabled: busy\[slug\] === "export"/, "请求中继续禁用避免重复点击");
  assert.match(button, /busy\[slug\] === "export" \? t\("导出中…"\) : t\("导出这页"\)/, "按钮文案需随 busy 状态切换");
  assert.match(src, /finally \{\s*setBusy\(\(prev\) => \(\{ \.\.\.prev, \[slug\]: "" \}\)\);/, "请求结束后清除 busy，让按钮恢复可用");
  assert.match(src, /"导出中…": "Exporting…"/, "新增中文文案需有英文翻译");
});
