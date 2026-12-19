// BUG-155 / BUG-156：0.5.6 精简 npm 包后留下的失效声明、失效脚本，以及
// 变量 URL 的同源 fetch 被市场静态扫描误标为「联网访问」。这里用静态回归锁住修复。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, "..", rel), "utf8");
const pkg = JSON.parse(read("package.json"));

test("发布包 locale 不再声明不存在的详细介绍文件（BUG-155）", () => {
  for (const lang of ["zh", "en"]) {
    const meta = JSON.parse(read(`locale/${lang}.json`)).meta ?? {};
    assert.equal(meta.detail, undefined, `locale/${lang}.json 不应再声明 meta.detail；缺失时由宿主回退到已打包的 README`);
    assert.ok(meta.title && meta.description, `locale/${lang}.json 仍应保留标题与简介`);
  }
});

test("npm 包不携带引用未打包目录的 scripts（BUG-155）", () => {
  assert.equal(pkg.scripts, undefined, "package.json 不应保留在 npm 包内无法执行的 scripts");
  for (const dir of ["docs", "test", "scripts"]) {
    assert.ok(
      !pkg.files.some((entry) => entry === dir || entry === `${dir}/` || entry.startsWith(`${dir}/`)),
      `files 白名单不应把 ${dir}/ 加回 npm 包`,
    );
  }
  // 直接命令仍是仓库内真实存在的开发入口；CI/Release 和公开文档使用它们。
  assert.ok(fs.existsSync(path.join(here, "..", "scripts", "acceptance.sh")));
  assert.ok(fs.existsSync(path.join(here, "..", "scripts", "selftest-loop.mjs")));
});

test("面板所有 fetch 都是同源字面量路径，不再用变量 URL 助手（BUG-156）", () => {
  const src = read("client.js");
  assert.ok(!src.includes("postJson"), "不应恢复变量 URL 的 postJson 助手");
  const calls = [...src.matchAll(/\bfetch\(\s*([^,)]+?)\s*[,)]/g)];
  assert.ok(calls.length >= 14, `扫描到的 fetch 调用过少（${calls.length}），检查正则是否失效`);
  for (const match of calls) {
    assert.match(
      match[1],
      /^"\/api\/continue-learning\/[a-z0-9-]+"$/,
      `fetch 首参必须是同源字面量路径，实际为: ${match[1]}`,
    );
  }
});

test("exportPage 保留同源 POST、JSON 请求体与原有响应校验和状态展示（BUG-156）", () => {
  const src = read("client.js");
  const start = src.indexOf("const exportPage = async (slug) => {");
  const end = src.indexOf("const pageTotal =", start);
  assert.ok(start >= 0 && end > start, "应保留 exportPage");
  const body = src.slice(start, end);
  assert.match(body, /const res = await fetch\("\/api\/continue-learning\/page-export", \{/);
  assert.match(body, /method: "POST"/);
  assert.match(body, /headers: \{ "content-type": "application\/json" \}/);
  assert.match(body, /body: JSON\.stringify\(\{[\s\S]*cwd: session\.cwd,[\s\S]*sessionId: session\.sessionId,[\s\S]*id: info\.page\.id,[\s\S]*view: info\.view \?\? "published",/);
  assert.match(body, /const payload = await res\.json\(\)\.catch\(\(\) => null\);/);
  assert.match(body, /if \(!res\.ok \|\| payload\?\.ok !== true\)/);
  assert.match(body, /throw new Error\(typeof reason === "string" \? reason : \(reason\?\.message \?\? \("HTTP " \+ res\.status\)\)\);/);
  assert.match(body, /const value = payload\.value;/);
  assert.match(body, /setBusy\(\(prev\) => \(\{ \.\.\.prev, \[slug\]: "export" \}\)\);/);
  assert.match(body, /finally \{\s*setBusy\(\(prev\) => \(\{ \.\.\.prev, \[slug\]: "" \}\)\);/);
});
