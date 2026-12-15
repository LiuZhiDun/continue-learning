#!/usr/bin/env node
// 离线评测（不联网）：检索黄金集 + 判分基线一致性 + 门槛检查。
// 用法：node scripts/eval-offline.mjs [--json]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runOfflineSuite } from "../src/core/eval-offline.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const recallSet = JSON.parse(fs.readFileSync(path.join(root, "test", "fixtures", "recall-set.json"), "utf8"));
const judgeFile = path.join(root, "test", "fixtures", "judge-set.jsonl");
const judgeSamples = fs.readFileSync(judgeFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const report = runOfflineSuite({ docs: recallSet.docs, queries: recallSet.queries, judgeSamples });
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exitCode = 1;
