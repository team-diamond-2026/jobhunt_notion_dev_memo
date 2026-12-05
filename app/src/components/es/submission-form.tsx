"use client";

import { useActionState } from "react";
import { createEsSubmission } from "@/app/es/submission-actions";

export function SubmissionForm({ documentId, version, companyName, hasContent }: {
  documentId: string; version: number; companyName: string; hasContent: boolean;
}) {
  const [state, action, pending] = useActionState(createEsSubmission, undefined);
  return (
    <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="document_id" value={documentId} />
      <input type="hidden" name="source_version" value={version} />
      <p className="text-sm text-slate-600 [overflow-wrap:anywhere]">
        {companyName}に提出した v{version} の本文を記録します。実際の企業への送信は行いません。
      </p>
      {state?.error ? <p role="alert" className="ui-feedback ui-feedback-error">{state.error}</p> : null}
      <div>
        <label htmlFor="submitted-at" className="ui-label">提出日時（日本時間・必須）</label>
        <input key={state?.submittedAt ?? "initial"} id="submitted-at" name="submitted_at"
          type="datetime-local" step="1" required defaultValue={state?.submittedAt}
          className="ui-field min-w-0" />
      </div>
      {!hasContent ? <p className="text-sm text-slate-600">本文を入力して保存すると、提出版を記録できます。</p> : null}
      <button type="submit" disabled={pending || !hasContent} className="ui-button ui-primary disabled:opacity-50">
        {pending ? "記録中…" : "現在の版を提出済みとして記録"}
      </button>
    </form>
  );
}
