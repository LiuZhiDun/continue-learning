// 只读代码地图：目录树 + 语言分布 + 入口文件 + 顶层符号（纯函数，不读对话、不改仓库）。

import fs from "node:fs";
import path from "node:path";
import { ClError } from "../contracts.mjs";

const CODE_MAP_SKIP = new Set([
  "node_modules", ".git", ".next", "dist", "build", "out", "coverage", "vendor",
  "target", "__pycache__", ".venv", "venv", ".learning", ".idea", ".vscode",
]);
const CODE_MAP_EXTS = new Map([
  [".js", "JavaScript"], [".mjs", "JavaScript"], [".cjs", "JavaScript"], [".ts", "TypeScript"],
  [".tsx", "TypeScript"], [".jsx", "JavaScript"], [".py", "Python"], [".go", "Go"], [".rs", "Rust"],
  [".java", "Java"], [".kt", "Kotlin"], [".rb", "Ruby"], [".php", "PHP"], [".cs", "C#"], [".c", "C"],
  [".h", "C/C++"], [".cc", "C/C++"], [".cpp", "C/C++"], [".hpp", "C/C++"], [".swift", "Swift"],
  [".vue", "Vue"], [".md", "Markdown"], [".json", "JSON"], [".yml", "YAML"], [".yaml", "YAML"],
]);
const CODE_MAP_ENTRY = [
  "README.md", "README", "package.json", "pyproject.toml", "setup.py", "Cargo.toml", "go.mod",
  "pom.xml", "build.gradle", "Makefile", "docker-compose.yml", "Dockerfile",
];
const CODE_MAP_SYMBOLS = new Map([
  ["JavaScript", /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/],
  ["TypeScript", /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|interface|type|enum|const|let)\s+([A-Za-z_$][\w$]*)/],
  ["Python", /^\s*(?:async\s+)?(?:def|class)\s+([A-Za-z_][\w]*)/],
  ["Go", /^\s*(?:func|type)\s+(?:\([^)]*\)\s*)?([A-Za-z_][\w]*)/],
  ["Rust", /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:fn|struct|enum|trait|impl|mod)\s+(?:<[^>]*>\s*)?([A-Za-z_][\w]*)/],
  ["Java", /^\s*(?:(?:public|private|protected|static|final|abstract|sealed)\s+)*(?:class|interface|enum|record)\s+([A-Za-z_][\w]*)/],
  ["Kotlin", /^\s*(?:fun|class|object|interface|data\s+class)\s+([A-Za-z_][\w]*)/],
  ["Ruby", /^\s*(?:def|class|module)\s+([A-Za-z_][\w]*)/],
  ["PHP", /^\s*(?:(?:public|private|protected|static|abstract)\s+)*(?:function|class)\s+([A-Za-z_][\w]*)/],
  ["C#", /^\s*(?:(?:public|private|protected|internal|static|abstract|sealed|partial)\s+)*(?:class|interface|enum|struct|record)\s+([A-Za-z_][\w]*)/],
  ["C/C++", /^\s*(?:template\s*<[^>]*>\s*)?(?:(?:class|struct|enum)\s+([A-Za-z_][\w]*)|[A-Za-z_][\w\s*&:<>~]*\s+([A-Za-z_][\w]*)\s*\([^;]*\)\s*(?:const\s*)?[{;])$/],
  ["Swift", /^\s*(?:public\s+)?(?:func|class|struct|enum|protocol|extension)\s+([A-Za-z_][\w]*)/],
]);
const CODE_MAP_LANG_ALIAS = new Map([
  ["js", "JavaScript"], ["javascript", "JavaScript"], ["ts", "TypeScript"], ["typescript", "TypeScript"],
  ["py", "Python"], ["python", "Python"], ["go", "Go"], ["golang", "Go"], ["rust", "Rust"], ["rs", "Rust"],
  ["java", "Java"], ["kotlin", "Kotlin"], ["kt", "Kotlin"], ["ruby", "Ruby"], ["rb", "Ruby"], ["php", "PHP"],
  ["c#", "C#"], ["cs", "C#"], ["csharp", "C#"], ["c/c++", "C/C++"], ["c++", "C/C++"], ["cpp", "C/C++"],
  ["c", "C"], ["swift", "Swift"], ["vue", "Vue"],
]);

/** 只读代码地图：目录树 + 语言分布 + 入口文件 + 顶层符号（供 agent 起草项目理解页）。 */
export function codeMap(root, { depth = 2, symbols = false, lang = null } = {}) {
  const target = path.resolve(root);
  const stats = fs.statSync(target);
  if (!stats.isDirectory()) throw new ClError("E_VALIDATE", "path 必须是目录");
  const langFilter = lang ? CODE_MAP_LANG_ALIAS.get(String(lang).trim().toLowerCase()) ?? null : null;
  if (lang && !langFilter) throw new ClError("E_VALIDATE", "不认识的语言：" + lang);
  const tree = [];
  const languages = new Map();
  const entries = [];
  const symbolLines = [];
  let files = 0;
  let dirs = 0;
  let bytes = 0;
  let symbolFiles = 0;

  const walk = (current, level) => {
    let names = [];
    try {
      names = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    names.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of names) {
      if (item.name.startsWith(".") && !CODE_MAP_ENTRY.includes(item.name)) continue;
      if (CODE_MAP_SKIP.has(item.name)) continue;
      const full = path.join(current, item.name);
      if (item.isDirectory()) {
        dirs += 1;
        if (level < depth && tree.length < 200) tree.push(`${"  ".repeat(level)}${item.name}/`);
        walk(full, level + 1);
        continue;
      }
      if (!item.isFile()) continue;
      files += 1;
      try {
        const info = fs.statSync(full);
        bytes += info.size;
      } catch {
        // 单个文件不可读不影响整体。
      }
      if (level < depth && tree.length < 200) tree.push(`${"  ".repeat(level)}${item.name}`);
      const ext = path.extname(item.name).toLowerCase();
      const fileLang = CODE_MAP_EXTS.get(ext) ?? null;
      if (fileLang) languages.set(fileLang, (languages.get(fileLang) ?? 0) + 1);
      if (level <= 1 && CODE_MAP_ENTRY.includes(item.name)) entries.push(path.relative(target, full));
      if (symbols && symbolFiles < 200 && fileLang && (!langFilter || langFilter === fileLang)) {
        symbolFiles += 1;
        let text = "";
        try {
          text = fs.readFileSync(full, "utf8");
        } catch {
          continue;
        }
        const pattern = CODE_MAP_SYMBOLS.get(fileLang) ?? null;
        if (!pattern) continue;
        const hits = [];
        const lines = text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i += 1) {
          const match = pattern.exec(lines[i]);
          if (!match) continue;
          const name = match[1] ?? match[2] ?? "";
          hits.push({ line: i + 1, name, text: lines[i].trim().slice(0, 120) });
          if (hits.length >= 12) break;
        }
        if (hits.length) symbolLines.push({ file: path.relative(target, full), language: fileLang, hits });
      }
    }
  };
  walk(target, 0);

  const langList = [...languages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  return {
    root: target,
    lang: langFilter,
    stats: { files, dirs, bytes, symbolFiles },
    tree: tree.slice(0, 120),
    languages: langList,
    entries,
    symbols: symbols ? symbolLines : null,
    truncated: tree.length > 120,
  };
}
