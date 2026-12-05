import Link from "next/link";
import { notFound } from "next/navigation";
import { findPageTemplate, formatPageDate, isPageId } from "../../../lib/pages";
import { loadPage, pageContext } from "../../../lib/supabase/pages";
import { PageContent } from "../page-content";
import { PageLoadError, PageShell, pageButtonClass } from "../page-shell";

export default async function PageDetail({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await pageContext();
  const { id } = await params;
  if (!isPageId(id)) notFound();
  const { page, error } = await loadPage(supabase, user.id, id);
  if (error) return <PageShell><PageLoadError message={error} href={`/pages/${id}`} /></PageShell>;
  if (!page) notFound();
  return <PageShell>
    <article className="min-w-0 rounded-xl bg-white p-4 sm:p-8 [overflow-wrap:anywhere]">
      <header className="mb-6 space-y-3 border-b border-slate-200 pb-6"><p className="text-sm text-slate-600">{findPageTemplate(page.template_key ?? "")?.name ?? "自由メモ"}</p><h1 className="text-3xl font-bold">{page.title}</h1><p className="text-sm text-slate-600">更新: <time dateTime={page.updated_at}>{formatPageDate(page.updated_at)}</time></p><Link href={`/pages/${page.id}/edit`} className={pageButtonClass}>ページを編集</Link><p className="text-sm text-slate-600">チェックリストの変更は編集画面で保存できます。</p></header>
      <PageContent content={page.content} />
    </article>
  </PageShell>;
}
