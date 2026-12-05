import Link from "next/link";
import { findPageTemplate, formatPageDate } from "../../lib/pages";
import { loadPages, pageContext } from "../../lib/supabase/pages";
import { PageLoadError, PageShell, pageButtonClass, pageLinkClass } from "./page-shell";

export default async function PagesPage() {
  const { supabase, user } = await pageContext();
  const { pages, error } = await loadPages(supabase, user.id);
  return <PageShell>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold">ページ一覧</h1><p className="mt-2 text-slate-600">企業研究、自己分析、ESの下書きをひとつのノートに。</p></div><Link href="/pages/new" className={pageButtonClass}>ページを新規作成</Link></div>
    {error ? <PageLoadError message={error} href="/pages" /> : <section aria-label="保存したページ" className="space-y-3">
      {pages.length === 0 ? <div className="rounded-xl bg-white p-6 text-slate-600"><p>まだページがありません。空白のページやテンプレートから始めましょう。</p><Link href="/pages/new#templates" className={pageLinkClass}>テンプレートを選ぶ</Link></div> : <p className="text-sm text-slate-600">{pages.length}件・更新が新しい順</p>}
      {pages.map((page) => <article key={page.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 [overflow-wrap:anywhere]"><h2 className="text-lg font-semibold"><Link href={`/pages/${page.id}`} className={pageLinkClass}>{page.title}</Link></h2><div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600"><span>{findPageTemplate(page.template_key ?? "")?.name ?? "自由メモ"}</span><span>更新: <time dateTime={page.updated_at}>{formatPageDate(page.updated_at)}</time></span></div></article>)}
    </section>}
  </PageShell>;
}
