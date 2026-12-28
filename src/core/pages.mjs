// 页面层（M3）：Page 的草稿/发布/驳回/合并/删除与结构派生。
// 正文只由 agent/用户提供；插件负责存储、审阅、合并、检索（DESIGN §4.6）。
// 结构（links/backlinks）由正文派生，不单独写事件；重放可重建。

import crypto from "node:crypto";
import fs from "node:fs";
import { appendIndexEntry, appendLogEntry, bucketForPage, BUCKETS, TEMPLATES } from "./knowledge-layout.mjs";
import path from "node:path";
import { ERROR_CODES, ClError, fail, isClError, projectForWrite, projectMatches, displayProject } from "../contracts.mjs";
import { localIso } from "./time.mjs";

export const PAGE_KINDS = Object.freeze(["concept", "moc", "index"]);
export const PAGE_STATUSES = Object.freeze(["draft", "published", "rejected", "deleted"]);
export const MAX_BODY = 20000;
export const EXPORT_MANIFEST = ".continue-learning-export.json";
const EXPORT_TRASH = ".trash-export";
/** 源配图目录：页面正文的图片统一存状态目录 assets/（工作区内即 .continue-learning/assets/），不进知识库导出目录。 */
export const PAGE_ASSETS_DIR = "assets";

export function pageAssetsSourceDir(store) {
  return path.join(store.dir, PAGE_ASSETS_DIR);
}

