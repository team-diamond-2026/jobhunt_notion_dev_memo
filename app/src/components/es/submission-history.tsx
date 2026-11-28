import type { EsDocument } from "@/lib/es";
import { formatEsUpdatedAt, getEsDocumentTypeLabel } from "@/lib/es";
import type { EsSubmission } from "@/lib/es-submission";

export function SubmissionHistory({ submissions, document, companyName }: {
  submissions: EsSubmission[]; document: EsDocument; companyName: string;
}) {
  return (
    <section id="submission-history" className="ui-panel scroll-mt-4" aria-labelledby="submission-history-heading">
      <h2 id="submission-history-heading" className="font-bold text-slate-950">提出版の履歴</h2>
      <p className="mt-2 text-sm text-slate-600">提出日時の新しい順です。提出版を開くと、現在の内容と比較できます。</p>
      {submissions.length === 0 ? <p className="mt-4 text-slate-500">提出版はまだありません。</p> : (
        <ol className="mt-4 space-y-4">
          {submissions.map((submission) => {
            const sameContent = document.content === submission.content;
            return (
              <li key={submission.id}>
                <details className="rounded-lg border border-slate-200 p-4 [overflow-wrap:anywhere]">
                  <summary className="cursor-pointer space-y-2 font-medium text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600">
                    <time dateTime={submission.submitted_at}>{formatEsUpdatedAt(submission.submitted_at)}</time>
                    <span className="ml-2">提出版 v{submission.source_version}</span>
                    <span className="block text-sm">提出先: {submission.company_name}</span>
                    <span className={`block text-sm ${sameContent ? "text-slate-600" : "text-amber-800"}`}>
                      {sameContent ? "現在の本文と同じ" : "現在の本文と異なります"}
                    </span>
                  </summary>
                  <p className="mt-4 text-sm text-slate-600">
                    タイトル: {document.title === submission.title ? "同じ" : "変更あり"} ／
                    文書種別: {document.doc_type === submission.doc_type ? "同じ" : "変更あり"} ／
                    提出先: {document.company_id === submission.company_id && companyName === submission.company_name ? "同じ" : "変更あり"}
                  </p>
                  <div className="mt-4 grid min-w-0 gap-4 md:grid-cols-2">
                    {[
                      { label: `提出済み v${submission.source_version}`, title: submission.title, type: submission.doc_type, company: submission.company_name, content: submission.content },
                      { label: `現在 v${document.version}`, title: document.title, type: document.doc_type, company: companyName, content: document.content },
                    ].map((item) => (
                      <section key={item.label} className="min-w-0 rounded-md bg-slate-50 p-3">
                        <h3 className="font-bold text-slate-950">{item.label}</h3>
                        <p className="mt-2 font-medium text-slate-800">{item.title}</p>
                        <p className="mt-1 text-sm text-slate-600">{item.company} / {getEsDocumentTypeLabel(item.type)}</p>
                        <p className="mt-4 whitespace-pre-wrap leading-7 text-slate-800">{item.content || "（本文なし）"}</p>
                      </section>
                    ))}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
