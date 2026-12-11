// Obsidian 闪卡语法导入（M5，只读）：解析显式指定目录里的 .md，
// 识别 `问题::答案` 行与 `#flashcard` 标记，产出候选卡；写盘仍走 cl_add_cards。
// 不扫描子目录、不联网、不改源文件。

import fs from "node:fs";
import path from "node:path";
import { ERROR_CODES, fail } from "../contracts.mjs";

export const MAX_CANDIDATES = 200;

/**
 * @param {{dir: string, limit?: number}} input
 * @returns {{scanned: number, candidates: Array<{front: string, back: string, source: {kind: string, ref: string, title: string}}>}}
 */
export function parseObsidianFlashcards({ dir, limit = MAX_CANDIDATES } = {}) {
  if (!dir) fail(ERROR_CODES.VALIDATE, "dir 必填（要解析的 Obsidian 目录）");
  const root = path.resolve(dir);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    fail(ERROR_CODES.VALIDATE, `目录不存在：${root}`);
  }
  const cap = Math.min(MAX_CANDIDATES, Math.max(1, limit));
  const files = fs
    .readdirSync(root)
    .filter((name) => name.toLowerCase().endsWith(".md"))
    .slice(0, 200);
  const candidates = [];
  const usedLines = new Set();
  const seen = new Set();
  const push = (item) => {
    const key = `${item.source.ref}|${item.front}|${item.back}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(item);
  };
  for (const name of files) {
    const file = path.join(root, name);
    const title = name.replace(/\.md$/i, "");
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      // 1) `问题::答案`
      const inline = line.match(/^(.{1,200}?)::(.{1,500})$/);
      if (inline && !line.startsWith("http") && !usedLines.has(i)) {
        push({
          front: inline[1].trim(),
          back: inline[2].trim(),
          source: { kind: "note", ref: path.relative(root, file), title },
        });
      }
      // 2) `#flashcard`：其后首个非空行是正面，紧接的一段是背面
      if (line === "#flashcard" || line === "#flashcards" || line === "#card") {
        const front = lines.slice(i + 1).find((item) => item.trim());
        if (!front) continue;
        const start = lines.indexOf(front, i + 1);
        const rest = [];
        for (let j = start + 1; j < lines.length; j += 1) {
          const next = lines[j].trim();
          if (!next || next.startsWith("#") || /^https?:/.test(next)) break;
          rest.push(next);
        }
        const frontText = front.trim();
        const split = frontText.match(/^(.{1,200}?)::(.{1,500})$/);
        usedLines.add(start);
        push({
          front: split ? split[1].trim() : frontText,
          back: (split ? split[2].trim() : rest.join(" ")).slice(0, 500),
          source: { kind: "note", ref: path.relative(root, file), title },
        });
      }
      if (candidates.length >= cap) break;
    }
    if (candidates.length >= cap) break;
  }
  return { scanned: files.length, candidates: candidates.slice(0, cap) };
}
