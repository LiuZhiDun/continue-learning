#!/usr/bin/env node
// 判分一致性评测：读 test/fixtures/judge-set.jsonl，跑规则基线 judge，输出 Markdown。
// 用法：node scripts/judge-eval.mjs [--json] [--strict=0.6]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateJudge, renderJudgeReport } from "../src/core/judge-eval.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, "..", "test", "fixtures", "judge-set.jsonl");
const rows = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const result = evaluateJudge(rows);
const json = process.argv.includes("--json");
const strictArg = process.argv.find((arg) => arg.startsWith("--strict="));
const threshold = strictArg ? Number(strictArg.split("=")[1]) : null;

if (json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  process.stdout.write(renderJudgeReport(result, { title: "判分一致性评测（规则基线）" }));
  console.log(`\n逐条：${result.rows.map((row) => `${row.id}:${row.human}→${row.judge}`).join(" ")}`);
}

if (threshold !== null) {
  if (result.kappa === null || result.kappa < threshold) {
    console.error(`κ=${result.kappa} 低于阈值 ${threshold}`);
    process.exit(1);
  }
  console.log(`κ=${result.kappa} ≥ ${threshold}，通过`);
}
