// 学习随记退休：不再产生新随记；旧版原始随记与《学习笔记》页先备份，再从活跃状态移除。
// JSONL 事件只追加墓碑，不删历史；其他页面、卡片与复习记录不在此模块写入范围内。

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ERROR_CODES, ClError, fail } from "../contracts.mjs";
import { exportPages, pageExportPath } from "./pages.mjs";

export const LEGACY_NOTES_FILE = "learning_notes.md";
const LEGACY_TITLE = "学习笔记";
const LEGACY_SLUG = "learning-notes";

function isLegacyNotesPage(page) {
  if (!page || typeof page !== "object") return false;
  const notesSource = Array.isArray(page.sources)
    && page.sources.some((item) => item?.ref === LEGACY_NOTES_FILE);
  return notesSource || (page.slug === LEGACY_SLUG && page.title === LEGACY_TITLE);
}

function legacyTargets(store) {
  const found = new Map();
  for (const [status, pages] of [
    ["published", store.publishedPages],
    ["draft", store.draftPages],
    ["rejected", store.rejectedPages],
  ]) {
    for (const page of pages.values()) {
      if (!isLegacyNotesPage(page)) continue;
      const current = found.get(page.id) ?? { id: page.id, slug: page.slug, title: page.title, statuses: [] };
      current.statuses.push(status);
      // 草稿是同一页的最新版本；投影落点以最新版本为准。
      if (status === "draft" || !current.tags) {
        current.slug = page.slug;
        current.kind = page.kind ?? "concept";
        current.tags = Array.isArray(page.tags) ? page.tags : [];
      }
      found.set(page.id, current);
    }
  }
  return [...found.values()];
}

/**
 * 预览或执行一次旧随记退休清理。可重复调用：清理完成后不再备份、不再写盘。
 * @param {import("./store.mjs").Store} store
 * @param {{dryRun?: boolean}} [opts]
 */
export function retireLearningNotes(store, { dryRun = true } = {}) {
  const notesAbs = path.join(store.dir, LEGACY_NOTES_FILE);
  const notesExists = fs.existsSync(notesAbs);
  const targets = legacyTargets(store);
  const projectedFiles = targets
    .map((item) => {
      const abs = pageExportPath(store, item);
      return abs ? path.relative(store.artifactsDir || store.dir, abs).split(path.sep).join("/") : null;
    })
    .filter(Boolean);
  const result = {
    ok: true,
    dryRun,
    cleaned: false,
    notesFile: { name: LEGACY_NOTES_FILE, exists: notesExists },
    pages: targets.map(({ id, slug, title, statuses }) => ({ id, slug, title, statuses })),
    projectedFiles,
    backupDir: null,
    backupNotesSha256: null,
    removed: [],
    bundleFiles: [],
    warnings: [],
  };
  if (!notesExists && targets.length === 0) return result;
  if (dryRun) return result;
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未清理旧随记；旧随记已停止新增和展示，可在关闭只读后重试");

  let rawNotes = null;
  if (notesExists) {
    try {
      rawNotes = fs.readFileSync(notesAbs);
    } catch (error) {
      throw new ClError(ERROR_CODES.STORE, `读取旧随记失败，未清理任何内容：${error.message}`);
    }
  }
  let backupDir;
  try {
    backupDir = store.backup("retire-notes", { includeLegacyNotes: true });
  } catch (error) {
    throw new ClError(ERROR_CODES.STORE, `旧随记清理前备份失败，未清理任何内容：${error.message}`);
  }
  if (notesExists) {
    const archived = path.join(backupDir, LEGACY_NOTES_FILE);
    let copied;
    try {
      copied = fs.readFileSync(archived);
    } catch {
      throw new ClError(ERROR_CODES.STORE, `备份校验失败：未找到旧随记备份，未删除任何旧随记；备份目录 ${backupDir}`);
    }
    if (!copied.equals(rawNotes)) {
      throw new ClError(ERROR_CODES.STORE, `备份校验失败：旧随记备份与原文件不一致，未删除任何旧随记；备份目录 ${backupDir}`);
    }
  }
  result.backupDir = backupDir;
  result.backupNotesSha256 = rawNotes ? crypto.createHash("sha256").update(rawNotes).digest("hex") : null;

  if (notesExists) {
    try {
      fs.rmSync(notesAbs);
    } catch (error) {
      throw new ClError(ERROR_CODES.STORE, `旧随记已备份但删除原文件失败，页面尚未改动：${error.message}`);
    }
  }
  for (const target of targets) {
    store.appendPageEvent("page_deleted", null, { id: target.id });
    store.rejectedPages.delete(target.id);
  }
  result.cleaned = true;
  const autoProjection = store.config?.pages?.syncFiles !== false;

  // 用户显式关闭自动投影同步时，不为清理旧页而顺带导出或改写其他页面与根文件。
  if (targets.length > 0 && autoProjection && store.artifactsDir && fs.existsSync(store.artifactsDir)) {
    try {
      const synced = exportPages(store, { dir: store.artifactsDir, merge: true, prune: true });
      result.removed = synced.removed.map((item) => item.path ?? item.to ?? String(item));
      result.bundleFiles = synced.bundleFiles ?? [];
    } catch (error) {
      const warning = `旧《学习笔记》页已移除，但知识库投影回收失败：${error.message}；请重试导出或手动清理`;
      result.removed = [];
      result.warnings.push(warning);
    }
  }
  return result;
}
