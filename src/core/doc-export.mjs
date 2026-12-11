/**
 * 文档导出：把页面正文导出成真正的 .docx（最小 zip + WordprocessingML），
 * 不依赖第三方库，导出的文件可被 Word / WPS / Google Docs 打开。
 */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = -1;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function zipStore(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    const entry = Buffer.concat([local, nameBuf, data]);
    locals.push(entry);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, nameBuf]));
    offset += entry.length;
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([Buffer.concat(locals), centralDir, eocd]);
}

function escapeXml(text) {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function runXml(text, { bold = false, size = 0, mono = false } = {}) {
  const props = [`<w:rPr><w:rFonts w:ascii="${mono ? "Consolas" : "Calibri"}" w:eastAsia="${mono ? "Consolas" : "Microsoft YaHei"}"/>${mono ? '<w:color w:val="1F2530"/>' : ""}${bold ? "<w:b/>" : ""}${size ? `<w:sz w:val="${size}"/>` : ""}</w:rPr>`].join("");
  const textXml = escapeXml(text).replace(/\t/g, "    ").split("\n").join("</w:t><w:br/><w:t>");
  return `<w:r>${props}<w:t xml:space="preserve">${textXml}</w:t></w:r>`;
}

function paragraphXml(text, style = "p") {
  const heading = /^(#{1,3})\s+(.*)$/.exec(text);
  if (heading) {
    const level = heading[1].length;
    return `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>${runXml(heading[2], { bold: true, size: [36, 30, 26][level - 1] })}</w:p>`;
  }
  if (/^[-*]\s+/.test(text)) {
    return `<w:p><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr>${runXml("• " + text.replace(/^[-*]\s+/, ""))}</w:p>`;
  }
  if (/^\d+[.)]\s+/.test(text)) {
    return `<w:p><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr>${runXml(text)}</w:p>`;
  }
  if (/^>\s?/.test(text)) {
    return `<w:p><w:pPr><w:ind w:left="480"/></w:pPr>${runXml(text.replace(/^>\s?/, ""), { size: 22 })}</w:p>`;
  }
  return `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>${runXml(text)}</w:p>`;
}

/** Markdown 正文 → Word 文档（docx）字节。 */
export function buildDocx({ title = "未命名页面", markdown = "" } = {}) {
  const lines = String(markdown ?? "").replace(/\r\n/g, "\n").split("\n");
  const body = [];
  let inCode = false;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      body.push(`<w:p><w:pPr><w:shd w:val="clear" w:fill="F2F0EA"/><w:spacing w:after="60"/></w:pPr>${runXml(line, { mono: true, size: 20 })}</w:p>`);
      continue;
    }
    if (!line.trim()) continue;
    body.push(paragraphXml(line));
  }
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:spacing w:after="160"/></w:pPr>${runXml(title, { bold: true, size: 44 })}</w:p>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipStore([
    ["[Content_Types].xml", contentTypes],
    ["_rels/.rels", rels],
    ["word/document.xml", document],
  ]);
}
