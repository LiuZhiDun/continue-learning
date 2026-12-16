// 页面层（M3）：Page 的草稿/发布/驳回/合并/删除与结构派生。
// 正文只由 agent/用户提供；插件负责存储、审阅、合并、检索（DESIGN §4.6）。
// 结构（links/backlinks）由正文派生，不单独写事件；重放可重建。

import crypto from "node:crypto";
import fs from "node:fs";
import { appendIndexEntry, appendLogEntry, bucketForPage, BUCKETS, TEMPLATES } from "./knowledge-layout.mjs";
import path from "node:path";
import { ERROR_CODES, ClError, fail, isClError } from "../contracts.mjs";
import { localIso } from "./time.mjs";

export const PAGE_KINDS = Object.freeze(["concept", "moc", "index"]);
export const PAGE_STATUSES = Object.freeze(["draft", "published", "rejected", "deleted"]);
export const MAX_BODY = 20000;
export const EXPORT_MANIFEST = ".continue-learning-export.json";
const EXPORT_TRASH = ".trash-export";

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
        (page.project ?? null) === (project ?? null) &&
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
    if ((page.project ?? null) !== (project ?? null)) continue;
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
  // 修订已有页面时省略 project 表示「沿用原项目」，不能冲成 null（BUG-46）。
  const project = input.project !== undefined ? input.project : previous?.project ?? null;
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
    const inProject = (p) => project === undefined || (p.project ?? null) === (project ?? null);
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
 * 列表/搜索。默认只看已发布；status=draft 看草稿。
 * @param {import("./store.mjs").Store} store
 */
