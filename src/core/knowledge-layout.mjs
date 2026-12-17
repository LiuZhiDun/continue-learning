// 知识库分层脚手架与索引维护：结构对人和 AI 都可读；只建缺失文件、不覆盖（M5/P1）。
//
// 参照 LLM Wiki 模式（Karpathy）：raw/ 放原始资料，知识页由 agent 编译而成；
// 文件格式对齐 OKF v0.3（type 必填、index.md/log.md、# Citations）。
import fs from "node:fs";
import path from "node:path";

export const BUCKETS = Object.freeze({
  index: "00-index",
  raw: "00-raw",
  concept: "10-knowledge",
  project: "20-projects",
  problem: "30-problems",
  review: "90-reviews",
});

const FRONTMATTER_CONTRACT = `## 机器可读约定（OKF v0.3）

每个 \`.md\` 文件顶部是 YAML frontmatter，**唯一必填字段是 \`type\`**：

\`\`\`yaml
---
type: concept            # source | concept | moc | index | project | problem | review
title: "一句话标题"
aliases: ["同义词/英文名"]
tags: [领域/子域]
x-cl-project: "项目名"
x-cl-slug: 稳定标识
sources:
  - https://example.com
---
\`\`\`

- 正文用 Markdown；页面之间用 \`[[slug|标题]]\` 互相链接（Obsidian 兼容）。
- 来源统一放在正文末尾 \`# Citations\` 小节，frontmatter 的 \`sources\` 同步列一遍。
- 目录里的 \`index.md\` 是入口清单，\`log.md\` 是变更日志；消费方必须容忍未知字段与坏链。
`;

const WIKI_LAW = `## 维护规则（LLM Wiki 模式）

1. \`00-raw/\` 只放**原始资料**（剪藏、摘录、PDF 转文本），不加工、不改写。
2. 知识页由 agent 从 raw 编译：一页一概念，用 \`[[链接]]\` 连起来，来源进 \`# Citations\`。
3. 每次新增/修订页面后：追加 \`log.md\` 一行，并把新 slug 幂等补进所在层的 \`index.md\`。
4. 只追加、不重写历史；合并页面保留血缘（mergedFrom）。
5. 页面要图文并茂、形象生动：至少一张自解释图示（优先 SVG；必要时可加 GIF 动图）+ 每个小点尽可能配小图示；必要时，例如软件类的知识可以加上 Python 伪代码（用 Python 代码块，写清输入、步骤与判定，不混用其他语言；纯定义/清单可用表格/分步示意）+ 对比表/例子/类比 + 记忆钩子，图为理解服务，不堆装饰。
6. 人负责选资料、提问、验收；agent 负责整理、交叉引用、更新。
`;

const HUMAN_GUIDE = `# 知识库使用说明

这是 continue-learning 维护的学习知识库：**给人和 AI 读同一套文件**（Obsidian 可直接打开）。

## 目录

| 目录 | 放什么 | 典型 \`type\` |
| --- | --- | --- |
| \`00-raw/\` | 原始资料：剪藏、摘录、转写文本（不加工） | source |
| \`00-index.md\` | 总索引：先看这里 | index |
| \`10-knowledge/\` | 概念、原理、方法 | concept |
| \`20-projects/\` | 项目/代码仓理解（overview + 模块页） | project / concept |
| \`30-problems/\` | 题目、易错点、可迁移模式 | problem |
| \`90-reviews/\` | 周报、阶段复盘快照 | review |

## 规矩

1. **一页一概念**，标题能独立看懂；slug 稳定，改标题不改 slug。
2. 卡片必须能指回页面或来源（\`source.kind\` 必填）。
3. 页面只经 \`cl_page_*\` 写：先草稿、再发布；发布/合并需要确认。
4. 断链不阻塞使用（OKF 推荐）；健康检查负责列清单，不自动改。
5. 知识页图文并茂：至少一张自解释图示（一图看懂）+ 每个小点尽可能配小图示；必要时，例如软件类的知识可以加上 Python 伪代码（用 Python 代码块，写清输入、步骤与判定，不混用其他语言；纯定义/清单可用表格/分步示意）+ 对比表或具体例子/类比 + 记忆钩子；图片用工作区 SVG/PNG，必要时可加 GIF 动图，面板直接显示，不用 mermaid。
`;

export const TEMPLATES = Object.freeze({
  concept: `## 一句话\n\n## 一图看懂\n\n## 为什么重要\n\n## 怎么用（每个小点配小图示）\n\n## 伪代码（必要时，例如软件类的知识，用 Python）\n\n## 例子与类比\n\n## 常见误区\n\n## 记忆钩子\n\n# Citations\n`,
  project: `## 这是什么\n\n## 一图看懂\n\n## 目录地图\n\n## 入口与调用链\n\n## 关键流程（每个小点配小图示）\n\n## 伪代码（必要时，例如软件类的知识，用 Python）\n\n## 关键决策\n\n## 记忆钩子\n`,
  problem: `## 题意\n\n## 一图看懂\n\n## 思路（每个小点配小图示）\n\n## 伪代码（必要时，例如软件类的知识，用 Python）\n\n## 易错点\n\n## 可迁移模式\n\n## 记忆钩子\n`,
  review: `## 这周做了什么\n\n## 数字\n\n## 一图看懂\n\n## 下周第一步\n`,
  source: `## 原文\n\n## 出处\n\n## 待提炼\n`,
});

