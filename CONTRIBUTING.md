# 参与贡献 / Contributing

感谢你愿意改进 `continue-learning`。这是一个本地优先、运行时依赖极简的 Agent 学习层插件；我们欢迎 bug 报告、文档修正、测试补充与聚焦核心循环的功能。

## 开始之前

- 先读 [docs/POSITIONING.md](docs/POSITIONING.md)（边界 B1–B8）与 [docs/FEATURES.md](docs/FEATURES.md) 附录 K。碰触硬边界或已被明确否决的方向，请不要提交实现。
- 搜索已有 Issue；较大的改动请先开 Issue 对齐目标、范围与验收标准，避免做完再返工。
- 涉及知识结构、状态格式、导出契约或界面的改动，请先看 [docs/DESIGN.md](docs/DESIGN.md)、[docs/ui-design.md](docs/ui-design.md)。

## 开发环境

- Node.js >= 22。
- 安装依赖：`npm ci`（运行时依赖仅 `ts-fsrs`）。
- 可选：安装提交钩子 `bash scripts/install-hooks.sh`（改了运行时代码却没改测试会被拦）。

## 本地检查

提交前请保证以下命令全绿（不联网，测试使用临时 HOME 与注入时钟）：

```bash
node --test test/*.test.mjs   # 单元回归（387 条）
node node_modules/eslint/bin/eslint.js .   # eslint
bash scripts/acceptance.sh
node scripts/selftest-loop.mjs   # 九步自学闭环自检
```

## 代码与产品约定

- 代码：ESM `.mjs`、无构建、类型只写 JSDoc；跨组件能力抽公共 helper。
- 状态：只追加 JSONL，写后 fsync，按 id 幂等；不物理删除状态记录。
- 运行时依赖：只允许 `ts-fsrs`；新增依赖须确认许可并登记到 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
- 隐私边界：插件运行时不发网络请求，不读取宿主会话转录、编辑器内容或项目文件内容；测试与示例不得包含真实个人数据、真实工作区名或敏感路径（示例统一用 `demo-project` 等虚构名）。
- 文案：用户可见文案中英双语保持一致，不使用「考试 / 得分 / 正确率 / 及格 / 排名」等措辞；全局设置与工作区设置需明确标注。
- 数据格式变更：必须增加 `schemaVersion` 与迁移，迁移失败时保持原数据可用；同时补充迁移/兼容测试。
- 修复 bug：必须附带能复现该问题的回归测试（`test/*.test.mjs`）；不要删除或弱化既有断言来让测试变绿。
- 版本号：只在发版时修改 `package.json` 并同步 [CHANGELOG.md](CHANGELOG.md) 与文档头；普通 PR 不升版本。
- 提交信息：使用 Conventional Commits，例如 `fix(cards): ...`、`feat(panel): ...`、`docs: ...`。

## 文档同步

- 用户可见行为变化：更新 [CHANGELOG.md](CHANGELOG.md) 的 `Unreleased`。
- 契约/数据结构变化：更新 [docs/DESIGN.md](docs/DESIGN.md)。
- 界面变化：更新 [docs/ui-design.md](docs/ui-design.md)，附深色 / 浅色截图（仅截插件界面，不要露出真实项目名或私人内容）。
- 新依赖：更新 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

## 提交 Pull Request

- 说明改了什么、为什么改、如何验证，并勾选 [.github/pull_request_template.md](.github/pull_request_template.md) 中的检查项。
- 保持改动聚焦：一个 PR 解决一个问题；不要把格式化、重构与新功能混在一起。
- 确认没有提交状态目录（`.continue-learning/`）、日志、测试截图、个人路径或内部流程文件。

## 安全与行为准则

- 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开开 Issue。
- 参与讨论与贡献即表示同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
