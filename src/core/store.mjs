// 状态存储：JSONL 追加日志 + 启动重放 + 幂等 + 备份。
// cards.jsonl 是真相；内存 Map 只做加速（DESIGN §5.2/§5.3）。

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ERROR_CODES, ClError, fail, WORKSPACE_PROJECT_KEY, projectMatches } from "../contracts.mjs";
import { defaultArtifactsDir, loadConfig, saveConfig, MARKER } from "./config.mjs";
import { dayKey, localIso, toDate } from "./time.mjs";

export const CARDS_FILE = "cards.jsonl";
export const REVIEWS_FILE = "reviews.jsonl";
export const CANDIDATES_FILE = "candidates.json";
export const NOTES_FILE = "learning_notes.md";
export const PAGES_FILE = "pages.jsonl";
export const REMINDERS_FILE = "reminders.jsonl";
export const SCOPE_FILE = "scope.jsonl";
export const WORKSPACES_FILE = "workspaces.jsonl";
export const SESSIONS_FILE = "sessions.jsonl";
export const BACKUPS_DIR = "backups";
export const SCHEMA_VERSION = 2;

const clone = (value) => JSON.parse(JSON.stringify(value));

export class Store {
  /**
   * @param {{dir: string, now?: () => Date, fsync?: boolean}} opts
   */
  constructor({ dir, now = () => new Date(), fsync = true }) {
    this.dir = dir;
    this.now = now;
    this.fsync = fsync;
    /** @type {Array<{code: string, message: string}>} */
    this.warnings = [];
    this.config = null;
    /** @type {string|null} 知识库产物目录（页面投影落点，DESIGN §12） */
    this.artifactsDir = null;
    this.cards = new Map(); // id -> card
    this.deleted = new Set();
    this.reviews = [];
    this.reviewsByCard = new Map(); // cardId -> ReviewLog[]
    this.candidates = [];
    /** @type {Map<string, object>} 已发布页面快照 */
    this.publishedPages = new Map();
    /** @type {Map<string, object>} 待审草稿（同一页最多一个） */
    this.draftPages = new Map();
    /** @type {Map<string, object>} 被驳回的草稿（保留以便再改） */
    this.rejectedPages = new Map();
    this.applied = new Set(); // 幂等：type|id|at
    /** @type {Map<string, string>} 会话 id → 项目名（侧栏展示用，不参与调度） */
    this.scopes = new Map();
    /** @type {Map<string, string>} 项目名 → 工作区目录（知识库产物默认位置） */
    this.workspaces = new Map(); // project → { dir, source }
    /** @type {Map<string, object>} 会话 id → 最近一次落盘快照（断点恢复，DESIGN §5.2/§5.3） */
    this.sessions = new Map();
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return this;
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const { config, warnings } = loadConfig(this.dir);
    this.config = config;
    this.artifactsDir = defaultArtifactsDir(this.dir, config);
    this.warnings.push(...warnings.map((message) => ({ code: "W_CONFIG", message })));
    this.#replayCards();
    this.#replayReviews();
    this.#replayPages();
    this.#replayScopes();
    this.#replayWorkspaces();
    this.#replaySessions();
    this.#loadCandidates();
    this.initialized = true;
    return this;
  }

  get cardsPath() {
    return path.join(this.dir, CARDS_FILE);
  }

  get reviewsPath() {
    return path.join(this.dir, REVIEWS_FILE);
  }

  get notesPath() {
    return path.join(this.dir, NOTES_FILE);
  }

  get pagePath() {
    return path.join(this.dir, PAGES_FILE);
  }

  get reminderPath() {
    return path.join(this.dir, REMINDERS_FILE);
  }

  get scopePath() {
    return path.join(this.dir, SCOPE_FILE);
  }

