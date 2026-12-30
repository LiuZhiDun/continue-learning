import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");

function functionSource(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n\s{2,6}(?:async\s+)?function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return src.slice(start, start + 1 + next);
}

function componentBlock(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `client.js 缺少 ${name}`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n {4}(?:async )?function \w+\(/);
  assert.ok(next > 0, `${name} 边界未找到`);
  return src.slice(start, start + 1 + next);
}

test("BUG-157：工作区目录以宿主状态为准，并兼容旧会话 cwd", () => {
  const fn = new Function(`${functionSource("workspaceDirForUi")}\nreturn workspaceDirForUi;`)();
  assert.equal(fn({ workspace: { dir: " E:\\\\MyLearning\\\\InterviewSprint " } }, { cwd: null }), "E:\\\\MyLearning\\\\InterviewSprint");
  assert.equal(fn({ workspace: { dir: "E:/state-wins" } }, { cwd: "E:/old-session" }), "E:/state-wins");
  assert.equal(fn({ workspace: {} }, { cwd: "E:/legacy-session" }), "E:/legacy-session");
  assert.equal(fn({ workspace: { dir: "" } }, { cwd: null }), "");
  assert.equal(fn(null, undefined), "");
});

test("BUG-157：真实 assetUrl 在 Desktop Next origin 下生成官方白名单可放行的图片地址", () => {
  const start = src.indexOf("    let assetUrlLogged = false;");
  const end = src.indexOf("    // 正文渲染统一走官方", start);
  assert.ok(start > 0 && end > start, "client.js 应包含 assetUrl 的完整实现");
  const logs = [];
  const assetUrl = new Function("uiLog", `${src.slice(start, end)}\nreturn assetUrl;`)((...args) => logs.push(args));
  const dirFn = new Function(`${functionSource("workspaceDirForUi")}\nreturn workspaceDirForUi;`)();
  const sep = String.fromCharCode(92);
  const dir = dirFn({ workspace: { dir: ["E:", "MyLearning", "InterviewSprint"].join(sep) } }, { cwd: null });
  globalThis.window = { location: { origin: "dsh-app://app" } };
  try {
    const out = assetUrl(dir, ".continue-learning/assets/hash-table-overview.svg");
    const expectedPath = ["E:", "MyLearning", "InterviewSprint"].join(sep) + "/.continue-learning/assets/hash-table-overview.svg";
    assert.equal(out, "dsh-app://app/api/file?path=" + encodeURIComponent(expectedPath));
    assert.ok(out.startsWith("dsh-app://app/api/file?"), "官方 vocabularyImageUrl 只放行这些前缀的图片");
    assert.equal(logs.length, 1, "首次解析写一条诊断日志");
    assetUrl(dir, ".continue-learning/assets/second.svg");
    assert.equal(logs.length, 1, "后续解析不重复刷日志");
    assert.equal(assetUrl("", ".continue-learning/assets/local.svg"), ".continue-learning/assets/local.svg", "没有目录时保持旧回退行为");
    assert.equal(assetUrl(dir, "https://example.com/a.svg"), "https://example.com/a.svg", "外链与 data URL 原样保留");
  } finally {
    delete globalThis.window;
  }
});

