export type EsSubmission = {
  id: string;
  document_id: string;
  submitted_at: string;
  company_id: string;
  company_name: string;
  source_version: number;
  title: string;
  doc_type: string;
  content: string;
  created_at: string;
};

export type EsSubmissionState = {
  error: string;
  submittedAt: string;
} | undefined;

// datetime-local has no zone. The form explicitly uses Japan time on every host.
export function parseSubmissionDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value) || value.startsWith("0000-")) return null;
  const date = new Date(`${value}+09:00`);
  if (!Number.isFinite(date.getTime())) return null;
  const local = new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 19);
  return local === (value.length === 16 ? `${value}:00` : value) ? date.toISOString() : null;
}
