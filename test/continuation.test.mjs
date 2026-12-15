import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("协议与宿主：断点恢复 / 交接卡 / 反思建议 / 发布合并前摘要", async () => {
  const source = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  const prompt = source.split("const PROMPT_TEXT = `")[1]?.split("`;")[0] ?? "";
  assert.match(prompt, /断点恢复：cl_today 会返回 unfinishedSessions/, "协议要说明未完成轮次续接");
  assert.match(prompt, /交接卡：.*sessionId 与当前出题卡.*判分口径.*下一步/s, "协议要给出交接卡字段");
  assert.match(prompt, /suggestions.*用户确认后才用 cl_add_cards 改卡/s, "协议要说明反复卡住只建议、不自动改卡");
  assert.match(prompt, /发布\/合并前摘要：.*用户确认后再执行/s, "协议要要求发布/合并前先给变更摘要");
  assert.match(source, /unfinishedSessions: sessions\.unfinished\(project\)/, "cl_today 要返回未完成轮次");
  assert.match(source, /planViewOf\(updated\)/, "cl_plan 写后不应二次读盘");
});
