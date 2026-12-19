## 改动说明

<!-- 改了什么、为什么改、关联 Issue（如有） -->

## 类型

- [ ] 修复 bug（附回归测试）
- [ ] 新功能 / 改进（已通过 [POSITIONING](../docs/POSITIONING.md) 边界自查）
- [ ] 文档 / 示例
- [ ] 构建 / CI / 工程

## 检查清单

- [ ] `node --test test/*.test.mjs` 通过
- [ ] `node node_modules/eslint/bin/eslint.js .` 通过
- [ ] `bash scripts/acceptance.sh` 通过
- [ ] `node scripts/selftest-loop.mjs` 通过
- [ ] 新增/修复 bug 有对应回归测试，未删除或弱化既有断言
- [ ] 用户可见文案中英一致，未使用「考试 / 得分 / 正确率 / 及格 / 排名」
- [ ] UI 改动附深/浅截图（只截插件界面，无真实项目名/个人数据）
- [ ] 已同步 [CHANGELOG.md](../CHANGELOG.md)（Unreleased）与相关文档；数据格式变更带 `schemaVersion` 与迁移
- [ ] 未提交 `.continue-learning/`、日志、截图临时文件、个人路径或密钥；无新增运行时依赖（或已更新 `THIRD-PARTY-NOTICES.md`）
