#!/usr/bin/env bash
# 回归守卫：修完的 bug 必须能被一条测试复现。发版/交付前跑一遍。
set -euo pipefail
cd "$(dirname "$0")/.."
node --test test/*.test.mjs
node node_modules/eslint/bin/eslint.js .
bash scripts/acceptance.sh
echo "REGRESS_OK"