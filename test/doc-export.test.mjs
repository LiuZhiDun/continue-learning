import test from "node:test";
import assert from "node:assert/strict";
import { buildDocx } from "../src/core/doc-export.mjs";
import { importDocument } from "../src/core/doc-import.mjs";

test("buildDocx 生成的 docx 能被导入器读回", () => {
  const buffer = buildDocx({ title: "导出测试", markdown: "# 小标题\n\n第一段正文\n\n- 列表项" });
  assert.ok(buffer.length > 200);
  const parsed = importDocument({ fileName: "x.docx", buffer });
  assert.match(parsed.body, /导出测试|小标题/);
  assert.match(parsed.body, /第一段正文/);
  assert.match(parsed.body, /列表项/);
});
