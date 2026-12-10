#!/usr/bin/env node
// 把 icon.svg 渲染成 client.js 里的 <Mark> 组件。
// icon.svg 是唯一的美术来源；改完图标后执行 `node scripts/sync-icon.mjs`。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const BEGIN = "    // cl-icon:begin —— 由 scripts/sync-icon.mjs 从 icon.svg 生成，请勿手改。\n";
export const END = "    // cl-icon:end\n";

/** @param {string} svg */
export function renderMark(svg) {
  const grad = svg.match(/<linearGradient\s+([^>]+)>/);
  const stops = [...svg.matchAll(/<stop\s+offset="([^"]+)"\s+stop-color="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  const rect = svg.match(/<rect[^>]*\brx="([^"]+)"/);
  const paths = [...svg.matchAll(/<path\s+d="([^"]+)"([^>]*)\/>/g)].map((m) => ({
    d: m[1],
    fill: (m[2].match(/fill="([^"]+)"/) || [])[1] || "none",
    stroke: (m[2].match(/stroke="([^"]+)"/) || [])[1] || "none",
    width: (m[2].match(/stroke-width="([^"]+)"/) || [])[1] || null,
  }));
  if (!grad || !stops.length || paths.length < 1) throw new Error("icon.svg 结构不符合预期");
  const gattr = (name, fallback) => (grad[1].match(new RegExp(name + '="([^"]+)"')) || [])[1] || fallback;

  const stopLines = stops
    .map(([offset, color]) => `            h("stop", { offset: ${JSON.stringify(offset)}, stopColor: ${JSON.stringify(color)} }),`)
    .join("\n");
  const gradProps = [
    `id: gid`,
    `gradientUnits: ${JSON.stringify(gattr("gradientUnits", "objectBoundingBox"))}`,
    `x1: ${JSON.stringify(gattr("x1", "0"))}`, `y1: ${JSON.stringify(gattr("y1", "0"))}`,
    `x2: ${JSON.stringify(gattr("x2", "1"))}`, `y2: ${JSON.stringify(gattr("y2", "1"))}`,
  ].join(", ");
  const pathLines = paths
    .map((p) => {
      const rep = (v) => v.replace("url(#clfg)", "`url(#${gid})`");
      const attrs = [`d: ${JSON.stringify(p.d)}`];
      if (p.fill !== "none") attrs.push(`fill: ${p.fill.startsWith("url") ? rep(p.fill) : JSON.stringify(p.fill)}`);
      else attrs.push(`fill: "none"`);
      if (p.stroke !== "none") attrs.push(`stroke: ${p.stroke.startsWith("url") ? rep(p.stroke) : JSON.stringify(p.stroke)}`);
      if (p.width) attrs.push(`strokeWidth: ${p.width}`, `strokeLinecap: "round"`, `strokeLinejoin: "round"`);
      return `        h("path", {\n          ${attrs.join(", ")},\n        }),`;
    })
    .join("\n");

  return (
    BEGIN +
    "    let clIconSeq = 0;\n" +
    "    function Mark({ size = 28 }) {\n" +
    "      const gid = `clfg${(clIconSeq = (clIconSeq + 1) % 100000)}`;\n" +
    "      return h(\"svg\", {\n" +
    "        width: size, height: size, viewBox: \"0 0 32 32\",\n" +
    "        className: \"cl-mark\", \"aria-hidden\": \"true\", focusable: \"false\",\n" +
    "      },\n" +
    "        h(\"defs\", null,\n" +
    `          h("linearGradient", { ${gradProps} },\n` +
    stopLines + "\n" +
    "          ),\n" +
    "        ),\n" +
    (rect ? `        h("rect", { width: 32, height: 32, rx: ${JSON.stringify(rect[1])}, fill: \`url(#\${gid})\` }),\n` : "") +
    pathLines + "\n" +
    "      );\n" +
    "    }\n" +
    END
  );
}

export function replaceMark(source, block) {
  const b = source.indexOf(BEGIN);
  const e = source.indexOf(END);
  if (b !== -1 && e !== -1 && e > b) return source.slice(0, b) + block + source.slice(e + END.length);
  const anchor = source.indexOf("    function Lockup(");
  if (anchor === -1) throw new Error("找不到插入点（Lockup）");
  return source.slice(0, anchor) + block + "\n" + source.slice(anchor);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const svg = readFileSync(join(ROOT, "icon.svg"), "utf8");
  const clientPath = join(ROOT, "client.js");
  const before = readFileSync(clientPath, "utf8");
  const after = replaceMark(before, renderMark(svg));
  if (after === before) console.log("client.js 已是最新");
  else {
    writeFileSync(clientPath, after);
    console.log("client.js 已按 icon.svg 更新");
  }
}
