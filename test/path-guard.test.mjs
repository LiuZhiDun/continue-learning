import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertHostPathArg } from "../src/core/path-guard.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

test("BUG-90 回归：Windows 宿主拒绝 POSIX 绝对路径（不会被解析到 C:\\home\\...）", () => {
  assert.throws(
    () => assertHostPathArg("dir", "/home/<user>/projects/continue-learning/docs", { platform: "win32" }),
    (error) => error.code === "E_VALIDATE" && /POSIX 绝对路径/.test(error.message) && /为什么/.test(error.message) && /怎么办/.test(error.message),
  );
});

test("BUG-90 回归：Windows 宿主接受 UNC、盘符路径与相对路径；Linux 宿主接受 POSIX 路径", () => {
  for (const value of ["\\\\wsl.localhost\\Ubuntu\\home\\<user>\\docs", "D:\\notes\\learning", "docs/out", "./out", ""]) {
    assert.equal(assertHostPathArg("dir", value, { platform: "win32" }), value);
  }
  assert.equal(assertHostPathArg("dir", "/home/<user>/docs", { platform: "linux" }), "/home/<user>/docs");
  assert.equal(assertHostPathArg("dir", undefined, { platform: "win32" }), undefined);
});

test("BUG-90 回归：宿主所有路径工具入口都接入 assertHostPathArg", () => {
  const host = fs.readFileSync(path.join(here, "..", "src", "hosts", "dsh", "index.mjs"), "utf8");
  for (const call of [
    'assertHostPathArg("dir", args.dir);\n          return exportState',
    'assertHostPathArg("dir", args.dir);\n          return importState',
    'assertHostPathArg("path", args.path);',
    'assertHostPathArg("source", args.source);',
  ]) {
    assert.ok(host.includes(call), `缺少路径守卫接线：${call.split("\n")[0]}`);
  }
  assert.ok((host.match(/assertHostPathArg\(/g) ?? []).length >= 8, "cl_export/cl_import/cl_page_export/cl_learning_home/cl_code_map/cl_graph/cl_import_obsidian 都应有守卫");
});