const TEMPLATE_FILES = {
  "00-raw/_template.md": `---\ntype: source\ntitle: "资料标题"\nsources:\n  - https://example.com\n---\n\n${TEMPLATES.source}`,
  "10-knowledge/_template.md": `---\ntype: concept\ntitle: "概念名"\naliases: []\ntags: []\n---\n\n${TEMPLATES.concept}`,
  "20-projects/_template.md": `---\ntype: project\ntitle: "项目名"\naliases: []\ntags: []\n---\n\n${TEMPLATES.project}`,
  "30-problems/_template.md": `---\ntype: problem\ntitle: "题目名"\ntags: [problem/]\n---\n\n${TEMPLATES.problem}`,
  "90-reviews/_template.md": `---\ntype: review\ntitle: "YYYY-MM-DD 复盘"\n---\n\n${TEMPLATES.review}`,
};

const BUCKET_INDEX = {
  "00-raw/index.md": `# 原始资料\n\n> 剪藏、摘录、转写文本；不加工。由 agent 从这里提炼知识页。\n`,
  "10-knowledge/index.md": `# 知识域\n\n> 按主题分目录：一个主题一个文件夹，概念页放其中；\`index.md\` 就是这个主题的入口清单。\n\n- 新概念先建草稿页，确认后再发布。\n- 与已有页面的关系写进正文（\`[[链接]]\`），不要只放在标签里。\n`,
  "20-projects/index.md": `# 项目理解\n\n> 一个代码仓一个子目录：\`overview.md\` 讲地图与入口，其余页面讲模块职责、调用关系与关键决策。\n`,
  "30-problems/index.md": `# 题目与解法\n\n> 一题一页：题意、关键步骤、易错点、可迁移模式。用 \`tags: [problem/<平台>]\` 归类。\n`,
  "90-reviews/index.md": `# 复盘\n\n> 周报与阶段复盘快照（\`cl_weekly\` / \`cl_page_export\` 写入）。\n`,
};

/** @returns {string[]} 新建的相对路径列表 */
export function scaffoldLearningDir(dir) {
  const created = [];
  const writeIfMissing = (relative, content) => {
    const file = path.join(dir, relative);
    if (fs.existsSync(file)) return;
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, content.endsWith("\n") ? content : `${content}\n`, { mode: 0o600, flag: "wx" });
    created.push(relative);
  };

  writeIfMissing("AGENTS.md", `# 知识库给 AI 的约定\n\n${FRONTMATTER_CONTRACT}\n${WIKI_LAW}`);
  writeIfMissing("README.md", HUMAN_GUIDE);
  writeIfMissing(
    "00-index.md",
    `# 总索引\n\n> 先看这里：按域列出入口；复习在对话里进行，这里只放理解。\n\n- 原始资料：[[00-raw/index]]\n- 知识域：[[10-knowledge/index]]\n- 项目理解：[[20-projects/index]]\n- 题目与解法：[[30-problems/index]]\n- 复盘：[[90-reviews/index]]\n`
  );
  writeIfMissing("log.md", `# Log\n\n> 追加式变更日志：时间 · 动作 · 页面。\n`);
  for (const [relative, content] of Object.entries(BUCKET_INDEX)) writeIfMissing(relative, content);
  for (const [relative, content] of Object.entries(TEMPLATE_FILES)) writeIfMissing(relative, content);
  return created;
}

/** 页面类型 → 分层目录（与 pages.mjs 的同步/导出分桶口径一致）。 */
export function bucketForPage(page) {
  const tags = page.tags ?? [];
  if (tags.some((tag) => tag === "problem" || (typeof tag === "string" && tag.startsWith("problem/")))) return BUCKETS.problem;
  if (page.kind === "index" || page.kind === "moc") return BUCKETS.index;
  if (page.kind === "project") return BUCKETS.project;
  if (page.kind === "review") return BUCKETS.review;
  return BUCKETS.concept;
}

/** 幂等追加索引条目：同一 slug 不重复；index.md 不存在时跳过。 */
export function appendIndexEntry(dir, bucket, page) {
  const file = path.join(dir, bucket, "index.md");
  if (!fs.existsSync(file) || !page?.slug) return false;
  const line = `- [[${page.slug}]]${page.title ? ` — ${page.title}` : ""}`;
  const text = fs.readFileSync(file, "utf8");
  if (text.includes(`[[${page.slug}]]`)) return false;
  fs.appendFileSync(file, `${text.endsWith("\n") ? "" : "\n"}${line}\n`, { mode: 0o600 });
  return true;
}

/** 追加变更日志；log.md 不存在时跳过。 */
export function appendLogEntry(dir, { action, slug, revision = 0, at = new Date().toISOString() }) {
  const file = path.join(dir, "log.md");
  if (!fs.existsSync(file) || !slug) return false;
  const line = `- ${at} · ${action} · [[${slug}]] · r${Number(revision) || 0}`;
  fs.appendFileSync(file, `${line}\n`, { mode: 0o600 });
  return true;
}