const WIKILINK = /\[\[([^\]|#]{1,80})\]\]/g;

/** @param {string} title */
export function slugify(title) {
  const raw = String(title ?? "").trim();
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  // 中文/纯符号标题会只剩一两个字母（如「T 冒烟页一」→ t）：这种弱 slug 不承载信息，
  // 改成稳定的短哈希，至少同一标题永远得到同一个 slug、且不会退化成单字母。
  if (slug.length < 3) {
    const digest = crypto.createHash("sha1").update(raw || "page").digest("hex").slice(0, 8);
    return `p-${digest}`;
  }
  return slug;
}

function assertSlug(slug) {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) {
    fail(ERROR_CODES.VALIDATE, `slug 不合法：「${slug}」只能用 a-z/0-9/-，以字母或数字开头，≤80 字符`);
  }
}

function assertText(value, name, max) {
  if (typeof value !== "string" || !value.trim()) fail(ERROR_CODES.VALIDATE, `${name} 必填（非空字符串）`);
  if (value.length > max) fail(ERROR_CODES.VALIDATE, `${name} 超过 ${max} 字符`);
  return value.trim();
}

/** 找同项目里标题与正文都相同的页面（cl_capture 幂等用）。 */
export function findPageByContent(store, { project = null, title, body }) {
  const all = [
    ...store.draftPages.values(),
    ...store.publishedPages.values(),
    ...store.rejectedPages.values(),
  ];
  return (
    all.find(
      (page) =>
        projectMatches(page.project, projectForWrite(project)) &&
        page.title === title &&
        page.body === body,
    ) ?? null
  );
}

/** 该 project 内某 slug 是否已被另一页占据（草稿/已发布/已驳回一起算）。 */
function conflictsWithAny(store, { id, slug, project }) {
  for (const page of [
    ...store.draftPages.values(),
    ...store.publishedPages.values(),
    ...store.rejectedPages.values(),
  ]) {
    if (page.id === id) continue;
    if (page.slug !== slug) continue;
    if (!projectMatches(page.project, project)) continue;
    return page;
  }
  return null;
}

/**
 * 起草新页面，或为已有页面起草一版新草稿。
 * 同一页最多一个待审草稿；再次起草即替换旧草稿。
 * @param {import("./store.mjs").Store} store
 * @param {object} input
 * @param {string} input.title
 * @param {string} [input.slug]
 * @param {string} [input.kind]
 * @param {string|null} [input.project]
 * @param {string} input.body
 * @param {string[]} [input.tags]
 * @param {string[]} [input.cardIds]
 * @param {object[]} [input.sources]
 * @param {string} [input.id] 更新已有页面时传
 */
export function draftPage(store, input) {
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入页面");
  const title = assertText(input.title, "title", 200);
  const body = assertText(input.body, "body", MAX_BODY);
  const kind = input.kind ?? "concept";
  if (!PAGE_KINDS.includes(kind)) fail(ERROR_CODES.VALIDATE, `kind 只能是 ${PAGE_KINDS.join("/")}`);
  const published = store.publishedPages;
  const id = input.id ?? crypto.randomUUID();
  const previous =
    published.get(id) ?? store.draftPages.get(id) ?? store.rejectedPages.get(id) ?? null;
  // 修订旧页省略 project 时沿用其来源（旧页不改写）；新页归属当前工作区。
  const project = previous
    ? (input.project !== undefined ? projectForWrite(input.project) : previous.project ?? null)
    : projectForWrite(input.project);
  if (project !== null && typeof project !== "string") fail(ERROR_CODES.VALIDATE, "project 必须是字符串或 null");
  if (input.id && !previous && !published.has(id)) {
    fail(ERROR_CODES.NOT_FOUND, `页面不存在：${id}（新页面不要传 id）`);
  }
  const slug = (input.slug ?? previous?.slug ?? slugify(title)) || "";
  assertSlug(slug);
  const clash = conflictsWithAny(store, { id, slug, project });
  if (clash) fail(ERROR_CODES.CONFLICT, `slug「${slug}」已被页面《${clash.title}》占用（${clash.id}）`);

  const now = localIso(store.now());
  const page = {
    id,
    slug,
    kind,
    project,
    title,
    tags: Array.isArray(input.tags) ? input.tags : previous?.tags ?? [],
    body,
    cardIds: Array.isArray(input.cardIds) ? input.cardIds : previous?.cardIds ?? [],
    sources: Array.isArray(input.sources) ? input.sources : previous?.sources ?? [],
    status: "draft",
    // 草稿每写一次就递增修订号：没发布过的页原本一直停在 1（BUG-4）。
    revision: (previous?.revision ?? 0) + 1,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
  if (previous && input.id) {
    try {
      fs.appendFileSync(
        path.join(store.dir, "page-revisions.jsonl"),
        `${JSON.stringify({
          type: "page_revised",
          pageId: id,
          revision: previous.revision,
          title: previous.title,
          body: previous.body,
          status: previous.status,
          at: now,
        })}\n`,
        { mode: 0o600 },
      );
    } catch {
      // 修订记录是旁路：写不进去不影响草稿本身。
    }
  }
  store.appendPageEvent("page_drafted", page);
  syncPageFile(store, page);
  return page;
}

/**
 * 取一页：id 优先，其次 slug（需 project 定位）。
 * 有草稿时返回草稿，同时带 publishedRevision 供对照。
 */
/** 页面修订史（append-only page-revisions.jsonl），最近 n 条。 */
export function pageRevisions(store, pageId, limit = 5) {
  return pageRevisionsMap(store, [pageId], limit).get(pageId) ?? [];
}

/** 批量取多个页面的最近修订（一次读文件）；返回 Map<pageId, revisions[]>。 */
export function pageRevisionsMap(store, pageIds, limit = 5) {
  const wanted = new Set(pageIds ?? []);
  const max = Math.max(1, Math.min(50, limit));
  const result = new Map();
  if (wanted.size === 0) return result;
  const file = path.join(store.dir, "page-revisions.jsonl");
  if (!fs.existsSync(file)) return result;
  const rowsByPage = new Map();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (!wanted.has(event.pageId)) continue;
      const rows = rowsByPage.get(event.pageId) ?? [];
      rows.push(event);
      rowsByPage.set(event.pageId, rows);
    } catch {
      // 跳过坏行
    }
  }
  for (const [id, rows] of rowsByPage) {
    // 面板按「最近的版本在前」展示（BUG-82）：升序会让最新一版沉到列表底部。
    rows.sort((a, b) => (Number(b.revision) || 0) - (Number(a.revision) || 0) || String(b.at ?? "").localeCompare(String(a.at ?? "")));
    result.set(id, rows.slice(0, max));
  }
  return result;
}

export function getPage(store, { id, slug, project } = {}) {
  let page = null;
  if (id) {
    page =
      store.draftPages.get(id) ??
      store.publishedPages.get(id) ??
      store.rejectedPages.get(id) ??
      null;
  }
  else if (slug) {
    const inProject = (p) => projectMatches(p.project, project);
    // 同 slug 已发布优先，其次草稿，最后驳回：点链接不该落到草稿。
    page =
      [...store.publishedPages.values()].find((p) => p.slug === slug && inProject(p)) ??
      [...store.draftPages.values()].find((p) => p.slug === slug && inProject(p)) ??
      [...store.rejectedPages.values()].find((p) => p.slug === slug && inProject(p)) ??
      null;
  }
  if (!page) fail(ERROR_CODES.NOT_FOUND, `页面不存在：${id ?? slug ?? "（未指定）"}`);
  const published = store.publishedPages.get(page.id) ?? null;
  const draft = store.draftPages.get(page.id) ?? null;
  const rejected = store.rejectedPages.get(page.id) ?? null;
  // 按 slug 查询且已发布存在时给已发布正文：点链接不该看到未审草稿。
  const view = slug && !id && published ? published : draft ?? published ?? rejected;
  return {
    ...view,
    status: view === draft ? "draft" : view === published ? "published" : "rejected",
    publishedRevision: published?.revision ?? null,
    hasDraft: Boolean(draft),
  };
}

/**
 * 页面所属范围判定：project 省略/null/空串/default = 当前工作区全部来源；字符串=旧标签只读筛选。
 * 页面计数与列表必须共用这一判定，避免同一屏各数范围不同。
 * @param {{project?: string|null}} page
 * @param {string|null|undefined} project
 */
function pageInProject(page, project) {
  return projectMatches(page.project, project);
}

/**
 * 列表/搜索。默认只看已发布；status=draft 看草稿。
 * @param {import("./store.mjs").Store} store
 */
export function listPages(store, { query, project, status = "published", kind, limit = 20, offset = 0 } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  if (!PAGE_STATUSES.includes(status)) fail(ERROR_CODES.VALIDATE, `status 只能是 ${PAGE_STATUSES.join("/")}`);
  const pool = status === "draft" ? [...store.draftPages.values()] : [...store.publishedPages.values()];
  const out = pool
    .filter((page) => pageInProject(page, project))
    .filter((page) => !kind || page.kind === kind)
    .filter((page) => {
      if (!q) return true;
      return [page.title, page.body, ...(page.tags ?? [])].join("\n").toLowerCase().includes(q);
    })
    .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  const total = out.length;
  return {
    total,
    offset,
    limit,
    items: out.slice(offset, offset + limit).map((page) => ({
      id: page.id,
      slug: page.slug,
      kind: page.kind,
      title: page.title,
      project: page.project,
      tags: page.tags ?? [],
      revision: page.revision,
      updatedAt: page.updatedAt,
    })),
  };
}

/**
 * 只读派生：围绕正文纯文本中最早出现的搜索词取一段有界摘要（不返回全文、不改正文）。
 * @param {string} text
 * @param {string[]} terms
 * @param {number} [max]
 * @returns {string}
 */
function pageSearchSnippet(text, terms, max = 112) {
  const raw = String(text ?? "");
  if (!raw) return "";
  const lower = raw.toLowerCase();
  let at = -1;
  for (const term of terms) {
    const hit = lower.indexOf(term);
    if (hit >= 0 && (at < 0 || hit < at)) at = hit;
  }
  if (at < 0) {
    const chars = Array.from(raw);
    return chars.length <= max ? raw : chars.slice(0, max - 1).join("").trimEnd() + "…";
  }
  let start = Math.max(0, at - 32);
  let end = Math.min(raw.length, start + max);
  if (end - start < max) start = Math.max(0, end - max);
  let out = raw.slice(start, end).trim();
  if (start > 0) out = "…" + out;
  if (end < raw.length) out += "…";
  return out;
}

/**
 * 只读本地检索：对当前待审草稿与已发布页做字面全文搜索。
 * 不联网、不写状态、不返回完整正文；只返回摘要与有限条结果。
 * - 搜索范围：标题、标签、slug、Markdown 正文的去标记纯文本。
 * - 多个以空白分隔的词必须全部命中（可分布在不同字段）；英文不区分大小写，中文按任意子串。
 * - 相关度：标题命中 > 标签命中 > slug 命中 > 正文命中；同分按最近更新。
 * - 仅 publishedPages + draftPages（含已有已发布版的新草稿），不搜驳回/删除/旧修订。
 * @param {import("./store.mjs").Store} store
 * @param {{query?: string, limit?: number}} [options]
 */
export function searchPages(store, { query = "", limit = 40 } = {}) {
  const rawQuery = String(query ?? "").trim();
  const cap = Math.max(1, Math.min(100, Number.isFinite(Number(limit)) ? Math.trunc(Number(limit)) : 40));
  if (!rawQuery) return { query: "", terms: [], total: 0, limit: cap, items: [] };
  if (Array.from(rawQuery).length > 160) fail(ERROR_CODES.VALIDATE, "搜索关键词过长：请控制在 160 个字符以内再试");
  const terms = [...new Set(rawQuery.split(/\s+/u).filter(Boolean).map((term) => term.toLowerCase()))];
  const phrase = terms.join(" ");
  const docs = [];
  const addDoc = (page, view, publishedExists) => {
    const title = String(page.title ?? page.slug ?? "");
    const slug = String(page.slug ?? "");
    const tags = Array.isArray(page.tags) ? page.tags.map((tag) => String(tag ?? "").trim()).filter(Boolean) : [];
    const bodyText = markdownPlainText(page.body ?? "");
    const fields = {
      title: title.toLowerCase(),
      tags: tags.join(" ").toLowerCase(),
      slug: slug.toLowerCase(),
      body: bodyText.toLowerCase(),
    };
    let titleHits = 0;
    let tagHits = 0;
    let slugHits = 0;
    let bodyHits = 0;
    for (const term of terms) {
      const inTitle = fields.title.includes(term);
      const inTags = fields.tags.includes(term);
      const inSlug = fields.slug.includes(term);
      const inBody = fields.body.includes(term);
      if (!inTitle && !inTags && !inSlug && !inBody) return;
      if (inTitle) titleHits += 1;
      if (inTags) tagHits += 1;
      if (inSlug) slugHits += 1;
      if (inBody) bodyHits += 1;
    }
    const matchedFields = [];
    if (titleHits > 0) matchedFields.push("title");
    if (tagHits > 0) matchedFields.push("tags");
    if (slugHits > 0) matchedFields.push("slug");
    if (bodyHits > 0) matchedFields.push("body");
    // 命中数按字段分层计权：一个标题命中优先于任何数量的标签/正文命中；同层再比命中词数。
    const exactTitleBonus = fields.title === phrase ? 1_000_000_000 : (fields.title.includes(phrase) ? 100_000_000 : 0);
    const score = exactTitleBonus + titleHits * 1_000_000 + tagHits * 10_000 + slugHits * 100 + bodyHits;
    docs.push({
      id: page.id,
      slug,
      title: title || slug,
      kind: page.kind ?? null,
      tags,
      view,
      status: view,
      hasPublished: publishedExists,
      hasDraft: view === "published" && Boolean(store.draftPages.get(page.id)),
      updatedAt: page.updatedAt ?? page.createdAt ?? "",
      matchedFields,
      snippet: pageSearchSnippet(bodyText, terms),
      score,
    });
  };
  for (const page of store.publishedPages.values()) addDoc(page, "published", true);
  for (const page of store.draftPages.values()) addDoc(page, "draft", store.publishedPages.has(page.id));
  docs.sort((a, b) => b.score - a.score || String(b.updatedAt).localeCompare(String(a.updatedAt)) || a.title.localeCompare(b.title));
  return {
    query: rawQuery,
    terms,
    total: docs.length,
    limit: cap,
    items: docs.slice(0, cap).map(({ score: _score, ...row }) => row),
  };
}

/**
 * 页面全量计数（只读，D18）：不含 limit/offset，口径与 listPages（已发布）/ status:"draft"（待审草稿）一致。
 * - published：已发布页面数（含仍有待审新修订的已发布页；= listPages published 的 total）。
 * - drafts：待审草稿份数（= listPages draft 的 total；含已发布页的新修订草稿与纯草稿，可与 published 重叠计数）。
 * - draftsOnPublished：已发布页上尚未发布的新修订草稿份数。
 * - draftOnly：纯草稿（从未发布过的页面）数。
 * - total：实际页面数（已发布页 + 纯草稿；同一页的新修订不重复计页）= published + draftOnly。
 * @param {import("./store.mjs").Store} store
 * @param {{project?: string|null}} [opts]
 */
export function pageCounts(store, { project } = {}) {
  const publishedPages = [...store.publishedPages.values()];
  const draftPages = [...store.draftPages.values()];
  const published = publishedPages.filter((page) => pageInProject(page, project)).length;
  const drafts = draftPages.filter((page) => pageInProject(page, project)).length;
  const draftOnly = draftPages.filter((page) => pageInProject(page, project) && !store.publishedPages.has(page.id)).length;
  return {
    published,
    drafts,
    draftsOnPublished: drafts - draftOnly,
    draftOnly,
    total: published + draftOnly,
  };
}

/**
 * 审阅：publish 发布草稿；reject 驳回草稿；delete 墓碑删除。
 * publish/merge 必须 confirm:true（由工具层强制，这里再校验一次）。
 */
export function reviewPage(store, { id, action, confirm } = {}) {
  if (!id) fail(ERROR_CODES.VALIDATE, "id 必填");
  if (!["publish", "reject", "delete"].includes(action)) {
    fail(ERROR_CODES.VALIDATE, `action 只能是 publish/reject/delete`);
  }
  if (confirm !== true) fail(ERROR_CODES.VALIDATE, `${action} 页面需要用户确认：请带 confirm:true 再执行`);
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未修改页面");
  const draft = store.draftPages.get(id) ?? null;
  const published = store.publishedPages.get(id) ?? null;
  if (!draft && !published) fail(ERROR_CODES.NOT_FOUND, `页面不存在：${id}`);
  const now = localIso(store.now());

  if (action === "publish") {
    if (!draft) fail(ERROR_CODES.STATE, "没有待审草稿可发布；先 cl_page_upsert 起草");
    const page = { ...draft, status: "published", updatedAt: now };
    store.appendPageEvent("page_published", page);
    syncPageFile(store, page);
    return { id, status: "published", revision: page.revision };
  }
  if (action === "reject") {
    if (!draft) fail(ERROR_CODES.STATE, "没有待审草稿可驳回");
    store.appendPageEvent("page_rejected", { ...draft, status: "rejected" }, { id });
    return { id, status: published ? "published" : "rejected", rejectedRevision: draft.revision };
  }
  // delete：墓碑，不物理删
  store.appendPageEvent("page_deleted", null, { id });
  return { id, status: "deleted" };
}

/**
 * 合并：把 from 页正文并入 into 页并发布 into；原页保留，血缘写 mergedFrom。
 * 必须用户确认。
 */
export function mergePages(store, { fromId, intoId, confirm } = {}) {
  if (!fromId || !intoId) fail(ERROR_CODES.VALIDATE, "fromId 与 intoId 都必填");
  if (fromId === intoId) fail(ERROR_CODES.VALIDATE, "不能把页面合并到它自己");
  if (confirm !== true) fail(ERROR_CODES.VALIDATE, "合并页面需要用户确认：请带 confirm:true 再执行");
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未合并页面");

  const from = store.draftPages.get(fromId) ?? store.publishedPages.get(fromId) ?? null;
  const into = store.publishedPages.get(intoId) ?? store.draftPages.get(intoId) ?? null;
  if (!from) fail(ERROR_CODES.NOT_FOUND, `来源页面不存在：${fromId}`);
  if (!into) fail(ERROR_CODES.NOT_FOUND, `目标页面不存在：${intoId}`);

  const now = localIso(store.now());
  const mergedBody = `${into.body}\n\n## 来自《${from.title}》\n\n${from.body}`.slice(0, MAX_BODY);
  const page = {
    ...into,
    status: "published",
    body: mergedBody,
    mergedFrom: [...new Set([...(into.mergedFrom ?? []), fromId])],
    revision: (into.revision ?? 0) + 1,
    updatedAt: now,
  };
  store.appendPageEvent("page_merged", page);
  syncPageFile(store, page);
  return { id: intoId, status: "published", revision: page.revision, mergedFrom: page.mergedFrom };
}

/** 正文里的 [[slug]]（去重，保持出现顺序）。 */
/** 以 Obsidian 兼容的 Markdown 导出页面：frontmatter + 正文（保留 [[链接]]）。 */
/** 投影分桶：统一由 knowledge-layout 决定（problem 标签 → 30-problems；index/moc → 00-index）。 */
function syncBucket(page) {
  return bucketForPage(page);
}

export { TEMPLATES };

const yamlQuote = (value) => JSON.stringify(String(value ?? ""));

// 对外导出不暴露工作区内部归属哨兵；只清洗展示文本，不改变落盘来源或筛选口径。
function isControlCode(code) {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
}
function cleanText(value) {
  const chars = [];
  for (const ch of String(value ?? "")) chars.push(isControlCode(ch.codePointAt(0)) ? " " : ch);
  return chars.join("").replace(/\s+/g, " ").trim();
}

function visibleProjectName(project, workspaceName = "default") {
  if (project === undefined || project === null || project === "") return null;
  const name = cleanText(workspaceName) || "default";
  return cleanText(displayProject(project, name)) || name;
}

/**
 * 页面投影文件内容：YAML frontmatter + 正文。
 * 只用 Obsidian 认得的字段与 `[[wikilink]]`，不引入专有格式（DESIGN §12）。
 */
export function obsidianMarkdown(page, { workspaceName = "default" } = {}) {
  const tags = (page.tags ?? []).map((tag) => yamlQuote(tag)).join(", ");
  const kind = page.kind ?? "concept";
  const sources = Array.isArray(page.sources) ? page.sources : [];
  const cite = sources
    .map((src) => `- ${typeof src?.title === "string" && src.title ? src.title : "来源"}${src?.url ? ` — ${src.url}` : src?.ref ? ` — ${src.ref}` : ""}`)
    .join("\n");
  const lines = [
    "---",
    `type: ${yamlQuote(kind)}`,
    `id: ${yamlQuote(page.id)}`,
    `title: ${yamlQuote(page.title)}`,
    `aliases: [${yamlQuote(page.title)}]`,
    `slug: ${yamlQuote(page.slug)}`,
    `kind: ${yamlQuote(kind)}`,
    `project: ${yamlQuote(visibleProjectName(page.project, workspaceName) ?? "")}`,
    `status: ${yamlQuote(page.status ?? "draft")}`,
    `revision: ${Number(page.revision ?? 0)}`,
    `created: ${yamlQuote(page.createdAt ?? "")}`,
    `updated: ${yamlQuote(page.updatedAt ?? "")}`,
    `tags: [${tags}]`,
    "source: continue-learning",
    ...(sources.length ? ["sources:", ...sources.map((src) => `  - ${yamlQuote(src?.url ?? src?.ref ?? "")}`)] : []),
    "---",
    "",
    String(page.body ?? "").replace(/\s+$/, ""),
    "",
    ...(cite ? ["# Citations", "", cite, ""] : []),
  ];
  return lines.join("\n");
}

/** 状态目录所在的工作区根（标准布局 <workspace>/.continue-learning）。 */
function stateWorkspaceRoot(store) {
  const dir = path.resolve(store.dir);
  return path.basename(dir) === ".continue-learning" ? path.dirname(dir) : null;
}

/** 页面图片解析基准（多候选）：项目绑定目录 → 工作区根 → 状态目录 → 知识库目录。 */
function pageRoots(store, page) {
  const roots = [];
  // 新页面统一记工作区规范键；旧调用方可能仍把历史标签放在绑定表里。
  const bound = page?.project ? store.workspaceEntry?.(page.project) : null;
  if (bound && bound.dir) roots.push(bound.dir);
  const ws = stateWorkspaceRoot(store);
  if (ws) roots.push(ws);
  roots.push(store.dir);
  if (store.artifactsDir) roots.push(store.artifactsDir);
  const seen = new Set();
  const out = [];
  for (const raw of roots) {
    if (!raw) continue;
    const resolved = path.resolve(raw);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    out.push(resolved);
  }
  return out;
}

/** 页面图片的解析基准：优先项目绑定工作区，其次工作区根/状态目录/知识库目录。 */
function pageRoot(store, page) {
  return pageRoots(store, page)[0] ?? null;
}

const LOCAL_IMAGE = /!\[([^\]]*)\]\(\s*(<[^>\n]*>|[^)\s]+)(\s+"[^"\n]*")?\s*\)/g;

