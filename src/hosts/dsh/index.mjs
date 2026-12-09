// continue-learning — DSH Host 插件入口。
// 注册 8 个 M0 工具；先做状态层，prompt 注入与 UI 在 M1/M3。

import { defineTool } from "@deepseek-ai/dsh-tools";
import { ClError } from "../../contracts.mjs";
import { resolveStateDir, setConfigValue, SETTINGS_SPEC } from "../../core/config.mjs";
import { openStore } from "../../core/store.mjs";
import { addCards } from "../../core/cards.mjs";
import { buildQueue, reviewStatus } from "../../core/queue.mjs";
import { Sessions } from "../../core/sessions.mjs";
import { coachStatus, goalStatus } from "../../core/status.mjs";
import { relativeDue } from "../../core/time.mjs";

export const inject = ["tools", "systemPrompt"];

// DESIGN §8.2 的学习协议：进入 system prompt，告诉 agent 何时用什么工具、怎么说话。
const PROMPT_TEXT = `学习协议（continue-learning）：
- 学习相关请求一律走 cl_* 工具，不要自己编造卡片、到期时间或统计数字。
- 开始：先 cl_review_queue（带 project）。到期 >0 时问「今天过几张：3 / 8 / 1 张深聊」；不要问「是否学习」。空库时从最近聊的内容建卡。
- 一次只取一张：cl_next_card；先让用户自己回忆，再展示判据；不要一次展示多张。
- 评分：cl_record_review rating 0–5（四键=1/2/3/4；0/5 由你判定，并在当次说清「这次按 0/5 记」）。给一句判分理由，不展示 stability/difficulty。
- 跳过/重出：cl_next_card({skip:true}) / ({retry:true})；不评分、不追问、不落日志，连续两次重出后按跳过。
- 收尾：cl_finish_session；说清「今天串起了什么」+ seed + 下次时间，不展示分数。
- 项目：project 必须显式传入。会话开始按配置默认 → 最近项目（cl_review_queue.recentProjects）→ default 解析；不确定就问一句「这次在哪个项目」。本轮不切换。
- 建卡：用户确认后才调 cl_add_cards；一卡一题、必须带 source（无来源 kind=self）；一次 ≤10 张；建完邀请复习。
- 话术：不出现「考试 / 得分 / 正确率 / 及格 / 排名」；说「过一遍 / 聊一轮 / 回顾」；断档不施压，用户回来第一句是「回来就好」。
- 目标：config.goals 存在时队列会返回 goal 进度；可展示倒计时，但目标不改变到期口径。
- 模式：light 只出到期卡（≤3）；standard 到期 + 新卡（≤8）；deep 1 张、不混新卡、可展开讲解。
- 串讲：用户说「过一遍」时，先取 3–5 张关联卡串成一条线讲清关系，再让用户复述并逐张判分；串讲不算额外卡次。
- 页面（M3 起）：只在用户明确要求整理时用 cl_page_* 起草；草稿先给用户看，发布/合并必须经用户确认。
- 设置：只经 cl_settings_set 写配置；readOnly=true 需用户确认。`;

const SETTINGS_KEYS = Object.keys(SETTINGS_SPEC);

const text = (value) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }];

function renderJson(args, value) {
  return text(value);
}

function toolError(error) {
  if (error instanceof ClError) return new Error(error.message);
  return error;
}

/** @param {object|undefined} config */
function createService(config = {}) {
  const stateDir = resolveStateDir({ pluginConfig: config });
  const now = () => new Date();
  let store = null;
  let sessions = null;

  async function ready() {
    if (!store) {
      store = await openStore(stateDir, { now });
      sessions = new Sessions({ store, now });
    }
    return { store, sessions };
  }

  return { stateDir, ready };
}

