import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

test("v3 数据卡组件集中在 client.js，屏幕复用它（不做一次性涂色）", () => {
  for (const name of ["function Ring(", "function Tiles(", "function StackBar(", "function Spark("]) {
    assert.ok(src.includes(name), `缺少 ${name}`);
  }
  assert.match(src, /h\(StackBar, \{ items:/);
  assert.match(src, /h\(Spark, \{ days:/);
  // v4：今日屏改为 Apple 式克制层（hero + 四格数字 + 发丝线段落），不再用环形
  assert.match(src, /className: "cl-hero"/);
  assert.match(src, /className: "cl-statflat"/);
  assert.match(src, /className: "cl-sect"/);
});

test("v3 样式只用主题变量与 color-mix，不写死颜色", () => {
  const start = src.indexOf("v3 视觉：环形 / 指标块 / 堆叠条 / 健康横条");
  const end = src.indexOf("`;", start);
  const block = src.slice(start, end);
  assert.ok(block.length > 400, "v3 样式块缺失");
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/, "v3 样式里出现了写死颜色");
  assert.match(block, /var\(--cl-accent\)/);
  assert.match(block, /color-mix\(/);
});
test("导航最后一个 tab 收敛为「设置」（不再叫工作区设置）", () => {
  assert.match(src, /\["settings", "设置", "sliders"\]/);
  assert.doesNotMatch(src, /\["settings", "工作区设置"/);
});

test("数据可视化回归：今日屏保留中性圆环与 7 天曲线，定量环形进度仍供收尾屏使用", () => {
  assert.match(src, /function Spark\(/);
  assert.match(src, /h\(Spark, \{ days:/);
  assert.match(src, /h\(Ring, \{ neutral: true, big: t\("\{0\} 次", \[doneToday\]\), small: t\("今天已回忆"\), help: ringHelp \}\)/);
  assert.match(src, /h\(Ring, \{ value: todayTotal \? 1 : 0, big: t\("\{0\} 张", \[todayTotal\]\), small: t\("今天串起"\) \}\)/);
  assert.match(src, /className: "cl-spark"/);
});

test("hero 窄面板允许换行（环形不压标题）", () => {
  assert.match(src, /\.cl-hero-top \{[^}]*flex-wrap: wrap/);
});

test("数据可视化全覆盖：28 天热力、未来 7 天负载、今日曲线", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(host, /const history = \(\(\) => \{/);
  assert.match(host, /const future7 = \(\(\) => \{/);
  assert.match(src, /className: "cl-heat"/);
  assert.match(src, /data\.future7/);
  assert.match(src, /className: "cl-spark"/);
});

test("v5 全量改版：Hero 组件与各屏标题区统一", () => {
  assert.match(src, /function Hero\(\{ kicker, title, sub, actions, stats, aside \}\)/);
  assert.match(src, /h\(Hero, \{/);
  assert.match(src, /\.cl-sub \{/);
  assert.ok((src.match(/h\(Hero, \{/g) ?? []).length >= 7, "其余主屏继续复用统一 Hero 组件");
  assert.match(src, /className: "clp-hero"/, "知识库使用 P10 专属的呈现式 Hero");
  assert.match(src, /className: "clp-tabs"/, "知识库使用页面内预览 / 关系图 / 健康分页");
  assert.match(src, /Kicker\(\{ children: t\("工作区设置"\) \}\),/);
});

test("BUG-129 回归：非启动/路径页面按新架构统一（子页签、数据可视化、Hero）", () => {
  const pages = src.slice(src.indexOf("function ScreenPages"), src.indexOf("function ScreenErrors"));
  assert.match(pages, /className: "clp-hero"/);
  assert.match(pages, /className: "clp-tabs"/);
  assert.match(pages, /"pages"|"graph"|"health"/);
  assert.match(pages, /t\("页面"\)/);
  assert.match(pages, /t\("关系图"\)/);
  assert.match(pages, /t\("健康"\)/);
  const errors = src.slice(src.indexOf("function ScreenErrors"), src.indexOf("function ScreenTrends"));
  assert.match(errors, /h\(Hero, \{/);
  assert.match(errors, /StackBar/);
  assert.match(errors, /ExpandableListRow/);
  const trends = src.slice(src.indexOf("function ScreenTrends"), src.indexOf("function ScreenAppearance"));
  assert.match(trends, /h\(Hero, \{/);
  assert.match(trends, /className: "cl-bar/);
  const ideas = src.slice(src.indexOf("function ScreenIdeas"), src.indexOf("function ScreenPages"));
  assert.match(ideas, /h\(Hero, \{/);
  assert.match(ideas, /StackBar/);
  const finish = src.slice(src.indexOf("function ScreenFinish"), src.indexOf("function ScreenSettings"));
  assert.match(finish, /h\(Hero, \{/);
  assert.match(finish, /TodayProgress/);
  assert.match(src, /"学习节奏": "Learning rhythm"/);
});

test("导航标签与设计稿一致：今天 / 知识库", () => {
  assert.match(src, /\["today", "今天", "sun"\]/);
  assert.match(src, /\["pages", "知识库", "book"\]/);
});

test("state 提供 28 天历史与未来 7 天负载（契约）", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.match(host, /for \(let i = 27; i >= 0; i -= 1\)/);
  assert.match(host, /forecastDue\(store, \{ now, project, dayStartHour, cards: scopedCards \}\)/);
  assert.match(host, /history,\s*\n\s*future7,/);
});

// BUG-88 回归：会话视图在 760–1040px（右侧栏「文件」打开时常落在这里）走 mid 版；
// `.cl-wb-mid .cl-rail { width: 178px }` 的权重是 (0,2,0)，会盖住单类 `.cl-rail-mini`（应 38px），
// 用户看到的是「导航内容藏了、侧栏宽度没变」。这里用最小级联解析把真实宽度算一遍。
function cssRules(css) {
  const out = [];
  const walk = (text, order) => {
    let index = 0;
    while (index < text.length) {
      const open = text.indexOf("{", index);
      if (open < 0) break;
      const selector = text.slice(index, open).trim();
      let depth = 0;
      let close = -1;
      for (let k = open; k < text.length; k += 1) {
        if (text[k] === "{") depth += 1;
        else if (text[k] === "}") {
          depth -= 1;
          if (depth === 0) { close = k; break; }
        }
      }
      if (close < 0) break;
      const inner = text.slice(open + 1, close);
      if (selector.startsWith("@")) walk(inner, order);
      else out.push({ selector, inner, order: order.value += 1 });
      index = close + 1;
    }
  };
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ""), { value: 0 });
  return out;
}

function compoundMatch(part, classes) {
  if (/[:[\]>+~,]/.test(part)) return null;
  const found = [...part.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
  if (found.length === 0) return null;
  if (!found.every((name) => classes.includes(name))) return null;
  return found.length;
}

function ruleMatches(selector, el) {
  let best = 0;
  for (const one of selector.split(",").map((s) => s.trim()).filter(Boolean)) {
    const chain = one.split(/\s+/).filter(Boolean);
    const last = compoundMatch(chain[chain.length - 1], el.classes);
    if (last === null) continue;
    const ancestors = el.ancestors ?? [];
    let ok = true;
    for (let k = chain.length - 2; k >= 0; k -= 1) {
      if (!ancestors.some((anc) => compoundMatch(chain[k], anc.classes) !== null)) { ok = false; break; }
    }
    if (ok) best = Math.max(best, last + (chain.length - 1));
  }
  return best;
}

function resolveWidth(css, el) {
  let winner = null;
  for (const rule of cssRules(css)) {
    const spec = ruleMatches(rule.selector, el);
    if (!spec) continue;
    const hit = /(?:^|[;{\s])width\s*:\s*([^;}]+)/.exec(rule.inner);
    if (!hit) continue;
    if (!winner || spec > winner.spec || (spec === winner.spec && rule.order > winner.order)) {
      winner = { spec, order: rule.order, value: hit[1].trim() };
    }
  }
  return winner ? winner.value : null;
}

test("BUG-88 回归：右侧栏打开（mid 版）时收起侧栏，窄条宽度必须真的收到 38px", () => {
  const css = /const CSS = `([\s\S]*?)`;/.exec(src)?.[1] ?? "";
  assert.ok(css.length > 1000, "client.js 里找不到工作台 CSS");
  const collapsed = (wb) => ({ classes: ["cl-rail", "cl-rail-mini"], ancestors: [{ classes: ["cl-workbench", wb] }] });
  assert.equal(resolveWidth(css, collapsed("cl-wb-mid")), "38px", "mid 宽度下收起态仍被 .cl-wb-mid .cl-rail 的 178px 盖住");
  assert.equal(resolveWidth(css, collapsed("cl-wb-wide")), "38px");
  // 护栏：展开态在 mid 仍是 178px，别顺手把 mid 的收窄取消掉
  assert.equal(resolveWidth(css, { classes: ["cl-rail"], ancestors: [{ classes: ["cl-workbench", "cl-wb-mid"] }] }), "178px");
});
test("BUG-88 护栏：CSS 模板里不能出现反引号（会提前截断模板，整块 client.js 加载失败）", () => {
  const open = "const CSS = `";
  const start = src.indexOf(open);
  assert.ok(start > 0, "找不到 CSS 模板起点");
  let index = start + open.length;
  for (; index < src.length; index += 1) {
    const ch = src[index];
    if (ch === "\\") { index += 1; continue; }
    if (ch === "`") break;
  }
  const tail = src.slice(index + 1, index + 3);
  assert.ok(tail.startsWith(";"), `CSS 模板在第 ${index} 个字符处被反引号提前结束，后面紧跟的是 ${JSON.stringify(tail)}——模板内出现反引号会让剩余样式变成代码`);
});
test("能力一览的工具数写死也必须与注册数一致（避免 40/42 这类口径漂移）", () => {
  const toolCount = /const TOOL_COUNT = (\d+);/.exec(src)?.[1];
  assert.ok(toolCount, "client.js 找不到 TOOL_COUNT 常量");
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  const registered = new Set([...host.matchAll(/name: "(cl_[a-z_]+)"/g)].map((m) => m[1]));
  assert.equal(Number(toolCount), registered.size, "面板写的工具数与实际注册数不一致");
  assert.ok(!/"40 个工具/.test(src), "client.js 里不应再出现写死的「40 个工具」");
  assert.match(src, /t\("\{0\} 个工具、十屏都走对话/, "能力一览的文案应改成带占位符的版本");
});

test("BUG-92 回归：学习路径每个未完成单元都要有「开始」按钮", () => {
  assert.match(src, /node\.status !== "done"\s*\?\s*h\(Btn/, "未完成单元必须渲染「开始」按钮");
  assert.ok(
    !/node\.status === "active" && node\.id === data\.plan\.activeNode\?\.id/.test(src),
    "旧条件（只有 active 单元才显示「开始」）必须移除：路径刚建时全是 todo，0/N 会一个按钮都没有",
  );
});

test("BUG-93 回归：kicker 左右两段要两端对齐，不能粘连成一句话", () => {
  const block = /\.cl-kicker \{([\s\S]*?)\}/.exec(src);
  assert.ok(block, "找不到 .cl-kicker 样式块");
  const body = block[1];
  assert.match(body, /display:\s*flex/, ".cl-kicker 必须是 flex，否则「近 7 天」和「复习 0 次」会粘在一起");
  assert.match(body, /justify-content:\s*space-between/, "左右两段要两端对齐");
  assert.match(body, /gap:\s*\d+px/, "两段之间要有最小间距，窄面板下也不粘");
});

test("BUG-94 回归：设置页保存成功要弹「已保存」（复用工作台 toast，不再静默）", () => {
  assert.match(src, /function ScreenSettings\(\{ data, sessionId, onSaved, onToast, session: sessionFromParent \}\)/, "ScreenSettings 要接收 onToast");
  assert.ok(src.includes('onToast?.(t("已保存"));'), "保存成功后要提示「已保存」");
  assert.match(
    src,
    /screen === "settings" \? h\(ScreenSettings, \{ data, sessionId, session: currentSession, onToast: \(msg\) => \{ setToast\(msg\); setTimeout\(\(\) => setToast\(""\), 2500\); \}, onSaved: \(\) => load\(\) \}\) : null,/,
    "工作台要把 onToast 和当前会话传给设置屏（复用 cl-toast 渲染）",
  );
  const toastAt = src.indexOf('onToast?.(t("已保存"));');
  const reloadAt = src.indexOf("onSaved?.();", toastAt);
  assert.ok(toastAt > 0 && reloadAt > toastAt, "先提示再刷新，避免刷新把提示冲掉");
});
test("BUG-96 回归：待复习屏「今天待回忆」用 due.total（只算该复习，不把新卡额度算进去）", () => {
  assert.ok(
    src.includes("[t(\"今天待回忆\"), data.queue?.due?.total ?? 0]"),
    "待复习屏的「今天待回忆」必须取 queue.due.total：新卡不算该复习（同屏副标题），且与今天屏/cl_today「该复习」同口径",
  );
  assert.ok(
    !src.includes("[t(\"今天待回忆\"), cards.length]"),
    "queue.cards 是本次队列（该复习 + 新卡额度），拿它当「今天待回忆」会把新卡也算进来",
  );
});


test("BUG-98 / BUG-170 / P10 回归：待审草稿仍在列表内给出短摘要预览，点击卡片进入完整只读详情", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(host.includes('const drafts = listPages(store, { project, status: "draft", limit: 20 });'), "状态接口要取草稿列表，不能只取 1 条计数");
  assert.ok(host.includes("draft: page.draft === true") && host.includes("hasDraft: page.hasDraft === true"), "页面行要带草稿标记");
  assert.ok(src.includes("function clpResolvePageView(views, slug, page)") && src.includes('return { views: known, view: hasDraft ? "draft" : "published" };'), "待审草稿的已发布页仍应优先查看草稿视图，并由共享解析函数按最新摘要判断");
  assert.ok(src.includes("const draftRows = pages.filter((page) => page.draft === true || page.hasDraft === true)"), "待审草稿（含已发布页的新修订）统一进入待你过目区");
  assert.ok(src.includes("const publishedRows = pages.filter((page) => page.draft !== true)"), "纯草稿不混入已发布列表；已发布页的新草稿同时保留原文行");
  const draftBlock = src.slice(src.indexOf("const draftsBlock = draftRows.length"), src.indexOf("const publishedBlock ="));
  assert.ok(draftBlock.includes("page.draftSummary || page.summary"), "折叠头下方直接给出草稿或正文预览，不再要求进详情");
  assert.ok(draftBlock.includes('isNew ? t("查看草稿《{0}》全文（待审新草稿）", [name]) : t("查看草稿《{0}》全文（待审页面更新草稿）", [name])'), "卡头的无障碍名称说明动作是读全文，且带新草稿/更新草稿状态");
  assert.ok(!draftBlock.includes('"aria-expanded": open') && !draftBlock.includes('"aria-controls": "clp-draft-body-'), "进入详情的按钮不再标成只控制内联预览展开/折叠的 disclosure");
  assert.ok(draftBlock.includes('"aria-hidden": open ? "false" : "true"') && draftBlock.includes('inert: open ? undefined : ""'), "只有当前自动预览的那份内容区可见且可聚焦，其余隐藏并退出焦点顺序");
  assert.ok(draftBlock.includes('onClick: () => jumpPage(page.slug, "draft")'), "点击草稿卡应进入完整只读详情，并显式查看最新草稿版本");
  assert.ok(draftBlock.includes('t("查看全文")') && !draftBlock.includes("onClick: () => setOpenDraft"), "卡头点击不应只切换或收起有限的列表摘要");
  assert.ok(src.includes('onClick: () => openPage(page)'), "已发布卡片点击仍进入阅读详情");
  assert.ok(src.includes("const resolved = clpResolvePageView(pageView, slug, page);") && src.includes("const view = resolved.view;"), "打开有草稿的已发布页时默认选草稿视图，并先清理已过期的草稿记忆");
  assert.ok(src.includes('h(MdBody, { text: shown.body ?? "", cwd: uiCwd,'), "详情正文通过官方 MarkdownText 渲染当前视图");
});

test("BUG-150 / P10 回归：草稿独立成卡，已发布行只有一个状态标签，不叠第二个 chip", () => {
  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  const draftBlock = pages.slice(pages.indexOf("const draftsBlock = draftRows.length"), pages.indexOf("const publishedBlock ="));
  const topLine = draftBlock.slice(draftBlock.indexOf("clp-draft-topline"), draftBlock.indexOf("clp-draft-title"));
  assert.equal((topLine.match(/clp-pill /g) ?? []).length, 2, "草稿卡顶行只保留「待你过目」与「草稿 · 未发布」两个不同含义的徽标");
  assert.ok(topLine.includes('t("待你过目")') && topLine.includes('t("草稿 · 未发布")'));
  const publishedBlock = pages.slice(pages.indexOf("const publishedBlock ="));
  const rowStart = publishedBlock.indexOf('h("article", { key: page.slug, className: "clp-page-item" }');
  const rowEnd = publishedBlock.indexOf('h("span", { className: "clp-page-chev"', rowStart);
  assert.ok(rowStart >= 0 && rowEnd > rowStart, "找不到已发布行渲染");
  const publishedRow = publishedBlock.slice(rowStart, rowEnd);
  assert.equal((publishedRow.match(/clp-pill-mint/g) ?? []).length, 1, "每一行只有一个已发布状态标签");
  assert.ok(!publishedRow.includes("clp-pill-warm") && !publishedRow.includes('t("待审")'), "待审状态不再混入已发布行的类型/状态列");
  assert.ok(publishedRow.includes('t("已发布")'), "已发布行状态名称保留");
});

test("BUG-101 回归：知识图谱「孤页」与 pageHealth「孤儿页」同口径（无反向链接且未挂卡）", () => {
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(
    host.includes("(backlinks.get(page.slug) ?? 0) === 0 && !(page.cardIds ?? []).length"),
    "图谱孤页必须按 pageHealth 同口径计算，不得再按入链+出链都为 0",
  );
  assert.ok(!host.includes("link.slug !== page.slug).length === 0"), "旧的「无出链」孤页口径应移除");
});

test("BUG-133 / P10 回归：详情缓存按列表签名与视图失效，待审草稿默认走草稿视图", () => {
  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  assert.ok(src.includes("function clpResolvePageView(views, slug, page)") && src.includes("const hasDraft = page?.draft === true || page?.hasDraft === true;"), "默认视图：草稿页与存在待审草稿的已发布页都应进入草稿视图，发布后无稿则自动回到已发布");
  assert.ok(pages.includes("const [pageView, setPageView] = useState({});"), "视图切换状态必须保留，避免 pageView 未定义");
  assert.ok(pages.includes("const pagesSig = pages.map((page) => ["), "页面列表签名要包含草稿/待审/更新时间/修订数");
  assert.ok(pages.includes("page.hasDraft === true ? 1 : 0") && pages.includes('page.draftUpdatedAt ?? ""'), "列表签名要纳入 hasDraft 与真实草稿更新时间");
  assert.ok(pages.includes("if (pagesSigRef.current === pagesSig) return;"), "列表签名未变时不重复请求详情");
  assert.ok(pages.includes("const resolved = clpResolvePageView(pageView, expanded, page);") && pages.includes("loadDetail(expanded, resolved.view);"), "列表签名变化时要先清理过期视图，再按解析后的当前视图重新拉取已展开页详情");
  assert.ok(pages.includes("if (detailReq.current[slug] !== reqId) return;"), "详情请求要用序号防止乱序覆盖");
  assert.ok(pages.includes("{ ...payload.value, view: actualView, requestedView: view, sig }"), "详情缓存要记录后端实际视图、用户请求视图与列表签名");
  assert.ok(pages.includes("if (info && !info.error && info.view === view && info.sig === pagesSigRef.current) return;"), "打开页面时签名或视图变化要刷新缓存，失败缓存不得挡住重试");
  assert.ok(pages.includes("if (info && !info.error && info.view === nextView && info.sig === pagesSigRef.current) return;"), "正文互链跳转同样校验视图与签名");
  assert.ok(pages.includes("const pageHasDraft = pageSummary?.hasDraft === true && pageSummary?.draft !== true;"), "只有存在待审草稿的已发布页显示已发布/草稿切换");
  assert.ok(pages.includes('["published", t("已发布")], ["draft", t("草稿（新）")]'), "已发布页有新草稿时提供已发布/草稿（新）切换");
  assert.ok(pages.includes('"data-on": currentView === key ? "1" : "0"'), "切换条高亮跟随详情缓存所对应的视图");
});

test("BUG-100 / P10 回归：健康页断链行用 from.slug → [[slug]]，不显示 [[undefined]]", async () => {
  const src2 = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.ok(src2.includes("row.from?.slug"), "断链必须显示来源页 slug");
  assert.ok(src2.includes('(row.from?.slug ?? "?") + " → [[" + row.slug + "]]"'), "断链目标取 health 行的 slug 字段");
  assert.ok(!src2.includes("[[${row.target}]]"), "health 行没有 target 字段");
});

test("BUG-105 回归：设置页「只读」用统一开关控件（拨点+开/关），仍保留开启二次确认", () => {
  assert.ok(src.includes('className: "cl-switch" + (config.readOnly === true ? " on" : "")'), "只读要复用 .cl-switch 开关样式，与提醒/页面写入一致");
  assert.ok(src.includes('role: "switch", "aria-checked": config.readOnly === true'), "只读开关要有 role=switch 与 aria-checked");
  assert.match(src, /armReadOnly \? t\("再点一次确认"\) : t\("关"\)/, "开启只读仍需二次确认，文案保留");
  assert.ok(!src.includes('size: "sm", variant: config.readOnly ? "primary" : "ghost"'), "旧的文字按钮样式应移除");
});

test("BUG-102 回归：报错统一危险红色，输入改动或改回原值都会清掉旧错误", () => {
  // 危险色变量两套主题都要有（亮色/暗色），且不再引用不存在的 --cl-warn
  assert.ok(src.includes("--cl-danger: #e5484d;"), "缺少亮色 --cl-danger");
  assert.ok(src.includes("--cl-danger: #ff7b72;"), "缺少暗色 --cl-danger");
  assert.ok(!src.includes("var(--cl-warn)"), "不应再引用未定义的 --cl-warn");
  // 设置页错误与状态读取错误的文字都必须是危险色
  assert.ok(src.includes('error ? h(Card, { quiet: true }, h("div", { style: { color: "var(--cl-danger)", fontSize: 12 } }, error)) : null'), "设置页错误应为红色");
  assert.ok(src.includes('style: { color: "var(--cl-danger)" }'), "状态读取错误应为红色");
  // 输入变化与改回原值都要清错，保存成功后也清错
  assert.ok((src.match(/setError\(\(prev\) => \(prev \? "" : prev\)\)/g) ?? []).length >= 2, "输入 onChange 应清错");
  assert.ok(src.includes('onChange: () => { setError((prev) => (prev ? "" : prev)); },'), "缺少 onChange 清错绑定");
  assert.ok(src.includes('if (next === String(config.artifactsDir ?? "")) { setError(""); return; }'), "改回原值应清错");
  assert.ok(src.includes('if (checked.value === value) { setError(""); return; }'), "数字框通过整数校验并改回原值时应清错");
  assert.ok(src.includes('onChange: () => { clearNumberError(key); setError((prev) => (prev ? "" : prev)); },'), "数字框改动时应清掉全局与本字段的旧错误");
  assert.match(src, /setError\(""\);\s*onToast\?\.\(t\("已保存"\)\)/, "保存成功应先清错再提示已保存");
});


test("BUG-2 回归：开课向导不默认高亮任一阶段（点哪个才选哪个）", () => {
  assert.ok(
    src.includes(
      'h(Btn, { key: phase, size: "sm", variant: "ghost", onClick: () => onFill(t("{0}。我想学：", [text])) }, t(label)))',
    ),
    "开课向导三个阶段按钮应全部是 ghost，不再默认把「从零开始」高亮成已选",
  );
  assert.ok(!src.includes('variant: phase === "beginner" ? "primary" : "ghost"'), "旧的默认高亮应移除");
});

test("U03 口径回归：cl_weekly 渲染用「复习 N 次（M 张卡）」，与面板趋势「复习 N 次」同单位", () => {
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(host.includes("回看 **${totals.reviews ?? 0}** 次（${totals.cards ?? 0} 张卡）"), "cl_weekly 文案要同时给次数与去重卡数");
  assert.ok(!host.includes("复习 **${totals.cards ?? 0}** 张 · 新增"), "旧的只写「复习 M 张」容易与面板次数混读");
});


test("趋势屏两维度回归：柱图拆成学习/复习两组柱并带图例，cl_weekly 同步拆分口径", () => {
  const host = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.ok(src.includes('className: "cl-bars cl-bars-split"'), "趋势屏柱图要区分学习/复习两组柱");
  assert.ok(src.includes('className: "is-learn"') && src.includes('className: "is-review"'), "每天要有学习柱与复习柱");
  assert.ok(src.includes('cl-bar-dot is-learn') && src.includes('cl-bar-dot is-review') && src.includes('t("学习")') && src.includes('t("复习")'), "趋势屏要有学习/复习图例");
  assert.ok(src.includes('t("学习 {0} 次 · 复习 {1} 次 · 新卡 {2} 张"'), "趋势屏总计要分别显示学习/复习事件次数与新卡张数，单位不混");
  assert.ok(src.includes('"学习 {0} 次 · 复习 {1} 次 · 新卡 {2} 张": "{0} learning events · {1} review events · {2} new cards"'), "新增中文字串要有对应英文");
  assert.ok(host.includes("新学 **${totals.learnedReviews ?? 0}** 次（${totals.learnedCards ?? 0} 张卡）"), "cl_weekly 也要拆开学习与复习，口径与面板一致");
});

test("BUG-106 回归：路径单元全量列表归路径屏，启动页只保留下一步入口", () => {
  const startFn = src.indexOf("function ScreenStart(");
  const pathFn = src.indexOf("function ScreenPath(", startFn);
  const pathEnd = src.indexOf("function ScreenHint(", pathFn);
  const startBlock = src.slice(startFn, pathFn);
  const pathBlock = src.slice(pathFn, pathEnd);
  assert.ok(pathBlock.includes("planTreeOf(activeNodes)") && pathBlock.includes("tree.roots.length"), "路径屏应继续渲染完整路径树（排除归档节点）");
  assert.ok(pathBlock.includes('const activeNodes = nodes.filter((node) => node.status !== "archived")'), "路径屏统计与树形渲染要排除归档节点");
  assert.ok(!/nodes\.slice\(\s*0\s*,\s*4\s*\)/.test(pathBlock), "路径屏不能截断为前 4 个单元（BUG-106 不回退）");
  assert.ok(!startBlock.includes("data.plan.nodes.map("), "启动页不再重复渲染完整学习路径列表");
  assert.ok(startBlock.includes('t("查看路径图")') && startBlock.includes('go?.("path")'), "启动页保留通往路径屏的入口");
  assert.ok(startBlock.includes('t("{0}/{1} 个学习项", [plan.progress.done, plan.progress.total])'), "下一步摘要继续按学习项显示全部单元进度 total");
  assert.ok(!startBlock.includes('t("{0}/{1} 章"'), "启动页不应再把叶子学习项误称为章");
});

test("BUG-124 回归：启动页合并摘要卡并把低频内容折叠，不再堆叠十个区块", () => {
  const startFn = src.indexOf("function ScreenStart(");
  const startBlock = src.slice(startFn, src.indexOf("function ScreenPath(", startFn));
  assert.ok(startBlock.includes("TodayProgress"), "启动页保留今日进展区块");
  assert.ok(startBlock.includes('t("学习主旨")') && startBlock.includes("goalOutcome"), "学习主旨合入目标摘要卡");
  assert.ok(startBlock.includes('t("目标")') && startBlock.includes('t("学习主旨")') && startBlock.includes('t("下一步")'), "目标、主旨、下一步合并在同一张摘要卡");
  assert.ok(startBlock.includes('h("details", { className: "cl-start-details" }') && startBlock.includes('h(LearningFlow'), "学习闭环折叠进 details 且保留组件");
  assert.ok(startBlock.includes('t("能力一览")') && startBlock.includes("CAP_ITEMS.filter"), "能力一览折叠但保留全部条目");
  assert.ok(!startBlock.includes('t("开始一轮")'), "启动页去掉独立的开始一轮卡");
  assert.ok(!startBlock.includes('t("复制一句起步话")') || startBlock.includes("cl-start-foot"), "起步话等动作收进底部一行");
  assert.ok(!startBlock.includes("cl-plan-list"), "启动页不再有完整学习路径列表");
  assert.ok(!startBlock.includes('t("工作区设置")') || startBlock.includes("去设置"), "工作区设置合并为底部摘要与去设置入口");
  assert.ok(!startBlock.includes('t("开课向导")') || startBlock.includes("!goal && !planNodes.length"), "开课向导只在无目标且无路径时显示");
  assert.ok(src.includes(".cl-start-details > summary") && src.includes(".cl-start-foot"), "折叠区与底部摘要行有对应样式");
});

test("体验项回归：亮色默认主色在白底与淡底上对比度 ≥ 4.5（hero 无独立光晕）", () => {
  // WCAG 相对亮度
  const lum = (hex) => {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  // 淡底 = 白色背景叠加 10% 主色（--cl-accent-dim）
  const mix = (accent, alpha) => "#" + [1, 3, 5].map((i) => Math.round((parseInt(accent.slice(i, i + 2), 16) * alpha + 255 * (1 - alpha))).toString(16).padStart(2, "0")).join("");
  const m = src.match(/--cl-accent:\s*(#[0-9a-fA-F]{6});/);
  assert.ok(m, "亮色默认 --cl-accent 必须存在");
  const accent = m[1];
  assert.ok(contrast(accent, "#ffffff") >= 4.5, "--cl-accent 在白底上对比不足 4.5:1");
  assert.ok(contrast(accent, mix(accent, 0.10)) >= 4.5, "--cl-accent 在 10% 淡底（chip/环形周围）上对比不足 4.5:1");
  assert.ok(!/radial-gradient|text-shadow|box-shadow/.test((src.match(/\.cl-hero[^{]*\{[^}]*\}/g) ?? []).join("")), "hero 不应有独立光晕/阴影样式");
});

test("BUG-124 回归：启动页启动细节折叠与底部入口组件存在", () => {
  const startFn = src.indexOf("function ScreenStart(");
  const startBlock = src.slice(startFn, src.indexOf("function ScreenPath(", startFn));
  assert.ok(startBlock.includes('!goal && !planNodes.length && data.diagnosis?.phase'), "开课向导显示条件收敛");
  assert.ok(startBlock.includes('t("开始学习")') && startBlock.includes('t("调整目标")'), "主操作仍保留开始学习与调整目标");
  assert.ok(startBlock.includes("nextCard") && startBlock.includes('node.status !== "done" ? h(Btn'), "下一步单元保留先学按钮（BUG-92 不回退）");
  assert.ok(startBlock.includes('t("看知识页")') && startBlock.includes('t("今天先不学")') && startBlock.includes('t("复制一句起步话")'), "底部保留知识页、起步话与今天先不学入口");
});


test("面板回归：插件版本只在「全局设置」显示，工作区屏不显示版本/更新时间；未初始化状态也带版本", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  const todayStart = src.indexOf("function ScreenToday");
  const startFn = src.indexOf("function ScreenStart");
  assert.ok(todayStart > 0 && startFn > todayStart, "找不到 ScreenToday/ScreenStart");
  const todayBlock = src.slice(todayStart, startFn);
  assert.ok(!todayBlock.includes("meta?.version"), "工作区「今天」屏不应显示插件版本");
  assert.ok(!todayBlock.includes("更新于"), "工作区「今天」屏不应显示更新时间");
  const lookStart = src.indexOf("function ScreenAppearance");
  assert.ok(lookStart > 0, "找不到 ScreenAppearance");
  const lookEnd = src.indexOf("let bgBlobUrl = null;", lookStart);
  const lookBlock = src.slice(lookStart, lookEnd);
  assert.ok(lookBlock.includes('t("插件版本")') && lookBlock.includes("data?.meta?.version"), "全局设置缺少「插件版本」展示");
  assert.ok(host.includes("meta: { version: PLUGIN_VERSION }"), "未初始化/未绑定项目状态也要返回插件版本");
  assert.ok(host.includes("const PLUGIN_VERSION ="), "宿主需要统一的插件版本读取");
});

test("面板回归：今天屏与启动屏把今日进展做成显著区块（新建卡 / 今天已回忆 / 新建知识页）", () => {
  assert.ok(src.includes('function TodayProgress({ plan })'), "缺少今日进展组件 TodayProgress");
  assert.ok(src.includes('h(TodayProgress, { plan })'), "今天屏要渲染显著今日进展区块");
  assert.ok(src.includes('h(TodayProgress, { plan: data.todayPlan })'), "启动屏要渲染同样的今日进展区块");
  assert.ok(src.includes('t("新建卡")') && src.includes('t("今天已回忆")') && src.includes('t("新建知识页")'), "进展区块要露出新建卡、今天已回忆、新建知识页");
  assert.ok(!src.includes('t("笔记落账")') && !src.includes("notesToday"), "退休的随记计数不再出现在面板");
  assert.ok(!src.includes('t("新学卡")'), "进展区块不再把当天新建卡误写成新学卡");
  assert.ok(src.includes('.cl-progress-grid b {') && src.includes('font-size: 23px'), "进展区块要用与复习同等视觉权重的大数字");
  assert.ok(src.includes('createdToday ?? 0') && src.includes('reviewedToday ?? 0') && src.includes('pagesCreatedToday ?? 0'), "进展区块只读 todayPlan 的新建卡 / 今天已回忆 / 新建知识页数字");
  assert.ok(src.includes('if (newCards === 0 && reviewed === 0 && newPages === 0) return null;'), "三项全为 0 时不显示进展区块");
  assert.ok(src.includes('className: "cl-help", title: helpText'), "进展每项要带 ? 说明（helpText）");
  assert.ok(src.includes('编码固化 · 建卡') && src.includes('间隔提取 · 回忆') && src.includes('编码固化 · 沉淀'), "? 说明要写清对应学习方法阶段与知识页口径");
  assert.ok(src.includes('t("编码固化 · 沉淀：今天首次新建的知识页数（草稿和已发布都算；同一页继续修改、再次发布只算一次；只修订旧页不计；按学习的逻辑日统计）。")'), "新建知识页的 ? 说明要讲明首次创建、去重与逻辑日口径");
  assert.ok(src.includes('t("新建 {0} 张卡 · 复习 {1} 次 · 新页 {2} 张", [newCards, reviewed, newPages])'), "进展区块右上角摘要统一带张 / 次 / 页");
});

test("回归：待复习屏柱图不重叠、导航徽标与阶段计数口径一致", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(!src.includes('className: "cl-bars", style: { height: 56'), "柱图容器不得锁死 56px 内联高度（子项会向上溢出盖住 kicker）");
  assert.ok(src.includes(".cl-bars { display: flex; align-items: flex-end; gap: 10px; min-height: 108px;"), "柱图容器应为 min-height，允许随内容撑开");
  assert.ok(src.includes("today: data?.todayPlan?.due?.total ?? 0"), "今天徽标要取 todayPlan.due.total（对象不能直接当数字）");
  assert.ok(src.includes("review: data?.queue?.due?.total ?? 0"), "待复习徽标要取 queue.due.total（不存在 queue.counts）");
  assert.ok(src.includes("pages: countOr(data?.pagesTotal, (data?.pages ?? []).filter((page) => page.draft !== true).length)"), "知识库徽标优先用全量已发布数 pagesTotal（D07），旧宿主缺字段时回退预览行且不计纯草稿页");
  assert.ok(host.includes("else if (card.state !== \"new\" && dueDate <= now) dueList.push(card);"), "收中到期的卡要进待复习组（与队列该复习同口径）");
  assert.ok(host.includes("else if (card.state === \"learning\" && dueDate > now) learning.push(card);"), "学习中只放未到期的学习中卡");
});

test("回归：今日可学 = min(额度, 库存)，面板同时展示今日额度与待学总数", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(src.includes('"今日可学 / 待学总数": "Available today / total waiting"'), "EN 缺「今日可学 / 待学总数」");
  assert.ok(src.includes('[t("今日可学 / 待学总数"), newCardDisplay.value, true, newCardHelp()]'), "启动屏统计格并列显示今日可学与待学总数，并附口径说明");
  assert.ok(host.includes("newLearnable: queue.new.learnable"), "状态接口要下发 newLearnable");
  assert.ok(host.includes("newAvailable: queue.new.available"), "状态接口要下发 newAvailable，供面板区分额度和库存");
  const toolView = fs.readFileSync(path.join(here, "..", "src", "core", "tool-view.mjs"), "utf8");
  assert.ok(host.includes("queueSummary(value)"), "renderQueue 应走统一的 queueSummary 归一");
  assert.ok(toolView.includes("const freshQuota = fresh.learnable ?? fresh.quotaLeft ?? today.newLearnable ?? today.newAvailable ?? today.newQuota ?? 0;"), "cl_today/cl_review_queue 渲染要优先用可学数并兼容三入口字段");
});

test("回归：页面数据口径（草稿标记按 id、详情/导出按视图、状态修订用 id）", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(host.includes("const draftById = new Map([...store.draftPages.values()].map((page) => [page.id, page]));"), "待审草稿要按 id 索引全部草稿（不受 drafts 预览截断），才能同时取标记与草稿更新时间（BUG-158/D18）");
  assert.ok(host.includes("const draft = draftById.get(page.id);"), "已发布页按 id 找到待审草稿");
  assert.match(host, /hasDraft: Boolean\(draft\),\s*draftUpdatedAt: draft\?\.updatedAt \?\? null,/, "已发布页的待审标记与真实草稿时间按 id 判定（可附只读摘要派生）");
  assert.ok(host.includes("const revisionMap = pageRevisionsMap(store, pageRows.map((page) => page.id), 4);"), "状态接口一次按 page.id 批量取修订（不是 slug、不逐页读文件）");
  assert.ok(host.includes("revisions: (revisionMap.get(page.id) ?? []).map((entry) => ({ revision: entry.revision, at: entry.at, title: entry.title })),"), "状态接口按 page.id 从修订映射取每条页面的修订");
  assert.ok(host.includes('hasDraft: Boolean(draftView && entry.store.publishedPages.get(page.id))'), "纯草稿页不应再标 hasDraft，避免已发布/草稿切换残留");
  assert.ok(host.includes('const page = body?.view === "draft" && draftView ? draftView : (publishedView ?? found);'), "导出要按当前视图选择已发布/草稿对象");
  assert.ok(src.includes('view: info.view ?? "published"'), "面板导出要带上当前查看视图");
  assert.ok(src.includes("const pageTotal = countOr(data.pagesTotal, pages.filter((page) => page.draft !== true).length);"), "知识库屏计数优先用全量已发布数 pagesTotal（D07），旧宿主回退可见行且纯草稿另列");
});

test("学习内容完整可见：卡片行可展开完整内容（题面/答案/判据/理由/来源/引文/标签）", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(src.includes("function CardDetail({ item })"), "缺少完整内容组件 CardDetail");
  assert.ok(src.includes("function ExpandableFlatRow(") && src.includes("function ExpandableListRow("), "学习行需要可点击/键盘展开");
  assert.ok(src.includes('role: "button"') && src.includes('"aria-expanded": open'), "展开行要可访问（role=button + aria-expanded）");
  assert.ok(src.includes("onKeyDown: (event) =>") && src.includes('event.key === "Enter"'), "支持键盘 Enter/Space 展开");
  assert.ok(src.includes('t("参考答案")') && src.includes('t("判据（{0} 条）"') && src.includes('t("对照说明")') && src.includes('t("来源信息")') && src.includes('t("引文")') && src.includes('t("标签")'), "展开区要展示完整学习内容");
  assert.ok(src.includes('t("点一行看完整内容")'), "今天已过区块文案要说明可点开看完整内容");
  assert.ok(src.includes('"参考答案": "Reference answer"') && src.includes('"点一行看完整内容": "Click a row to see full content"'), "新增文案要有英文翻译");
  assert.ok(host.includes("const cardDetail = (card) => ({"), "宿主状态接口需要统一卡片详情投影");
  assert.ok(host.includes("...cardDetail(card)"), "队列/阶段/今日行都要带完整卡片详情");
  assert.ok(host.includes("back: card.back ?? \"\"") && host.includes("criteria: Array.isArray(card.criteria) ? card.criteria : []"), "卡片详情要含答案与判据");
  assert.ok(host.includes("answerSummary: log.answerSummary ?? null") && host.includes("criteriaHit: Array.isArray(log.criteriaHit) ? log.criteriaHit : null"), "今日已过行要带判分理由与命中判据");
  assert.ok(host.includes("if (rows.length >= 50) break;"), "今日已过卡列表上限要足够展示全部学习内容");
  assert.ok(host.includes("errorView(store, { now, project: scopedProject, limit: 50 })"), "错题页最近记录要能展示窗口内全部卡片");
  const errTest = fs.readFileSync(path.join(here, "..", "src", "core", "status.mjs"), "utf8");
  assert.ok(errTest.includes("back: card?.back ?? \"\"") && errTest.includes("criteria: Array.isArray(card?.criteria) ? card.criteria : []"), "errorView recent 要带完整卡片内容");
});

test("回归：已复习与待复习用颜色区分（今天屏与待复习屏）", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(host.includes("reps: card.reps ?? 0"), "状态接口的阶段卡行要带 reps，供界面区分已复习");
  assert.ok(src.includes("reviewState") && src.includes('label: t("已排期"), tone: "accent", cls: "is-reviewed"'), "待复习屏要给未到期已排期行用主色标记，且不误标已复习");
  assert.ok(!src.includes('label: t("已复习")'), "待复习屏行内标签不再误用已复习");
  assert.ok(src.includes('label: t("待复习"), tone: "warm", cls: "is-pending"'), "待复习屏要给待复习行用暖色（warm）标记");
  assert.ok(src.includes('if (item.state !== "scheduled" && Number.isFinite(dueMs) && dueMs <= nowMs) return { label: t("待复习")'), "到期未过的学习中卡也按待复习暖色标记（先判 due，再判状态）");
  assert.ok(src.includes(".cl-list > li.is-pending { box-shadow: inset 2px 0 0 var(--cl-warm)") && src.includes(".cl-list > li.is-reviewed { box-shadow: inset 2px 0 0 var(--cl-accent)"), "已复习/待复习行要有不同颜色侧条");
  assert.ok(src.includes('.cl-rowflat.is-pending { box-shadow: inset 2px 0 0 var(--cl-warm)') && src.includes('.cl-rowflat.is-done { box-shadow: inset 2px 0 0 var(--cl-accent)'), "今天屏待复习/已复习行也要有颜色区分");
  assert.ok(src.includes('h(Chip, { tone: "warm" }, t("待复习"))') && src.includes('"已复习": "Reviewed"'), "今天屏待复习标签要用暖色 chip，EN 同步");
  assert.ok(src.includes('[t("待复习"), stageCount("review"), "var(--cl-warm)"]') && src.includes('[t("已排期"), stageCount("scheduled"), "var(--cl-accent)"]'), "构成堆叠条：待复习用暖色、已排期（已复习）用主色绿，与列表 chip 语义一致");
  assert.ok(src.includes(".cl-bars i.is-due-split") && src.includes(".cl-bars i.is-due-split > span.is-due-now") && src.includes(".cl-bars i.is-due-split > span.is-due-later") && src.includes('className: "is-pending is-due-split"'), "待复习首柱用暖色实心段与斜纹段区分现在/今天稍后，后续柱仍用主色/弱化样式");
});

test("先学后测闭环：启动屏展示学习闭环，今天屏区分旧卡复习与新内容", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.ok(client.includes("function LearningFlow({ data, onFill })"), "缺少九步学习闭环组件 LearningFlow");
  assert.ok(client.includes("function TodayFlowGuide({ data, onFill })"), "今天屏缺少两条路引导组件 TodayFlowGuide");
  assert.ok(client.includes('t("学习闭环")') && client.includes('t("先学再回忆，九步走完一整轮；新内容先一起弄明白，旧卡先自己回想。")'), "启动屏要有学习闭环与先学后测说明");
  assert.ok(client.includes('const dueCards = cards.filter((item) => item.state !== "new");'), "今天屏要分出旧卡复习");
  assert.ok(client.includes('const newCards = cards.filter((item) => item.state === "new");'), "今天屏要分出新内容");
  assert.ok(client.includes('t("旧卡复习 · {0}", [dueCardsTotal])') && client.includes('t("新内容 · {0}", [newCardsTotal])'), "今天屏旧卡/新内容分组标题（全量计数）");
  assert.ok(client.includes("h(TodayFlowGuide, { data, onFill })") && client.includes("h(LearningFlow, { data, onFill })"), "启动/今天屏要挂载新引导组件");
  assert.ok(client.includes('t("先学再回忆")') && client.includes('"先学再回忆": "Learn first, then recall"'), "新内容行用先学再测标记且 EN 同步");
  assert.ok(client.includes('"学习闭环": "Learning loop"') && client.includes('"先学再回忆": "Learn first, then recall"'), "新增文案要有英文翻译");
  assert.ok(!/到期/.test(client), "用户可见文案统一用「该复习」，不能出现旧词「到期」");
});

test("学习闭环与今天引导可点击预填，旧卡行不再误标已过", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.ok(client.includes('h("button", {') && client.includes('className: "cl-flow-step"') && client.includes('onClick: () => onFill(promptFor(step.id))'), "九步学习闭环每一步要可点击预填对应提示");
  assert.ok(client.includes('const promptFor = (id) =>') && client.includes('if (id === "demo")') && client.includes('if (id === "check")'), "步骤卡要按步骤映射对应的学习提示");
  assert.ok(!client.includes('h("button", { type: "button", className: "cl-link", onClick: action.props.onClick }, t("下一步"))'), "学习闭环底部只保留一个下一步动作按钮，不重复渲染「下一步」");
  assert.ok(client.includes('className: "cl-flow-branch"') && client.includes('onClick: dueTotal > 0 ? () => onFill(oldPrompt) : undefined') && client.includes('onClick: newLearnable > 0 ? () => onFill(newPrompt) : undefined'), "今天屏两条路整卡可点击预填");
  assert.ok(client.includes('.cl-flow-step:hover') && client.includes('.cl-flow-branch:hover') && client.includes('.cl-flow-step:focus-visible'), "可点击卡片要有 hover/键盘焦点样式");
  assert.ok(client.includes('"点一下把这一步交给对话": "Click to start this step in chat"'), "新提示文案要有英文翻译");
  const dueBlock = client.slice(client.indexOf('t("旧卡复习 · {0}"'), client.indexOf('t("新内容 · {0}"'));
  assert.ok(dueBlock.includes('extra: h(Chip, { tone: "warm" }, t("待复习")),') && !dueBlock.includes("reviewedToday"), "今天屏旧卡复习列表按待复习标记，不再用已过造成与待复习数量矛盾");
  assert.ok(client.includes('const learnedToday = todayCards.some((item) => item.reviewKind === "learn" || item.reviewKind === "relearn")') && client.includes('learn: learnedToday') && !client.includes('created) > 0 || created > 0') && !client.includes('|| created > 0 || reviews > 0'), "学习闭环的学习/示范/确认步要按今日真实学习记录判定，不把仅建卡当成学完");
});

test("学习路径图：独立路径屏、树形嵌套、拖动/按钮排序持久化与 Start 入口", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  assert.ok(client.includes('["path", "路径", "tree"]'), "导航要有「路径」屏（树形图标）");
  assert.ok(client.includes("function ScreenPath("), "缺少独立路径屏组件 ScreenPath");
  assert.ok(client.includes("function planTreeOf(") && client.includes("function flattenPlanTree("), "需要把节点按父子关系构树并可展开回顺序");
  assert.ok(client.includes('className: "cl-path-outline"') && client.includes('className: "cl-path-children"'), "路径图要有树形大纲层级样式");
  assert.ok(client.includes("draggable: true") && client.includes("onDragStart:") && client.includes("onDrop:"), "节点要支持拖动排序");
  assert.ok(client.includes("onClick: () => moveWithin(selected.id, -1)") && client.includes("onClick: () => moveWithin(selected.id, 1)"), "详情面板提供上移/下移按钮便于键盘与触屏");
  assert.ok(client.includes('"/api/continue-learning/plan-order"') && client.includes('t("顺序已保存")'), "拖动后要保存顺序并提示");
  assert.ok(client.includes('t("只能在同一个分支内调整顺序")'), "跨分支拖动要有明确提示");
  assert.ok(client.includes('t("查看路径图")') && client.includes('go?.("path")'), "启动屏路径卡要有查看路径图入口");
  assert.ok(client.includes('"查看路径图": "View path map"') && client.includes('"拖动节点可调整同一分支内的顺序": "Drag nodes to reorder within a branch"'), "路径屏新增文案要有英文翻译");
  assert.ok(client.includes('screen === "path" ? h(ScreenPath'), "主路由要挂载路径屏");
  assert.ok(host.includes('path: "/api/continue-learning/plan-order"') && host.includes("planOrderRoute?.()"), "宿主要有 plan-order 路由并在卸载时清理");
});

test("BUG-123 回归：路径屏改为树形大纲 + 详情面板（版本 B），默认只展开首阶段", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  assert.ok(client.includes('className: "cl-path-b"'), "路径屏要有版本 B 双栏容器");
  assert.ok(client.includes('className: "cl-path-outline"') && client.includes('className: "cl-path-stage"'), "左侧要有可折叠阶段大纲");
  assert.ok(client.includes('className: "cl-path-row"') && client.includes('className: "cl-path-detail"'), "左侧为紧凑节点行，右侧为详情面板");
  assert.ok(client.includes('t("阶段 {0}", [(selectedMeta?.stageIndex ?? 0) + 1])') && client.includes('t(selectedMeta?.depth >= 2 ? "节 {0}" : "章 {0}", [selectedLabel])'), "详情要标明阶段层级与编号（三级用节）");
  assert.ok(client.includes('t(allOpen ? "全部收起" : "全部展开")') && client.includes('t("恢复默认顺序")'), "顶部要有全部展开/收起与恢复默认顺序");
  assert.ok(client.includes("if (firstRoot) initialOpen.add(firstRoot.id);"), "默认只展开第一个阶段");
  assert.ok(client.includes('onClick: () => toggleStage(root.id)') && client.includes('"aria-expanded": isOpen'), "点击阶段标题可展开/收起");
  assert.ok(client.includes('onClick: () => setSelectedId(node.id)'), "点击节点选中并更新详情");
  assert.ok(client.includes('selected.summary ? h("div"') && client.includes('selectedTags.map') && client.includes('selectedDeps.map'), "详情面板展示摘要、标签与依赖");
  assert.ok(client.includes('t(selectedMeta?.depth >= 2 ? "先学这一节" : "先学这一章")') && client.includes('moveWithin(selected.id, -1)'), "详情面板提供先学与上下移（三级节点用节）");
  assert.ok(client.includes("@container (max-width: 640px)") && client.includes(".cl-wf-wrap .cl-path-b { grid-template-columns: 1fr; }"), "窄版要转为单列");
  assert.ok(client.includes('"路径大纲": "Path outline"') && client.includes('"全部展开": "Expand all"') && client.includes('"全部收起": "Collapse all"') && client.includes('"章 {0}": "Chapter {0}"') && client.includes('"先学这一节": "Learn this section first"') && client.includes('"开始学习，先学「{0}」这一节": "Start learning with the section “{0}”"'), "版本 B 新增文案要有英文翻译");
});


test("BUG-125 回归：路径屏任意深度树形层次与子项折叠", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const fnStart = client.indexOf("function planTreeOf(nodes) {");
  const fnEnd = client.indexOf("\n\n    function flattenPlanTree", fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart, "缺少 planTreeOf 实现");
  const planTreeOf = new Function(client.slice(fnStart, fnEnd) + "\nreturn planTreeOf;")();
  const nodes = [
    { id: "n1", title: "阶段", status: "todo" },
    { id: "n1.1", title: "单元", status: "todo" },
    { id: "n1.1a", title: "子项 A", status: "todo" },
    { id: "n1.1a.1", title: "子项 A1", status: "todo" },
    { id: "n1.1a.1b", title: "子项 A1b", status: "todo" },
    { id: "n1.2", title: "下一单元", status: "todo" },
  ];
  const tree = planTreeOf(nodes);
  assert.deepEqual(tree.roots.map((node) => node.id), ["n1"], "n1 应是根阶段");
  assert.deepEqual((tree.childrenOf.get("n1") ?? []).map((node) => node.id), ["n1.1", "n1.2"], "直接子项应挂 n1");
  assert.deepEqual((tree.childrenOf.get("n1.1") ?? []).map((node) => node.id), ["n1.1a"], "带字母后缀的子项应挂到 1.1 下而不是与 1.1 同级");
  assert.deepEqual((tree.childrenOf.get("n1.1a") ?? []).map((node) => node.id), ["n1.1a.1"], "多级数字子项应继续嵌套");
  assert.deepEqual((tree.childrenOf.get("n1.1a.1") ?? []).map((node) => node.id), ["n1.1a.1b"], "任意更深层级也应保持父子关系");
  assert.ok(client.includes("const renderNode = (node, depth) =>"), "路径屏应递归渲染节点");
  assert.ok(client.includes("children.map((child) => renderNode(child, depth + 1))"), "子项应递归渲染任意深度");
  assert.ok(client.includes('className: "cl-path-tree-children"'), "嵌套子项要有层级容器");
  assert.ok(client.includes("toggleBranch(node.id)") && client.includes('"aria-expanded": branchOpen'), "有子项的节点应可折叠");
  assert.ok(client.includes(".cl-path-tree-children { display: grid; gap: 4px; margin-left: 11px; padding-left: 10px; border-left: 1px dashed"), "嵌套层级要有缩进与连接线");
  assert.ok(client.includes('"收起子项": "Collapse sub-items"') && client.includes('"展开子项": "Expand sub-items"') && client.includes('"{0} 项": "{0} items"'), "新增层级文案要有英文翻译");
});

test("BUG-127 回归：其余页面按先学后测架构统一（今天双轨、待复习只列旧卡、导航分组、收尾带进展）", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const todayStart = client.indexOf("function ScreenToday(");
  const todayEnd = client.indexOf("function ScreenStart(", todayStart);
  const today = client.slice(todayStart, todayEnd);
  assert.ok(today.includes('t("旧卡待复习")') && today.includes('t("今日可学 / 待学总数")') && today.includes('t("今日建议")'), "今天屏统计聚焦旧卡待复习/今日可学与待学总数/今日建议");
  assert.ok(today.includes('onClick: () => onFill(t("开始学习"))') && today.includes('h(TodayProgress, { plan })'), "今天屏主按钮统一为开始学习并保留今日进展");
  const reviewStart = client.indexOf("function ScreenReview(");
  const reviewEnd = client.indexOf("function ScreenFinish(", reviewStart);
  const review = client.slice(reviewStart, reviewEnd);
  assert.ok(review.includes('function ScreenReview({ data, onCopy, onFill, go })'), "待复习屏接收 go 用于跳转今天");
  assert.ok(review.includes('(data.queue?.cards ?? []).filter((item) => item.state !== "new")') || review.includes('filter((item) => item.state !== "new")'), "待复习屏只列旧卡，不混入新卡");
  assert.ok(review.includes('kicker: t("旧卡复习")') && review.includes('t("开始复习旧卡")'), "待复习屏聚焦旧卡复习");
  assert.ok(review.includes('go("today")') && review.includes('t("去先学新内容")'), "没有旧卡时引导去今天先学新内容");
  const finishStart = client.indexOf("function ScreenFinish(");
  const finishEnd = client.indexOf("function ScreenSettings(", finishStart);
  assert.ok(client.slice(finishStart, finishEnd).includes('h(TodayProgress, { plan: data.todayPlan })'), "收尾屏也要展示今日进展");
  assert.ok(client.includes('const NAV_GROUP_STARTERS = new Set(["today", "pages", "finish"]);'), "导航按学习/知识/收尾分组");
  assert.ok(client.includes(".cl-nav button.is-group { margin-top: 10px; border-top: 1px solid var(--cl-border);") && client.includes(".cl-wb-nav button.is-group { margin-left: 8px;"), "分组分隔样式存在");
  assert.ok(client.includes('t("学习和复习发生在对话里；")') && client.includes('t("工作台负责看路径与节奏。")'), "侧栏底部说明同步为新架构");
  assert.ok(!client.includes('t("复习发生在对话里；")'), "旧侧栏说明已替换");
  assert.ok(client.includes('t("最近 28 天 · 回忆记录次数：颜色越深，当天回忆记录越多")'), "趋势热力图说明用回忆记录次数口径，不再说当天过的卡张数");
  assert.ok(client.includes('"旧卡待复习": "Old cards due"') && client.includes('"今日可学 / 待学总数": "Available today / total waiting"') && client.includes('"学习和复习发生在对话里；": "Learning and review happen in the conversation;"'), "新架构文案补齐英文翻译");
});


test("BUG-130 回归：启动页与路径屏的「下一步」落到第一个可执行叶子节点，不指阶段/章节容器", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const fnStart = client.indexOf("function planTreeOf(nodes) {");
  const fnEnd = client.indexOf("\n\n    function naturalCompareId", fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart, "缺少 planTreeOf/nextPlanNode 实现");
  const nextPlanNode = new Function(client.slice(fnStart, fnEnd) + "\nreturn nextPlanNode;")();
  const nodes = [
    { id: "n1", title: "阶段一", status: "todo" },
    { id: "n1.1", title: "单元 1.1", status: "todo" },
    { id: "n1.1a", title: "模块 A", status: "todo" },
    { id: "n1.1a1", title: "课 1", status: "todo" },
    { id: "n1.1a2", title: "课 2", status: "todo" },
    { id: "n1.2", title: "单元 1.2", status: "todo" },
  ];
  const picked = nextPlanNode({ nodes });
  assert.equal(picked.id, "n1.1a1", "没有 activeNode 时应选第一个未完成叶子节点，而不是阶段 n1 或分支 n1.1");
  const active = { id: "n1.2", title: "单元 1.2", status: "active" };
  assert.equal(nextPlanNode({ nodes: [...nodes, active], activeNode: active }).id, "n1.2", "有 activeNode 时优先按 agent 指定的进行中单元");
  const withDone = nodes.map((node) => node.id === "n1.1a1" ? { ...node, status: "done" } : node);
  assert.equal(nextPlanNode({ nodes: withDone }).id, "n1.1a2", "已完成的叶子节点要跳过");
  assert.equal(nextPlanNode({ nodes: nodes.map((node) => ({ ...node, status: "done" })) }), null, "全部完成时不再返回下一步");
  assert.equal(nextPlanNode({ nodes: [{ id: "n1", title: "归档", status: "archived" }] }), null, "归档节点不计入下一步");
  const startFn = client.indexOf("function ScreenStart(");
  const startBlock = client.slice(startFn, client.indexOf("function planTreeOf(", startFn));
  assert.ok(startBlock.includes("const node = nextPlanNode(plan);"), "启动页下一步要复用 nextPlanNode，而不是直接取 plan.nodes 的第一个未完成节点");
  const pathFn = client.indexOf("function ScreenPath(");
  const pathBlock = client.slice(pathFn, client.indexOf("function ScreenHint(", pathFn));
  assert.ok(pathBlock.includes("const nextNode = nextPlanNode(plan);") && pathBlock.includes("(nextNode && byId.get(nextNode.id))"), "路径屏默认选中也要落到同一个下一步节点");
  assert.ok(pathBlock.includes("if (fallbackSelected)") && pathBlock.includes("const stageId = stageOfNode(fallbackSelected.id);"), "默认展开要覆盖下一步节点所在阶段");
});


test("BUG-128 回归：路径屏父子解析支持字母后接数字、归档不计进度、切阶段更新选中且排序保留归档 id", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const fnStart = client.indexOf("function planTreeOf(nodes) {");
  const fnEnd = client.indexOf("\n\n    function flattenPlanTree", fnStart);
  const planTreeOf = new Function(client.slice(fnStart, fnEnd) + "\nreturn planTreeOf;")();
  const nodes = [
    { id: "n1", title: "阶段一", status: "todo" },
    { id: "n1.1", title: "单元 1.1", status: "todo" },
    { id: "n1.1a", title: "子项 A", status: "todo" },
    { id: "n1.1a1", title: "课 1", status: "todo" },
    { id: "n1.1a2", title: "课 2", status: "todo" },
    { id: "n1.1b", title: "子项 B", status: "todo" },
    { id: "n1.1e", title: "子项 E", status: "todo" },
    { id: "n2", title: "阶段二", status: "todo" },
    { id: "n2.1", title: "单元 2.1", status: "todo" },
    { id: "n2.1a1", title: "复习 1", status: "todo" },
  ];
  const tree = planTreeOf(nodes);
  assert.deepEqual((tree.childrenOf.get("n1.1a") ?? []).map((n) => n.id), ["n1.1a1", "n1.1a2"], "字母后接数字的节点应挂在 n1.1a 下");
  assert.deepEqual((tree.childrenOf.get("n1.1") ?? []).map((n) => n.id), ["n1.1a", "n1.1b", "n1.1e"], "n1.1a 不应被当成 n1 的直接子项");
  assert.deepEqual((tree.childrenOf.get("n2.1") ?? []).map((n) => n.id), ["n2.1a1"], "缺中间节点时应挂最近祖先 n2.1");
  assert.equal(tree.parentOf.get("n1.1a1"), "n1.1a");
  const pathStart = client.indexOf("function ScreenPath(");
  const pathEnd = client.indexOf("function ScreenHint(", pathStart);
  const block = client.slice(pathStart, pathEnd);
  assert.ok(block.includes('const activeNodes = nodes.filter((node) => node.status !== "archived")'), "路径树只含非归档节点");
  assert.ok(block.includes("t(\"{0} 个学习项\", [progress.total])"), "顶部学习项总数使用叶子总数且不含归档节点，不把任意层级叶子都称作章");
  assert.ok(block.includes("const fullIds = [...ids, ...archivedIds.filter((id) => !ids.includes(id))]"), "保存排序时补回归档节点 id 以满足全量校验");
  assert.ok(block.includes("if (!currentlyOpen && stageOfNode(selected?.id ?? \"\") !== stageId)"), "展开其他阶段且选中不在该阶段时切换选中");
  const planSrc = fs.readFileSync(path.join(here, "..", "src/core/plan.mjs"), "utf8");
  assert.ok(planSrc.includes('const activeNodes = nodes.filter((node) => node.status !== "archived")'), "planViewOf 进度应排除归档节点");
  assert.ok(planSrc.includes("const leafNodes = planLeafNodes(activeNodes)"), "planViewOf 进度只统计叶子节点");
  assert.ok(planSrc.includes("percent: leafNodes.length === 0 ? 0 : Math.round((done / leafNodes.length) * 100)"), "完成度分母用叶子节点数");
});


test("BUG-131 回归：同一屏不重复出现相同动作按钮", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const hintsStart = client.indexOf("const SCREEN_HINTS = {");
  const hintsEnd = client.indexOf("\n    };", hintsStart);
  const hints = client.slice(hintsStart, hintsEnd);
  assert.ok(!hints.includes("重新排路径"), "路径屏底栏不再重复 Hero 的重新排路径");
  assert.ok(!hints.includes('pages:') && !hints.includes('errors:') && !hints.includes('trends:'), "已有页签/主按钮的屏不再重复列底栏动作");
  assert.ok(!hints.includes("只读模式"), "设置屏只读开关不再重复底栏快捷动作");
  assert.ok(!hints.includes('finish: [["阶段回顾"'), "收尾屏底栏不再重复 Hero 的阶段回顾按钮");
  assert.ok(hints.includes('path: [["阶段回顾"'), "路径屏保留独有的阶段回顾入口");
  const reviewStart = client.indexOf("function ScreenReview(");
  const reviewEnd = client.indexOf("function ScreenFinish(");
  const review = client.slice(reviewStart, reviewEnd);
  assert.ok(!review.includes('t("去今天先学")'), "待复习空态不再重复 Hero 的去先学新内容按钮");
  const todayStart = client.indexOf("function ScreenToday(");
  const todayEnd = client.indexOf("function ScreenStart(");
  const today = client.slice(todayStart, todayEnd);
  const emptyStart = today.indexOf("(!dueCardsTotal && !newCardsTotal && !doneTotal)");
  assert.ok(emptyStart >= 0 && !today.slice(emptyStart).includes('onFill(t("开始学习"))'), "今日空态不再重复 Hero 的开始学习按钮");
  const pagesStart = client.indexOf("function ScreenPages(");
  const pagesEnd = client.indexOf("function ScreenErrors(");
  const pages = client.slice(pagesStart, pagesEnd);
  const graphStart = pages.indexOf('tab === "relations"');
  const graphEnd = pages.indexOf('tab === "health"', graphStart);
  assert.ok(graphStart >= 0 && graphEnd > graphStart && !pages.slice(graphStart, graphEnd).includes('t("导出知识包")'), "关系图分页不重复知识库 Hero 的导出知识包按钮");
  const startStart = client.indexOf("function ScreenStart(");
  const startBlock = client.slice(startStart, client.indexOf("function planTreeOf(", startStart));
  assert.ok(startBlock.includes("cardCanAdjust ? null : h(Btn") && startBlock.includes('key: "goal"'), "启动页已有主旨调整按钮时 Hero 不再重复调整目标");
});


test("BUG-132 回归：今天页新卡额度未用完但库中无新卡时不误报额度用完", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const start = client.indexOf("function TodayFlowGuide(");
  const end = client.indexOf("function CardDetail(", start);
  const block = client.slice(start, end);
  assert.ok(block.includes("const newQuotaLeft = data.queue?.newQuotaLeft ?? 0;") && block.includes("const newAvailable = data.queue?.newAvailable ?? 0;"), "今天页引导要读取新卡额度与库内可学数");
  assert.ok(block.includes("newAvailable <= 0 && newQuotaLeft > 0") && block.includes("卡库里暂时没有可学的新卡"), "额度未用完但库中无新卡时用「卡库里暂时没有可学的新卡」");
  assert.ok(block.includes('t("新卡额度用完了；想学新内容可以直接说「先学一个新主题」，我会先讲解，确认懂了再按需收卡。")'), "真正额度用完时仍用原额度文案");
  assert.ok(client.includes('"卡库里暂时没有可学的新卡；想学新内容可以直接说「先学一个新主题」，我会先讲解，确认懂了再按需收卡。": "No new cards are available in the library right now'), "新文案要有英文翻译");
});

test("BUG-132 回归：待复习页按 dayStartHour 计算相对日期、未来 6 天不含今天、scheduled 不误标已复习", () => {
  const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");
  const helperStart = client.indexOf("function dayBucketIndex(");
  const helperEnd = client.indexOf("function formatDueTime(", helperStart);
  const rulesStart = client.indexOf("    const SETTING_NUMBER_RULES = Object.freeze({");
  const rulesEnd = client.indexOf("    const settingRange =", rulesStart);
  assert.ok(rulesStart > 0 && rulesEnd > rulesStart, "日界 helper 与设置页读取同一份数字规则");
  const helpers = new Function("t", "loc", client.slice(rulesStart, rulesEnd) + client.slice(helperStart, helperEnd) + "\nreturn { dayBucketIndex, dueDiffDays, relDueDay };")(
    (s, args) => (args ? s.replace(/\{0\}/g, String(args[0])) : s),
    () => "zh-CN",
  );
  const now = new Date(2026, 11, 16, 16, 0).getTime();
  assert.equal(helpers.relDueDay(new Date(2026, 11, 15, 23, 33).toISOString(), now, 4), "逾期 1 天");
  assert.equal(helpers.relDueDay(new Date(2026, 11, 16, 12, 10).toISOString(), now, 4), "今天");
  assert.equal(helpers.relDueDay(new Date(2026, 11, 17, 9, 0).toISOString(), now, 4), "明天");
  assert.equal(helpers.relDueDay(new Date(2026, 11, 19, 13, 48).toISOString(), now, 4), "3 天后");
  assert.equal(helpers.dueDiffDays(new Date(2026, 11, 16, 2, 0).toISOString(), now, 4), -1, "凌晨 2 点（dayStartHour=4 前）算前一天");

  const reviewStart = client.indexOf("function ScreenReview(");
  const reviewEnd = client.indexOf("function ScreenFinish(");
  const review = client.slice(reviewStart, reviewEnd);
  assert.ok(review.includes("const list = data.future7 ?? [];") && review.includes("const futureTotal = list.slice(1).reduce("), "未来 6 天统计不含今天桶");
  assert.ok(review.includes('[t("未来 6 天"), futureTotal]'), "顶部数字口径改为未来 6 天");
  assert.ok(review.includes('h("span", null, t("现在该复习")), h("span", null, t("现在及今天稍后"))'), "柱图标题与说明改为现在及今天稍后，不再把首柱说成完整 7 天");
  assert.ok(review.includes("total > 0 && activeCounts.length > 1 ? h(StackBar"), "只有多类别时才显示构成堆叠条，避免单色色条重复");
  assert.ok(review.includes('className: "cl-seg"') && review.includes('t("按时间")'), "排序切换用分段控件并按时间排序");
  assert.ok(review.includes("const dueLabel = (item) => relDueDay(item.due, nowMs, dayStartHour)") && review.includes("title: formatDueTime(item.due)"), "行内相对日期按 dayStartHour 日历天并带精确时间提示");
  assert.ok(review.includes("if (item.state === \"scheduled\" || (Number.isFinite(dueMs) && dueMs > nowMs)) return { label: t(\"已排期\"), tone: \"accent\", cls: \"is-reviewed\" };"), "未到期已排期不误标为已复习");
  assert.ok(!review.includes("relDay(item.due)"), "待复习列表不再用会显示同一「今天」的旧相对日期 helper");
  assert.ok(client.includes('"未来 6 天": "Next 6 days"') && client.includes('"现在该复习": "To review now"') && client.includes('"今天稍后该复习": "To review later today"') && client.includes('"按时间": "By time"'), "新增待复习文案有英文翻译");
});

test("BUG-137 回归：28 天热力格悬停/聚焦显示日期与次数", () => {
  const trends = src.slice(src.indexOf("function ScreenTrends"), src.indexOf("function ScreenAppearance"));
  assert.match(trends, /onMouseEnter: \(\) => setHeatHover\(day\)/);
  assert.match(trends, /"data-date": day\.date/);
  assert.match(trends, /heatHover \? t\("\{0\} · 回忆记录 \{1\} 次", \[heatHover\.date, heatHover\.count\]\)/);
  assert.match(trends, /"aria-label": t\("\{0\} · 回忆记录 \{1\} 次", \[day\.date, day\.count\]\)/);
  assert.match(src, /\.cl-heat i:hover, \.cl-heat i:focus-visible/);
});

test("P10 关系图回归：以选中已发布页为中心画一跳关系，方向编码正确且只读可访问", () => {
  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  const start = pages.indexOf('if (tab === "relations") {');
  const end = pages.indexOf("// tab === \"health\"", start);
  assert.ok(start >= 0 && end > start, "找不到关系图分支");
  const relations = pages.slice(start, end);
  assert.ok(relations.includes('className: "clp-map-edges"') && relations.includes("markerStart:") && relations.includes("markerEnd:"), "关系图用 SVG 画边，并按方向配置箭头");
  assert.ok(relations.includes("is-mutual") && relations.includes("is-single"), "互引与单向分别编码");
  assert.ok(pages.includes("const drawnNeighbors = neighborRows.slice(0, 5);") && relations.includes("hiddenNeighborCount > 0") && relations.includes("另有 {0} 个直接相连的页面"), "局部图最多突出五个邻居，其余数量明确提示不静默丢弃");
  assert.ok(relations.includes('"data-node": row.slug') && relations.includes("onClick: () => setFocusSlug(row.slug)"), "邻居是真实按钮，点击可重新聚焦");
  assert.ok(relations.includes('role: "group"') && relations.includes("当前焦点：{0}。显示 {1} 个直接相连的一跳邻居。"), "图形有可读的焦点与邻居数量说明");
  assert.ok(relations.includes("互相引用（双向箭头）") && relations.includes("单向链接（箭头指向被引用页）") && relations.includes("只画已发布页 · 草稿、建议、未解析链接不入图"), "图例解释双向/单向且注明不纳入草稿与建议");
  assert.ok(relations.includes("互相照亮") && relations.includes("被引用最多") && relations.includes("单向的提及"), "关系可不用图读懂：互引、被引排行、单向提及均在");
  assert.ok(relations.includes("jumpPage(hub.slug)") && relations.includes("jumpPage(from)") && relations.includes("jumpPage(to)"), "文字关系仍可点击互相跳转");
  assert.ok(!relations.includes("fetch(") && !relations.includes("page-export"), "关系图只读，不发写请求");
  assert.ok(!src.includes("#80dfbb") && !src.includes("#93c6d0"), "箭头 marker 使用主题变量，不写死颜色");
  assert.ok(src.includes('stroke: "var(--cl-accent)"') && src.includes('stroke: "var(--clp-blue)"'), "互引/单向 marker 跟随主题变量");
});

test("BUG-143 / P10 回归：已发布列表为可访问的平铺卡片，排序稳定且不丢页", () => {
  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  assert.ok(pages.includes("const publishedRows = pages.filter((page) => page.draft !== true).slice().sort("), "已发布列表独立排序、不混入纯草稿");
  assert.ok(pages.includes('String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? ""))'), "按最近更新倒序排列");
  const publishedBlock = pages.slice(pages.indexOf("const publishedBlock ="));
  assert.ok(publishedBlock.includes("publishedRows.map((page) =>") && publishedBlock.includes('h("article", { key: page.slug, className: "clp-page-item" }'), "每篇已发布页都有独立卡片");
  assert.ok(publishedBlock.includes('type: "button", className: "clp-page-row"') && publishedBlock.includes('"aria-label": t("查看《{0}》", [page.title ?? page.slug])'), "整行是可聚焦按钮并带可读名称");
  assert.ok(publishedBlock.includes("page.summary") && publishedBlock.includes('t("被引")') && publishedBlock.includes('t("出链")'), "卡片同时显示正文摘要、被引与出链计数");
  assert.ok(publishedBlock.includes("fmtTime(page.updatedAt)") && publishedBlock.includes("clpShortTime(page.updatedAt, true)"), "更新时间紧凑显示、悬停精确到秒");
  // 关系分组辅助仍可独立求值：循环和不可解析边均不能丢页或错归属。
  const fnStart = src.indexOf("    function pageTreeOf(");
  const fnEnd = src.indexOf("    const CLP_SLOTS", fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart, "缺少关系分组 helper");
  const pageTreeOf = new Function(src.slice(fnStart, fnEnd) + "\nreturn pageTreeOf;")();
  const sample = pageTreeOf([{ slug: "a" }, { slug: "b" }, { slug: "c" }], { edges: [{ from: "b", to: "a", resolved: true }, { from: "c", to: "b", resolved: true }, { from: "a", to: "c", resolved: true }] });
  const flattened = [...sample.roots, ...[...sample.childrenOf.values()].flat()].map((page) => page.slug).sort();
  assert.deepEqual(flattened, ["a", "b", "c"], "循环引用也不能丢页或重复计数");
});

test("BUG-145 回归：想法卡片悬停/聚焦显示完整内容", () => {
  const ideas = src.slice(src.indexOf("function ScreenIdeas"), src.indexOf("function ScreenPages"));
  assert.ok(ideas.includes("const [preview, setPreview] = useState(null);"), "想法屏维护预览状态");
  assert.ok(ideas.includes('className: "cl-idea-pop"'), "悬停/聚焦时渲染完整内容浮层");
  assert.ok(ideas.includes('role: "tooltip"'), "浮层具备 tooltip 语义");
  assert.ok(ideas.includes("onMouseEnter: (event) => showPreview(idea, event)"), "鼠标悬停触发预览");
  assert.ok(ideas.includes("onMouseLeave: () => hidePreview(idea.id)"), "鼠标离开关闭预览");
  assert.ok(ideas.includes("onFocus: (event) => showPreview(idea, event)"), "键盘聚焦触发预览");
  assert.ok(ideas.includes("onBlur: () => hidePreview(idea.id)"), "失焦关闭预览");
  assert.ok(ideas.includes("tabIndex: 0"), "卡片可聚焦支持键盘查看完整内容");
  assert.ok(ideas.includes('className: "cl-idea-pop-b"') && ideas.includes("preview.idea.body"), "浮层展示完整正文");
  assert.ok(ideas.includes("placeAbove"), "浮层根据视口空间选择上方/下方展示");
  assert.ok(src.includes(".cl-idea-pop { position: fixed;"), "浮层固定定位避免被列裁切");
  assert.ok(src.includes(".cl-idea-pop-t {") && src.includes("white-space: pre-wrap"), "浮层标题与正文保留换行");
  assert.ok(!/\.cl-idea-pop-b \{[^}]*line-clamp/.test(src), "浮层正文不截断");
  assert.ok(src.includes("悬停或聚焦卡片可查看完整内容"), "页面提示说明悬停/聚焦可看完整内容");
  assert.ok(src.includes('"对话里冒出的假设、灵感、待验证的判断，先记一笔；把卡片拖到对应列即可改状态，悬停或聚焦卡片可查看完整内容。"'), "新增提示有英文翻译键");
});

test("BUG-148 回归：近 7 天口径、待复习行布局与提示、收尾去重、健康提醒不含草稿", () => {
  const today = src.slice(src.indexOf("function TodayProgress("), src.indexOf("const FLOW_STEPS"));
  assert.ok(today.includes("还没学也算"), "新建卡说明写清当天建卡还没学也算");
  assert.ok(src.includes(".cl-progress-grid > div > span:not(.cl-help)") && src.includes(".cl-progress-grid .cl-help { display: inline-flex;"), "进展标签不再把 ? 说明挤到下一行");
  const start = src.slice(src.indexOf("function ScreenStart("), src.indexOf("function ScreenGoal("));
  assert.ok(start.includes('t("近 7 天复习（次）")') && start.includes("data.weekly?.totals?.reviews ?? 0") && !start.includes("data.goal?.doneWeekReviews"), "启动页复习数字标明次数并用近 7 天复习事件口径，不与全部回忆事件混用");
  const trends = src.slice(src.indexOf("function ScreenTrends("), src.indexOf("function ScreenAppearance("));
  assert.ok(trends.includes('t("近 7 天学习（次）")') && trends.includes('t("近 7 天复习（次）")') && trends.includes('t("近 7 天新增（张）")'), "趋势页四格改为近 7 天口径并标清次/张");
  assert.ok(src.includes('"近 7 天复习（次）": "Review events (7d)"') && src.includes('"近 7 天学习（次）": "Learning events (7d)"') && src.includes('"近 7 天新增（张）": "New cards added (7d)"'), "近 7 天带单位文案有英文翻译");
  const review = src.slice(src.indexOf("function ScreenReview("), src.indexOf("function ScreenFinish("));
  assert.ok(review.includes('flexDirection: "column"') && review.includes('whiteSpace: "nowrap"') && review.includes('marginLeft: "auto"'), "待复习行标题/标签分两层，相对日期靠右不换行");
  const hintStart = src.indexOf("function ScreenHint(");
  const hint = src.slice(hintStart, src.indexOf("function ScreenReview(", hintStart));
  assert.ok(hint.includes('if (screen === "review" && (data?.sessions ?? []).length === 0) return null;'), "没有进行中会话时待复习页不显示跳过/重出/改期提示");
  assert.ok(src.includes('h(ScreenHint, { screen, data, onCopy:'), "提示组件需要拿到状态数据判断会话");
  const finish = src.slice(src.indexOf("function ScreenFinish("), src.indexOf("function ScreenSettings("));
  assert.ok(finish.includes('const summary = data.stageReview?.sentence ?? "";'), "收尾摘要直接使用阶段回顾一句话，不再拼接重复的下一步");
  assert.ok(!finish.includes('t("下一步：{0}", [data.stageReview.next'), "阶段回顾卡片不重复渲染下一步");
  const pages = src.slice(src.indexOf("function ScreenPages("), src.indexOf("function ScreenErrors("));
  const healthStart = pages.indexOf("const healthOldSum");
  const healthBlock = pages.slice(healthStart, pages.indexOf("const healthProblemCount", healthStart));
  assert.ok(healthStart >= 0 && !healthBlock.includes("healthTotals.drafts"), "健康提醒的问题合计不再把待审草稿计为问题");
  assert.ok(pages.includes("const healthProblemCount = healthTotals ? countOr(healthTotals.problems, healthOldSum) : 0;"), "健康提醒优先用权威全量 problems（D18），缺字段时的旧和也包含根脚手架缺失项");
  assert.ok(pages.includes("healthTotals.drafts ?? 0") && pages.includes('t("草稿")'), "健康面板仅将草稿作为中性参考信息单列");
  assert.ok(!pages.includes('className: "cl-faint", style: { fontSize: 11, marginTop: 8 } }, t("页面只在对话里经 cl_page_* 起草/发布；工作台只读。")'), "移除知识库底部重复说明");
});

test("BUG-151/152 回归：页面记忆按项目/工作区绑定，切会话恢复且隔离各项目", () => {
  assert.ok(src.includes('const SCREEN_STORAGE_KEY = "cl-screens";'), "页面记忆使用按项目映射的存储键");
  assert.ok(src.includes('const LEGACY_SCREEN_STORAGE_KEY = "cl-screen";'), "兼容旧版全局页面记忆");
  assert.ok(src.includes('const screenValues = new Set([...WB_NAV.map(([key]) => key), "look"]);'), "只允许恢复已知页面与全局设置");
  assert.ok(src.includes("const screenScopeKey = (data) => {") && src.includes("const workspace = safeDisplayLabel(data?.workspace?.dir, \"\");") && src.includes("return workspace ? `workspace::${workspace}` : \"\";"), "页面记忆作用域只按工作区，忽略旧 project 字段");
  assert.ok(src.includes("const [screenState, setScreenState] = useState({ scope: \"\", value: \"start\" });"), "作用域未就绪时默认页从启动页开始");
  assert.ok(!src.includes('const [screen, setScreenState] = useState("start");'), "不再先以启动页状态渲染再跳到上次页面");
  assert.ok(src.includes("const screen = !screenScope") && src.includes("? \"start\"") && src.includes(": screenState.scope === screenScope") && src.includes("? screenState.value") && src.includes(": readSavedScreen(screenScope);"), "作用域就绪的同一帧直接解析目标页面，避免闪现启动页");
  assert.ok(src.includes("const setScreen = (next) => {") && src.includes("setScreenState({ scope: screenScope, value });") && src.includes("writeSavedScreen(screenScope, value);"), "切换页面时按当前项目作用域写入");
  assert.ok(src.includes("setScreenState((prev) => (prev.scope === screenScope ? prev : { scope: screenScope, value: readSavedScreen(screenScope) }));"), "切换项目/工作区后同步作用域状态");
  assert.ok(src.includes('if (!scope) return "start";') && src.includes('if (typeof map[scope] === "string" && screenValues.has(map[scope])) return map[scope];') && src.includes('return "start";'), "无作用域或非法保存值回退启动页");
  assert.ok(src.includes("localStorage.setItem(SCREEN_STORAGE_KEY, JSON.stringify(map));"), "按作用域写入页面映射");
});

test("BUG-154 回归：切换会话/工作区时先用缓存状态渲染，不再闪「读取中…」和默认启动页", () => {
  const hookStart = src.indexOf("const wbStateCache = new Map();");
  const hookEnd = src.indexOf("// 兼容旧调用点：统一走 prefillComposer", hookStart);
  assert.ok(hookStart >= 0 && hookEnd > hookStart, "useLearningState 前必须有模块级状态缓存");
  const block = src.slice(hookStart, hookEnd);
  assert.ok(block.includes("let wbLastState = null;"), "缓存要保留最近一次成功状态作为兜底");
  assert.ok(block.includes("const cacheLearningState = (key, entry) => {") && block.includes("wbStateCache.set(key, entry);"), "加载成功后要把项目与状态写入缓存");
  assert.ok(block.includes("const seed = (initialKey && wbStateCache.get(initialKey)) || (hasExplicitSession ? null : wbLastState);"), "重挂载时只复用同一会话缓存；旧宿主无显式会话时才退回最近状态");
  assert.ok(block.includes("seed?.state") && block.includes("? { loading: true, error: null, data: seed.state.data }"), "有缓存时初始 state 必须带上缓存数据，不能回到 data: null");
  assert.ok(block.includes("cacheLearningState(sessionId || readSession().sessionId || \"\", {"), "加载完成后按会话 id 缓存状态");
  assert.ok(!block.includes("setState({ loading: false, error: null, data: payload.value });\n          setProject"), "加载结果需同步写入缓存而不是只 setState");
});

test("BUG-154 回归：状态加载回调只缓存状态，不再依赖 nextProject 或项目回写", async () => {
  const hookStart = src.indexOf("function useLearningState(");
  const hookEnd = src.indexOf("// 兼容旧调用点：统一走 prefillComposer", hookStart);
  const block = src.slice(hookStart, hookEnd);
  const callStart = block.indexOf("const load = useCallback(");
  const callSuffix = "}, [explicitSessionId, explicitCwd]);";
  const callEnd = block.indexOf(callSuffix, callStart) + callSuffix.length;
  assert.ok(callStart >= 0 && callEnd > callStart, "找不到状态加载回调");
  const arrow = block.slice(callStart, callEnd)
    .replace("const load = useCallback(", "")
    .replace(/,\s*\[explicitSessionId, explicitCwd\]\);\s*$/, "");
  let loaded = null;
  const fetchStub = async () => ({ json: async () => ({ ok: true, value: { project: "demo-project", scope: { source: "workspace" }, queue: { due: { total: 0 } } } }) });
  const load = new Function("useCallback", "readSession", "fetch", "uiLog", "sessionsService", "explicitSessionId", "explicitCwd", "setState", "setProject", "setFollowing", "cacheLearningState", "t", `return (${arrow});`)(
    (fn) => fn, () => ({ sessionId: "s1", cwd: "/tmp" }), fetchStub, () => {}, null, "s1", "/tmp",
    () => {}, () => {}, () => {}, (key, entry) => { loaded = { key, entry }; }, (text) => text,
  );
  await load();
  assert.strictEqual(loaded?.key, "s1", "加载成功后应按会话缓存状态");
  assert.strictEqual(loaded?.entry?.state?.data?.project, "demo-project", "缓存应保存返回的状态");
  assert.ok(!("project" in loaded.entry) && !("following" in loaded.entry), "单工作区缓存不再保存可切换项目或来源");
  assert.ok(!block.includes("nextProject"), "加载回调不再接收或回写项目参数");
});