/**
 * 把正文里的本地图片“落地”到统一的 assets 目录：相对路径按工作区根解析，命中的文件
 * 复制到 targetDir 并按 linkPrefix 改写相对链接，远程/内联地址原样保留（BUG-86）。
 * 图片集中放根 assets/，桶目录只留 md，Obsidian 图谱/文件树里不再散落 SVG 副本。
 */
export function localizePageImages(markdown, { root, roots, targetDir, linkPrefix = "", onAssetWrite = null } = {}) {
  const baseRoots = (Array.isArray(roots) && roots.length ? roots : root ? [root] : [])
    .filter(Boolean)
    .map((item) => path.resolve(item));
  if (!baseRoots.length || !targetDir) return markdown;
  const prefix = String(linkPrefix ?? "").replace(/\/+$/, "");
  let prepared = false;
  return String(markdown ?? "").replace(LOCAL_IMAGE, (whole, alt, rawDest, title) => {
    const dest = rawDest.startsWith("<") ? rawDest.slice(1, -1) : rawDest;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(dest)) return whole;
    const candidates =
      path.win32.isAbsolute(dest) || path.isAbsolute(dest)
        ? [dest]
        : baseRoots.map((base) => path.resolve(base, dest));
    let absolute = null;
    let stat = null;
    for (const candidate of candidates) {
      try {
        const found = fs.statSync(candidate);
        if (found.isFile()) {
          absolute = candidate;
          stat = found;
          break;
        }
      } catch {
        // 继续尝试下一个候选根
      }
    }
    if (!stat) return whole;
    const base = path.basename(absolute);
    const out = path.join(targetDir, base);
    let copied = false;
    try {
      if (!prepared) {
        fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
        prepared = true;
      }
      if (path.resolve(out) !== path.resolve(absolute)) {
        // 目标图片内容一致时不重复覆盖：导出空跑才能真的零写入，也避免无谓刷新文件时间。
        const existing = fs.existsSync(out) ? fs.statSync(out) : null;
        const unchanged =
          existing?.isFile() &&
          existing.size === stat.size &&
          fs.readFileSync(out).equals(fs.readFileSync(absolute));
        if (!unchanged) {
          fs.copyFileSync(absolute, out);
          copied = true;
        }
      }
    } catch {
      return whole;
    }
    if (copied) onAssetWrite?.(out);
    const encoded = base.replace(/ /g, "%20");
    const href = prefix ? `${prefix}/${encoded}` : encoded;
    return `![${alt}](${href}${title ?? ""})`;
  });
}

const fileHash = (text) => crypto.createHash("sha256").update(text).digest("hex");

/** 页面投影/知识包导出共用的 manifest 路径（与知识库根同目录）。 */
export function manifestPath(dir) {
  return path.join(dir, EXPORT_MANIFEST);
}

/** 读取增量导出 manifest；损坏或缺失时按空 manifest 处理（不覆盖外部文件）。 */
export function readExportManifest(dir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath(dir), "utf8"));
    if (parsed && parsed.schemaVersion === 1 && parsed.files && typeof parsed.files === "object") {
      return {
        schemaVersion: 1,
        files: parsed.files,
        indexSig: typeof parsed.indexSig === "string" ? parsed.indexSig : null,
      };
    }
  } catch {
    // 缺失或损坏：返回空 manifest。
  }
  return { schemaVersion: 1, files: {}, indexSig: null };
}

