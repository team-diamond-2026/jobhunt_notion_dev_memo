import { describe, expect, it } from "vitest";
import { findPageTemplate, formatPageDate, pageTemplates, parsePageContent, togglePageChecklist } from "./pages";

describe("就活ノートの本文", () => {
  it("見出し・連続段落・箇条書き・チェックリストを区別し、元の行番号を保持する", () => {
    expect(parsePageContent("# 概要\n\n本文\n続き\n\n## 見出し\n- 項目1\n* 項目2\n\n### 準備\n- [ ] 未完了\n- [X] 完了")).toEqual([
      { type: "heading", level: 1, text: "概要" }, { type: "paragraph", text: "本文\n続き" },
      { type: "heading", level: 2, text: "見出し" }, { type: "list", items: ["項目1", "項目2"] },
      { type: "heading", level: 3, text: "準備" }, { type: "checklist", items: [{ text: "未完了", checked: false, line: 10 }, { text: "完了", checked: true, line: 11 }] },
    ]);
  });
  it("HTMLや未対応の構文は本文として残す", () => {
    expect(parsePageContent('<script>alert(1)</script>\n#### 未対応')).toEqual([{ type: "paragraph", text: '<script>alert(1)</script>\n#### 未対応' }]);
    expect(parsePageContent(" \n\n")).toEqual([]);
  });
  it("チェック切替で他の同名項目や本文を変更しない", () => {
    const content = "## 準備\r\n- [ ] 同じ項目\r\n\r\n* [X] 同じ項目\r\n本文";
    const updated = togglePageChecklist(content, 1);
    expect(updated).toBe("## 準備\n- [x] 同じ項目\n\n* [X] 同じ項目\n本文");
    expect(togglePageChecklist(updated, 3)).toContain("* [ ] 同じ項目");
    expect(togglePageChecklist(updated, 4)).toBe(updated);
  });
});

it("全テンプレートは独立したページ用の本文とチェックリストを持つ", () => {
  expect(new Set(pageTemplates.map((template) => template.key)).size).toBe(6);
  for (const template of pageTemplates) {
    expect(template.title).toBeTruthy();
    expect(parsePageContent(template.content).some((block) => block.type === "checklist")).toBe(true);
  }
  expect(findPageTemplate("es-self-pr")?.title).toBe("自己PRの下書き");
  expect(findPageTemplate("toString")).toBeUndefined();
});

it("更新日時は日本時間で表示する", () => {
  expect(formatPageDate("2026-11-27T16:00:00Z")).toBe("2026/11/28 1:00");
});
