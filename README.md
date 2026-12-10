# continue-learning（持续学习）

给 AI agent 加一个"记得住"的学习层：状态在本地，判断由模型做，调度交给 FSRS。

> 状态：M5 已落地（0.4.3-rc.58）：35 个工具（学习协议、设置/项目/目标、导出/导入、拟合、来源检测、页面层、周报/错题/提醒/合并/导出、图谱/Obsidian 导入、知识健康/增量阅读）；M0–M5 本地测试与联调通过；左侧栏「持续学习」入口 / 会话顶部「持续学习」视图 / 右侧栏「持续学习」tab 三个入口渲染同一个工作台（中英双语可切换），默认按当前工作区/会话解析项目；状态与学习产物默认跟随工作区：工作区根有 `.continue-learning/` 时用它（产物在其 `learning/` 子目录）；没有时用全局 `~/.continue-learning/`，首次真正使用才创建。停用再启用可续用。设计与规格见 `docs/`。

## 文档

- [方案设计](docs/DESIGN.md) —— 唯一设计事实来源
- [开发与版本规范](docs/CONVENTIONS.md) —— 版本、提交、测试、发布、DoD
- [UI 设计](docs/ui-design.md) —— 界面级设计
- [学习闭环](docs/LEARNING-LOOP.md) —— 竞品调研、闭环缺口与游戏化分级
- [方法论吸纳](docs/METHODOLOGY.md) —— 哪些方法进产品、哪些明确不做
- [AGENTS.md](AGENTS.md) —— 给 AI agent 的可执行摘要（命令、禁令、验证方式）
- [变更日志](CHANGELOG.md)

## 路线图

M0 状态层与工具冒烟 → M1 单 agent 闭环 → M2 设计升级 → M3 页面层与 UI → M4 合并、主动性与周报 → M5 演化

## 代码图 MCP（可选）

内置的 `cl_code_map` 只做轻量结构梳理（目录树/语言/入口/符号，纯本地、无依赖），适合"看懂骨架、挑学习主题"。需要跨文件调用链（谁调用谁、改动影响面）时，建议在 DSH 里配置一个代码图 MCP，由宿主连接、agent 调用；插件不捆绑、不联网、不自动装。

推荐 [codegraph-ai/CodeGraph](https://github.com/codegraph-ai/CodeGraph)（Rust，`--mcp` 提供 stdio 服务，`--graph-only` 跳过嵌入、索引快 10–50 倍，支持 JS/TS/Python 等 38 种语言）：

```json
{
  "mcpServers": {
    "codegraph": {
      "command": "/path/to/codegraph-server",
      "args": ["--mcp", "--graph-only", "--workspace", "/path/to/repo"]
    }
  }
}
```

配置后 agent 可用 `mcp__codegraph__*` 工具查询；学习侧仍用 `cl_code_map` 起草理解页、用 `cl_page_upsert`/`cl_add_cards` 沉淀。

## 许可

MIT（见 [LICENSE](LICENSE)）。
