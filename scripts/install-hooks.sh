#!/usr/bin/env bash
# 安装仓库内 git hooks（提交闸门）。新克隆后跑一次。
set -e
cd "$(dirname "$0")/.."
mkdir -p .git/hooks
cp scripts/git-hooks/pre-commit .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
echo "hooks installed: pre-commit"
