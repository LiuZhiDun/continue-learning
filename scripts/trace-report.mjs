#!/usr/bin/env node
// 工具健康报表（只读、不联网）：读取本地 tool-trace.jsonl，输出 JSON。
// 用法：node scripts/trace-report.mjs [stateDir]

import os from "node:os";
import path from "node:path";
import { readToolTrace, summarizeToolTrace } from "../src/core/tool-trace.mjs";

const dir = process.argv[2] ?? path.join(os.homedir(), ".continue-learning");
const summary = summarizeToolTrace(readToolTrace(dir, { limit: 5000 }));
console.log(JSON.stringify({ stateDir: dir, generatedAt: new Date().toISOString(), ...summary }, null, 2));
