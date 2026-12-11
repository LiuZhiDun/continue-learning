# assets/vendor

知识页面板渲染用到的第三方库，随包分发、运行时不联网。宿主通过只读路由
`GET /api/continue-learning/vendor?name=<file>` 提供（白名单，仅下列文件）。

| 文件 | 版本 | 许可 | 大小 |
| --- | --- | --- | --- |
| `markdown-it.min.js` | 14.1.0 | MIT（见 `markdown-it.LICENSE`） | 123618 B |
| `mermaid.min.js` | 10.9.1 | MIT（见 `mermaid.LICENSE`） | 3335717 B |

升级方式：`npm i --registry=https://registry.npmmirror.com markdown-it@<ver> mermaid@<ver>`，
把 `dist/markdown-it.min.js`、`dist/mermaid.min.js` 与各自 `LICENSE` 复制到本目录，更新本表与
`docs/DESIGN.md` 的渲染说明。
