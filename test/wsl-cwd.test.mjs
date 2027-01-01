import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ERROR_CODES } from "../src/contracts.mjs";
import { resolveHostWorkspaceCwd, findWslDistroForCwd, isPosixAbsolutePath, isUnmappedPosixHostPath, posixToWslUnc, listWslDistros, clearWslDistroCache } from "../src/core/wsl-path.mjs";
import { UNMAPPED_WSL_MESSAGE, normalizeHostWorkspaceCwd, resolveHostStateCwd, assertUsableHostCwd, resolveHostCwdHint, resolveHostAssetRequest, workspaceToggleRejection, resolveHostWorkspaceContext } from "../src/core/host-workspace.mjs";

function tempDshHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "cl-dsh-home-"));
}

function writeMarker(home, id, marker) {
  const dir = path.join(home, "data", "client-ui-exec-host", "workspaces");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(marker));
}

function writeMigration(home, entries) {
  const dir = path.join(home, "data", "dsh-plugin-wsl-env");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "workspace-migration.json"), JSON.stringify({ version: 1, entries }));
}

function winWslOptions(home, extra = {}) {
  return { platform: "win32", dshHome: home, listDistros: () => [], ...extra };
}

const HOME_POSIX = "/home/user/projects/demo-project";
const HOME_UNC = "\\\\wsl.localhost\\Ubuntu\\home\\user\\projects\\demo-project";

test("WSL 路径工具：POSIX 绝对路径判定与 UNC 生成", () => {
  assert.equal(isPosixAbsolutePath(HOME_POSIX), true);
  assert.equal(isPosixAbsolutePath("//wsl.localhost/Ubuntu/home"), false);
  assert.equal(isPosixAbsolutePath("C:\\home\\user"), false);
  assert.equal(isPosixAbsolutePath("relative/path"), false);
  assert.equal(posixToWslUnc("Ubuntu", HOME_POSIX), HOME_UNC);
  assert.equal(posixToWslUnc("Ubuntu-22.04", "/"), "\\\\wsl.localhost\\Ubuntu-22.04");
  assert.equal(posixToWslUnc("", "/home/user"), null);
  assert.equal(posixToWslUnc("bad/name", "/home/user"), null);
});

test("Windows 宿主：POSIX cwd 命中已有 UNC 启用项并交给状态服务", async () => {
  const home = tempDshHome();
  writeMarker(home, "0fde333fa0eae5c0", { host: "wsl-Ubuntu", cwd: HOME_POSIX, directory: "demo-project" });
  const wslOptions = winWslOptions(home);
  const mapped = normalizeHostWorkspaceCwd(`${HOME_POSIX}/.continue-learning`, wslOptions);
  assert.equal(mapped, HOME_UNC);
  assert.equal(isUnmappedPosixHostPath(mapped, wslOptions), false);

  const readyCalls = [];
  const context = await resolveHostWorkspaceContext({
    body: { cwd: `${HOME_POSIX}/.continue-learning`, sessionId: "session-1" },
    boundDir: null,
    registry: { [HOME_UNC]: { enabled: true } },
    readyWithCwd: async (dir, options) => {
      readyCalls.push({ dir, options });
      return { store: { dir } };
    },
    init: false,
    wslOptions,
  });
  assert.equal(context.dir, HOME_UNC);
  assert.equal(context.enabled, true);
  assert.equal(context.reason, "cwd");
  assert.deepEqual(readyCalls, [{ dir: HOME_UNC, options: { init: false } }]);
  assert.equal(context.entry.store.dir, HOME_UNC);
  assert.equal(findWslDistroForCwd(HOME_POSIX, { dshHome: home }), "Ubuntu");
});

test("Windows 宿主：标记缺失时从 WSL 迁移记录解析发行版", () => {
  const home = tempDshHome();
  writeMigration(home, { "43dcf922": { host: "wsl-Ubuntu", remoteCwd: HOME_POSIX, state: "migrated" } });
  assert.equal(resolveHostWorkspaceCwd(HOME_POSIX, winWslOptions(home)), HOME_UNC);
});

test("Windows 宿主：记录缺失时退回 wsl.exe 列表，排除 docker-desktop 与不存在路径", () => {
  const home = tempDshHome();
  const calls = [];
  const mapped = resolveHostWorkspaceCwd(HOME_POSIX, {
    platform: "win32",
    dshHome: home,
    listDistros: (options) => {
      calls.push(options.wslPath);
      return ["docker-desktop", "Ubuntu-22.04"];
    },
    existsSync: (candidate) => candidate.includes("Ubuntu-22.04"),
  });
  assert.equal(calls.length, 1);
  assert.equal(mapped, "\\\\wsl.localhost\\Ubuntu-22.04\\home\\user\\projects\\demo-project");
});

test("Windows 宿主：未映射 POSIX 安全失败，toggle 返回 VALIDATE 且不触发状态服务", async () => {
  const home = tempDshHome();
  const wslOptions = winWslOptions(home);
  const mapped = resolveHostWorkspaceCwd(HOME_POSIX, wslOptions);
  assert.equal(mapped, HOME_POSIX);
  assert.equal(isUnmappedPosixHostPath(mapped, wslOptions), true);
  assert.equal(isUnmappedPosixHostPath(mapped, { platform: "linux" }), false);

  let readyCalls = 0;
  const context = await resolveHostWorkspaceContext({
    body: { cwd: HOME_POSIX, sessionId: "session-1" },
    registry: {},
    readyWithCwd: async () => {
      readyCalls += 1;
      return { store: {} };
    },
    wslOptions,
  });
  assert.deepEqual(context, { dir: null, enabled: false, reason: "unmapped", entry: null });
  assert.equal(readyCalls, 0);
  assert.deepEqual(workspaceToggleRejection(context), { code: ERROR_CODES.VALIDATE, message: UNMAPPED_WSL_MESSAGE });
  assert.throws(() => assertUsableHostCwd(HOME_POSIX, wslOptions), (error) => error.code === ERROR_CODES.VALIDATE);
  assert.equal(workspaceToggleRejection({ dir: HOME_UNC, reason: "cwd" }), null);
});