test("BUG-157：Desktop Next 的 cwd=null 不再阻断图片、设置与其余目录请求", () => {
  const pages = componentBlock("ScreenPages");
  const settings = componentBlock("ScreenSettings");
  const pathScreen = componentBlock("ScreenPath");
  const ideas = componentBlock("ScreenIdeas");
  assert.match(pages, /const session = sessionFromParent \?\? readSession\(\);\s*\n\s*const uiCwd = workspaceDirForUi\(data, session\);/, "ScreenPages 要优先使用父级透传的当前会话，并用统一目录解析");
  for (const [label, block] of [["ScreenSettings", settings], ["ScreenPath", pathScreen], ["ScreenIdeas", ideas]]) {
    assert.match(block, /workspaceDirForUi\(data, session\)/, `${label} 要使用统一目录解析`);
    assert.doesNotMatch(block, /\bsession\.cwd\b/, `${label} 不得再直接读 session.cwd`);
  }
  assert.doesNotMatch(pages, /\bsession\.cwd\b/, "ScreenPages 不得再直接读 session.cwd");
  assert.match(pages, /const uiCwd = workspaceDirForUi\(data, session\);/, "知识页组件应一次解析当前目录");
  assert.match(pages, /h\(MdBody, \{ text: shown\.body \?\? "", cwd: uiCwd,/, "正文与插图必须拿到宿主解析出的工作区目录");
  assert.match(pages, /body: JSON\.stringify\(\{ cwd: uiCwd, sessionId: session\.sessionId, slug, view \}\)/, "详情请求继续带目录与会话");
  assert.match(pages, /body: JSON\.stringify\(\{ cwd: uiCwd, sessionId: session\.sessionId, id: info\.page\.id, view: info\.view \?\? "published" \}\)/, "单页导出继续带解析后的目录、会话与页面视图");
  assert.match(settings, /if \(!uiCwd && !sessionId\) \{ setError\(t\("这个会话还没有工作区目录，无法保存设置"\)\); return; \}/, "有 sessionId 时交给宿主解析，只有两者都缺才拒绝保存");
  assert.match(settings, /body: JSON\.stringify\(\{ cwd: uiCwd, sessionId, key, value, confirm \}\)/, "工作区设置保存使用状态目录");
  assert.match(pathScreen, /body: JSON\.stringify\(\{ cwd: uiCwd, sessionId: session\.sessionId, ids: fullIds \}\)/, "计划排序使用状态目录");
  assert.match(ideas, /body: JSON\.stringify\(\{ cwd: uiCwd, sessionId: session\.sessionId, id, status \}\)/, "想法流转使用状态目录");
  assert.match(src, /if \(!cwd\) return src;[\s\S]*?workspaceAbsolutePath\(cwd, src\)/, "底层的相对路径解析与同源 /api/file 逻辑保持");
});

test("BUG-158：最近待审草稿按真实草稿更新时间选择，缺失时兼容旧状态", () => {
  const fn = new Function(`${functionSource("latestDraftForUi")}\nreturn latestDraftForUi;`)();
  const pages = [
    { slug: "old-draft", draft: true, updatedAt: "2026-12-19T01:00:00.000Z", draftUpdatedAt: "2026-12-19T01:00:00.000Z" },
    { slug: "republished-old-page", hasDraft: true, updatedAt: "2026-12-01T01:00:00.000Z", draftUpdatedAt: "2026-12-19T03:00:00.000Z" },
    { slug: "published-only", updatedAt: "2026-12-19T04:00:00.000Z", draftUpdatedAt: null },
    { slug: "legacy-newer-draft", hasDraft: true, updatedAt: "2026-12-19T02:00:00.000Z" },
  ];
  assert.equal(fn(pages)?.slug, "republished-old-page", "已发布旧页的新草稿也要凭 draftUpdatedAt 选中");
  assert.equal(fn([{ slug: "legacy", hasDraft: true, updatedAt: "2026-12-19T02:00:00.000Z" }, { slug: "first" }])?.slug, "legacy", "旧宿主没有 draftUpdatedAt 时回退 updatedAt");
  assert.equal(fn([{ slug: "published", updatedAt: "2026-12-19T04:00:00.000Z" }]), null, "没有待审草稿时不自动展开");
  assert.equal(fn([]), null);
});

test("BUG-158：/state 给发布页与纯草稿都附带真实 draftUpdatedAt", () => {
  assert.ok(host.includes("const draftById = new Map([...store.draftPages.values()].map((page) => [page.id, page]));"), "宿主应按 id 索引全部草稿（不受预览截断）以取真实时间");
  assert.ok(host.includes("const draft = draftById.get(page.id);"), "已发布页按 id 找到待审草稿");
  assert.match(host, /hasDraft: Boolean\(draft\),\s*draftUpdatedAt: draft\?\.updatedAt \?\? null,/, "已发布页带草稿时返回草稿更新时间，否则 null（可附只读摘要派生）");
  assert.ok(host.includes("...drafts.items.filter((page) => !store.publishedPages.has(page.id)).map((page) => ({"), "只把从未发布过的草稿作为纯草稿行（已发布页的新修订不冒充纯草稿）");
  assert.match(host, /\.\.\.page,\s*draft: true,\s*draftUpdatedAt: page\.updatedAt,/, "纯草稿携带自身更新时间");
  assert.match(host, /draftUpdatedAt: page\.draftUpdatedAt \?\? null,/, "面板状态输出 draftUpdatedAt");
});

test("BUG-158 / BUG-170 / P10：最新草稿默认展示自动跟随的列表短预览，普通轮询保留该预览；点击卡头进入完整只读详情", () => {
  const pages = componentBlock("ScreenPages");
  assert.match(pages, /const \[openDraft, setOpenDraft\] = useState\(\(\) => latestDraftForUi\(pages\)\?\.slug \?\? null\);/, "首次进入知识库先展开最近待审草稿，无需再点一层详情");
  assert.match(pages, /const autoDraftRef = useRef\(\(\(\) => \{ const draft = latestDraftForUi\(pages\); return draft \? \[draft\.slug, draft\.draftUpdatedAt \?\? draft\.updatedAt \?\? ""\]\.join\("@"\) : ""; \}\)\(\)\);/, "记录已自动处理的草稿指纹，首次渲染不重复抢已设置的预览");
  assert.match(pages, /if \(autoDraftRef\.current === key\) return;\n\s+autoDraftRef\.current = key;\n\s+if \(draft\) setOpenDraft\(draft\.slug\);/, "只有出现更新的草稿才切到它，普通轮询保留当前列表短预览");
  assert.equal((pages.match(/setOpenDraft\(draft\.slug\)/g) ?? []).length, 1, "只有自动跟随处会打开最新草稿");
  assert.match(pages, /const open = openDraft === page\.slug;/, "展开的是当前选中的草稿卡");
  assert.ok(pages.includes('isNew ? t("查看草稿《{0}》全文（待审新草稿）", [name]) : t("查看草稿《{0}》全文（待审页面更新草稿）", [name])'), "卡头是无障碍名称说明读完整草稿及新稿/更新稿状态的跳转按钮");
  assert.ok(!pages.includes('"aria-expanded": open') && !pages.includes('"aria-controls": "clp-draft-body-'), "跳转按钮不再用 aria-expanded/aria-controls 假称自己只控制内联短预览");
  assert.ok(pages.includes('"aria-hidden": open ? "false" : "true", inert: open ? undefined : "" }'), "只有当前可见的预览内容对辅助技术与焦点顺序开放");
  assert.ok(pages.includes('onClick: () => jumpPage(page.slug, "draft")'), "卡头点击进入完整草稿详情，不依赖这里的内联预览展开状态");
  assert.ok(!pages.includes("onClick: () => setOpenDraft"), "用户点击不能再只是折叠或切换列表摘要");
});
