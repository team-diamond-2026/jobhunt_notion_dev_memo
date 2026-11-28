"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PAGE_CONTENT_LIMIT, PAGE_TITLE_LIMIT, togglePageChecklist } from "../../lib/pages";
import { savePage } from "./actions";
import { PageContent } from "./page-content";
import { pageButtonClass, pageLinkClass } from "./page-shell";

type Props = { id?: string; initialTitle?: string; initialContent?: string; templateKey?: string };
const fieldClass = "min-h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-600";

export function PageEditor({ id, initialTitle = "", initialContent = "", templateKey = "" }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  function insertBlock(text: string) {
    const textarea = bodyRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const insertion = `${start > 0 && content[start - 1] !== "\n" ? "\n" : ""}${text}`;
    const next = content.slice(0, start) + insertion + content.slice(end);
    if (next.length > PAGE_CONTENT_LIMIT) return;
    setContent(next);
    requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(start + insertion.length, start + insertion.length); });
  }

  return <form onSubmit={async (event) => {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const form = new FormData();
      if (id) form.set("id", id);
      form.set("title", title);
      form.set("content", content);
      form.set("template_key", templateKey);
      const result = await savePage(form);
      if (!result.ok) { setError(result.error); return; }
      router.push(`/pages/${result.id}`);
      router.refresh();
    } catch { setError("通信に失敗しました。入力内容を残しています。もう一度お試しください。"); }
    finally { busy.current = false; setPending(false); }
  }} className="space-y-5" aria-busy={pending}>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}
    <fieldset disabled={pending} className="min-w-0 space-y-5 disabled:opacity-60">
      <legend className="sr-only">ページの入力</legend>
      <label className="block space-y-2 font-medium">タイトル（必須）<input required maxLength={PAGE_TITLE_LIMIT} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例: 説明会のメモ" className={fieldClass} /></label>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <label htmlFor="page-body" className="font-medium">本文</label>
          <p id="page-body-help" className="text-sm text-slate-600">## 見出し、- 箇条書き、- [ ] 未完了、- [x] 完了。改行も保存されます。</p>
          <div className="flex flex-wrap gap-2" aria-label="本文への挿入">
            {[["見出しを追加", "## "], ["箇条書きを追加", "- "], ["チェック項目を追加", "- [ ] "]].map(([label, text]) => <button key={label} type="button" onClick={() => insertBlock(text)} className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600">{label}</button>)}
          </div>
          <textarea ref={bodyRef} id="page-body" aria-describedby="page-body-help" rows={20} maxLength={PAGE_CONTENT_LIMIT} value={content} onChange={(event) => setContent(event.target.value)} className={`${fieldClass} font-mono leading-7`} />
          <p className="text-sm text-slate-500">{content.length.toLocaleString("ja-JP")} / 50,000文字</p>
        </div>
        <section aria-labelledby="preview-heading" className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h2 id="preview-heading" className="mb-2 font-semibold">プレビュー</h2>
          <p className="mb-4 text-sm text-slate-600">チェックはここで切り替え、保存ボタンで確定します。</p>
          <PageContent content={content} onToggle={(line) => setContent((current) => togglePageChecklist(current, line))} />
        </section>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row"><button type="submit" className={pageButtonClass}>{pending ? "保存中…" : id ? "変更を保存" : "ページを作成"}</button>{pending ? <span className="px-3 py-2 text-slate-500">保存しています</span> : <Link href={id ? `/pages/${id}` : "/pages"} className={pageLinkClass}>キャンセル</Link>}</div>
    </fieldset>
  </form>;
}
