import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { importDocument } from "../src/core/doc-import.mjs";

function buildZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8");
    const compressed = zlib.deflateRawSync(data);
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 10);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    const localEntry = Buffer.concat([local, nameBuf, compressed]);
    locals.push(localEntry);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0, 12);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, nameBuf]));
    offset += localEntry.length;
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([Buffer.concat(locals), centralDir, eocd]);
}

test("importDocument 读取 Markdown frontmatter 标题", () => {
  const result = importDocument({ fileName: "note.md", buffer: Buffer.from("---\ntitle: 我的笔记\n---\n\n正文第一行", "utf8") });
  assert.equal(result.title, "我的笔记");
  assert.equal(result.body, "正文第一行");
});

test("importDocument 把 HTML 转成 Markdown 段落", () => {
  const result = importDocument({ fileName: "a.html", buffer: Buffer.from("<h1>标题</h1><p>一段 <b>重点</b></p><ul><li>一</li><li>二</li></ul>", "utf8") });
  assert.equal(result.title, "标题");
  assert.doesNotMatch(result.body, /# 标题/);
  assert.match(result.body, /\*\*重点\*\*/);
  assert.match(result.body, /- 一/);
});

test("importDocument 读取 docx 段落文本", () => {
  const xml = '<?xml version="1.0"?><w:document xmlns:w="urn:x"><w:body><w:p><w:r><w:t>第一段</w:t></w:r></w:p><w:p><w:pStyle w:val="Heading1"/><w:r><w:t>小标题</w:t></w:r></w:p></w:body></w:document>';
  const buffer = buildZip({ "word/document.xml": xml });
  const result = importDocument({ fileName: "a.docx", buffer });
  assert.equal(result.format, "docx");
  assert.match(result.body, /第一段/);
  assert.match(result.body, /# 小标题/);
});

test("importDocument 拒绝不支持的格式", () => {
  assert.throws(() => importDocument({ fileName: "a.pdf", buffer: Buffer.from("%PDF-1.4") }), /暂不支持/);
});
