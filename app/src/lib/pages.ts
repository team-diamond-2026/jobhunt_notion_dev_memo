export const PAGE_TITLE_LIMIT = 200;
export const PAGE_CONTENT_LIMIT = 50000;

export type NotePage = {
  id: string;
  title: string;
  content: string;
  template_key: string | null;
  created_at: string;
  updated_at: string;
};
export type PageSummary = Omit<NotePage, "content">;
export type PageResult = { ok: true; id: string } | { ok: false; error: string };

export function isPageId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export const pageTemplates = [
  { key: "company-research", name: "企業研究", description: "事業・強み・志望理由を整理する", title: "企業研究メモ", content: "## 企業の基本情報\n- 企業名：\n- 業界・事業内容：\n- 採用ページ：\n\n## 強みと気になる点\n- 強み：\n- 気になる点：\n\n## 志望理由につながること\n\n## 次に調べること\n- [ ] 採用情報を確認する\n- [ ] 説明会で聞く質問をまとめる" },
  { key: "self-analysis", name: "自己分析", description: "経験・強み・就活の軸を言葉にする", title: "自己分析メモ", content: "## 大切にしている価値観\n\n## 印象に残った経験\n- 経験：\n- そのときの行動：\n- 学んだこと：\n\n## 自分の強み\n\n## 就活の軸\n- [ ] 強みを具体的な経験で説明する\n- [ ] 働くうえで大切にしたいことを整理する" },
  { key: "interview-prep", name: "面接準備", description: "想定質問・逆質問と準備をまとめる", title: "面接準備メモ", content: "## 面接の情報\n- 企業名：\n- 日時・形式：\n\n## 想定質問と回答\n- 自己紹介：\n- 志望理由：\n- 学生時代に力を入れたこと：\n\n## 逆質問\n- \n\n## 準備チェック\n- [ ] 提出したESを読み直す\n- [ ] 接続環境・会場への経路を確認する\n- [ ] 振り返りを記録する" },
  { key: "es-self-pr", name: "ES下書き・自己PR", description: "強み・具体的な行動・仕事への活かし方", title: "自己PRの下書き", content: "## 自分の強み\n\n## 強みを発揮した経験\n- 状況・課題：\n- 自分の行動：\n- 結果・学び：\n\n## 仕事でどう活かすか\n\n## 提出前チェック\n- [ ] 具体的なエピソードを入れる\n- [ ] 指定文字数を確認する\n- [ ] 誤字脱字を確認する" },
  { key: "es-experience", name: "ES下書き・ガクチカ", description: "目標・課題・行動・成果を整理する", title: "ガクチカの下書き", content: "## 学生時代に力を入れたこと\n\n## 目標と課題\n\n## 自分が考えて行動したこと\n\n## 成果と学び\n\n## 提出前チェック\n- [ ] 自分の役割を具体的にする\n- [ ] 行動と成果のつながりを確認する\n- [ ] 指定文字数を確認する" },
  { key: "es-motivation", name: "ES下書き・志望動機", description: "就活の軸と企業の特徴をつなげる", title: "志望動機の下書き", content: "## 実現したいこと\n\n## この業界を選んだ理由\n\n## この企業を選んだ理由\n- 共感した事業・価値観：\n- 自分の経験とのつながり：\n\n## 入社後に貢献したいこと\n\n## 提出前チェック\n- [ ] 企業ならではの理由を入れる\n- [ ] 自分の言葉で説明する\n- [ ] 指定文字数を確認する" },
] as const;

export function findPageTemplate(key: string) {
  return pageTemplates.find((template) => template.key === key);
}

export type MarkdownBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "checklist"; items: { text: string; checked: boolean; line: number }[] };

// MVPの表示対象は見出し・箇条書き・チェックリスト・段落だけ。HTMLは解釈しない。
export function parsePageContent(content: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  content.replace(/\r\n?/g, "\n").split("\n").forEach((line, index) => {
    if (!line.trim()) { blocks.push({ type: "paragraph", text: "" }); return; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const check = /^\s*[-*] \[([ xX])\]\s*(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const previous = blocks.at(-1);
    if (heading) blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
    else if (check) {
      const item = { text: check[2], checked: check[1].toLowerCase() === "x", line: index };
      if (previous?.type === "checklist") previous.items.push(item);
      else blocks.push({ type: "checklist", items: [item] });
    } else if (bullet) {
      if (previous?.type === "list") previous.items.push(bullet[1]);
      else blocks.push({ type: "list", items: [bullet[1]] });
    } else if (previous?.type === "paragraph" && previous.text) previous.text += `\n${line}`;
    else blocks.push({ type: "paragraph", text: line });
  });
  return blocks.filter((block) => block.type !== "paragraph" || block.text !== "");
}

export function togglePageChecklist(content: string, lineIndex: number): string {
  return content.replace(/\r\n?/g, "\n").split("\n").map((line, index) =>
    index === lineIndex ? line.replace(/^(\s*[-*] \[)([ xX])(\])/, (_match, before, mark, after) => `${before}${mark === " " ? "x" : " "}${after}`) : line,
  ).join("\n");
}

export function formatPageDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