function atomicWrite(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function saveExportManifest(dir, manifest, at = new Date().toISOString()) {
  const data = {
    schemaVersion: 1,
    updatedAt: at,
    ...(manifest.indexSig ? { indexSig: manifest.indexSig } : {}),
    files: manifest.files,
  };
  atomicWrite(manifestPath(dir), `${JSON.stringify(data, null, 2)}\n`);
}

function manifestEntry(page, hash, workspaceName = "default") {
  return {
    pageId: page.id,
    slug: page.slug,
    title: page.title ?? "",
    kind: page.kind ?? "concept",
    status: page.status ?? "draft",
    project: visibleProjectName(page.project, workspaceName),
    baseRevision: Number(page.revision ?? 0),
    hash,
  };
}

/** 统一页面渲染：投影、单页导出与知识包导出共用（frontmatter + 正文 + 关联卡 + 本地图落地）。 */
export function renderObsidianPage(store, page, { targetDir = null, linkPrefix = "", onAssetWrite = null } = {}) {
  const related = (page.cardIds ?? [])
    .map((id) => store.getCard(id))
    .filter(Boolean)
    .map((card) => `- ${card.front}`);
  const raw = `${obsidianMarkdown(page, { workspaceName: store.workspaceName })}${related.length ? `\n## 关联卡\n\n${related.join("\n")}\n` : ""}`;
  return targetDir
    ? localizePageImages(raw, { roots: pageRoots(store, page), root: pageRoot(store, page), targetDir, linkPrefix, onAssetWrite })
    : raw;
}

function backupToTrash(target, rel, stamp, file) {
  if (!fs.existsSync(file)) return null;
  const dest = path.join(target, EXPORT_TRASH, stamp, ...rel.split("/"));
  fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
  fs.copyFileSync(file, dest);
  return dest;
}

/**
 * 写入单个受管页面文件：与 manifest 对比哈希。
 * 磁盘哈希与 manifest 一致 → 可覆盖；不一致（用户手改）或无 manifest 的既有文件 → 默认保留原文件并备份，force 才覆盖。
 */
function writeManagedPage({ target, rel, content, page, manifest, force = false, stamp, workspaceName = "default" }) {
  const file = path.join(target, ...rel.split("/"));
  const newHash = fileHash(content);
  if (fs.existsSync(file)) {
    const diskHash = fileHash(fs.readFileSync(file, "utf8"));
    if (diskHash === newHash) {
      manifest.files[rel] = manifestEntry(page, newHash, workspaceName);
      return { status: "skipped", reason: "unchanged", file, hash: newHash };
    }
    const prev = manifest.files[rel] ?? null;
    const known = prev && prev.hash === diskHash && prev.pageId === page.id;
    if (!known) {
      if (!force) {
        const backup = backupToTrash(target, rel, stamp, file);
        return {
          status: "conflict",
          reason: prev ? "external-modified" : "unmanaged-existing",
          file,
          backup,
        };
      }
      backupToTrash(target, rel, stamp, file);
    }
  }
  atomicWrite(file, content);
  manifest.files[rel] = manifestEntry(page, newHash, workspaceName);
  return { status: "written", file, hash: newHash };
}

/**
 * 把页面写成知识库目录里的 Obsidian 兼容 md（DESIGN §12「页面投影」）。
 * 只写不回读：pages.jsonl 仍是真相源；外部编辑不会回流。
 * 失败只记 W_SYNC 警告，不阻断页面工具；readOnly / pages.syncFiles=false / 无产物目录时跳过。
 * @returns {string|null} 写出的文件路径
 */
/** 单页在知识库目录里的落点（与投影同构，面板导出/全文导出共用）。 */
export function pageExportPath(store, page) {
  const base = store.artifactsDir || null;
  if (!base || !page?.slug) return null;
  return path.join(base, syncBucket(page), `${page.slug}.md`);
}

export function syncPageFile(store, page, { force = false } = {}) {
  if (!page || !page.slug) return null;
  if (store.config?.readOnly) return null;
  if (store.config?.pages?.syncFiles === false && !force) return null;
  const base = store.artifactsDir || null;
  if (!base) return null;
  try {
    const bucket = syncBucket(page);
    const dir = path.join(base, bucket);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const rel = `${bucket}/${page.slug}.md`;
    const content = renderObsidianPage(store, page, { targetDir: path.join(base, "assets"), linkPrefix: "../assets" });
    const manifest = readExportManifest(base);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const result = writeManagedPage({ target: base, rel, content, page, manifest, force, stamp, workspaceName: store.workspaceName });
    if (result.status === "conflict") {
      saveExportManifest(base, manifest);
      store.warnings.push({
        code: "W_SYNC",
        message: `页面投影未覆盖已达文件 ${rel}：磁盘内容与导出记录不一致（可能被手动修改），已保留原文件；请确认后强制导出或手工处理`,
      });
      return null;
    }
    saveExportManifest(base, manifest);
    if (result.status === "written") {
      appendIndexEntry(base, bucket, page);
      appendLogEntry(base, { action: "page", slug: page.slug, revision: page.revision ?? 0, at: page.updatedAt ?? new Date().toISOString() });
    }
    return result.file;
  } catch (error) {
    store.warnings.push({ code: "W_SYNC", message: `页面投影写入知识库目录失败：${error.message}` });
    return null;
  }
}

export function pageMarkdown(page, { workspaceName = "default" } = {}) {
  const tags = Array.isArray(page.tags) && page.tags.length ? `[${page.tags.join(", ")}]` : "[]";
  const lines = [
    "---",
    `title: ${page.title}`,
    `project: ${visibleProjectName(page.project, workspaceName) ?? ""}`,
    `tags: ${tags}`,
    `updated: ${String(page.updatedAt ?? "").slice(0, 10)}`,
    `source: continue-learning`,
    "---",
    "",
    page.body ?? "",
    "",
  ];
  return lines.join("\n");
}

/** 面板/单页导出：写进目标目录，并把正文里的本地图片一起落地（BUG-86；与投影统一走知识库目录桶）。 */
export function writePageExport(store, page, dirPath) {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  const base = String(page.slug || page.id.slice(0, 8)).replace(/[^a-z0-9-_.]/gi, "-");
  const file = path.join(dirPath, `${base}.md`);
  const content = renderObsidianPage(store, page, { targetDir: path.join(dirPath, "assets"), linkPrefix: "assets" });
  fs.writeFileSync(file, content, { mode: 0o600 });
  return file;
}

const bufferHash = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");

/** 计算源配图的目标文件名：重名且内容不同则加序号，避免覆盖已有配图。 */
function uniqueAssetTarget(assetsDir, base, buffer, planned) {
  const digest = bufferHash(buffer);
  const key = `${digest}:${base}`;
  if (planned.has(key)) return planned.get(key);
  const ext = path.extname(base);
  const stem = base.slice(0, base.length - ext.length) || "asset";
  let candidate = base;
  let counter = 2;
  for (;;) {
    const out = path.join(assetsDir, candidate);
    const existing = fs.existsSync(out) ? fs.readFileSync(out) : null;
    if (!existing || existing.equals(buffer)) break;
    candidate = `${stem}-${counter}${ext}`;
    counter += 1;
  }
  planned.set(key, candidate);
  return candidate;
}

/** 源配图引用：统一为相对工作区根的状态目录路径（.continue-learning/assets/xxx.svg）。 */
function stateAssetRef(store, file) {
  const ws = stateWorkspaceRoot(store);
  const rel = ws ? path.relative(ws, file) : path.join(PAGE_ASSETS_DIR, path.basename(file));
  return rel.split(path.sep).join("/").replace(/ /g, "%20");
}

/**
 * 迁移旧页面配图：把页面正文引用的本地图片复制到 <状态目录>/assets/，并将正文链接改写为
 * 状态目录相对路径；只增补修订与页面事件，不丢失原正文（旧正文留在修订史）。
 * 发布/草稿/驳回状态保持不变，并重新同步知识库投影。
 */
export function migratePageAssets(store, { dryRun = false } = {}) {
  if (!dryRun && store.config?.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入任何文件");
  const assetsDir = pageAssetsSourceDir(store);
  const warnings = [];
  const copied = [];
  const planned = new Map();
  const processBody = (page) => {
    const roots = pageRoots(store, page);
    const body = String(page?.body ?? "");
    const nextBody = body.replace(LOCAL_IMAGE, (whole, alt, rawDest, title) => {
      const dest = rawDest.startsWith("<") ? rawDest.slice(1, -1) : rawDest;
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(dest)) return whole;
      const candidates =
        path.win32.isAbsolute(dest) || path.isAbsolute(dest)
          ? [dest]
          : roots.map((base) => path.resolve(base, dest));
      let found = null;
      for (const candidate of candidates) {
        try {
          if (fs.statSync(candidate).isFile()) {
            found = candidate;
            break;
          }
        } catch {
          // 继续查找
        }
      }
      if (!found) {
        warnings.push({ slug: page.slug, pageId: page.id, link: dest, reason: "missing-file" });
        return whole;
      }
      const resolvedAssets = path.resolve(assetsDir);
      const relInside = path.relative(resolvedAssets, path.resolve(found));
      let targetFile = path.resolve(found);
      if (relInside.startsWith("..") || path.isAbsolute(relInside)) {
        const buffer = fs.readFileSync(found);
        const name = uniqueAssetTarget(assetsDir, path.basename(found), buffer, planned);
        targetFile = path.join(assetsDir, name);
        if (!dryRun) {
          fs.mkdirSync(assetsDir, { recursive: true, mode: 0o700 });
          if (path.resolve(targetFile) !== path.resolve(found)) {
            if (!fs.existsSync(targetFile)) fs.copyFileSync(found, targetFile);
          }
        }
        copied.push({ from: found, to: targetFile });
      }
      const href = stateAssetRef(store, targetFile);
      return `![${alt}](${href}${title ?? ""})`;
    });
    return { body, nextBody };
  };

  const maps = [
    { map: "published", type: "page_published", pages: store.publishedPages },
    { map: "draft", type: "page_drafted", pages: store.draftPages },
    { map: "rejected", type: "page_rejected", pages: store.rejectedPages },
  ];
  const changed = new Map(); // map -> Map(id, updatedPage)
  const plans = [];
  for (const { map, pages } of maps) {
    const updates = new Map();
    for (const page of pages.values()) {
      const { body, nextBody } = processBody(page);
      if (nextBody === body) continue;
      const now = localIso(store.now());
      const updated = {
        ...page,
        body: nextBody,
        revision: Number(page.revision ?? 0) + 1,
        updatedAt: now,
      };
      updates.set(page.id, updated);
      plans.push({ id: page.id, slug: page.slug, map, fromRevision: page.revision ?? 0, toRevision: updated.revision });
    }
    changed.set(map, updates);
  }
  if (dryRun || changed.values().every((updates) => updates.size === 0)) {
    return { dryRun, assetsDir, copied, updated: plans, warnings };
  }

  // 记录修订史（与 draftPage 同构，旧正文可追溯）。
  const revisionsFile = path.join(store.dir, "page-revisions.jsonl");
  for (const { map, pages } of maps) {
    for (const [id, updated] of changed.get(map) ?? []) {
      const previous = pages.get(id);
      try {
        fs.appendFileSync(
          revisionsFile,
          `${JSON.stringify({
            type: "page_revised",
            pageId: id,
            revision: previous.revision,
            title: previous.title,
            body: previous.body,
            status: previous.status,
            at: updated.updatedAt,
          })}\n`,
          { mode: 0o600 },
        );
      } catch {
        // 修订记录是旁路：写不进去不影响迁移本身。
      }
    }
  }

  const publishedUpdates = changed.get("published");
  const draftUpdates = changed.get("draft");
  const rejectedUpdates = changed.get("rejected");
  const allIds = new Set([...publishedUpdates.keys(), ...draftUpdates.keys(), ...rejectedUpdates.keys()]);
  for (const id of allIds) {
    const pub = publishedUpdates.get(id);
    const rej = rejectedUpdates.get(id);
    const dra = draftUpdates.get(id);
    if (pub) store.appendPageEvent("page_published", pub, { at: pub.updatedAt });
    // published 事件会清掉同 id 的 rejected/draft；有则按最新内容补回，避免迁移吞掉草稿或驳回态。
    if (rej) store.appendPageEvent("page_rejected", rej, { at: rej.updatedAt });
    else if (pub && store.rejectedPages.get(id)) {
      const keep = store.rejectedPages.get(id);
      store.appendPageEvent("page_rejected", keep, { at: keep.updatedAt ?? pub.updatedAt });
    }
    if (dra) store.appendPageEvent("page_drafted", dra, { at: dra.updatedAt });
    else if (store.draftPages.get(id) && (pub || rej)) {
      const keep = store.draftPages.get(id);
      store.appendPageEvent("page_drafted", keep, { at: keep.updatedAt ?? localIso(store.now()) });
    }
    const active = store.draftPages.get(id) ?? store.publishedPages.get(id) ?? store.rejectedPages.get(id) ?? null;
    if (active) syncPageFile(store, active, { force: false });
  }
  return { dryRun: false, assetsDir, copied, updated: plans, warnings };
}

function listFilesRecursive(dir, relBase = "") {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(abs, rel));
    else if (entry.isFile()) out.push({ rel, abs });
  }
  return out;
}

function pruneEmptyDirs(dir, keepRoot = true) {
  if (!fs.existsSync(dir)) return;
  const walk = (abs) => {
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === EXPORT_TRASH) continue;
      const child = path.join(abs, entry.name);
      walk(child);
      try {
        if (fs.readdirSync(child).length === 0) fs.rmdirSync(child);
      } catch {
        // 删除空目录失败不打断清理
      }
    }
  };
  walk(dir);
  if (!keepRoot) {
    try {
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch {
      // ignore
    }
  }
}

/**
 * 清理旧知识库目录里的插件导出产物：只删除 manifest 哈希一致的受管页面与可识别的根文件/卡片/配图副本；
 * 用户手改或未识别的文件保留并汇报冲突；`.trash-export` 备份保留；空目录收掉。
 */
