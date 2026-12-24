import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { draftPage, reviewPage, pageRevisions, pageRevisionsMap, pageLinkIndex, resolveLinks } from "../src/core/pages.mjs";
import { planView } from "../src/core/plan.mjs";
import { loopProgress } from "../src/core/sop.mjs";
import { buildStageReview } from "../src/core/stage.mjs";
import { buildToday } from "../src/core/today.mjs";
import { addCards } from "../src/core/cards.mjs";
import { tempStore } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const NOW = new Date("2026-12-10T20:00:00+08:00");

test("性能回归：批量修订映射与逐页读取结果一致且按页隔离", async () => {
  const { store } = await tempStore();
  const a = draftPage(store, { title: "A", slug: "a", project: "p1", body: "v1" });
  draftPage(store, { id: a.id, title: "A", project: "p1", body: "v2" });
  draftPage(store, { id: a.id, title: "A", project: "p1", body: "v3" });
  const b = draftPage(store, { title: "B", slug: "b", project: "p1", body: "b1" });
  draftPage(store, { id: b.id, title: "B", project: "p1", body: "b2" });

  const map = pageRevisionsMap(store, [a.id, b.id, "missing"], 10);
  assert.deepEqual((map.get(a.id) ?? []).map((row) => row.revision), pageRevisions(store, a.id, 10).map((row) => row.revision));
  assert.deepEqual((map.get(b.id) ?? []).map((row) => row.revision), pageRevisions(store, b.id, 10).map((row) => row.revision));
  assert.equal(map.has("missing"), false);
  const limited = pageRevisionsMap(store, [a.id], 1);
  assert.deepEqual((limited.get(a.id) ?? []).map((row) => row.revision), [2]);
});

test("性能回归：共享链接索引解析结果与逐页解析一致（单工作区同 slug 禁止冲突）", async () => {
  const { store } = await tempStore();
  const p1 = draftPage(store, { title: "Shared P1", slug: "shared", project: "p1", body: "p1" });
  assert.throws(() => draftPage(store, { title: "Shared P2", slug: "shared", project: "p2", body: "p2" }), /E_CONFLICT/);
  const p2 = draftPage(store, { title: "Unique P2", slug: "unique-p2", project: "p2", body: "p2" });
  const source = draftPage(store, { title: "Source", slug: "source", project: "p1", body: "见 [[shared]] 和 [[missing]]" });
  reviewPage(store, { id: p1.id, action: "publish", confirm: true });
  reviewPage(store, { id: p2.id, action: "publish", confirm: true });
  reviewPage(store, { id: source.id, action: "publish", confirm: true });

  const page = store.publishedPages.get(source.id);
  const direct = resolveLinks(store, page);
  const viaIndex = resolveLinks(store, page, pageLinkIndex(store));
  assert.deepEqual(viaIndex, direct);
  assert.equal(viaIndex[0].pageId, p1.id);
  assert.equal(viaIndex[1].pageId, null);
});

test("性能回归：loopProgress / buildStageReview 接受预读 plan，结果与自行读取一致", async () => {
  const { store } = await tempStore();
  addCards(store, {
    project: "p",
    cards: [{ front: "Q1?", back: "A1", source: { kind: "note", ref: "n1.md", title: "n1" } }],
  });
  const plan = planView(store);
  assert.deepEqual(
    loopProgress(store, { project: "p", now: NOW, plan }),
    loopProgress(store, { project: "p", now: NOW }),
  );
  assert.deepEqual(
    buildStageReview(store, { project: "p", now: NOW, plan }),
    buildStageReview(store, { project: "p", now: NOW }),
  );
});

test("性能回归：buildToday 接受已过滤卡片列表，结果与自身读取一致", async () => {
  const { store } = await tempStore();
  addCards(store, {
    project: "p",
    cards: [
      { front: "Q1?", back: "A1", source: { kind: "note", ref: "n1.md", title: "n1" } },
      { front: "Q2?", back: "A2", source: { kind: "note", ref: "n2.md", title: "n2" } },
    ],
  });
  const cards = store.listCards();
  assert.deepEqual(
    buildToday(store, { project: "p", now: NOW, cards }),
    buildToday(store, { project: "p", now: NOW }),
  );
});

test("性能回归：状态接口带短 TTL 文件指纹缓存，缓存检查位于重活之前", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(host.includes("const STATE_CACHE_TTL_MS = Number(process.env.CL_STATE_CACHE_TTL_MS ?? 5000);"), "状态缓存 TTL 默认 5 秒且可配置");
  assert.ok(host.includes('const stateSignature = `${workspaceStateSignature(workspaceView?.dir ?? "")}|${globalStateSignature()}`;'), "缓存指纹要覆盖工作区与全局状态文件");
  for (const file of ["cards.jsonl", "reviews.jsonl", "config.json", "pages.jsonl", "plan.json", "sessions.jsonl", "runtime/tool-trace.jsonl"]) {
    assert.ok(host.includes(`"${file}"`), `缓存指纹要包含 ${file}`);
  }
  assert.ok(host.includes("const scopeFileCache = new Map();") && host.includes("scopeFileCache.get(file)"), "scope.jsonl 要按文件签名缓存解析结果");
  const cacheAt = host.indexOf("const cachedState = stateCache.get(cacheKey);");
  const queueAt = host.indexOf("const queue = buildQueue(store, { now, project, limit: 20 });");
  assert.ok(cacheAt > 0 && queueAt > cacheAt, "命中状态缓存时要先返回，不能再跑 buildQueue 等重活");
  assert.ok(host.includes("rememberState(cacheKey, stateSignature, value);"), "每次构建后要记录响应缓存");
  assert.ok(host.includes("cachedState.signature === stateSignature && cacheNow - cachedState.at < STATE_CACHE_TTL_MS"), "缓存要按文件签名和 TTL 过期");
});
