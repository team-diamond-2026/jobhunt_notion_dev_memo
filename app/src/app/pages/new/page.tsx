import Link from "next/link";
import { findPageTemplate, pageTemplates } from "../../../lib/pages";
import { pageContext } from "../../../lib/supabase/pages";
import { PageEditor } from "../page-editor";
import { PageShell, pageLinkClass } from "../page-shell";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ template?: string | string[] }> }) {
  await pageContext();
  const params = await searchParams;
  const key = Array.isArray(params.template) ? params.template[0] : params.template;
  const template = findPageTemplate(key ?? "");
  return <PageShell>
    <h1 className="text-2xl font-bold">ページを新規作成</h1>
    {key && !template && <p role="alert" className="rounded-lg bg-amber-50 p-4 text-amber-900">指定されたテンプレートがありません。空白から作成するか、下から選び直してください。</p>}
    <section id="templates" aria-labelledby="templates-heading" className="rounded-xl bg-white p-4 sm:p-6">
      <h2 id="templates-heading" className="text-lg font-semibold">テンプレートから始める</h2>
      <p className="my-2 text-sm text-slate-600">選んだ内容を下の入力欄へコピーします。ESの下書きもページとして保存します。切り替えると未保存の入力は置き換わります。</p>
      <Link href="/pages/new" aria-current={!template ? "page" : undefined} className={pageLinkClass}>空白のページ</Link>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{pageTemplates.map((item) => <li key={item.key} className={`min-w-0 rounded-lg border p-3 ${template?.key === item.key ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}><Link href={`/pages/new?template=${item.key}`} aria-current={template?.key === item.key ? "page" : undefined} className={`${pageLinkClass} font-medium`}>{item.name}</Link><p className="text-sm text-slate-600">{item.description}</p></li>)}</ul>
    </section>
    <section className="min-w-0 rounded-xl bg-white p-4 sm:p-6"><h2 className="mb-4 text-lg font-semibold">{template ? `${template.name}から作成` : "空白から作成"}</h2><PageEditor key={template?.key ?? "blank"} initialTitle={template?.title} initialContent={template?.content} templateKey={template?.key} /></section>
  </PageShell>;
}