export function listPages(store, { query, project, status = "published", kind, limit = 20, offset = 0 } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  if (!PAGE_STATUSES.includes(status)) fail(ERROR_CODES.VALIDATE, `status 只能是 ${PAGE_STATUSES.join("/")}`);
  const pool = status === "draft" ? [...store.draftPages.values()] : [...store.publishedPages.values()];
  const out = pool
    .filter((page) => project === undefined || (page.project ?? null) === (project ?? null))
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
  if ((from.project ?? null) !== (into.project ?? null)) {
    fail(ERROR_CODES.CONFLICT, "不支持跨项目合并（防串味）");
  }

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

/**
 * 页面投影文件内容：YAML frontmatter + 正文。
 * 只用 Obsidian 认得的字段与 `[[wikilink]]`，不引入专有格式（DESIGN §12）。
 */
export function obsidianMarkdown(page) {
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
    `project: ${yamlQuote(page.project ?? "")}`,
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

/** 页面图片的解析基准：优先项目绑定工作区，回退知识库目录。 */
function pageRoot(store, page) {
  const bound = page?.project ? store.workspaces?.get(page.project) : null;
  return (bound && bound.dir) || store.artifactsDir || null;
}

const LOCAL_IMAGE = /!\[([^\]]*)\]\(\s*(<[^>\n]*>|[^)\s]+)(\s+"[^"\n]*")?\s*\)/g;

/**
 * 把正文里的本地图片“落地”到统一的 assets 目录：相对路径按工作区根解析，命中的文件
 * 复制到 targetDir 并按 linkPrefix 改写相对链接，远程/内联地址原样保留（BUG-86）。
 * 图片集中放根 assets/，桶目录只留 md，Obsidian 图谱/文件树里不再散落 SVG 副本。
 */
export function localizePageImages(markdown, { root, targetDir, linkPrefix = "" } = {}) {
  if (!root || !targetDir) return markdown;
  const prefix = String(linkPrefix ?? "").replace(/\/+$/, "");
  let prepared = false;
  return String(markdown ?? "").replace(LOCAL_IMAGE, (whole, alt, rawDest, title) => {
    const dest = rawDest.startsWith("<") ? rawDest.slice(1, -1) : rawDest;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(dest)) return whole;
    const absolute =
      path.win32.isAbsolute(dest) || path.isAbsolute(dest) ? dest : path.resolve(root, dest);
    let stat = null;
    try {
      stat = fs.statSync(absolute);
    } catch {
      return whole;
    }
    if (!stat.isFile()) return whole;
    const base = path.basename(absolute);
    const out = path.join(targetDir, base);
    try {
      if (!prepared) {
        fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
        prepared = true;
      }
      if (path.resolve(out) !== path.resolve(absolute)) fs.copyFileSync(absolute, out);
    } catch {
      return whole;
    }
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

function manifestEntry(page, hash) {
  return {
    pageId: page.id,
    slug: page.slug,
    title: page.title ?? "",
    kind: page.kind ?? "concept",
    status: page.status ?? "draft",
    project: page.project ?? null,
    baseRevision: Number(page.revision ?? 0),
    hash,
  };
}

/** 统一页面渲染：投影、单页导出与知识包导出共用（frontmatter + 正文 + 关联卡 + 本地图落地）。 */
export function renderObsidianPage(store, page, { targetDir = null, linkPrefix = "" } = {}) {
  const related = (page.cardIds ?? [])
    .map((id) => store.getCard(id))
    .filter(Boolean)
    .map((card) => `- ${card.front}`);
  const raw = `${obsidianMarkdown(page)}${related.length ? `\n## 关联卡\n\n${related.join("\n")}\n` : ""}`;
  return targetDir ? localizePageImages(raw, { root: pageRoot(store, page), targetDir, linkPrefix }) : raw;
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
function writeManagedPage({ target, rel, content, page, manifest, force = false, stamp }) {
  const file = path.join(target, ...rel.split("/"));
  const newHash = fileHash(content);
  if (fs.existsSync(file)) {
    const diskHash = fileHash(fs.readFileSync(file, "utf8"));
    if (diskHash === newHash) {
      manifest.files[rel] = manifestEntry(page, newHash);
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
  manifest.files[rel] = manifestEntry(page, newHash);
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
    const result = writeManagedPage({ target: base, rel, content, page, manifest, force, stamp });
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

export function pageMarkdown(page) {
  const tags = Array.isArray(page.tags) && page.tags.length ? `[${page.tags.join(", ")}]` : "[]";
  const lines = [
    "---",
    `title: ${page.title}`,
    `project: ${page.project ?? ""}`,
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

/** 把 [[链接文本]] 归一成 slug（小写 kebab）；中文会归一为空，由调用方决定是否保留原 slug。 */
function normalizeLink(text) {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** 已发布页索引：key = project + slug。 */
export function pageLinkIndex(store) {
  const index = new Map();
  for (const page of store.publishedPages.values()) {
    index.set(`${page.project ?? ""}\u0000${page.slug}`, page);
  }
  return index;
}

/** 解析链接：同 project 已发布页优先；未解析保留 slug。 */
export function resolveLinks(store, page, index = null) {
  const slugs = parseLinks(page.body);
  const pool = index ?? pageLinkIndex(store);
  return slugs.map((slug) => {
    const target = pool.get(`${page.project ?? ""}\u0000${slug}`) ?? null;
    return { slug, pageId: target?.id ?? null, title: target?.title ?? null };
  });
}

/** 反向链接：哪些已发布页正文里出现了指向本页 slug 的 [[链接]]。 */
export function backlinks(store, page) {
  const pool = [...store.publishedPages.values()];
  return pool
    .filter((other) => other.id !== page.id && (other.project ?? null) === (page.project ?? null))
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
  const pages = [...store.publishedPages.values()].filter(
    (page) => project === undefined || (page.project ?? null) === (project ?? null),
  );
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
  const project = opts.project === undefined ? undefined : opts.project ?? null;
  const staleDays = Math.max(1, opts.staleDays ?? 30);
  const now = opts.now ?? store.now();
  const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
  const inScope = (page) => project === undefined || (page.project ?? null) === project;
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
    .filter((card) => project === undefined || (card.project ?? null) === project)
    .filter((card) => !referenced.has(card.id))
    .map((card) => ({ id: card.id, front: String(card.front ?? "").slice(0, 60), project: card.project, state: card.state }));
  const drafts = [...store.draftPages.values()].filter(inScope).length;
  const brokenList = [...broken.values()];
  const projection = projectionHealth(store, { project, pages, limit });
  return {
    totals: {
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
    },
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
function projectionHealth(store, { project, pages, limit }) {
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
    if (project !== undefined) {
      const entry = manifest.files[file.rel];
      if (entry && (entry.project ?? null) !== (project ?? null)) continue;
      if (!entry) {
        const head = fs.readFileSync(file.abs, "utf8").slice(0, 2000);
        const match = head.match(/^project:\s*"([^"]*)"/m) ?? head.match(/^project:\s*([^\n]+)/m);
        const value = match ? match[1].trim() : null;
        if (value && value !== project) continue;
      }
    }
    stale.push({ path: file.rel, slug: name.replace(/\.md$/, ""), inManifest: Boolean(manifest.files[file.rel]) });
  }
  return {
    missing: missing.slice(0, limit),
    stale: stale.slice(0, limit),
    outdated: outdated.slice(0, limit),
    rootMissing,
    counts: { missing: missing.length, stale: stale.length, outdated: outdated.length },
    truncated: missing.length > limit || stale.length > limit || outdated.length > limit,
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
  if (!images) warnings.push("缺少自解释图示：建议至少配一张 SVG/PNG 图（工作区图片 ![](assets/x.svg) 或内嵌 SVG）");
  if (!pythonBlocks) warnings.push("缺少 Python 伪代码块：每个小点尽量配 ```python 示例");
  if (headings >= 2 && images === 1) warnings.push("要点较多但只有 1 张图：建议每个小点配小图示");
  if (headings >= 2 && pythonBlocks === 1) warnings.push("要点较多但只有 1 段 Python：建议每个小点配 Python 伪代码");
  return { images, pythonBlocks, headings, warnings };
}

/**
 * 笔记入知识库：把一条 cl_note 笔记追加到该项目的知识库页草稿《学习笔记》。
 * 页面不存在则新建草稿；已发布页会生成新草稿修订（发布仍走 cl_page_review 确认）。
 * @param {import("./store.mjs").Store} store
 * @param {{text: string, project?: string|null, at?: string}} input
 */
export function appendNoteToKnowledge(store, input = {}) {
  if (store.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入知识页");
  const text = assertText(input.text, "text", 4000);
  const project = input.project ?? null;
  const all = [...store.draftPages.values(), ...store.publishedPages.values(), ...store.rejectedPages.values()];
  const existing = all.find((p) => p.title === "学习笔记" && (p.project ?? null) === project) ?? null;
  const stamp = localIso(input.at ? new Date(input.at) : store.now()).slice(0, 16).replace("T", " ");
  const block = `## ${stamp}\n\n${text}`;
  const body = [existing?.body ?? "", block].filter(Boolean).join("\n\n");
  let saved;
  try {
    saved = draftPage(store, {
      id: existing?.id,
      title: "学习笔记",
      slug: existing?.slug ?? "learning-notes",
      kind: existing?.kind ?? "concept",
      body,
      project,
      tags: existing?.tags ?? ["笔记"],
      sources: existing?.sources?.length ? existing.sources : [{ kind: "note", ref: "learning_notes.md", title: "学习笔记" }],
      cardIds: existing?.cardIds,
    });
  } catch (error) {
    if (error?.code === ERROR_CODES.CONFLICT && !existing) {
      saved = draftPage(store, {
        title: "学习笔记",
        kind: "concept",
        body,
        project,
        tags: ["笔记"],
        sources: [{ kind: "note", ref: "learning_notes.md", title: "学习笔记" }],
      });
    } else {
      throw error;
    }
  }
  return { id: saved.id, slug: saved.slug, title: saved.title, status: saved.status, revision: saved.revision };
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
  const project = input.project === undefined ? (page?.project ?? null) : (input.project ?? null);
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

/** 把写出的页面追加进知识库根 log.md（只追加，不覆盖）。 */
function appendExportLog(target, written) {
  if (!written.length) return;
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
}

/** 知识库根 index.md：按当前项目范围的全部已发布页生成（单页导出也维护同一口径）。 */
function writeBundleIndex(target, manifest, project, pages) {
  const indexSig = JSON.stringify([
    project === undefined ? null : project,
    pages.map((page) => [page.slug, page.title ?? "", page.kind ?? "concept"]),
  ]);
  const indexFile = path.join(target, "index.md");
  if (!fs.existsSync(indexFile) || manifest.indexSig !== indexSig) {
    const nowIso = new Date().toISOString();
    const index = [
      "---",
      'okf_version: "0.3"',
      `title: ${JSON.stringify(project ?? "continue-learning")}`,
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
  }
}

/** 知识库根 graph.md：按当前项目范围与分组粒度重算，内容不变不重写。 */
function writeBundleGraph(store, { target, project, by }) {
  const graphFile = path.join(target, "graph.md");
  const graphText = graphMindmap(store, { project, by });
  if (!fs.existsSync(graphFile) || fs.readFileSync(graphFile, "utf8") !== graphText) {
    fs.writeFileSync(graphFile, graphText, { mode: 0o600 });
  }
}

/** 知识库隐藏 .cards/：与整包导出同一套卡片证据格式；隐藏目录避免进 Obsidian 图谱。 */
function writeBundleCards(store, { target, project }) {
  const cardDir = path.join(target, ".cards");
  fs.mkdirSync(cardDir, { recursive: true, mode: 0o700 });
  for (const card of store.cards?.values?.() ?? []) {
    if (project !== undefined && (card.project ?? null) !== (project ?? null)) continue;
    fs.writeFileSync(path.join(cardDir, cardExportFileName(card)), cardExportMarkdown(card), { mode: 0o600 });
  }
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
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const written = [];
  const skipped = [];
  const conflicts = [];
  const removed = [];
  const expected = new Set();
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
    });
    const result = writeManagedPage({ target, rel, content, page, manifest, force, stamp });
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
        .filter((page) => project === undefined || (page.project ?? null) === (project ?? null))
        .map((page) => `${syncBucket(page)}/${page.slug}.md`),
    );
    for (const [rel, entry] of Object.entries({ ...manifest.files })) {
      if (expected.has(rel) || activeDraftRels.has(rel)) continue;
      if (project !== undefined && (entry.project ?? null) !== (project ?? null)) continue;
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
  writeBundleIndex(target, manifest, project, rootPages);
  appendExportLog(target, written);
  writeBundleGraph(store, { target, project, by });
  writeBundleCards(store, { target, project });
  saveExportManifest(target, manifest);
  return {
    dir: target,
    pages: written.length,
    files: written.map((item) => item.slug),
    skipped,
    conflicts,
    removed,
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
    (page) => project === undefined || (page.project ?? null) === (project ?? null),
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
  const rootPages = [...store.publishedPages.values()].filter((p) => (p.project ?? null) === project);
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

/** OKF mindmap 视图：把 cl_graph 的 Mermaid 结果包成 `type: mindmap`（C2）。 */
export function graphMindmap(store, { project, title = "知识图谱", by = "page" } = {}) {
  const { mermaid } = graphMermaidBy(store, { project, by });
  return ["---", "type: mindmap", `title: ${JSON.stringify(title)}`, "x-cl-graph: mermaid-flowchart", "---", "", "```mermaid", mermaid, "```", ""].join("\n");
}

/** 知识图谱（M5，只读）：Mermaid flowchart，由页面链接派生。 */
export function graphMermaid(store, { project } = {}) {
  const pages = [...store.publishedPages.values()].filter(
    (page) => project === undefined || (page.project ?? null) === (project ?? null),
  );
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const lines = ["flowchart LR"];
  for (const page of pages) {
    lines.push(`  ${nodeId(page.slug)}["${page.title.replace(/"/g, "'")}"]`);
  }
  for (const page of pages) {
    for (const link of resolveLinks(store, page)) {
      if (link.slug === page.slug) continue;
      if (link.pageId) lines.push(`  ${nodeId(page.slug)} --> ${nodeId(link.slug)}`);
      else if (bySlug.has(link.slug)) lines.push(`  ${nodeId(page.slug)} --> ${nodeId(link.slug)}`);
      else lines.push(`  ${nodeId(page.slug)} -.-> ${nodeId(link.slug)}["${link.slug}（未解析）"]`);
    }
  }
  return { project: project ?? null, nodes: pages.length, mermaid: lines.join("\n") };
}

/** 多粒度图谱：by=project 按项目分组、by=tag 按标签分组（C2 扩展）。 */
export function graphMermaidBy(store, { project, by = "page" } = {}) {
  if (by === "page") return graphMermaid(store, { project });
  const pages = [...store.publishedPages.values()].filter(
    (page) => project === undefined || (page.project ?? null) === (project ?? null),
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
  for (const [group, items] of groups) {
    const gid = `g_${group.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, "_")}`;
    lines.push(`  subgraph ${gid}["${String(group).replace(/"/g, "'")}"]`);
    const localSeen = new Set();
    for (const page of items) {
      if (localSeen.has(page.slug)) continue;
      localSeen.add(page.slug);
      lines.push(`    ${nodeId(page.slug)}["${String(page.title ?? page.slug).replace(/"/g, "'")}"]`);
    }
    lines.push("  end");
  }
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const linkIndex = pageLinkIndex(store);
  for (const page of pages) {
    for (const link of resolveLinks(store, page, linkIndex)) {
      if (link.slug === page.slug) continue;
      if (link.pageId || bySlug.has(link.slug)) lines.push(`  ${nodeId(page.slug)} --> ${nodeId(link.slug)}`);
      else lines.push(`  ${nodeId(page.slug)} -.-> ${nodeId(link.slug)}["${link.slug}（未解析）"]`);
    }
  }
  return { project: project ?? null, nodes: pages.length, groups: groups.size, by, mermaid: lines.join("\n") };
}

function nodeId(slug) {
  return `n_${slug.replace(/[^a-z0-9_]/g, "_")}`;
}

export { isClError, ClError };