test("Windows 宿主：服务层把 POSIX 会话 cwd 映射成 UNC 状态目录", () => {
  const home = tempDshHome();
  writeMarker(home, "0fde333fa0eae5c0", { host: "wsl-Ubuntu", cwd: HOME_POSIX });
  const resolved = resolveHostStateCwd(`${HOME_POSIX}/.continue-learning`, winWslOptions(home));
  assert.equal(resolved.unmapped, false);
  assert.equal(resolved.cwd, HOME_UNC);
  assert.equal(assertUsableHostCwd(HOME_POSIX, winWslOptions(home)), HOME_UNC);
});

test("非 Windows 与已有 UNC/盘符路径原样保留", () => {
  const home = tempDshHome();
  assert.equal(resolveHostWorkspaceCwd(HOME_UNC, winWslOptions(home)), HOME_UNC);
  assert.equal(resolveHostWorkspaceCwd("E:\\MyLearning\\Agent", winWslOptions(home)), "E:\\MyLearning\\Agent");
  assert.equal(resolveHostWorkspaceCwd(HOME_POSIX, { platform: "linux", dshHome: home }), HOME_POSIX);
});

test("图片路由与 cwdHint 共用映射与未映射守卫", () => {
  const home = tempDshHome();
  const wslOptions = winWslOptions(home);
  assert.equal(resolveHostCwdHint(HOME_POSIX, wslOptions), null);
  assert.equal(resolveHostCwdHint(HOME_POSIX, { platform: "linux", dshHome: home }), HOME_POSIX);
  assert.deepEqual(resolveHostAssetRequest({ cwd: HOME_POSIX, rel: "a.png", options: wslOptions }), { status: 400, body: "unresolved workspace path" });
  assert.equal(resolveHostAssetRequest({ cwd: null, rel: "a.png", options: wslOptions }).status, 400);
  assert.equal(resolveHostAssetRequest({ cwd: HOME_POSIX, rel: "a.txt", options: wslOptions }).status, 400);

  writeMarker(home, "m1", { host: "wsl-Ubuntu", cwd: HOME_POSIX });
  assert.equal(resolveHostCwdHint(`${HOME_POSIX}/.continue-learning`, wslOptions), HOME_UNC);
  assert.deepEqual(resolveHostAssetRequest({ cwd: `${HOME_POSIX}/.continue-learning`, rel: "assets/a.svg", options: wslOptions }), { status: 200, cwd: HOME_UNC });
});

test("rawCwd 合法时旧绑定的 POSIX 路径不会误伤工作区解析", async () => {
  const home = tempDshHome();
  writeMarker(home, "m1", { host: "wsl-Ubuntu", cwd: HOME_POSIX });
  const context = await resolveHostWorkspaceContext({
    body: { cwd: HOME_UNC, sessionId: "session-1" },
    boundDir: HOME_POSIX,
    registry: { [HOME_UNC]: { enabled: true } },
    readyWithCwd: async (dir) => ({ store: { dir } }),
    wslOptions: winWslOptions(home),
  });
  assert.equal(context.dir, HOME_UNC);
  assert.equal(context.enabled, true);
  assert.equal(context.reason, "cwd");
});

test("标记根目录前缀匹配子目录，且 wsl.exe 列表解析与短缓存生效", () => {
  const home = tempDshHome();
  writeMarker(home, "m1", { host: "wsl-Ubuntu", cwd: HOME_POSIX });
  assert.equal(findWslDistroForCwd(`${HOME_POSIX}/sub/dir`, { dshHome: home }), "Ubuntu");
  assert.equal(findWslDistroForCwd("/home/user/projects/demo-projects", { dshHome: home }), null);

  clearWslDistroCache();
  let calls = 0;
  const execFileSync = () => {
    calls += 1;
    return `Ubuntu-22.04${String.fromCharCode(0)}\r\nDocker-Desktop${String.fromCharCode(0)}\r\n`;
  };
  const options = { wslPath: "wsl-test-cache.exe", execFileSync, cacheTtlMs: 60_000 };
  assert.deepEqual(listWslDistros(options), ["Ubuntu-22.04", "Docker-Desktop"]);
  assert.deepEqual(listWslDistros(options), ["Ubuntu-22.04", "Docker-Desktop"]);
  assert.equal(calls, 1);
  clearWslDistroCache();
});


test("宿主入口接线：服务、状态、开关与图片路由都走统一 WSL 守卫", () => {
  const src = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  assert.match(src, /const mapped = assertUsableHostCwd\(sessionCwd\(exec\)\);/, "ready() 应先守卫会话 cwd");
  assert.match(src, /const mapped = assertUsableHostCwd\(cwd\);/, "readyWithCwd() 应先守卫 cwd");
  assert.match(src, /return resolveHostWorkspaceContext\(\{/, "resolveContext 应委托共享上下文解析");
  assert.match(src, /const rejected = workspaceToggleRejection\(context\);/, "toggle 应使用共享拒绝分支");
  assert.match(src, /const asset = resolveHostAssetRequest\(\{ cwd, rel \}\);/, "图片路由应使用共享前置校验");
  assert.match(src, /const cwdHint = resolveHostCwdHint\(/, "state cwdHint 应使用共享映射");
});
