import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codeMap } from "../src/core/code-map.mjs";
import { addCards } from "../src/core/cards.mjs";
import { draftPage } from "../src/core/pages.mjs";
import { addIdea } from "../src/core/ideas.mjs";
import { tempStore } from "./helpers.mjs";

/** 递归快照：路径 → 大小与 mtime；任何写入都会改变其中之一。 */
function snapshot(root) {
  const map = new Map();
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) walk(full);
      else map.set(path.relative(root, full), { size: stat.size, mtimeMs: stat.mtimeMs });
    }
  };
  walk(root);
  return map;
}

function sourceWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-source-"));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "main.js"), "export function boot() {\n  return 1;\n}\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# demo\n");
  return dir;
}

test("绑定 source 后，读代码与全部写操作都不改 source 目录", async () => {
  const source = sourceWorkspace();
  const learning = fs.mkdtempSync(path.join(os.tmpdir(), "cl-learn-"));
  const { store } = await tempStore();
  store.bindWorkspace({ project: "mastery", dir: learning, source });

  const before = snapshot(source);

  // 只读路径：代码地图（会读源码，可能带 symbols）
  const map = codeMap(source, { depth: 3, symbols: true });
  assert.ok(Array.isArray(map.tree));
  assert.ok(map.symbols.length > 0);

  // 写路径：卡片、页面、想法都落在知识库目录/状态目录，不应碰 source
  const created = addCards(store, {
    project: "mastery",
    cards: [
      {
        front: "main.js 的入口函数是什么？",
        back: "boot",
        source: { kind: "note", ref: path.join("src", "main.js"), title: "main.js" },
      },
    ],
  });
  assert.equal(created.created.length, 1);
  draftPage(store, { project: "mastery", title: "Project Overview", slug: "project-overview", body: "## 职责\n\n- 入口 boot" });
  addIdea(store, { title: "以后补调用链", project: "mastery" });

  // 写路径应落在状态目录（学习数据），而不是 source
  assert.ok(fs.readdirSync(store.dir).length > 0);

  const after = snapshot(source);
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort(), "source 不应新增或删除文件");
  for (const [name, meta] of before) {
    assert.deepEqual(after.get(name), meta, `${name} 不应被修改`);
  }
});
