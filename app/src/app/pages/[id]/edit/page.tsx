import { notFound } from "next/navigation";
import { isPageId } from "../../../../lib/pages";
import { loadPage, pageContext } from "../../../../lib/supabase/pages";
import { PageEditor } from "../../page-editor";
import { PageLoadError, PageShell } from "../../page-shell";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await pageContext();
  const { id } = await params;
  if (!isPageId(id)) notFound();
  const { page, error } = await loadPage(supabase, user.id, id);
  if (error) return <PageShell><PageLoadError message={error} href={`/pages/${id}/edit`} /></PageShell>;
  if (!page) notFound();
  return <PageShell><h1 className="text-2xl font-bold">ページを編集</h1><section className="min-w-0 rounded-xl bg-white p-4 sm:p-6"><PageEditor key={page.id} id={page.id} initialTitle={page.title} initialContent={page.content} /></section></PageShell>;
}
