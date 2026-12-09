// continue-learning — 浏览器侧 UI（侧栏「学习」页）。
// 注册右侧栏 tab 与四个屏幕：今日 / 复习 / 收尾 / 设置（知识页单列在今日下方）。
// 数据来自宿主侧只读路由 POST /api/continue-learning/state（见 src/hosts/dsh/index.mjs）。

window.__ModuleLoader__.load({
  id: "continue-learning",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useState, useEffect, useCallback } = React;

    const TONE = {
      label: "var(--dsw-alias-label-primary, #1f2329)",
      secondary: "var(--dsw-alias-label-secondary, #646a73)",
      tertiary: "var(--dsw-alias-label-tertiary, #8f959e)",
      border: "var(--dsw-alias-border-l1, rgba(0,0,0,.08))",
      layer: "var(--dsw-alias-bg-layer-1, #fff)",
      layer2: "var(--dsw-alias-bg-layer-2, #f5f6f7)",
      brand: "var(--dsw-alias-brand-primary, #247bbf)",
      hover: "var(--dsw-alias-interactive-bg-hover, rgba(36,123,191,.08))",
    };

    const SCREENS = [
      ["today", "今日"],
      ["review", "复习"],
      ["finish", "收尾"],
      ["settings", "设置"],
    ];

    const FOUR_KEYS = "没想起来 / 有点卡 / 想起来了 / 太熟了";

    function Icon() {
      return h(
        "svg",
        { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": true },
        h("path", {
          d: "M12 3a9 9 0 1 0 9 9", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round",
        }),
        h("path", {
          d: "M12 7v5l3 2", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round",
        }),
      );
    }

    function text(value) {
      return h("span", null, value);
    }

    function card(children, key) {
      return h(
        "div",
        {
          key,
          style: {
            border: `1px solid ${TONE.border}`,
            borderRadius: 10,
            padding: "10px 12px",
            background: TONE.layer,
            marginBottom: 8,
          },
        },
        children,
      );
    }

    function Button({ children, onClick, ghost }) {
      return h(
        "button",
        {
          onClick,
          type: "button",
          style: {
            border: `1px solid ${ghost ? TONE.border : "transparent"}`,
            background: ghost ? "transparent" : TONE.brand,
            color: ghost ? TONE.label : "#fff",
            borderRadius: 8,
            padding: "4px 10px",
            fontSize: 12,
            cursor: "pointer",
            marginRight: 6,
            marginBottom: 6,
          },
        },
        children,
      );
    }

    function Pill({ children }) {
      return h(
        "span",
        {
          style: {
            display: "inline-block",
            borderRadius: 999,
            padding: "1px 8px",
            fontSize: 11,
            background: TONE.layer2,
            color: TONE.secondary,
            marginRight: 4,
            marginTop: 2,
          },
        },
        children,
      );
    }

    function ScreenToday({ data, onCopy }) {
      const due = data.queue?.due ?? { total: 0, overdue: 0 };
      const goal = data.goal;
      return h(
        "div",
        null,
        card(
          h(
            "div",
            null,
            h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label } },
              due.total > 0 ? `今天有 ${due.total} 张到期` : "今天没有到期的卡"),
            h("div", { style: { fontSize: 12, color: TONE.secondary, marginTop: 4 } },
              due.overdue > 0 ? `其中 ${due.overdue} 张逾期，不催，回来就好。` : "按自己的节奏来，三五张就够。"),
            h("div", { style: { fontSize: 12, color: TONE.tertiary, marginTop: 4 } },
              `今日已复习 ${data.today?.reviews ?? 0} 次 · 新卡额度还剩 ${data.queue?.newQuotaLeft ?? 0} 张`),
          ),
          "due",
        ),
        goal &&
          card(
            h(
              "div",
              null,
              h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label } }, goal.title ?? "学习目标"),
              h("div", { style: { fontSize: 12, color: TONE.secondary, marginTop: 4 } },
                [
                  goal.daysLeft !== null && goal.daysLeft !== undefined ? `还剩 ${goal.daysLeft} 天` : "长期目标",
                  `本周已过 ${goal.doneThisWeek ?? 0} 张`,
                  `范围内到期 ${goal.dueInScope ?? 0} 张`,
                ].join(" · ")),
            ),
            "goal",
          ),
        card(
          h(
            "div",
            null,
            h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label, marginBottom: 6 } }, "开始一轮"),
            h(Button, { onClick: () => onCopy("开始学习：今天过 3 张，项目 " + data.project, "light") }, "3 张轻过"),
            h(Button, { onClick: () => onCopy("开始学习：今天过 8 张，项目 " + data.project, "standard") }, "8 张标准"),
            h(Button, { onClick: () => onCopy("开始学习：深聊 1 张，项目 " + data.project, "deep") }, "1 张深聊"),
            h(Button, { ghost: true, onClick: () => onCopy("今天先不学，帮我推到明天", "skip") }, "今天先不学"),
            h("div", { style: { fontSize: 11, color: TONE.tertiary, marginTop: 4 } },
              "点击后复制一句指令，粘贴到对话里发给 agent 即可。"),
          ),
          "start",
        ),
        card(
          h(
            "div",
            null,
            h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label, marginBottom: 4 } }, "知识页"),
            (data.pages ?? []).length === 0
              ? h("div", { style: { fontSize: 12, color: TONE.secondary } }, "还没有已发布的页面。让 agent 整理一段内容时会起草。")
              : (data.pages ?? []).map((page, index) =>
                  h("div", { key: page.slug, style: { fontSize: 12, color: TONE.secondary, padding: "2px 0" } },
                    `${index + 1}. ${page.title}`)),
          ),
          "pages",
        ),
      );
    }

    function ScreenReview({ data, onCopy }) {
      const cards = data.queue?.cards ?? [];
      const sessions = data.sessions ?? [];
      return h(
        "div",
        null,
        card(
          h(
            "div",
            null,
            h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label, marginBottom: 4 } }, "今天先过这些"),
            h("div", { style: { fontSize: 11, color: TONE.tertiary, marginBottom: 6 } },
              "在对话里一张张来；先自己想，再看判据。四键：" + FOUR_KEYS + "。"),
            cards.length === 0
              ? h("div", { style: { fontSize: 12, color: TONE.secondary } }, "没有待复习的卡。")
              : cards.map((item, index) =>
                  h("div", { key: item.cardId, style: { padding: "5px 0", borderTop: index ? `1px solid ${TONE.border}` : "none" } },
                    h("div", { style: { fontSize: 12, color: TONE.label } }, item.front),
                    (item.tags ?? []).length
                      ? h("div", { style: { marginTop: 3 } }, (item.tags ?? []).map((tag) => h(Pill, { key: tag }, tag)))
                      : null)),
          ),
          "list",
        ),
        sessions.length
          ? card(
              h(
                "div",
                null,
                h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label, marginBottom: 4 } }, "进行中的会话"),
                sessions.map((session) =>
                  h("div", { key: session.sessionId, style: { fontSize: 12, color: TONE.secondary } },
                    `${session.mode} · 已过 ${session.reviewed}/${session.limit} 张`)),
              ),
              "sessions",
            )
          : null,
        h(Button, { ghost: true, onClick: () => onCopy("帮我串讲 3 张关联的卡，然后我再逐张复述", "serial") }, "帮我串起来讲"),
      );
    }

    function ScreenFinish({ data, onCopy }) {
      return h(
        "div",
        null,
        card(
          h(
            "div",
            null,
            h("div", { style: { fontSize: 13, fontWeight: 600, color: TONE.label, marginBottom: 4 } }, "收尾"),
            h("div", { style: { fontSize: 12, color: TONE.secondary } },
              `今天已经过了 ${data.today?.reviews ?? 0} 次。`,
              "收尾时说清「今天串起了什么」，再留一个下次可以接着想的 seed。"),
          ),
          "finish",
        ),
        h(Button, { onClick: () => onCopy("帮我收尾：说清今天串起了什么，留一个 seed", "wrap") }, "让 agent 带我收尾"),
        h(Button, { ghost: true, onClick: () => onCopy("这周怎么样？帮我看看周报", "weekly") }, "看看这一周"),
      );
    }

    function ScreenSettings({ data }) {
      const config = data.config ?? {};
      const rows = [
        ["当前项目", data.project],
        ["只读", config.readOnly ? "是（任何工具都不写盘）" : "否"],
        ["一天开始于", `${config.dayStartHour ?? 4} 点`],
        ["每日上限", `${config.dailyCap ?? 20} 张`],
        ["每天新卡", `${config.newPerDay ?? 5} 张`],
        ["默认项目", config.projectDefault ?? "未设置"],
        ["提醒", config.reminder?.enabled ? "开（由计划任务触发）" : "关"],
      ];
      return h(
        "div",
        null,
        card(
          h(
            "div",
            null,
            rows.map(([label, value], index) =>
              h("div", { key: label, style: { display: "flex", justifyContent: "space-between", fontSize: 12, padding: "4px 0", borderTop: index ? `1px solid ${TONE.border}` : "none" } },
                h("span", { style: { color: TONE.secondary } }, label),
                h("span", { style: { color: TONE.label } }, String(value ?? "")))),
          ),
          "config",
        ),
        h("div", { style: { fontSize: 11, color: TONE.tertiary, lineHeight: 1.6 } },
          "设置只经对话修改（cl_settings_set）：例如「把一天开始时间改成 5 点」「打开只读」「这周目标改成周五前过完 40 张」。"),
      );
    }

    function Pane() {
      const [screen, setScreen] = useState("today");
      const [project, setProject] = useState("");
      const [state, setState] = useState({ loading: true, error: null, data: null });
      const [toast, setToast] = useState("");

      const load = useCallback(async (nextProject) => {
        setState((prev) => ({ ...prev, loading: true, error: null }));
        try {
          const response = await fetch("/api/continue-learning/state", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ project: nextProject ?? "" }),
          });
          const payload = await response.json();
          if (!payload || payload.ok !== true) {
            throw new Error(payload?.error?.message ?? "状态读取失败");
          }
          setState({ loading: false, error: null, data: payload.value });
          setProject(payload.value.project ?? "");
        } catch (error) {
          setState({ loading: false, error: error?.message ?? "状态读取失败", data: null });
        }
      }, []);

      useEffect(() => {
        load(project);
        const timer = setInterval(() => load(project), 60000);
        return () => clearInterval(timer);
      }, [load, project]);

      const onCopy = useCallback(async (value) => {
        try {
          await navigator.clipboard.writeText(value);
          setToast("已复制，粘贴到对话里即可");
        } catch {
          setToast("复制失败，请手动输入");
        }
        setTimeout(() => setToast(""), 2500);
      }, []);

      const data = state.data;
      return h(
        "div",
        { style: { padding: "12px 14px", color: TONE.label, fontSize: 12, overflowY: "auto", height: "100%" } },
        h(
          "div",
          { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 } },
          h("div", { style: { fontSize: 14, fontWeight: 600 } }, "学习"),
          h(
            "select",
            {
              value: project,
              onChange: (event) => load(event.target.value),
              style: {
                fontSize: 11, padding: "2px 6px", borderRadius: 6,
                border: `1px solid ${TONE.border}`, background: TONE.layer, color: TONE.label,
                maxWidth: 140,
              },
            },
            (data?.projects ?? [project]).map((item) => h("option", { key: item, value: item }, item)),
          ),
        ),
        h(
          "div",
          { style: { display: "flex", gap: 4, marginBottom: 10, flexWrap: "wrap" } },
          SCREENS.map(([key, label]) =>
            h("button", {
              key,
              type: "button",
              onClick: () => setScreen(key),
              style: {
                border: `1px solid ${screen === key ? TONE.brand : TONE.border}`,
                background: screen === key ? TONE.hover : "transparent",
                color: screen === key ? TONE.brand : TONE.secondary,
                borderRadius: 999, padding: "3px 10px", fontSize: 12, cursor: "pointer",
              },
            }, label)),
        ),
        state.error
          ? h("div", { style: { color: TONE.secondary, fontSize: 12 } }, `状态读取失败：${state.error}`)
          : state.loading && !data
            ? h("div", { style: { color: TONE.tertiary, fontSize: 12 } }, "读取中…")
            : data
              ? h(
                  "div",
                  null,
                  screen === "today" ? h(ScreenToday, { data, onCopy }) : null,
                  screen === "review" ? h(ScreenReview, { data, onCopy }) : null,
                  screen === "finish" ? h(ScreenFinish, { data, onCopy }) : null,
                  screen === "settings" ? h(ScreenSettings, { data }) : null,
                )
              : null,
        toast
          ? h("div", { style: { position: "sticky", bottom: 0, marginTop: 8, fontSize: 11, color: TONE.brand } }, toast)
          : null,
        h("div", { style: { marginTop: 12, textAlign: "right" } },
          h(Button, { ghost: true, onClick: () => load(project) }, "刷新")),
      );
    }

    function apply(ctx) {
      try {
        ctx.inject(["sidebarRightTabs"], (scope) => {
          const disposers = [];
          const add = (fn) => {
            if (typeof fn === "function") disposers.push(fn);
          };
          const tabs = scope.sidebarRightTabs;
          if (tabs === undefined || typeof tabs.register !== "function") return undefined;
          add(tabs.register({
            id: "continue-learning",
            kind: "continue-learning",
            title: () => "学习",
            guide: [{
              id: "continue-learning",
              order: 30,
              title: () => "学习",
              description: () => "今日节奏、复习、收尾与设置；数据来自本地状态层。",
              icon: Icon,
            }],
          }));
          add(scope.slots.inject("sidebar.right.pane.tab", () => scope.slots.register({
            name: "sidebar.right.pane.tab",
            key: "continue-learning",
          }, () => h(Pane))));
          add(scope.slots.inject("sidebar.right.pane.tab.title", () => scope.slots.register({
            name: "sidebar.right.pane.tab.title",
            key: "continue-learning",
          }, () => h("span", { style: { display: "inline-flex", alignItems: "center", gap: 4 } }, h(Icon), text("学习")))));
          return () => {
            for (const dispose of disposers) dispose();
          };
        });
      } catch {
        // 侧栏不可用时静默降级：工具与提示词照常工作。
      }
    }

    return { name: "continue-learning", inject: ["slots"], apply };
  },
});
