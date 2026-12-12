import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
const client = fs.readFileSync(path.join(here, "..", "client.js"), "utf8");

test("目录操作只允许在工作区内（H1）", () => {
  assert.match(host, /continue-learning\/dir-ops/);
  assert.match(host, /只能选择工作区内的目录/);
  assert.match(host, /path\.relative\(root, candidate\)/);
});

test("删除目录只允许空目录（H1）", () => {
  assert.match(host, /ENOTEMPTY/);
  assert.match(host, /删除只允许空目录/);
});

test("目录树面板有新建 / 重命名 / 删除入口（H1）", () => {
  assert.match(client, /"新建目录"/);
  assert.match(client, /"重命名"/);
  assert.match(client, /"确认删除"/);
  assert.match(client, /continue-learning\/dir-ops/);
});
