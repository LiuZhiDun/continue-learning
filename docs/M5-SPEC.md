# M5 实施说明：知识图谱与 Obsidian 导入（只读输出）

版本：`0.0.1-rc.1`　对应 DESIGN §15 M5。

## 范围

- `cl_graph`（只读）：由已发布页面的 `[[slug]]` 派生 Mermaid `flowchart LR`；已解析实线、未解析虚线并标注。
- `cl_import_obsidian`（只读）：解析显式目录下的 `.md`，识别 `问题::答案` 行与 `#flashcard` 块，产出候选卡（front/back/source）；写盘仍走 `cl_add_cards`。
- 原则：先只读输出、不反向写；不扫子目录、不改源文件、不联网。

## 契约

- `cl_graph` 返回 `{ project, nodes, mermaid }`。
- `cl_import_obsidian` 返回 `{ scanned, candidates[] }`，最多 200 张；`source.kind="note"`，`ref` 为相对路径。
- 工具总数 26（M5 新增 2 个）。

## 验证

- `test/m45.test.mjs` 图谱/导入 2 例。
- 全部 43 例通过；eslint 0 问题。
