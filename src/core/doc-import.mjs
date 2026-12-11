/**
 * 文档导入：把 md / txt / html / docx 转成知识页可用的标题 + 正文。
 * 纯本地解析，不联网、不依赖第三方库（docx 用最小 zip 读取 + inflateRaw）。
 */
import zlib from "node:zlib";

function fail(message) {
  const error = new Error(message);
  error.code = "E_VALIDATE";
  throw error;
}

function decodeEntities(text) {
  return String(text)
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function htmlToMarkdown(html) {
  let text = String(html ?? "");
  text = text.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  text = text.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (m, level, inner) => `\n${"#".repeat(Math.min(3, Number(level)))} ${htmlToMarkdown(inner).trim()}\n`);
  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (m, inner) => `\n- ${htmlToMarkdown(inner).trim()}`);
  text = text.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (m, inner) => `\n> ${htmlToMarkdown(inner).trim().replace(/\n+/g, " ")}\n`);
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<\/(p|div|section|article|tr)>/gi, "\n\n");
  text = text.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (m, tag, inner) => `**${htmlToMarkdown(inner).trim()}**`);
  text = text.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (m, tag, inner) => `*${htmlToMarkdown(inner).trim()}*`);
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (m, inner) => `\`${decodeEntities(inner.trim())}\``);
  text = text.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (m, inner) => `\n\`\`\`\n${decodeEntities(inner).trim()}\n\`\`\`\n`);
  text = text.replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => `[${htmlToMarkdown(inner).trim()}](${href})`);
  text = text.replace(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]+)"[^>]*>/gi, (m, alt, src) => `![${alt}](${src})`);
  text = text.replace(/<[^>]+>/g, "");
  text = decodeEntities(text);
  return text.replace(/\n{3,}/g, "\n\n").replace(/[ \t]+\n/g, "\n").trim();
}

const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

function readZipEntry(buffer, name) {
  const eocdAt = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocdAt < 0) fail("docx 不是有效的 zip 文件");
  const count = buffer.readUInt16LE(eocdAt + 10);
  let offset = buffer.readUInt32LE(eocdAt + 16);
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const entryName = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (entryName === name) {
      if (buffer.readUInt32LE(localOffset) !== LOCAL) fail("docx 的 zip 头损坏");
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const raw = buffer.subarray(dataStart, dataStart + compressedSize);
      return method === 0 ? raw : zlib.inflateRawSync(raw);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function docxToMarkdown(buffer) {
  const xml = readZipEntry(buffer, "word/document.xml");
  if (!xml) fail("docx 里没有 word/document.xml，可能是加密或不兼容的文件");
  const text = xml.toString("utf8");
  const paragraphs = [];
  for (const match of text.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const inner = match[1] ?? "";
    const runs = Array.from(inner.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)).map((m) => decodeEntities(m[1]));
    const line = runs.join("").trim();
    if (!line) { paragraphs.push(""); continue; }
    const heading = /<w:pStyle[^>]*w:val="Heading([1-6])"/.exec(match[0]);
    paragraphs.push(heading ? `${"#".repeat(Math.min(3, Number(heading[1])))} ${line}` : line);
  }
  return paragraphs.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function importDocument({ fileName, buffer }) {
  const name = String(fileName ?? "").trim();
  if (!name) fail("请提供文件名，导入时需要它来判断格式");
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) fail("文件内容为空，无法导入");
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  if (ext === "md" || ext === "markdown") {
    const text = buffer.toString("utf8").replace(/\r\n/g, "\n");
    const front = /^---\n([\s\S]*?)\n---\n?/.exec(text);
    let title = "";
    let body = text;
    if (front) {
      for (const line of front[1].split("\n")) {
        const match = /^title:\s*(.+)$/.exec(line.trim());
        if (match) title = match[1].trim().replace(/^["']|["']$/g, "");
      }
      body = text.slice(front[0].length);
    }
    if (!title) {
      const heading = /^#\s+(.+)$/m.exec(body);
      title = heading ? heading[1].trim() : name.replace(/\.\w+$/, "");
    }
    body = body.replace(/^#\s+(.+)\n+/, "").trim();
    return { format: "md", title, body };
  }
  if (ext === "txt" || ext === "text") {
    const body = buffer.toString("utf8").replace(/\r\n/g, "\n").trim();
    return { format: "txt", title: name.replace(/\.\w+$/, ""), body };
  }
  if (ext === "html" || ext === "htm") {
    const html = buffer.toString("utf8");
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    const title = (titleMatch?.[1] ?? h1?.[1] ?? "").replace(/<[^>]+>/g, "").trim() || name.replace(/\.\w+$/, "");
    let body = htmlToMarkdown(html);
    if (title && body.startsWith(`# ${title}`)) body = body.slice(title.length + 2).trim();
    return { format: "html", title, body };
  }
  if (ext === "docx" || ext === "doc") {
    if (ext === "doc") fail("老式 .doc 暂不支持，请另存为 .docx 或 Markdown 后再导入");
    return { format: "docx", title: name.replace(/\.\w+$/, ""), body: docxToMarkdown(buffer) };
  }
  fail(`暂不支持 ${ext || "未知"} 格式；请用 Markdown / 纯文本 / HTML / docx`);
  return null;
}
