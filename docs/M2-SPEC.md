# M2 实现说明（设计升级）

版本：0.0.1-rc.1（与项目版本一致）
状态：已实现；真实会话验收见 §7。

## 1. 范围对照（DESIGN §15 M2）

| M2 范围 | 状态 | 落点 |
|---|---|---|
| 调参优化 | ✅ | `src/core/optimize.mjs` + `cl_optimize`（stability 缩放系数拟合，网格搜索 log-loss） |
| 答案比对 | ✅（结构层） | 卡已有 `answer`/`answerKind`；判分仍由 agent 做，插件只存快照 |
| 来源失效检测 | ✅ | `cl_check_sources`（只检查调用方显式给出的 `source.ref`，不扫目录） |
| 项目隔离深化 | ✅（已有） | `project` 显式传递 + 每项目独立 tag；未做跨项目合并 |
| 评估框架 | ✅ | `scripts/eval.mjs`（只读状态算指标）；参数拟合有 golden test |
| 多模态题型 | ✅（结构层） | `form: recall/cloze/choice/code` + `answerKind` 已可存；不做判题 |
| 方法效果对比 | ✅ | `method` 落 `ReviewLog`；`scripts/eval.mjs` 按方法聚合通过率 |
| 导出/导入契约 | ✅ | `src/core/transfer.mjs` + `cl_export`/`cl_import`（预览 → 确认 → 备份） |
| 只读 UI | 结构层 | `readOnly` 已可写；UI 横幅属 M3 |
| 删除记录（批量 tombstone） | ✅（单条） | `cl_add_cards mode=delete` 已有；批量入口在 `cl_import`/后续 UI |

## 2. 新工具

| 工具 | 作用 | 关键语义 |
|---|---|---|
| `cl_list_cards` | 列卡（分页） | project/state 过滤，返回摘要，不返回会话控制 |
| `cl_search_cards` | 搜卡 | front/back/tags/criteria 子串；按 updatedAt 倒序 |
| `cl_reschedule` | 改期 | `due` ISO 或 `skipLearning`（推到下一个 `dayStartHour`）；不写 ReviewLog |
| `cl_export` | 导出 | 目标目录必须空；写 `manifest.json` + 各状态文件 |
| `cl_import` | 导入 | 默认 dryRun 预览；写盘需 `dryRun:false` + `confirm:true`；先备份 |
| `cl_optimize` | 拟合 | ≥20 条带 `stabilityBefore`/`elapsedDaysBefore` 的复习记录；写回 `config.fsrsParams.stabilityScale` |
| `cl_check_sources` | 来源检测 | 只读显式 ref；`ok/changed/missing/unresolved`；单次 ≤200 |

## 3. 参数拟合

- 样本：`ReviewLog.stabilityBefore`、`elapsedDaysBefore`（M2 起记录；旧日志无这两个字段，不参与拟合）。
- 模型：`forgetting_curve(elapsedDays, stability × scale)`，log-loss 最小化。
- 网格：0.3–3.0、步长 0.05；并列时取更接近 1 的 scale（保守）。
- 应用：`scheduler.scale = config.fsrsParams.stabilityScale`，每次调度后缩放 stability（下限 0.1）。
- golden test：全成功样本 → scale > 1；样本不足 → `E_VALIDATE`。

## 4. 导出/导入

- 导出包：`manifest.json`（app/schemaVersion/exportedAt/counts）+ `cards.jsonl`/`reviews.jsonl`/`config.json`/`candidates.json`/`learning_notes.md`（存在才带）。
- cards.jsonl 是事件流：导入取每 id 最后一个快照；最后事件是 `card_deleted` 的卡不导入。
- 合并：同 id 取 `updatedAt` 较新；review 按 id 去重后追加；先 `backup("import")`。
- 失败安全：manifest 缺失/版本过高/只读 → 直接报错，不写任何文件。

## 5. 评估脚本

`/usr/bin/node scripts/eval.mjs [stateDir]`：只读打开状态，输出 JSON——卡/复习总数、按项目、首轮通过率、盲区、按天趋势、方法对比、拟合结果（样本足够时）。

## 6. 测试

- `test/transfer.test.mjs`：导出→预览→确认→去重、同 id 取较新。
- `test/optimize.test.mjs`：样本不足、全成功样本 scale>1、scheduler.scale 生效。
- 全量：32 pass、eslint 0。

## 7. 偏差与未做

- 答案比对只做存储，不做自动判题（判分仍是 agent 的职责，DESIGN §1.2）。
- `cl_check_sources` 需要 `root` 才能解析相对 ref；绝对路径可直接检查；不扫描目录。
- 批量 tombstone、只读 UI 留到 M3/M4。
- 版本不升：与 M0/M1 同属 `0.0.1-rc.1`。
