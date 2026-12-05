import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  EsDocument,
  formatEsUpdatedAt,
  getEsDocumentTypeLabel,
} from "@/lib/es";
import { createClient } from "@/lib/supabase/server";
import { deleteEsDocument } from "../actions";
import { SubmissionForm } from "@/components/es/submission-form";
import { SubmissionHistory } from "@/components/es/submission-history";
import type { EsSubmission } from "@/lib/es-submission";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: "created" | "updated" | "submitted"; error?: string }>;
};

export default async function EsDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data } = await supabase
    .from("es_documents")
    .select("id,company_id,doc_type,title,content,version,created_at,updated_at")
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const document = data as EsDocument;
  const { data: company } = await supabase
    .from("companies")
    .select("id,company_name")
    .eq("id", document.company_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!company) {
    notFound();
  }

  const { data: submissions, error: historyError } = await supabase
    .from("es_submissions")
    .select("id,document_id,submitted_at,company_id,company_name,source_version,title,doc_type,content,created_at")
    .eq("document_id", id)
    .eq("user_id", user.id)
    .order("submitted_at", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  return (
    <div className="ui-workspace">
      <div className="ui-toolbar ui-toolbar-narrow"><Link href="/es" className="ui-link">← ES一覧へ戻る</Link><div><Link href={`/es?company=${company.id}`} className="ui-link">{company.company_name}のES</Link><Link href={`/es/${id}/edit`} className="ui-button ui-primary">編集</Link></div></div>

      <main id="main-content" className="ui-main ui-main-narrow space-y-6">
        {query.saved === "created" ? <div className="ui-feedback ui-feedback-success" role="status">ESを作成しました。現在のバージョンは v{document.version} です。</div> : null}
        {query.saved === "updated" ? <div className="ui-feedback ui-feedback-success" role="status">ESを更新しました。現在のバージョンは v{document.version} です。</div> : null}
        {query.saved === "submitted" ? <div className="ui-feedback ui-feedback-success" role="status">提出版を記録しました。</div> : null}
        {query.error ? <div className="ui-feedback ui-feedback-error" role="alert">{query.error}</div> : null}

        <article className="ui-panel">
          <header className="border-b border-slate-200 pb-5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-blue-50 px-3 py-1 font-medium text-blue-700">{getEsDocumentTypeLabel(document.doc_type)}</span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">v{document.version}</span>
            </div>
            <h1 className="mt-4 text-2xl font-bold text-slate-950 sm:text-3xl">{document.title}</h1>
            <p className="mt-2 font-medium text-slate-700">{company.company_name}</p>
          </header>

          <div className="min-h-64 whitespace-pre-wrap py-6 leading-8 text-slate-800">
            {document.content || "本文はまだありません。編集画面から入力できます。"}
          </div>
        </article>

        <section className="ui-panel" aria-labelledby="es-update-info">
          <h2 id="es-update-info" className="font-bold text-slate-950">更新情報</h2>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">現在のバージョン</dt>
              <dd className="mt-1 font-semibold text-slate-950">v{document.version}</dd>
            </div>
            <div>
              <dt className="text-slate-500">作成日時</dt>
              <dd className="mt-1 font-semibold text-slate-950"><time dateTime={document.created_at}>{formatEsUpdatedAt(document.created_at)}</time></dd>
            </div>
            <div>
              <dt className="text-slate-500">最終更新日時</dt>
              <dd className="mt-1 font-semibold text-slate-950"><time dateTime={document.updated_at}>{formatEsUpdatedAt(document.updated_at)}</time></dd>
            </div>
          </dl>
          <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
            日時は日本時間です。編集して保存するたびにバージョンが1つ上がります。同じ秒の保存もバージョンで区別できます。提出済みとして記録した本文は、その後の編集でも変わりません。
          </p>
        </section>

        <section className="ui-panel" aria-labelledby="record-submission-heading">
          <h2 id="record-submission-heading" className="font-bold text-slate-950">提出版を記録</h2>
          <SubmissionForm documentId={document.id} version={document.version}
            companyName={company.company_name} hasContent={Boolean(document.content.trim())} />
        </section>

        {historyError ? (
          <div role="alert" className="ui-feedback ui-feedback-error">提出版の履歴を取得できませんでした。ページを再読み込みしてください。</div>
        ) : (
          <SubmissionHistory submissions={(submissions ?? []) as EsSubmission[]} document={document} companyName={company.company_name} />
        )}

        <section className="ui-panel border border-rose-200">
          <h2 className="font-bold text-slate-950">このESを削除</h2>
          <p className="mt-1 text-sm text-slate-600">提出版の履歴も削除されます。削除した内容は元に戻せません。</p>
          <form action={deleteEsDocument} className="mt-4">
            <input type="hidden" name="document_id" value={document.id} />
            <button type="submit" className="ui-button ui-danger">ESを削除</button>
          </form>
        </section>
      </main>
    </div>
  );
}
