import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("协议与宿主：断点恢复 / 交接卡 / 反思建议 / 发布合并前摘要", async () => {
  const source = fs.readFileSync(new URL("../src/hosts/dsh/index.mjs", import.meta.url), "utf8");
  const prompt = source.split("const PROMPT_TEXT = `")[1]?.split("`;")[0] ?? "";
  const hostDoc = fs.readFileSync(new URL("../docs/DESIGN.md", import.meta.url), "utf8");
  assert.match(prompt, /断点恢复：cl_today 会返回 unfinishedSessions/, "协议要说明未完成轮次续接");
  assert.match(prompt, /交接卡：.*sessionId 与当前出题卡.*判分口径.*下一步/s, "协议要给出交接卡字段");
  assert.match(prompt, /suggestions.*用户确认后才用 cl_add_cards 改卡/s, "协议要说明反复卡住只建议、不自动改卡");
  assert.match(prompt, /发布\/合并前摘要：.*用户确认后再执行/s, "协议要要求发布/合并前先给变更摘要");
  assert.match(prompt, /学完一节 \/ 口头验收后立刻沉淀：.*收成 N 张卡.*不要等用户问/s, "协议要要求验收后立刻主动收卡");
  assert.match(prompt, /列卡前先回看刚验收的要点：.*还没进卡库.*再列现有卡/s, "协议要要求列卡前提示未入库要点");
  assert.match(prompt, /进度落账：.*cl_note 记一句/s, "协议要要求过完模块后 cl_note 落账");
  assert.match(prompt, /禁止只聊不建卡.*cl_add_cards.*cl_start_session/s, "协议要禁止只在聊天里过新题：先建卡再开轮");
  assert.match(prompt, /用户已明确确认整份清单.*视为该批题面的建卡确认/s, "用户同意整批清单即可直接落库建卡");
  assert.match(prompt, /口头出的题只要没走 cl_next_card.*立刻把这轮新题收成卡/s, "口头题不算入库，过完一轮要立刻收卡");
  assert.match(prompt, /cl_note 只记进度，不等于建卡/s, "cl_note 不能代替建卡");
  assert.match(prompt, /口径统一说「该复习」，不用其他旧词替代/s, "话术要统一说「该复习」");
  assert.match(hostDoc, /该复习.*不用其他旧词替代/s, "DESIGN 协议要同步话术口径");
  assert.match(source, /unfinishedSessions: sessions\.unfinished\(project\)/, "cl_today 要返回未完成轮次");
  assert.match(source, /planViewOf\(updated\)/, "cl_plan 写后不应二次读盘");
  assert.ok(
    source.includes("const note = project ? `[project:${project}] ${value}` : value;"),
    "cl_note 要按解析出的项目打标，便于今日笔记落账按项目统计",
  );
});
