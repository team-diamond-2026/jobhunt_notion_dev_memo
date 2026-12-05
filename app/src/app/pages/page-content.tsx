import { parsePageContent } from "../../lib/pages";

export function PageContent({ content, onToggle }: { content: string; onToggle?: (line: number) => void }) {
  const blocks = parsePageContent(content);
  if (!blocks.length) return <p className="text-slate-500">本文はまだありません。</p>;
  return <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
    {blocks.map((block, index) => {
      if (block.type === "heading") {
        const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
        return <Tag key={index} className={`mt-6 font-semibold ${block.level === 1 ? "text-2xl" : block.level === 2 ? "text-xl" : "text-lg"}`}>{block.text}</Tag>;
      }
      if (block.type === "list") return <ul key={index} className="list-disc space-y-1 pl-6">{block.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul>;
      if (block.type === "checklist") return <ul key={index} className="space-y-1">{block.items.map((item) => <li key={item.line}>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={item.checked} disabled={!onToggle} onChange={onToggle ? () => onToggle(item.line) : undefined} aria-label={item.text || "チェック項目"} className="h-5 w-5 shrink-0 accent-blue-600" /><span className={item.checked ? "text-slate-500 line-through" : ""}>{item.text || "チェック項目"}</span></label>
      </li>)}</ul>;
      return <p key={index} className="whitespace-pre-wrap leading-7">{block.text}</p>;
    })}
  </div>;
}