/** @param {object} sctx @param {ReturnType<typeof createService>} service */
function registerTools(sctx, service) {
  const disposers = [];
  const register = (definition) => {
    const dispose = sctx.tools.register(defineTool(definition));
    disposers.push(() => dispose?.());
  };

  try {
    register({
      name: "cl_review_queue",
      description:
        "查看今日到期与可学的新卡摘要（不返回卡面细节）。会话开始先调用；用户问“今天有什么要复习”也调用。",
      parameters: {
        project: { type: "string", description: "项目名；空字符串表示通用区。由调用方显式传入，不自动推断。" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { store } = await service.ready();
          const status = reviewStatus(store, { now: new Date(), project: args.project ?? null });
          const now = new Date();
          const queue = buildQueue(store, { now, project: args.project ?? null, mode: "standard" });
          const recentProjects = store
            .listProjects({ limit: 5 })
            .map((entry) => ({ ...entry, project: entry.project ?? "default" }));
          return {
            ...status,
            recentProjects,
            goal: goalStatus(store, { now }),
            recommend: queue.items.length === 0 ? "当前没有可取的卡" : `${queue.items.length} 张可开始`,
            nextDue: status.nextDueAt ? relativeDue(status.nextDueAt) : null,
          };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_start_session",
      description: "开始一轮学习。mode: light=轻度（只到期，≤3）、standard=标准（到期+新卡，≤8）、deep=深聊（1 张）。",
      parameters: {
        mode: { type: "string", enum: ["light", "standard", "deep"], description: "本轮模式，默认 standard" },
        limit: { type: "number", description: "本轮最多几张，1–50；缺省按模式" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
        method: { type: "string", description: "本轮想用的教学法（可选，只记录，不参与调度）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { sessions } = await service.ready();
          return sessions.create({
            mode: args.mode ?? "standard",
            limit: args.limit,
            project: args.project ?? null,
            method: args.method,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_next_card",
      description:
        "取下一张卡出题。一次只取一张；上一张未评分前不要重复调用。skip=true 跳过当前卡（不记日志、不计数量）；retry=true 重出当前卡（最多连续 2 次）。",
      parameters: {
        sessionId: { type: "string", description: "cl_start_session 返回的会话 id" },
        skip: { type: "boolean", description: "跳过当前卡" },
        retry: { type: "boolean", description: "重出当前卡（不评分）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { sessions } = await service.ready();
          return sessions.next({ sessionId: args.sessionId, skip: args.skip === true, retry: args.retry === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_record_review",
      description:
        "记录一次回忆/复习。rating 0–5：0/1 没想起来、2 有点卡、3/4 想起来了、5 太熟了；先让用户回忆再评分，给一句理由（answerSummary，≤200 字）。",
      parameters: {
        sessionId: { type: "string", description: "会话 id" },
        cardId: { type: "string", description: "当前出题卡 id" },
        rating: { type: "number", description: "0–5 的整数" },
        reviewKind: { type: "string", enum: ["learn", "relearn", "review"], description: "可省略，插件按卡状态推断" },
        durationMs: { type: "number", description: "从出题到回答的毫秒数（可选）" },
        answerSummary: { type: "string", description: "一句判分理由，≤200 字；不带对话原文" },
        method: { type: "string", description: "本次用的教学法（可选，只记录）" },
        confidence: { type: "number", description: "用户当场把握度 1–3（低/中/高，可选）" },
        errorType: {
          type: "string",
          enum: ["concept", "step", "boundary", "expression"],
          description: "仅 rating ≤2 时记录：概念/步骤/边界/表达",
        },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { sessions } = await service.ready();
          return sessions.review({
            sessionId: args.sessionId,
            cardId: args.cardId,
            rating: args.rating,
            reviewKind: args.reviewKind,
            durationMs: args.durationMs,
            answerSummary: args.answerSummary,
            method: args.method,
            confidence: args.confidence,
            errorType: args.errorType,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_finish_session",
      description: "结束本轮并给收尾摘要：串起了什么、弱项、下次的 seed、下次到期时间。abandoned=true 表示用户主动结束。",
      parameters: {
        sessionId: { type: "string", description: "会话 id" },
        abandoned: { type: "boolean", description: "用户主动结束（不惩罚、不补卡）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { sessions } = await service.ready();
          return sessions.finish({ sessionId: args.sessionId, abandoned: args.abandoned === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_coach_status",
      description: "教练视角的只读统计：首轮通过率、盲区、错题类型、掌握度三档、按天趋势。用于决定练什么，不展示分数。",
      parameters: {
        windowDays: { type: "number", description: "统计窗口天数，默认 30" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { store } = await service.ready();
          return coachStatus(store, {
            now: new Date(),
            windowDays: args.windowDays ?? 30,
            project: args.project ?? null,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_note",
      description: "给教练/未来的自己留一句笔记（写入 learning_notes.md，不参与调度）。",
      parameters: {
        text: { type: "string", description: "笔记内容，≤2000 字" },
        project: { type: "string", description: "项目名（可选，仅用于记录）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { store } = await service.ready();
          if (store.config.readOnly) throw new ClError("E_READ_ONLY", "当前是只读模式，未写入笔记");
          const value = String(args.text ?? "").trim();
          if (!value) throw new ClError("E_VALIDATE", "text 不能为空");
          if (value.length > 2000) throw new ClError("E_VALIDATE", "text 超过 2000 字");
          const note = args.project ? `[project:${args.project}] ${value}` : value;
          const path = store.appendNote(note);
          return { ok: true, path };
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_settings_set",
      description:
        "写配置的唯一入口。key 见枚举；value 传字符串：数字/布尔/JSON 会按 JSON 解析（如 \"true\"、\"4\"、{\"title\":\"…\"}、null）。readOnly=true 必须带 confirm:true。",
      parameters: {
        key: { type: "string", enum: SETTINGS_KEYS, description: "配置键" },
        value: { type: "string", description: "配置值（字符串；JSON 值按 JSON 解析）" },
        confirm: { type: "boolean", description: "敏感项确认（readOnly=true 需要）" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { store } = await service.ready();
          let parsed = args.value;
          try {
            parsed = JSON.parse(args.value);
          } catch {
            parsed = args.value;
          }
          return setConfigValue(store, { key: args.key, value: parsed, confirm: args.confirm === true });
        } catch (error) {
          throw toolError(error);
        }
      },
    });

    register({
      name: "cl_add_cards",
      description:
        "建卡/改卡/删卡。create：front 必填、source 必填（kind/ref/title；无来源用 kind=self）；update：带 id；delete：带 id 且 confirm=true（留墓碑）。一次最多 10 张。",
      parameters: {
        cards: {
          type: "array",
          description: "卡片数组（create 时每张独立；update/delete 用 id 指定）",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              id: { type: "string", description: "update/delete 时必填" },
              front: { type: "string", description: "一句具体问题/题面" },
              back: { type: "string", description: "参考要点（可选）" },
              criteria: { type: "array", items: { type: "string" }, description: "判据要点" },
              tags: { type: "array", items: { type: "string" }, description: "标签，如 来源/命令" },
              source: {
                type: "object",
                additionalProperties: false,
                description: "来源：{kind, ref, title, hash?}",
                properties: {
                  kind: { type: "string", enum: ["note", "loose", "problem", "node", "discussion", "page", "self"] },
                  ref: { type: "string" },
                  title: { type: "string" },
                  hash: { type: "string" },
                },
              },
              form: { type: "string", enum: ["recall", "cloze", "choice", "code"] },
              answer: { type: "string" },
              answerKind: { type: "string", enum: ["text", "number", "choice", "cloze"] },
            },
          },
        },
        mode: { type: "string", enum: ["create", "update", "delete"], description: "默认 create" },
        project: { type: "string", description: "项目名；空字符串=通用区" },
        sessionId: { type: "string", description: "建卡时所在会话（可选）" },
        confirm: { type: "boolean", description: "删除时必须为 true" },
      },
      output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
      async execute(args) {
        try {
          const { store } = await service.ready();
          return addCards(store, {
            cards: args.cards,
            mode: args.mode ?? "create",
            project: args.project ?? null,
            sessionId: args.sessionId,
            confirm: args.confirm === true,
          });
        } catch (error) {
          throw toolError(error);
        }
      },
    });
  } catch (error) {
    for (const dispose of disposers) dispose();
    throw error;
  }

  // prompt 注入：systemPrompt 不存在时静默跳过（只影响引导，不影响工具）。
  try {
    const sp = sctx.systemPrompt;
    if (sp && typeof sp.section === "function") {
      const base = typeof sp.getSectionOrder === "function" ? sp.getSectionOrder("TOOLS_SDK") : 5000;
      sp.section({ name: "continue-learning:protocol", order: base + 1, text: PROMPT_TEXT, interpolate: false });
    }
  } catch (error) {
    sctx.logger?.warn?.(`continue-learning: prompt 注入失败：${error?.message ?? error}`);
  }

  return () => {
    for (const dispose of disposers) dispose();
  };
}

/** @param {object} ctx @param {object} [config] */
export function apply(ctx, config) {
  const service = createService(config ?? {});
  const cleanup = ctx.effect(() => {
    let dispose = null;
    const off = ctx.inject(["tools"], (sctx) => {
      dispose = registerTools(sctx, service);
      return () => dispose?.();
    });
    return () => {
      off?.();
      dispose?.();
    };
  }, "continue-learning: register tools");
  return cleanup;
}
