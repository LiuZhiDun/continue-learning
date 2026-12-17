// 知识库分层脚手架守卫：人与 AI 都读得懂的结构（AGENTS/README/各层 index/模板），只建缺失文件。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("scaffoldLearningDir：建出 AGENTS/README/00-index/分层 index 与模板", async () => {
  const { scaffoldLearningDir } = await import("../src/core/knowledge-layout.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-layout-"));
  const created = scaffoldLearningDir(dir);
  for (const relative of [
    "AGENTS.md",
    "README.md",
    "00-index.md",
    "10-knowledge/index.md",
    "20-projects/index.md",
    "30-problems/index.md",
    "90-reviews/index.md",
    "10-knowledge/_template.md",
    "00-raw/index.md",
    "00-raw/_template.md",
    "log.md",
  ]) {
    assert.ok(created.includes(relative), `应创建 ${relative}`);
    assert.ok(fs.existsSync(path.join(dir, relative)), `${relative} 应存在`);
  }
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /type: concept/, "AGENTS.md 应写清 frontmatter 约定");
  assert.match(agents, /OKF v0\.3/, "约定应引用 OKF 版本");
  assert.match(agents, /图文并茂.*自解释图示.*记忆钩子/s, "AGENTS.md 应写清知识页图文并茂约定");
  assert.match(agents, /必要时可加 GIF 动图/, "AGENTS.md 应写清必要时可加动图");
  assert.match(agents, /每个小点尽可能配小图示；必要时，例如软件类的知识可以加上 Python 伪代码/, "AGENTS.md 应写清按需加 Python 伪代码");
  assert.doesNotMatch(agents, /统一用 Python 代码块/, "AGENTS.md 不应再强制统一 Python 伪代码块");
  const conceptTemplate = fs.readFileSync(path.join(dir, "10-knowledge/_template.md"), "utf8");
  assert.match(conceptTemplate, /## 一图看懂/, "概念页模板应含一图看懂小节");
  assert.match(conceptTemplate, /## 例子与类比/, "概念页模板应含例子与类比小节");
  assert.match(conceptTemplate, /## 记忆钩子/, "概念页模板应含记忆钩子小节");
  assert.match(conceptTemplate, /## 伪代码（必要时，例如软件类的知识，用 Python）/, "概念页模板应标明 Python 伪代码按需添加");
  assert.match(conceptTemplate, /每个小点配小图示/, "概念页模板应提示每个小点配小图示");
  assert.doesNotMatch(conceptTemplate, /每个小点配小图示 \+ 伪代码/, "概念页模板不应强制每小点配伪代码");
  for (const rel of ["20-projects/_template.md", "30-problems/_template.md"]) {
    const tpl = fs.readFileSync(path.join(dir, rel), "utf8");
    assert.match(tpl, /## 伪代码（必要时，例如软件类的知识，用 Python）/, `${rel} 应标明 Python 伪代码按需添加`);
    assert.doesNotMatch(tpl, /每个小点配小图示 \+ 伪代码/, `${rel} 不应强制每小点配伪代码`);
  }
  const readme = fs.readFileSync(path.join(dir, "README.md"), "utf8");
  assert.match(readme, /知识页图文并茂/, "README 应写清图文并茂约定");
  assert.match(readme, /必要时可加 GIF 动图/, "README 应写清必要时可加动图");
  assert.match(readme, /每个小点尽可能配小图示；必要时，例如软件类的知识可以加上 Python 伪代码/, "README 应写清按需加 Python 伪代码");
  assert.doesNotMatch(readme, /统一用 Python 代码块/, "README 不应再强制统一 Python 伪代码块");
});

test("scaffoldLearningDir：重复执行不重建、不覆盖已有内容", async () => {
  const { scaffoldLearningDir } = await import("../src/core/knowledge-layout.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-layout-"));
  scaffoldLearningDir(dir);
  fs.writeFileSync(path.join(dir, "10-knowledge/index.md"), "# 我自己的入口\n");
  const created = scaffoldLearningDir(dir);
  assert.equal(created.length, 0, "第二次不应再建文件");
  assert.equal(fs.readFileSync(path.join(dir, "10-knowledge/index.md"), "utf8"), "# 我自己的入口\n");
});

test("appendIndexEntry：同一 slug 幂等，不重复追加", async () => {
  const { scaffoldLearningDir, appendIndexEntry } = await import("../src/core/knowledge-layout.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-layout-"));
  scaffoldLearningDir(dir);
  const page = { slug: "demo-page", title: "演示页" };
  assert.equal(appendIndexEntry(dir, "10-knowledge", page), true);
  assert.equal(appendIndexEntry(dir, "10-knowledge", page), false, "重复追加应被跳过");
  const text = fs.readFileSync(path.join(dir, "10-knowledge/index.md"), "utf8");
  assert.equal(text.split("[[demo-page]]").length - 1, 1);
});

test("appendLogEntry：追加一行，含动作与修订号", async () => {
  const { scaffoldLearningDir, appendLogEntry } = await import("../src/core/knowledge-layout.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-layout-"));
  scaffoldLearningDir(dir);
  appendLogEntry(dir, { action: "page", slug: "demo-page", revision: 3, at: "2026-12-13T10:00:00.000Z" });
  const text = fs.readFileSync(path.join(dir, "log.md"), "utf8");
  assert.match(text, /2026-12-13T10:00:00\.000Z · page · \[\[demo-page\]\] · r3/);
});
