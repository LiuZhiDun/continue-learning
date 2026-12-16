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
  assert.match(prompt, /页面（M3 起）与主动沉淀：.*学完一个模块或一轮验收、累计 3 张以上相关卡.*不等用户先提「整理」.*查重.*cl_capture\(\{kind:"page"\}\).*cl_page_upsert.*告知用户.*发布\/合并.*用户确认/s, "协议要要求模块验收后主动查重起草知识页草稿并告知，发布/合并仍确认");
  assert.match(prompt, /无实质新内容、已有同主题草稿或用户说不用时不硬写/s, "主动沉淀要有防灌水约束");
  assert.match(prompt, /按「页面与主动沉淀」一条主动查重并起草系统性知识页草稿/s, "协议要在收卡后衔接主动沉淀");
  assert.match(hostDoc, /页面与主动沉淀：.*主动判断.*查重.*起草.*告知.*发布\/合并仍须用户确认/s, "DESIGN 要同步主动沉淀协议");
  assert.match(prompt, /页面图文并茂（沉淀硬要求）：.*至少一张自解释图示.*对比表或分步示意.*具体例子或生活化类比.*记忆钩子.*不用 mermaid/s, "协议要要求知识页图文并茂并有可验证要素");
  assert.match(prompt, /continue-learning.*assets.*相对工作区路径/s, "协议要给出工作区图示存放与相对路径引用约定");
  assert.match(prompt, /必要时可加动图（如 GIF/, "协议允许必要时在知识页加动图");
  assert.match(prompt, /每个小点尽可能配一张小图示.*统一用 Python 代码块.*不混用其他语言/s, "协议要求每个小点配图示与统一 Python 伪代码");
  assert.match(prompt, /每个小点尽可能配一张小图示.*Python/s, "协议页面沉淀迭代要同步小点配图与伪代码");
  assert.match(hostDoc, /每个小点尽可能配一张小图示.*统一用 Python 代码块/s, "DESIGN 要同步每个小点的图示与 Python 伪代码约定");
  assert.match(source, /cl_page_upsert[\s\S]*?每个小点尽可能配小图示与统一 Python 伪代码/, "cl_page_upsert 说明要包含小点图示与 Python 伪代码");
  assert.match(hostDoc, /必要时可加动图/, "DESIGN 要同步动图约定");
  assert.match(source, /沉淀知识页按图文并茂要求：.*必要时可加动图 GIF/s, "cl_page_upsert 说明要包含动图约定");
  const client = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
  assert.match(client, /必要时可加 GIF 动图/, "扩写提示中文要同步动图约定");
  assert.match(client, /animated GIF may be added when helpful/, "扩写提示英文要同步动图约定");
  assert.match(client, /每个小点尽可能配一张小图示.*Python 代码块/s, "扩写提示中文要同步每个小点的图示与 Python 伪代码约定");
  assert.match(client, /for each key point include a small diagram when possible.*Python code block/s, "扩写提示英文要同步每个小点的图示与 Python 伪代码约定");
  assert.match(source, /webp\|gif\|svg/, "图片路由要继续支持 GIF 动图");
  assert.match(source, /ext === "\.gif" \? "image\/gif"/, "GIF 动图要返回 image/gif");
  assert.match(prompt, /写入正文前确认图片文件真实存在/, "协议要要求写页前确认图片存在");
  assert.match(hostDoc, /页面图文并茂（沉淀硬要求）/, "DESIGN 要同步图文并茂协议");
  assert.match(source, /沉淀知识页按图文并茂要求：.*至少一张自解释图示.*对比表.*记忆钩子/s, "cl_page_upsert 说明要包含图文并茂要求");
  assert.doesNotMatch(prompt, /只在用户明确要求整理时/, "旧限制应移除");
  assert.match(source, /unfinishedSessions: sessions\.unfinished\(project\)/, "cl_today 要返回未完成轮次");
  assert.match(source, /planViewOf\(updated\)/, "cl_plan 写后不应二次读盘");
  assert.ok(
    source.includes("const note = project ? `[project:${project}] ${value}` : value;"),
    "cl_note 要按解析出的项目打标，便于今日笔记落账按项目统计",
  );
});