  /** 当前工作区展示名（目录基名）；状态始终归属本目录，不随展示名或旧标签改变。 */
  get workspaceName() {
    const stateDir = path.resolve(this.dir);
    const named = path.basename(stateDir) === MARKER ? path.basename(path.dirname(stateDir)) : path.basename(stateDir);
    return named || "default";
  }

  get sessionsPath() {
    return path.join(this.dir, SESSIONS_FILE);
  }

  /** 提醒投递日志（M4，只追加不重写）。 @returns {object[]} */
  reminderLog() {
    return this.#readJsonl(this.reminderPath).map((row) => row?.data?.reminder).filter(Boolean);
  }

  /** 记录一次提醒已投递（每天至多一条，见 M4「提醒 ≤1/天」）。 */
  appendReminder(reminder) {
    this.#appendLine(this.reminderPath, {
      v: SCHEMA_VERSION,
      type: "reminder_delivered",
      at: localIso(this.now()),
      data: { reminder: clone(reminder) },
    });
  }

  /**
   * 记录「会话 → 项目」绑定（M3 起）：侧栏按会话解析展示哪个项目。
   * 同会话重复绑定只在项目变化时追加；失败不影响主流程（调用方自行降级）。
   */
  bindScope({ sessionId, project, dir = null }) {
    if (typeof sessionId !== "string" || sessionId === "") {
      fail(ERROR_CODES.VALIDATE, "sessionId 必须是非空字符串");
    }
    if (typeof project !== "string" || project === "") {
      fail(ERROR_CODES.VALIDATE, "project 必须是非空字符串");
    }
    const workspaceDir = typeof dir === "string" && dir !== "" ? path.resolve(dir) : path.dirname(this.dir);
    const current = this.scopes.get(sessionId);
    if (current && current.project === project && current.dir === workspaceDir) return;
    this.scopes.set(sessionId, { project, dir: workspaceDir });
    this.#appendLine(this.scopePath, {
      v: SCHEMA_VERSION,
      type: "scope_bound",
      at: localIso(this.now()),
      data: { sessionId, project, dir: workspaceDir },
    });
  }

  /**
   * 会话在本工作区内绑定的项目；无绑定或绑定来自别的工作区时返回 null（BUG-48）。
   * 跨工作区不沿用：不同工作区的状态目录互相独立，绑了别的工作区目录的会话不该在这里显示成它的项目。
   */
  scopeProject(sessionId, dir = null) {
    if (typeof sessionId !== "string" || sessionId === "") return null;
    const entry = this.scopes.get(sessionId);
    if (!entry) return null;
    const workspaceDir = typeof dir === "string" && dir !== "" ? path.resolve(dir) : path.dirname(this.dir);
    if (!entry.dir || entry.dir !== workspaceDir) return null;
    return entry.project ?? null;
  }

  get workspacePath() {
    return path.join(this.dir, WORKSPACES_FILE);
  }

  /** 记录「项目 → 知识库目录 + 源码目录」，供知识库产物落地与来源引用。 */
  bindWorkspace({ project, dir, source = null }) {
    if (typeof project !== "string" || project === "") return;
    if (typeof dir !== "string" || dir === "") return;
    const normalizedSource = typeof source === "string" && source !== "" ? source : null;
    const current = this.workspaces.get(project);
    if (current && current.dir === dir && current.source === normalizedSource) return;
    this.workspaces.set(project, { dir, source: normalizedSource });
    this.#appendLine(this.workspacePath, {
      v: SCHEMA_VERSION,
      type: "workspace_bound",
      at: localIso(this.now()),
      data: { project, dir, source: normalizedSource },
    });
  }

  /** 项目最近一次绑定的知识库目录；无绑定返回 null。 */
  workspaceFor(project) {
    const entry = this.workspaceEntry(project);
    return entry ? entry.dir : null;
  }

  /**
   * 记录最近一次工具活动。UI 侧栏/视图拿不到会话 id 时，可用它做 15 分钟内的短时跟随，
   * 避免把别的会话的项目带进来；不写台账、不参与调度。
   */
  recordActivity(project) {
    if (this.config?.readOnly) return;
    if (typeof project !== "string" || project === "" || project === "default") return;
    try {
      fs.writeFileSync(this.activityPath, JSON.stringify({ at: localIso(this.now()), project }) + "\n", { mode: 0o600 });
    } catch {
      // 提示性文件，失败可忽略。
    }
  }

  /** @returns {{at: string, project: string} | null} */
  readActivity() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.activityPath, "utf8"));
      if (typeof raw?.at === "string" && typeof raw?.project === "string") return { at: raw.at, project: raw.project };
      return null;
    } catch {
      return null;
    }
  }

  get activityPath() {
    return path.join(this.dir, "activity.json");
  }

  /** 项目的知识库目录与源码目录（源码可空）。 */
  workspaceEntry(project) {
    if (typeof project !== "string" || project === "") return null;
    if (project === WORKSPACE_PROJECT_KEY) {
      return this.workspaces.get(WORKSPACE_PROJECT_KEY) ?? [...this.workspaces.values()].at(-1) ?? null;
    }
    return this.workspaces.get(project) ?? null;
  }

  /** 当前工作区的知识库/源码绑定；兼容旧绑定只写旧项目名的数据。 */
  workspaceBinding() {
    return this.workspaceEntry(WORKSPACE_PROJECT_KEY);
  }

  /** 最近一次被绑定的项目（用于侧栏回退）。 */
  recentProject() {
    const entries = [...this.scopes.entries()].map(([sessionId, value]) => [sessionId, typeof value === "string" ? value : value?.project]);
    return entries.length === 0 ? null : entries[entries.length - 1][1];
  }

  /**
   * 追加一个页面事件（M3）：drafted/published/rejected/merged/deleted。
   * @param {string} type
   * @param {object|null} page
   * @param {{id?: string, at?: string}} [extra]
   */
  appendPageEvent(type, page, extra = {}) {
    const at = extra.at ?? localIso(this.now());
    const data = page ? { page: clone(page) } : { id: extra.id };
    this.#appendLine(this.pagePath, { v: SCHEMA_VERSION, type, at, data });
    const id = page?.id ?? extra.id;
    if (type === "page_drafted") this.draftPages.set(id, clone(page));
    else if (type === "page_published" || type === "page_merged") {
      this.publishedPages.set(id, clone(page));
      this.draftPages.delete(id);
      this.rejectedPages.delete(id);
    } else if (type === "page_rejected") {
      this.draftPages.delete(id);
      if (page) this.rejectedPages.set(id, clone(page));
    } else if (type === "page_deleted") {
      this.publishedPages.delete(id);
      this.draftPages.delete(id);
    }
    return at;
  }

  #readJsonl(file) {
    if (!fs.existsSync(file)) return [];
    const text = fs.readFileSync(file, "utf8");
    const rows = [];
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      try {
        rows.push(JSON.parse(line));
      } catch {
        this.warnings.push({ code: "W_JSONL", message: `${path.basename(file)} 有一行无法解析，已跳过` });
      }
    }
    return rows;
  }

  #replayCards() {
    for (const event of this.#readJsonl(this.cardsPath)) {
      const type = event?.type;
      const card = event?.data?.card;
      const id = card?.id ?? event?.data?.id;
      if (!type || !id) continue;
      const key = `${type}|${id}|${event.at ?? ""}`;
      if (this.applied.has(key)) continue;
      this.applied.add(key);
      if (type === "card_created" || type === "card_updated") {
        if (card && typeof card === "object") this.cards.set(card.id, card);
      } else if (type === "card_deleted") {
        this.cards.delete(id);
        this.deleted.add(id);
      }
    }
  }

  #replayReviews() {
    for (const log of this.#readJsonl(this.reviewsPath)) {
      if (!log?.id || !log?.cardId) continue;
      this.reviews.push(log);
      const list = this.reviewsByCard.get(log.cardId) ?? [];
      list.push(log);
      this.reviewsByCard.set(log.cardId, list);
    }
  }