export function cleanupArtifactsDir(oldDir, { sourceAssetsDir = null } = {}) {
  const base = path.resolve(String(oldDir ?? ""));
  const result = { dir: base, removed: [], conflicts: [], kept: [], backupKept: false };
  if (!oldDir || !fs.existsSync(base)) return result;
  const sourceHashes = new Set();
  if (sourceAssetsDir && fs.existsSync(sourceAssetsDir)) {
    for (const item of listFilesRecursive(sourceAssetsDir)) {
      try {
        sourceHashes.add(bufferHash(fs.readFileSync(item.abs)));
      } catch {
        // ignore unreadable asset
      }
    }
  }
  const conflictSet = new Set();
  const removeRel = (abs, rel) => {
    try {
      if (fs.existsSync(abs)) {
        fs.unlinkSync(abs);
        result.removed.push(rel);
      }
    } catch (error) {
      result.conflicts.push({ path: rel, reason: "remove-failed", message: error.message });
      conflictSet.add(rel);
    }
  };
  const manifest = readExportManifest(base);
  for (const [rel, entry] of Object.entries(manifest.files ?? {})) {
    const abs = path.join(base, ...rel.split("/"));
    if (!fs.existsSync(abs)) continue;
    let diskHash = null;
    try {
      diskHash = fileHash(fs.readFileSync(abs, "utf8"));
    } catch {
      diskHash = null;
    }
    if (entry && entry.hash === diskHash) removeRel(abs, rel);
    else {
      conflictSet.add(rel);
      result.conflicts.push({ path: rel, reason: "modified" });
    }
  }
  const rootFiles = [
    ["index.md", (text) => text.includes("source: continue-learning")],
    ["log.md", (text) => {
      const lines = text.split("\n").map((line) => line.trimEnd()).filter(Boolean);
      return lines.length > 0 && lines.every((line) => line === "# Log" || /^- \d{4}-\d{2}-\d{2}T[^\n]*· (?:export|page) · \[\[[^\]]+\]\].*$/.test(line));
    }],
    ["graph.md", (text) => text.includes("type: mindmap") && text.includes("x-cl-graph: mermaid-flowchart")],
  ];
  for (const [name, isGenerated] of rootFiles) {
    const abs = path.join(base, name);
    if (!fs.existsSync(abs)) continue;
    try {
      if (isGenerated(fs.readFileSync(abs, "utf8"))) removeRel(abs, name);
    } catch {
      // ignore
    }
  }
  if (fs.existsSync(manifestPath(base))) removeRel(manifestPath(base), EXPORT_MANIFEST);
  for (const cardDirName of [".cards", "cards"]) {
    const cardDir = path.join(base, cardDirName);
    for (const item of listFilesRecursive(cardDir)) {
      const rel = `${cardDirName}/${item.rel}`;
      if (conflictSet.has(rel)) continue;
      try {
        const text = fs.readFileSync(item.abs, "utf8");
        if (/^x-cl-card:/m.test(text)) removeRel(item.abs, rel);
      } catch {
        // ignore
      }
    }
  }
  const assetsDir = path.join(base, PAGE_ASSETS_DIR);
  for (const item of listFilesRecursive(assetsDir)) {
    const rel = `${PAGE_ASSETS_DIR}/${item.rel}`;
    if (conflictSet.has(rel)) continue;
    try {
      if (sourceHashes.size && sourceHashes.has(bufferHash(fs.readFileSync(item.abs)))) removeRel(item.abs, rel);
    } catch {
      // ignore
    }
  }
  for (const bucket of Object.values(BUCKETS)) {
    const bucketDir = path.join(base, bucket);
    for (const item of listFilesRecursive(bucketDir)) {
      const rel = `${bucket}/${item.rel}`;
      if (conflictSet.has(rel)) continue;
      if (!item.rel.endsWith(".md")) continue;
      try {
        const text = fs.readFileSync(item.abs, "utf8");
        if (/^---\n[\s\S]*?\nsource: continue-learning\n---/.test(text)) removeRel(item.abs, rel);
      } catch {
        // ignore
      }
    }
  }
  pruneEmptyDirs(base, true);
  const trashDir = path.join(base, EXPORT_TRASH);
  result.backupKept = fs.existsSync(trashDir);
  for (const item of listFilesRecursive(base)) {
    if (item.rel === EXPORT_TRASH || item.rel.startsWith(`${EXPORT_TRASH}/`)) continue;
    result.kept.push(item.rel);
  }
  return result;
}

/**
 * 改知识库目录后的迁移收尾：把已发布页重新导出到新目录，然后清理旧目录插件产物。
 * @returns {{from:string,to:string|null,exported:number|null,cleanup:object}|null}
 */
export function migrateArtifactsDir(store, previousDir) {
  if (!previousDir) return null;
  const previous = path.resolve(previousDir);
  const next = store.artifactsDir ? path.resolve(store.artifactsDir) : null;
  if (next && next === previous) return null;
  let exported = null;
  if (next && !store.config?.readOnly) {
    try {
      const summary = exportPages(store, { dir: next, merge: true, force: false, prune: true });
      exported = summary.pages ?? 0;
    } catch (error) {
      store.warnings.push({ code: "W_SYNC", message: `新知识库目录导出失败：${error.message}` });
    }
  }
  const cleanup = cleanupArtifactsDir(previous, { sourceAssetsDir: pageAssetsSourceDir(store) });
  return { from: previous, to: next, exported, cleanup };
}

export function parseLinks(body) {
  const out = [];
  // 围栏代码块与行内代码里的 [[...]] 是示例文本，不算链接（BUG-99）。
  const text = String(body ?? "").replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ");
  for (const match of text.matchAll(WIKILINK)) {
    const slug = normalizeLink(match[1]);
    if (slug && !out.includes(slug)) out.push(slug);
  }
  return out;
}

/**
 * 只读派生：从 Markdown 正文取一段纯文本摘要，给列表和线索预览用，不改正文。
 * 去掉常见排版标记、压缩空白，按字符（非 UTF-16 单元）截断并加省略号。
 * @param {string} markdown
 * @param {number} [max]
 * @returns {string}
 */
