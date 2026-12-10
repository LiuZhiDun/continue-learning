# continue-learning

给 AI agent 加一个"记得住"的学习层：状态在本地，判断由模型做，调度交给 FSRS。

> 状态：M5 已落地（0.1.0-rc.1）：28 个工具（学习协议、设置/项目/目标、导出/导入、拟合、来源检测、页面层、周报/错题/提醒/合并/导出、图谱/Obsidian 导入）；M0–M5 本地测试与联调通过；左侧栏「学习」入口 / 会话顶部「学习」视图 / 右侧栏「学习」tab 三个入口渲染同一个工作台，默认按当前会话/工作区展示对应项目；设计与规格见 `docs/`。

## 文档

- [方案设计](docs/DESIGN.md) —— 唯一设计事实来源
- [开发与版本规范](docs/CONVENTIONS.md) —— 版本、提交、测试、发布、DoD
- [UI 设计](docs/ui-design.md) —— 界面级设计
- [AGENTS.md](AGENTS.md) —— 给 AI agent 的可执行摘要（命令、禁令、验证方式）
- [变更日志](CHANGELOG.md)

## 路线图

M0 状态层与工具冒烟 → M1 单 agent 闭环 → M2 设计升级 → M3 页面层与 UI → M4 合并、主动性与周报 → M5 演化

## 许可

MIT（见 [LICENSE](LICENSE)）。