#replayWorkspaces() {
    for (const event of this.#readJsonl(this.workspacePath)) {
      if (event?.type !== "workspace_bound") continue;
      const { project, dir, source } = event.data ?? {};
      if (typeof project !== "string" || typeof dir !== "string") continue;
      this.workspaces.set(project, { dir, source: typeof source === "string" && source !== "" ? source : null });
    }
  }

  #replayScopes() {
    for (const event of this.#readJsonl(this.scopePath)) {
      if (event?.type !== "scope_bound") continue;
      const { sessionId, project, dir } = event.data ?? {};
      if (typeof sessionId === "string" && typeof project === "string") this.scopes.set(sessionId, { project, dir: typeof dir === "string" ? dir : null });
    }
  }

  #replaySessions() {
    for (const event of this.#readJsonl(this.sessionsPath)) {
      if (event?.type !== "session_state") continue;
      const session = event.data?.session;
      if (session && typeof session.id === "string" && session.id !== "") this.sessions.set(session.id, clone(session));
    }
  }

  /** 会话快照（断点恢复用，只读列表）。 @returns {object[]} */
  sessionSnapshots() {
    return [...this.sessions.values()].map((session) => clone(session));
  }

  /** 追加一次会话快照（同一 id 以最后一行为准；重启时按行重放）。 */
  appendSession(snapshot) {
    if (!snapshot || typeof snapshot.id !== "string" || snapshot.id === "") {
      fail(ERROR_CODES.VALIDATE, "session snapshot 缺少 id");
    }
    this.#appendLine(this.sessionsPath, {
      v: SCHEMA_VERSION,
      type: "session_state",
      at: localIso(this.now()),
      data: { session: clone(snapshot) },
    });
    this.sessions.set(snapshot.id, clone(snapshot));
  }

  #replayPages() {
    for (const event of this.#readJsonl(this.pagePath)) {
      const type = event?.type;
      const page = event?.data?.page;
      const id = page?.id ?? event?.data?.id;
      if (!type || !id) continue;
      const key = `${type}|${id}|${event.at ?? ""}`;
      if (this.applied.has(key)) continue;
      this.applied.add(key);
      if (type === "page_drafted") {
        if (page && typeof page === "object") this.draftPages.set(page.id, page);
      } else if (type === "page_published" || type === "page_merged") {
        if (page && typeof page === "object") {
          this.publishedPages.set(page.id, page);
          this.draftPages.delete(page.id);
        }
      } else if (type === "page_rejected") {
        this.draftPages.delete(id);
        if (page && typeof page === "object") this.rejectedPages.set(id, page);
      } else if (type === "page_deleted") {
        this.publishedPages.delete(id);
        this.draftPages.delete(id);
      }
    }
  }

  #loadCandidates() {
    const file = path.join(this.dir, CANDIDATES_FILE);
    if (!fs.existsSync(file)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      this.candidates = Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      this.warnings.push({ code: "W_CANDIDATES", message: `candidates.json 损坏：${error.message}` });
    }
  }

  #appendLine(file, event) {
    const line = JSON.stringify(event) + "\n";
    let fd;
    try {
      fd = fs.openSync(file, "a", 0o600);
      fs.writeSync(fd, line);
      if (this.fsync) fs.fsyncSync(fd);
    } catch (error) {
      throw new ClError(ERROR_CODES.STORE, `写入 ${path.basename(file)} 失败：${error.message}`, {
        retryable: true,
      });
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
  }

  /**
   * 追加一张卡的事件（created/updated）。
   * @param {object} card
   * @param {"card_created"|"card_updated"} type
   */
  appendCardEvent(card, type) {
    const at = localIso(this.now());
    this.#appendLine(this.cardsPath, {
      v: SCHEMA_VERSION,
      type,
      at,
      data: { card: clone(card) },
    });
    this.cards.set(card.id, clone(card));
    this.deleted.delete(card.id);
  }

  /** @param {string} cardId */
  appendCardDeleted(cardId) {
    const at = localIso(this.now());
    this.#appendLine(this.cardsPath, {
      v: SCHEMA_VERSION,
      type: "card_deleted",
      at,
      data: { id: cardId },
    });
    this.cards.delete(cardId);
    this.deleted.add(cardId);
  }

  /** @param {object} log */
  appendReview(log) {
    this.#appendLine(this.reviewsPath, log);
    this.reviews.push(log);
    const list = this.reviewsByCard.get(log.cardId) ?? [];
    list.push(log);
    this.reviewsByCard.set(log.cardId, list);
  }

  /**
   * 解析 learning_notes.md 的笔记条目（只读）。
   * @param {{dayStartHour?: number}} [opts]
   * @returns {Array<{at: string, day: string|null, project: string|null, text: string}>}
   */
  listNotes({ dayStartHour = 4 } = {}) {
    let raw = "";
    try {
      raw = fs.readFileSync(this.notesPath, "utf8");
    } catch {
      return [];
    }
    const notes = [];
    for (const block of raw.split(/\n---\n/)) {
      const match = block.match(/^\s*##\s+(\S+)\s*\n+([\s\S]*)$/);
      if (!match) continue;
      const at = match[1].trim();
      let text = match[2].trim();
      let project = null;
      const tagged = text.match(/^\[project:([^\]]+)\]\s*([\s\S]*)$/);
      if (tagged) {
        project = tagged[1].trim();
        text = tagged[2].trim();
      }
      const when = toDate(at);
      notes.push({ at, day: Number.isNaN(when.getTime()) ? null : dayKey(when, dayStartHour), project, text });
    }
    return notes;
  }

  /** @param {string} text */
  appendNote(text) {
    if (this.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入笔记");
    const at = localIso(this.now());
    const header = `\n---\n\n## ${at}\n\n`;
    try {
      fs.appendFileSync(this.notesPath, header + text.trim() + "\n", { mode: 0o600 });
    } catch (error) {
      throw new ClError(ERROR_CODES.STORE, `写入 learning_notes.md 失败：${error.message}`, {
        retryable: true,
      });
    }
    return this.notesPath;
  }

  /** 主题背景图：存在状态目录，避免把图片塞进 config.json。 */
  get backgroundPath() {
    return path.join(this.dir, "background.bin");
  }

  get backgroundMetaPath() {
    return path.join(this.dir, "background.json");
  }

  /** @param {Buffer} buffer @param {string} mime */
  saveBackground(buffer, mime) {
    if (this.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未写入背景图");
    try {
      fs.writeFileSync(this.backgroundPath, buffer, { mode: 0o600 });
      fs.writeFileSync(this.backgroundMetaPath, JSON.stringify({ mime, savedAt: Date.now() }), { mode: 0o600 });
    } catch (error) {
      throw new ClError(ERROR_CODES.STORE, `写入背景图失败：${error.message}`);
    }
    return { bytes: buffer.length, mime, savedAt: Date.now() };
  }

  /** @returns {{buffer: Buffer, mime: string} | null} */
  readBackground() {
    try {
      if (!fs.existsSync(this.backgroundPath)) return null;
      const meta = fs.existsSync(this.backgroundMetaPath)
        ? JSON.parse(fs.readFileSync(this.backgroundMetaPath, "utf8"))
        : {};
      return { buffer: fs.readFileSync(this.backgroundPath), mime: meta.mime ?? "image/png", savedAt: meta.savedAt ?? 0 };
    } catch {
      return null;
    }
  }

  clearBackground() {
    if (this.config.readOnly) fail(ERROR_CODES.READ_ONLY, "当前是只读模式，未清除背景图");
    for (const file of [this.backgroundPath, this.backgroundMetaPath]) {
      try {
        if (fs.existsSync(file)) fs.rmSync(file);
      } catch {
        /* 清不掉不算致命 */
      }
    }
  }

  /** 备份状态（导入/删除/迁移前）。 */
  backup(label = "manual") {
    const stamp = localIso(this.now()).replace(/[:+]/g, "-");
    const target = path.join(this.dir, BACKUPS_DIR, `${stamp}-${label}`);
    try {
      fs.mkdirSync(target, { recursive: true, mode: 0o700 });
      for (const file of [CARDS_FILE, REVIEWS_FILE, "config.json", CANDIDATES_FILE, NOTES_FILE, PAGES_FILE, SCOPE_FILE, WORKSPACES_FILE, SESSIONS_FILE]) {
        const source = path.join(this.dir, file);
        if (fs.existsSync(source)) fs.copyFileSync(source, path.join(target, file));
      }
    } catch (error) {
      throw new ClError(ERROR_CODES.STORE, `备份失败：${error.message}`);
    }
    return target;
  }

  saveConfig() {
    saveConfig(this.dir, this.config);
  }

  listCards() {
    return [...this.cards.values()];
  }

  getCard(id) {
    return this.cards.get(id) ?? null;
  }

  /**
   * 按关键词搜卡（M2，P1）：front/back/tags/criteria 子串匹配，按 updatedAt 倒序。
   * @param {string} query
   * @param {{project?: string|null, limit?: number}} [opts]
   */
  searchCards(query, opts = {}) {
    return this.searchCardsPage(query, opts).items;
  }

  /**
   * 搜卡并同时给出「截断前的全量匹配数」：items 仍按原排序与 limit 截断，total 是截断前的匹配总数。
   * @param {string} query
   * @param {{project?: string|null, limit?: number}} [opts]
   * @returns {{total: number, items: Array<object>}}
   */
  searchCardsPage(query, opts = {}) {
    const q = String(query ?? "").trim().toLowerCase();
    const limit = Math.min(200, Math.max(1, opts.limit ?? 20));
    if (!q) return { total: 0, items: [] };
    const matched = this.listCards()
      .filter((card) => projectMatches(card.project, opts.project))
      .filter((card) => {
        const haystack = [card.front, card.back, ...(card.tags ?? []), ...(card.criteria ?? [])].join("\n").toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
    return { total: matched.length, items: matched.slice(0, limit) };
  }

  /** 该卡最近的复习记录（旧→新）。 */
  cardReviews(cardId) {
    return this.reviewsByCard.get(cardId) ?? [];
  }

  /** 项目列表：从卡与复习派生，按最近活动倒序（M1 项目选择入口）。 */
  listProjects({ limit = 5 } = {}) {
    const map = new Map();
    const ensure = (project) => {
      const key = project ?? null;
      let entry = map.get(key);
      if (!entry) {
        entry = { project: key, cards: 0, reviews: 0, lastActivityAt: null };
        map.set(key, entry);
      }
      return entry;
    };
    const touch = (entry, iso) => {
      if (!iso) return;
      if (!entry.lastActivityAt || iso > entry.lastActivityAt) entry.lastActivityAt = iso;
    };
    for (const card of this.cards.values()) {
      const entry = ensure(card.project);
      entry.cards += 1;
      touch(entry, card.updatedAt ?? card.createdAt);
    }
    for (const log of this.reviews) {
      const entry = ensure(log.project);
      entry.reviews += 1;
      touch(entry, log.reviewedAt);
    }
    return [...map.values()]
      .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))
      .slice(0, limit);
  }

}

/** @param {string} dir @param {{now?: () => Date, fsync?: boolean}} [opts] */
export async function openStore(dir, opts = {}) {
  return new Store({ dir, ...opts }).init();
}

export function newId() {
  return crypto.randomUUID();
}