function markdownPlainText(markdown) {
  let text = String(markdown ?? "").replace(/\r\n/g, "\n");
  text = text.replace(/```[\s\S]*?```/g, " ").replace(/`([^`\n]*)`/g, "$1");
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  text = text.replace(WIKILINK, "$1");
  text = text.replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/gm, "");
  text = text.replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, " ");
  text = text.replace(/[*_~]{1,3}/g, "").replace(/<[^>]+>/g, " ").replace(/\|/g, " ");
  return text.replace(/\s+/g, " ").trim();
}

export function plainTextExcerpt(markdown, max = 96) {
  const text = markdownPlainText(markdown);
  const limit = Math.max(1, Math.min(500, Number.isFinite(Number(max)) ? Math.trunc(Number(max)) : 96));
  const chars = Array.from(text);
  if (chars.length <= limit) return text;
  return chars.slice(0, limit - 1).join("").trimEnd() + "…";
}

/**
 * 只读派生：每个正式 [[slug]] 首次出现位置前后的纯文本窗口（总长约 180 字，含省略号）。
 * 围栏/行内代码里的示例不算；别名优先；titles 只把裸 slug 的显示文字换成可读标题，不做标题→slug 解析。
 * @param {string} body
 * @param {Map<string,string>|Record<string,string>|null} [titles]
 * @returns {Record<string,string>}
 */
export function linkContexts(body, titles = null) {
  const original = String(body ?? "").replace(/\r\n/g, "\n");
  const text = original.replace(/```[\s\S]*?```/g, (m) => " ".repeat(m.length)).replace(/`[^`\n]*`/g, (m) => " ".repeat(m.length));
  const marker = ["\uE000", "\uE001", "\uE002"].find((ch) => !original.includes(ch));
  const out = {};
  const pattern = /\[\[([^\]|#]{1,80})(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;
  for (const match of text.matchAll(pattern)) {
    const raw = String(match[1] ?? "").trim();
    const slug = normalizeLink(raw);
    if (!slug || Object.prototype.hasOwnProperty.call(out, slug)) continue;
    const at = match.index ?? 0;
    const lineStart = original.lastIndexOf("\n", at - 1) + 1;
    const lineEndRaw = original.indexOf("\n", at);
    const lineEnd = lineEndRaw === -1 ? original.length : lineEndRaw;
    const rawLine = original.slice(lineStart, lineEnd);
    const maskedLine = text.slice(lineStart, lineEnd);
    const label = match[2] ? String(match[2]).trim() : "";
    const replacement = label || (titles instanceof Map ? titles.get(slug) : titles?.[slug]) || raw;
    const relative = at - lineStart;
    // 把同一行的其它显式链接也显示成别名或可读标题；只对目标链接留定位标记。
    const lineLinks = [...maskedLine.matchAll(new RegExp(pattern.source, "g"))].map((item) => {
      const itemRaw = String(item[1] ?? "").trim();
      const itemSlug = normalizeLink(itemRaw);
      const itemLabel = String(item[2] ?? "").trim();
      return {
        index: item.index ?? 0,
        length: item[0].length,
        display: itemLabel || (titles instanceof Map ? titles.get(itemSlug) : titles?.[itemSlug]) || itemRaw,
      };
    });
    const renderLine = (targetText) => {
      let built = "";
      let cursor = 0;
      for (const link of lineLinks) {
        built += rawLine.slice(cursor, link.index);
        built += link.index === relative ? targetText : link.display;
        cursor = link.index + link.length;
      }
      return built + rawLine.slice(cursor);
    };
    if (!marker) {
      // 私有区标记极罕见；正文真占满时退回原口径，仍不改原文或链接解析。
      const excerpt = plainTextExcerpt(renderLine(replacement), 180);
      if (excerpt) out[slug] = excerpt;
      continue;
    }
    const markedLine = renderLine(marker);
    const markedChars = Array.from(markdownPlainText(markedLine));
    const markerAt = markedChars.indexOf(marker);
    const display = Array.from(markdownPlainText(replacement));
    if (markerAt < 0 || !display.length) {
      const excerpt = plainTextExcerpt(renderLine(replacement), 180);
      if (excerpt) out[slug] = excerpt;
      continue;
    }
    const full = [...markedChars.slice(0, markerAt), ...display, ...markedChars.slice(markerAt + 1)];
    const linkStart = markerAt;
    const linkEnd = markerAt + display.length;
    const limit = 180;
    let excerpt;
    if (full.length <= limit) {
      excerpt = full.join("").trim();
    } else {
      const inner = limit - 2;
      const from = linkEnd - linkStart > inner
        ? linkStart
        : Math.max(0, Math.min(full.length - inner, Math.floor((linkStart + linkEnd) / 2) - Math.floor(inner / 2)));
      const to = Math.min(full.length, from + inner);
      excerpt = `${from > 0 ? "…" : ""}${full.slice(from, to).join("").trim()}${to < full.length ? "…" : ""}`;
    }
    if (excerpt) out[slug] = excerpt;
  }
  return out;
}

/** 把 [[链接文本]] 归一成 slug（小写 kebab）；中文会归一为空，由调用方决定是否保留原 slug。 */
function normalizeLink(text) {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** 已发布页索引：单工作区下按 slug 解析全部已发布页。 */
export function pageLinkIndex(store) {
  const index = new Map();
  for (const page of store.publishedPages.values()) {
    if (!index.has(page.slug)) index.set(page.slug, page);
  }
  return index;
}

/** 解析链接：同 project 已发布页优先；未解析保留 slug。 */
export function resolveLinks(store, page, index = null) {
  const slugs = parseLinks(page.body);
  const pool = index ?? pageLinkIndex(store);
  return slugs.map((slug) => {
    const target = pool.get(slug) ?? null;
    return { slug, pageId: target?.id ?? null, title: target?.title ?? null };
  });
}

/** 反向链接：哪些已发布页正文里出现了指向本页 slug 的 [[链接]]。 */
export function backlinks(store, page) {
  const pool = [...store.publishedPages.values()];
  return pool
    .filter((other) => other.id !== page.id)
    .filter((other) => parseLinks(other.body).includes(page.slug))
    .map((other) => ({ id: other.id, slug: other.slug, title: other.title }));
}

/** 关联卡在页面最后一次更新后是否被改过（只提示，不回写正文）。 */
export function cardsChangedSince(store, page) {
  return (page.cardIds ?? []).some((cardId) => {
    const card = store.getCard(cardId);
    return card && String(card.updatedAt ?? "") > String(page.updatedAt ?? "");
  });
}

/**
 * 合并候选（M4，只读）：同项目已发布页标题相似度 ≥ 阈值，或存在互链。
 * 相似度用字符 2-gram 的 Jaccard 近似（中文友好）。
 */
export function mergeCandidates(store, { project, minScore = 0.5, limit = 5 } = {}) {
  const pages = [...store.publishedPages.values()].filter((page) => pageInProject(page, project));
  const grams = (text) => {
    const clean = String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    const set = new Set();
    for (let i = 0; i < clean.length - 1; i += 1) set.add(clean.slice(i, i + 2));
    return set;
  };
  const score = (a, b) => {
    const ga = grams(a);
    const gb = grams(b);
    if (!ga.size || !gb.size) return 0;
    let common = 0;
    for (const item of ga) if (gb.has(item)) common += 1;
    return common / Math.min(ga.size, gb.size);
  };
  const pairs = [];
  for (let i = 0; i < pages.length; i += 1) {
    for (let j = i + 1; j < pages.length; j += 1) {
      const a = pages[i];
      const b = pages[j];
      if ((a.mergedFrom ?? []).includes(b.id) || (b.mergedFrom ?? []).includes(a.id)) continue;
      const s = score(a.title, b.title);
      if (s >= minScore) {
        pairs.push({
          a: { id: a.id, slug: a.slug, title: a.title },
          b: { id: b.id, slug: b.slug, title: b.title },
          score: Math.round(s * 100) / 100,
        });
      }
    }
  }
  return pairs.sort((x, y) => y.score - x.score).slice(0, limit);
}

/**
 * 页面导出到工作区（M4）：Markdown 快照 + frontmatter + 关联卡摘要；只读导出，不回写。
 * 目标目录必须为空或不存在。
 */
/**
 * 页面健康检查（只读，M5）：孤儿页、断链、长期未更新页、孤儿卡。
 * @param {import("./store.mjs").Store} store
 * @param {{project?: string|null, staleDays?: number, now?: Date, limit?: number}} [opts]
 */
export function pageHealth(store, opts = {}) {
  const project = opts.project ?? null;
  const staleDays = Math.max(1, opts.staleDays ?? 30);
  const now = opts.now ?? store.now();
  const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
  const inScope = (page) => pageInProject(page, project);
  const pages = [...store.publishedPages.values()].filter(inScope);
  const linkIndex = pageLinkIndex(store);
  const resolvedByPage = new Map();
  const refCount = new Map();
  for (const page of pages) {
    const resolved = resolveLinks(store, page, linkIndex);
    resolvedByPage.set(page.id, resolved);
    for (const link of resolved) refCount.set(link.slug, (refCount.get(link.slug) ?? 0) + 1);
  }
  const orphans = [];
  const stale = [];
  const broken = new Map();
  for (const page of pages) {
    if (!(page.cardIds ?? []).length && !refCount.has(page.slug)) {
      orphans.push({ id: page.id, slug: page.slug, title: page.title, updatedAt: page.updatedAt });
    }
    for (const link of resolvedByPage.get(page.id) ?? []) {
      if (link.pageId) continue;
      const key = `${page.id}:${link.slug}`;
      if (!broken.has(key)) {
        broken.set(key, { from: { id: page.id, slug: page.slug, title: page.title }, slug: link.slug });
      }
    }
    if (now.getTime() - new Date(page.updatedAt ?? 0).getTime() > staleDays * 86400000) {
      stale.push({ id: page.id, slug: page.slug, title: page.title, updatedAt: page.updatedAt });
    }
  }
  const referenced = new Set(pages.flatMap((page) => page.cardIds ?? []));
  const orphanCards = store
    .listCards()
    .filter((card) => projectMatches(card.project, project))
    .filter((card) => !referenced.has(card.id))
    .map((card) => ({ id: card.id, front: String(card.front ?? "").slice(0, 60), project: card.project, state: card.state }));
  const drafts = [...store.draftPages.values()].filter(inScope).length;
  const brokenList = [...broken.values()];
  const projection = projectionHealth(store, { project, pages, limit });
  const totals = {
    pages: pages.length,
    orphanPages: orphans.length,
    brokenLinks: brokenList.length,
    stalePages: stale.length,
    orphanCards: orphanCards.length,
    drafts,
    projectionMissing: projection.counts.missing,
    projectionStale: projection.counts.stale,
    projectionOutdated: projection.counts.outdated,
    projectionRootMissing: projection.rootMissing.length,
  };
  // 健康提醒的权威全量：不含待审草稿（草稿单列），包含全部健康问题与磁盘投影问题（含根脚手架缺失）。
  totals.problems = totals.orphanPages + totals.brokenLinks + totals.stalePages + totals.orphanCards
    + totals.projectionMissing + totals.projectionStale + totals.projectionOutdated + totals.projectionRootMissing;
  return {
    totals,
    orphanPages: orphans.slice(0, limit),
    brokenLinks: brokenList.slice(0, limit),
    stalePages: stale.slice(0, limit),
    orphanCards: orphanCards.slice(0, limit),
    projection: {
      missing: projection.missing,
      stale: projection.stale,
      outdated: projection.outdated,
      rootMissing: projection.rootMissing,
    },
    truncated:
      [orphans, brokenList, stale, orphanCards].some((list) => list.length > limit) || projection.truncated,
  };
}

/**
 * 单篇已发布页的健康上下文（只读）：沿用全库检查的判定口径，只取这一页的结果。
 * 用于详情进入「关系图 / 健康」时继续围绕同一篇页解释，而不是只看全库统计。
 * @param {import("./store.mjs").Store} store
 * @param {object|string} pageOrId 已发布页对象，或页面 id / slug
 * @param {{staleDays?: number, now?: Date}} [opts]
 */
export function pageHealthForPage(store, pageOrId, opts = {}) {
  const published = [...store.publishedPages.values()];
  const target = typeof pageOrId === "string"
    ? published.find((page) => page.id === pageOrId) ?? published.find((page) => page.slug === pageOrId) ?? null
    : pageOrId && store.publishedPages.get(pageOrId.id) ? store.publishedPages.get(pageOrId.id) : null;
  if (!target) return null;
  const staleDays = Math.max(1, opts.staleDays ?? 30);
  const now = opts.now ?? store.now();
  const linkIndex = pageLinkIndex(store);
  const otherPages = published.filter((page) => page.id !== target.id);
  const resolvedByOther = new Map(otherPages.map((page) => [page.id, resolveLinks(store, page, linkIndex)]));
  const referencedByOthers = [...resolvedByOther.values()].some((resolved) => resolved.some((link) => link.pageId === target.id));
  const resolved = resolveLinks(store, target, linkIndex);
  const brokenLinks = [...new Set(resolved.filter((link) => !link.pageId).map((link) => link.slug))];
  // 与全库 pageHealth 的 refCount 同口径（含正文里指向自身的已解析链接）。
  const referencedByAny = referencedByOthers || resolved.some((link) => link.pageId === target.id);
  const orphan = !(target.cardIds ?? []).length && !referencedByAny;
  const ageMs = now.getTime() - new Date(target.updatedAt ?? 0).getTime();
  const stale = Number.isFinite(ageMs) && ageMs > staleDays * 86400000;
  const pageProject = opts.project ?? null;
  const scoped = published.filter((page) => pageInProject(page, pageProject));
  const enabled = Boolean(store.artifactsDir && fs.existsSync(store.artifactsDir));
  let projection = { state: "disabled", path: null, reason: null };
  if (enabled) {
    const full = projectionHealth(store, { pages: scoped, limit: 1, full: true });
    const expectedPath = `${syncBucket(target)}/${target.slug}.md`;
    const missing = full.missing.find((row) => row.slug === target.slug);
    const outdated = full.outdated.find((row) => row.slug === target.slug);
    if (missing) projection = { state: "missing", path: missing.path ?? expectedPath, reason: null };
    else if (outdated) projection = { state: "outdated", path: outdated.path ?? expectedPath, reason: outdated.reason ?? null };
    else projection = { state: "synced", path: expectedPath, reason: null };
  }
  const outgoing = resolved.filter((link) => link.pageId && link.slug !== target.slug).length;
  const incoming = [...resolvedByOther.values()].filter((rows) => rows.some((link) => link.pageId === target.id)).length;
  const problemCount = (orphan ? 1 : 0) + brokenLinks.length + (stale ? 1 : 0) + (projection.state === "missing" || projection.state === "outdated" ? 1 : 0);
  return {
    published: true,
    id: target.id,
    slug: target.slug,
    title: target.title ?? target.slug,
    updatedAt: target.updatedAt ?? null,
    staleDays,
    orphan,
    brokenLinks,
    stale,
    projection,
    counts: { outgoing, incoming, cards: (target.cardIds ?? []).length, hasDraft: store.draftPages.has(target.id) },
    problemCount,
  };
}

const PROJECTION_IMAGE = /\.(?:svg|png|jpe?g|gif|webp)$/i;

function listProjectionBucketFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const walk = (abs, rel) => {
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const childAbs = path.join(abs, entry.name);
      const childRel = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(childAbs, childRel);
      else if (entry.isFile()) out.push({ rel: childRel, abs: childAbs });
    }
  };
  for (const bucket of Object.values(BUCKETS)) {
    const abs = path.join(dir, bucket);
    if (fs.existsSync(abs)) walk(abs, bucket);
  }
  return out;
}

function listBucketImageFiles(dir) {
  return listProjectionBucketFiles(dir)
    .map((file) => file.rel)
    .filter((rel) => PROJECTION_IMAGE.test(rel));
}

function listLegacyCardFiles(target) {
  const dir = path.join(target, "cards");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (abs, rel) => {
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const childAbs = path.join(abs, entry.name);
      const childRel = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(childAbs, childRel);
      else if (entry.isFile()) out.push(childRel);
    }
  };
  walk(dir, "cards");
  return out;
}

function trashProjectionFile(target, rel, stamp) {
  const abs = path.join(target, ...rel.split("/"));
  if (!fs.existsSync(abs)) return null;
  const trash = path.join(target, EXPORT_TRASH, stamp, ...rel.split("/"));
  fs.mkdirSync(path.dirname(trash), { recursive: true, mode: 0o700 });
  try {
    fs.renameSync(abs, trash);
  } catch {
    fs.copyFileSync(abs, trash);
    fs.unlinkSync(abs);
  }
  return path.relative(target, trash).split(path.sep).join("/");
}

