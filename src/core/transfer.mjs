// 导出/导入（M2）：导出为目录（manifest.json + 各状态文件）；导入先预览后确认，合并规则见 DESIGN §12.2。

import fs from "node:fs";
import path from "node:path";
import { ERROR_CODES, ClError, fail } from "../contracts.mjs";
import { localIso } from "./time.mjs";

export const MANIFEST = "manifest.json";
export const EXPORT_FILES = ["cards.jsonl", "reviews.jsonl", "config.json", "candidates.json", "learning_notes.md", "pages.jsonl"];
export const APP_ID = "continue-learning";

/**
 * 导出状态到一个空目录。
 * @param {import("./store.mjs").Store} store
 * @param {string} dir
 */
export function exportState(store, dir) {
  const target = path.resolve(dir);
  if (fs.existsSync(target)) {
    const entries = fs.readdirSync(target);
    if (entries.length > 0) throw new ClError(ERROR_CODES.STATE, `导出目录必须为空：${target}（为什么：导出不会覆盖已有文件，只写到空目录或新目录。怎么办：换一个空目录或不存在的目录，或先清空它再重试。）`);
  } else {
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  }
  const files = [];
  for (const name of EXPORT_FILES) {
    const source = path.join(store.dir, name);
    if (!fs.existsSync(source)) continue;
    fs.copyFileSync(source, path.join(target, name));
    files.push(name);
  }
  const manifest = {
    app: APP_ID,
    schemaVersion: 1,
    exportedAt: localIso(new Date()),
    counts: {
      cards: store.listCards().length,
      reviews: store.reviews.length,
      candidates: store.candidates.length,
    },
    files,
  };
  fs.writeFileSync(path.join(target, MANIFEST), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  return { dir: target, manifest };
}

/** @param {string} line */
function parseLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

/** @param {string} file @returns {any[]} */
function readJsonl(file) {
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .map((line) => (line.trim() ? parseLine(line) : null))
    .filter(Boolean);
}

/**
 * 导入预览/执行。dryRun 默认 true；确认后先备份再合并。
 * 合并规则：同 id 取 updatedAt 较新者；review 按 id 去重后追加。
 * @param {import("./store.mjs").Store} store
 * @param {string} dir
 * @param {{dryRun?: boolean, confirm?: boolean}} [opts]
 */
export function importState(store, dir, opts = {}) {
  const target = path.resolve(dir);
  const manifestPath = path.join(target, MANIFEST);
  if (!fs.existsSync(manifestPath)) fail(ERROR_CODES.VALIDATE, `不是合法的导出目录（缺 ${MANIFEST}）：${target}`);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    fail(ERROR_CODES.VALIDATE, `manifest.json 解析失败：${error.message}`);
  }
  if (manifest.app !== APP_ID) fail(ERROR_CODES.VALIDATE, `manifest.app 不是 ${APP_ID}`);
  if (Number(manifest.schemaVersion) > 1) fail(ERROR_CODES.VALIDATE, "导出包 schemaVersion 高于当前实现");
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未导入任何内容");

  const cards = fs.existsSync(path.join(target, "cards.jsonl")) ? readJsonl(path.join(target, "cards.jsonl")) : [];
  const reviews = fs.existsSync(path.join(target, "reviews.jsonl")) ? readJsonl(path.join(target, "reviews.jsonl")) : [];

  // cards.jsonl 是事件流：只取每个 id 的最后一个快照；最后事件是删除的卡不导入。
  const snapshots = new Map();
  const deleted = new Set();
  for (const event of cards) {
    const card = event.type?.startsWith("card_") ? (event.data?.card ?? event.data) : null;
    if (!card?.id) continue;
    if (event.type === "card_deleted") {
      snapshots.delete(card.id);
      deleted.add(card.id);
    } else {
      snapshots.set(card.id, card);
    }
  }
  const existing = new Map(store.listCards().map((card) => [card.id, card]));
  const reviewIds = new Set(store.reviews.map((log) => log.id));
  const newCards = [];
  const updated = [];
  const skipped = [];
  for (const card of snapshots.values()) {
    const current = existing.get(card.id);
    if (!current) {
      newCards.push(card);
    } else if (String(card.updatedAt ?? "") > String(current.updatedAt ?? "")) {
      updated.push(card);
    } else {
      skipped.push(card.id);
    }
  }
  const newReviews = reviews.filter((log) => log?.id && !reviewIds.has(log.id));
  const summary = {
    cards: { new: newCards.length, updated: updated.length, skipped: skipped.length },
    reviews: { new: newReviews.length },
    dryRun: opts.dryRun !== false,
  };
  if (opts.dryRun === false) {
    if (opts.confirm !== true) fail(ERROR_CODES.VALIDATE, "导入会写盘，需要 confirm: true");
    const backup = store.backup("import");
    for (const card of [...newCards, ...updated]) {
      store.appendCardEvent(card, existing.has(card.id) ? "card_updated" : "card_created");
    }
    for (const log of newReviews) store.appendReview(log);
    return { ...summary, dryRun: false, backup };
  }
  return summary;
}