/** 磁盘投影健康：缺失文件、旧版本/被改文件、已删/取消发布页残留、根脚手架缺失。 */
function projectionHealth(store, { pages, limit, full = false }) {
  const base = store.artifactsDir || null;
  if (!base || !fs.existsSync(base)) {
    return {
      missing: [],
      stale: [],
      outdated: [],
      rootMissing: [],
      counts: { missing: 0, stale: 0, outdated: 0 },
      truncated: false,
    };
  }
  const manifest = readExportManifest(base);
  const expected = new Map(pages.map((page) => [`${syncBucket(page)}/${page.slug}.md`, page]));
  // 已草稿/已发布的全部页面都算合法投影（避免把未发布草稿当残留），但判定只对当前范围页面对齐。
  const activeRels = new Set(
    [...store.publishedPages.values(), ...store.draftPages.values()].map((page) => `${syncBucket(page)}/${page.slug}.md`),
  );
  const missing = [];
  const outdated = [];
  const stale = [];
  for (const [rel, page] of expected) {
    const abs = path.join(base, ...rel.split("/"));
    if (!fs.existsSync(abs)) {
      missing.push({ slug: page.slug, title: page.title, path: rel, revision: page.revision ?? 0 });
      continue;
    }
    const hash = fileHash(fs.readFileSync(abs, "utf8"));
    const entry = manifest.files[rel];
    if (!entry || entry.pageId !== page.id || entry.hash !== hash) {
      outdated.push({
        slug: page.slug,
        title: page.title,
        path: rel,
        revision: page.revision ?? 0,
        reason: !entry ? "unmanifested" : entry.hash !== hash ? "file-modified" : "page-changed",
      });
    }
  }
  const rootMissing = [];
  for (const file of ["index.md", "log.md", "graph.md"]) {
    if (!fs.existsSync(path.join(base, file))) rootMissing.push(file);
  }
  if (!fs.existsSync(path.join(base, ".cards"))) rootMissing.push(".cards/");
  for (const file of listProjectionBucketFiles(base)) {
    const name = path.basename(file.rel);
    if (!name.endsWith(".md")) {
      if (PROJECTION_IMAGE.test(name)) stale.push({ path: file.rel, slug: name, inManifest: false, legacyAsset: true });
      continue;
    }
    if (name === "index.md" || name === "_template.md") continue;
    if (activeRels.has(file.rel) || expected.has(file.rel)) continue;
    stale.push({ path: file.rel, slug: name.replace(/\.md$/, ""), inManifest: Boolean(manifest.files[file.rel]) });
  }
  const truncated = missing.length > limit || stale.length > limit || outdated.length > limit;
  return {
    missing: full ? missing : missing.slice(0, limit),
    stale: full ? stale : stale.slice(0, limit),
    outdated: full ? outdated : outdated.slice(0, limit),
    rootMissing,
    counts: { missing: missing.length, stale: stale.length, outdated: outdated.length },
    truncated,
  };
}

/** 页面图文质量轻量检查（只提示，不阻断写入）。 */
export function pageQuality(page) {
  const body = String(page?.body ?? "");
  const images =
    (body.match(/!\[[^\]]*\]\([^)]+\)/g) ?? []).length + (body.match(/<svg\b/gi) ?? []).length;
  const pythonBlocks = (body.match(/```python\b/gi) ?? []).length;
  const headings = (body.match(/^#{2,3}\s+.+/gm) ?? []).length;
  const warnings = [];
  if (!images) warnings.push("缺少自解释图示：建议至少配一张 SVG/PNG 图（工作区图片 ![](.continue-learning/assets/x.svg) 或内嵌 SVG）");
  if (headings >= 2 && images === 1) warnings.push("要点较多但只有 1 张图：建议每个小点配小图示");
  return { images, pythonBlocks, headings, warnings };
}

/**
 * 增量阅读（M5，写草稿）：把一段摘录追加到页面的最新草稿修订。
 * 页面不存在时新建草稿；只追加、不改已发布版本；发布仍走 cl_page_review。
 * @param {import("./store.mjs").Store} store
 * @param {{id?: string, slug?: string, title?: string, project?: string|null, excerpt: string, source?: string, tags?: string[]}} input
 */
export function addReading(store, input = {}) {
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未追加摘录");
  const excerpt = assertText(input.excerpt, "excerpt", 20000);
  const source = input.source ? String(input.source).slice(0, 300) : null;
  let page = null;
  try {
    if (input.id) page = getPage(store, { id: input.id });
    else if (input.slug) page = getPage(store, { slug: input.slug, project: input.project ?? undefined });
  } catch (error) {
    if (error?.code !== ERROR_CODES.NOT_FOUND) throw error;
  }
  const project = page
    ? (input.project === undefined ? undefined : projectForWrite(input.project))
    : projectForWrite(input.project);
  const quoted = excerpt.trim().split("\n").map((line) => `> ${line}`).join("\n");
  const block = source ? `${quoted}\n\n— 摘录自：${source}` : quoted;
  const body = [page?.body ?? "", block].filter(Boolean).join("\n\n");
  const fallbackSlug = `reading-${Date.now().toString(36).slice(-6)}`;
  const saved = draftPage(store, {
    id: page?.id,
    slug: page?.slug ?? input.slug ?? (!slugify(input.title ?? "") ? fallbackSlug : undefined),
    title: page?.title ?? input.title ?? "阅读笔记",
    kind: page?.kind ?? "concept",
    body,
    project,
    tags: page?.tags ?? input.tags ?? [],
    cardIds: page?.cardIds,
    sources: page?.sources,
  });
  return {
    id: saved.id,
    slug: saved.slug,
    title: saved.title,
    status: "draft",
    revision: saved.revision,
    source,
    excerptChars: excerpt.length,
  };
}

/** 把写出的页面追加进知识库根 log.md（只追加，不覆盖）；返回写出的相对路径。 */
function appendExportLog(target, written) {
  if (!written.length) return null;
  const logFile = path.join(target, "log.md");
  let prefix = "";
  if (!fs.existsSync(logFile)) prefix = "# Log\n\n";
  else {
    const existingLog = fs.readFileSync(logFile, "utf8");
    if (existingLog && !existingLog.endsWith("\n")) prefix = "\n";
  }
  const nowIso = new Date().toISOString();
  const lines = written.map((item) => `- ${nowIso} · export · [[${item.slug}]] · r${item.revision ?? 0}`).join("\n");
  fs.appendFileSync(logFile, `${prefix}${lines}\n`, { mode: 0o600 });
  return "log.md";
}

/** 根 index 的标题只用可读范围名：当前工作区哨兵映射为目录名，旧标签保留为历史来源。 */
function indexScopeProject(project, pages, workspaceName = "default") {
  const names = pages.map((page) => visibleProjectName(page.project, workspaceName)).filter(Boolean);
  if (names.length > 0) {
    return names.every((name) => name === names[0]) ? names[0] : (cleanText(workspaceName) || "default");
  }
  return visibleProjectName(project, workspaceName) ?? (cleanText(workspaceName) || "default");
}

/** 知识库根 index.md：按当前项目范围的全部已发布页生成（单页导出也维护同一口径）。 */
function writeBundleIndex(target, manifest, project, pages, workspaceName = "default") {
  const scopeProject = indexScopeProject(project, pages, workspaceName);
  const indexSig = JSON.stringify([
    scopeProject,
    pages.map((page) => [page.slug, page.title ?? "", page.kind ?? "concept"]),
  ]);
  const indexFile = path.join(target, "index.md");
  if (!fs.existsSync(indexFile) || manifest.indexSig !== indexSig) {
    const nowIso = new Date().toISOString();
    const index = [
      "---",
      'okf_version: "0.3"',
      `title: ${JSON.stringify(scopeProject ?? "continue-learning")}`,
      "source: continue-learning",
      `generated: ${nowIso}`,
      "---",
      "",
      "# 知识库索引",
      "",
      ...pages.map((page) => `- [[${page.slug}]]${page.title ? ` — ${page.title}` : ""}`),
      "",
    ].join("\n");
    fs.writeFileSync(indexFile, index, { mode: 0o600 });
    manifest.indexSig = indexSig;
    return "index.md";
  }
  return null;
}

/** 知识库根 graph.md：按当前项目范围与分组粒度重算，内容不变不重写。 */
function writeBundleGraph(store, { target, project, by }) {
  const graphFile = path.join(target, "graph.md");
  const graphText = graphMindmap(store, { project, by });
  if (!fs.existsSync(graphFile) || fs.readFileSync(graphFile, "utf8") !== graphText) {
    fs.writeFileSync(graphFile, graphText, { mode: 0o600 });
    return "graph.md";
  }
  return null;
}

/** 知识库隐藏 .cards/：与整包导出同一套卡片证据格式；隐藏目录避免进 Obsidian 图谱。返回本次写出的文件。 */
function writeBundleCards(store, { target, project }) {
  const cardDir = path.join(target, ".cards");
  fs.mkdirSync(cardDir, { recursive: true, mode: 0o700 });
  const writtenFiles = [];
  for (const card of store.cards?.values?.() ?? []) {
    if (!projectMatches(card.project, project)) continue;
    const file = path.join(cardDir, cardExportFileName(card));
    const content = cardExportMarkdown(card);
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) continue;
    fs.writeFileSync(file, content, { mode: 0o600 });
    writtenFiles.push(path.relative(target, file).split(path.sep).join("/"));
  }
  return writtenFiles;
}

/**
 * 知识库导出的统一执行器：整包导出与单页导出共用页面渲染、manifest 冲突管理、
 * 根 index/log/graph 与 .cards 维护，保证单页导出是知识库导出的一个子集。
 * `pages` 是本次写入的页面；`rootPages` 是用于根 index 的当前范围全部已发布页。
 */
function exportBundle(store, { dir, project, pages, rootPages, split = true, merge = false, force = false, prune = true, by = "page" }) {
  if (!dir) fail(ERROR_CODES.VALIDATE, "dir 必填（导出到哪个目录）");
  const target = path.resolve(dir);
  if (!merge && fs.existsSync(target) && fs.readdirSync(target).length > 0) {
    fail(ERROR_CODES.VALIDATE, "目标目录必须为空或不存在，避免覆盖已有文件；知识库目录请用 merge 模式");
  }
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  const manifest = readExportManifest(target);
  const manifestFile = manifestPath(target);
  const hadManifest = fs.existsSync(manifestFile);
  const manifestState = () => JSON.stringify({ indexSig: manifest.indexSig ?? null, files: manifest.files });
  const beforeManifest = manifestState();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const written = [];
  const skipped = [];
  const conflicts = [];
  const removed = [];
  const expected = new Set();
  // 附属文件的真实写盘记录（根 index/log/graph、assets 图片、.cards 与 manifest）：
  // 页面全部跳过时仍可能有这些写入，panelHint 不能只凭 pages/conflicts/removed 判断空跑。
  const bundleFiles = new Set();
  const trackBundleFile = (rel) => {
    if (rel) bundleFiles.add(rel);
  };
  for (const page of pages) {
    // 统一知识包结构：页面按桶分文件（目录即结构），与单页投影/导出同一套口径与渲染。
    const bucket = split ? syncBucket(page) : null;
    const dirPath = bucket ? path.join(target, bucket) : target;
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
    const rel = bucket ? `${bucket}/${page.slug}.md` : `${page.slug}.md`;
    expected.add(rel);
    const content = renderObsidianPage(store, page, {
      targetDir: path.join(target, "assets"),
      linkPrefix: bucket ? "../assets" : "assets",
      onAssetWrite: (file) => trackBundleFile(path.relative(target, file).split(path.sep).join("/")),
    });
    const result = writeManagedPage({ target, rel, content, page, manifest, force, stamp, workspaceName: store.workspaceName });
    if (result.status === "skipped") {
      skipped.push(page.slug);
      continue;
    }
    if (result.status === "conflict") {
      skipped.push(page.slug);
      conflicts.push({
        slug: page.slug,
        path: rel,
        reason: result.reason,
        backup: result.backup ? path.relative(target, result.backup).split(path.sep).join("/") : null,
      });
      continue;
    }
    if (merge && bucket) appendIndexEntry(target, bucket, page);
    written.push({ slug: page.slug, file: result.file, revision: page.revision ?? 0 });
  }
  if (merge && prune !== false) {
    // 仍在草稿中的页面投影属于有效投影（健康检查也按活跃页算），整包导出不回收。
    const activeDraftRels = new Set(
      [...store.draftPages.values()]
        .filter((page) => projectMatches(page.project, project))
        .map((page) => `${syncBucket(page)}/${page.slug}.md`),
    );
    for (const [rel, entry] of Object.entries({ ...manifest.files })) {
      if (expected.has(rel) || activeDraftRels.has(rel)) continue;
      if (!projectMatches(entry.project, project)) continue;
      const abs = path.join(target, ...rel.split("/"));
      if (fs.existsSync(abs)) {
        const to = trashProjectionFile(target, rel, stamp);
        removed.push({
          slug: entry.slug ?? null,
          path: rel,
          to,
        });
      }
      delete manifest.files[rel];
    }
    // 旧版投影把图片复制在桶目录里：统一迁移到根 assets/ 后，将桶内残留图片与旧 cards/ 归档。
    for (const rel of listBucketImageFiles(target)) {
      const to = trashProjectionFile(target, rel, stamp);
      if (to) removed.push({ slug: null, path: rel, to, kind: "legacy-image" });
    }
    for (const rel of listLegacyCardFiles(target)) {
      const to = trashProjectionFile(target, rel, stamp);
      if (to) removed.push({ slug: null, path: rel, to, kind: "legacy-card" });
    }
    const legacyCardsDir = path.join(target, "cards");
    if (fs.existsSync(legacyCardsDir)) {
      try { fs.rmSync(legacyCardsDir, { recursive: true, force: true }); } catch { /* 保留现场，下次再清 */ }
    }
  }
  trackBundleFile(writeBundleIndex(target, manifest, project, rootPages, store.workspaceName));
  trackBundleFile(appendExportLog(target, written));
  trackBundleFile(writeBundleGraph(store, { target, project, by }));
  for (const file of writeBundleCards(store, { target, project })) trackBundleFile(file);
  if (!hadManifest || manifestState() !== beforeManifest) {
    saveExportManifest(target, manifest);
    trackBundleFile(EXPORT_MANIFEST);
  }
  return {
    dir: target,
    pages: written.length,
    files: written.map((item) => item.slug),
    skipped,
    conflicts,
    removed,
    bundleFiles: [...bundleFiles],
    graph: "graph.md",
    manifest: EXPORT_MANIFEST,
  };
}

/** 页面导出到目录（只读快照）：统一 OKF 知识包结构，按桶分文件并生成根 index.md / log.md / graph.md / .cards/。 */
export function exportPages(
  store,
  { dir, project, split = true, merge = false, force = false, prune = true, by = "page" } = {},
) {
  const pages = [...store.publishedPages.values()].filter(
    (page) => projectMatches(page.project, project),
  );
  return exportBundle(store, { dir, project, pages, rootPages: pages, split, merge, force, prune, by });
}

/**
 * 单页导出：知识库导出的子集，与整包共享 manifest/冲突处理/根 index/log/graph/.cards。
 * 只写该页，不回收其他投影；后续整包导出的未变页面会按 manifest 跳过，不会重复写 log。
 * @returns {{dir:string,file:string|null,status:"written"|"skipped"|"conflict",conflicts:object[],...}}
 */
export function exportPage(store, page, { dir = null, force = false, by = "page" } = {}) {
  if (!page?.slug) fail(ERROR_CODES.VALIDATE, "页面缺少 slug，无法导出");
  const targetDir = dir ?? store.artifactsDir ?? null;
  if (!targetDir) {
    fail(ERROR_CODES.VALIDATE, "还没有知识库目录：先在设置里填 project.artifactsDir，或用 cl_learning_home 指定目录，或显式传 dir");
  }
  const project = page.project ?? null;
  const rootPages = [...store.publishedPages.values()];
  const result = exportBundle(store, {
    dir: targetDir,
    project,
    pages: [page],
    rootPages,
    split: true,
    merge: true,
    force,
    prune: false,
    by,
  });
  const rel = `${syncBucket(page)}/${page.slug}.md`;
  const filePath = path.join(result.dir, ...rel.split("/"));
  const conflict = result.conflicts.find((item) => item.slug === page.slug) ?? null;
  const status = conflict ? "conflict" : result.files.includes(page.slug) ? "written" : "skipped";
  return {
    ...result,
    slug: page.slug,
    file: fs.existsSync(filePath) ? filePath : null,
    filePath,
    status,
    conflict,
  };
}

/** 卡片导出文件名：`<id前8位>-<标题短名>.md`（中文保留；非法字符转 -；唯一键仍是 frontmatter 的 x-cl-card）。 */
export function cardExportFileName(card) {
  const short = String(card?.id ?? "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "card";
  const raw = String(card?.front ?? "").trim();
  let slug = [...raw]
    .filter((ch) => ch !== "\u0060")
    .map((ch) => (ch.charCodeAt(0) < 0x20 || /[\\/:*?"<>|]/.test(ch) ? "-" : ch))
    .join("")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^\.+|\.+$/g, "");
  slug = [...slug].slice(0, 24).join("").replace(/-+$/g, "");
  return `${short}-${slug || "card"}.md`;
}

/** 卡片导出：frontmatter 带 sources/verified，正文带判据与证据引文（BUG-1）。 */
function cardExportMarkdown(card) {
  const source = card.source ?? null;
  const sources = [source?.ref ?? source?.url].filter(Boolean);
  const tier = card.sourceTier ?? "self";
  const lines = [
    "---",
    'type: card',
    `title: ${JSON.stringify(String(card.front ?? "").slice(0, 120))}`,
    `x-cl-card: ${JSON.stringify(card.id ?? "")}`,
    `x-cl-source: ${JSON.stringify(source?.kind ?? "self")}`,
    `tags: [${(card.tags ?? []).map((tag) => JSON.stringify(tag)).join(", ")}]`,
    ...(sources.length ? ["sources:", ...sources.map((item) => `  - ${JSON.stringify(item)}`)] : []),
    ...(tier === "external-verified" ? [`verified: ${JSON.stringify(card.verifiedAt ?? new Date().toISOString())}`] : []),
    "---",
    "",
    String(card.front ?? ""),
    "",
    ...(card.criteria?.length ? ["## 判据", "", ...card.criteria.map((item) => `- ${item}`), ""] : []),
    ...(card.back ? ["## 参考要点", "", String(card.back), ""] : []),
    ...(card.evidence?.quote ? ["# Citations", "", `> ${String(card.evidence.quote).replace(/\n/g, "\n> ")}`, "", card.evidence.url ? `- ${card.evidence.url}` : "", ""] : []),
  ];
  return lines.join("\n");
}

/** Mermaid 引号标签：控制字符不进图，HTML 特殊字符转义以保持语法合法。 */
function mermaidLabel(value, fallback = "未命名") {
  return (cleanText(value) || fallback)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function mermaidGroupId(label, used) {
  const stem = cleanText(label).replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, "_").replace(/^_+|_+$/g, "") || "group";
  let id = `g_${stem}`;
  let suffix = 2;
  while (used.has(id)) id = `g_${stem}_${suffix++}`;
  used.add(id);
  return id;
}

function graphProjectField(project, workspaceName) {
  return project === undefined || project === null ? null : visibleProjectName(project, workspaceName);
}

/** OKF mindmap 视图：把 cl_graph 的 Mermaid 结果包成 `type: mindmap`（C2）。 */
export function graphMindmap(store, { project, title = "知识图谱", by = "page" } = {}) {
  const { mermaid } = graphMermaidBy(store, { project, by });
  return ["---", "type: mindmap", `title: ${JSON.stringify(title)}`, "x-cl-graph: mermaid-flowchart", "---", "", "```mermaid", mermaid, "```", ""].join("\n");
}

/** 知识图谱（M5，只读）：Mermaid flowchart，由页面链接派生。 */
export function graphMermaid(store, { project } = {}) {
  const pages = [...store.publishedPages.values()].filter(
    (page) => projectMatches(page.project, project),
  );
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const lines = ["flowchart LR"];
  for (const page of pages) {
    lines.push(`  ${nodeId(page.slug)}["${mermaidLabel(page.title, page.slug)}"]`);
  }
  for (const page of pages) {
    for (const link of resolveLinks(store, page)) {
      if (link.slug === page.slug) continue;
      if (link.pageId) lines.push(`  ${nodeId(page.slug)} --> ${nodeId(link.slug)}`);
      else if (bySlug.has(link.slug)) lines.push(`  ${nodeId(page.slug)} --> ${nodeId(link.slug)}`);
      else lines.push(`  ${nodeId(page.slug)} -.-> ${nodeId(link.slug)}["${mermaidLabel(`${link.slug}（未解析）`)}"]`);
    }
  }
  return { project: graphProjectField(project, store.workspaceName), nodes: pages.length, mermaid: lines.join("\n") };
}

/** 多粒度图谱：by=project 按项目分组、by=tag 按标签分组（C2 扩展）。 */
export function graphMermaidBy(store, { project, by = "page" } = {}) {
  if (by === "page") return graphMermaid(store, { project });
  const pages = [...store.publishedPages.values()].filter(
    (page) => projectMatches(page.project, project),
  );
  const lines = ["flowchart LR"];
  const groups = new Map();
  for (const page of pages) {
    if (by === "project") {
      const key = page.project ?? "通用";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(page);
    } else {
      const tags = [...new Set((page.tags ?? []).map((tag) => (typeof tag === "string" ? tag.trim() : "")).filter(Boolean))];
      if (tags.length === 0) {
        if (!groups.has("未打标签")) groups.set("未打标签", []);
        groups.get("未打标签").push(page);
      }
      for (const tag of tags) {
        if (!groups.has(tag)) groups.set(tag, []);
        groups.get(tag).push(page);
      }
    }
  }
  const usedGroupIds = new Set();
  for (const [group, items] of groups) {
    const visible = by === "project"
      ? visibleProjectName(group, store.workspaceName) ?? "未命名工作区"
      : group;
    const label = mermaidLabel(visible, by === "project" ? "未命名工作区" : "未命名标签");
    const gid = mermaidGroupId(label, usedGroupIds);
    lines.push(`  subgraph ${gid}["${label}"]`);
    const localSeen = new Set();
    for (const page of items) {
      if (localSeen.has(page.slug)) continue;
      localSeen.add(page.slug);
      lines.push(`    ${nodeId(page.slug)}["${mermaidLabel(page.title ?? page.slug, page.slug)}"]`);
    }
    lines.push("  end");
  }
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const linkIndex = pageLinkIndex(store);
  for (const page of pages) {
    for (const link of resolveLinks(store, page, linkIndex)) {
      if (link.slug === page.slug) continue;
      if (link.pageId || bySlug.has(link.slug)) lines.push(`  ${nodeId(page.slug)} --> ${nodeId(link.slug)}`);
      else lines.push(`  ${nodeId(page.slug)} -.-> ${nodeId(link.slug)}["${mermaidLabel(`${link.slug}（未解析）`)}"]`);
    }
  }
  return { project: graphProjectField(project, store.workspaceName), nodes: pages.length, groups: groups.size, by, mermaid: lines.join("\n") };
}

function nodeId(slug) {
  return `n_${slug.replace(/[^a-z0-9_]/g, "_")}`;
}

export { isClError, ClError };
