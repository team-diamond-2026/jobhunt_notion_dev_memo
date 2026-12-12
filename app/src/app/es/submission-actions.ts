"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseSubmissionDate, type EsSubmissionState } from "@/lib/es-submission";
import { createClient } from "@/lib/supabase/server";

export async function createEsSubmission(
  _previous: EsSubmissionState, formData: FormData,
): Promise<EsSubmissionState> {
  const documentId = String(formData.get("document_id") ?? "");
  const versionText = String(formData.get("source_version") ?? "");
  const version = Number(versionText);
  const submittedAt = String(formData.get("submitted_at") ?? "");
  const date = parseSubmissionDate(submittedAt);
  const failure = (error: string) => ({ error, submittedAt });
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(documentId)
    || !/^[1-9]\d*$/.test(versionText) || !Number.isSafeInteger(version) || version > 2147483647) {
    return failure("提出するESを確認できません。ページを再読み込みしてください。");
  }
  if (!date) return failure("提出日時を日本時間で正しく入力してください。");

  // The insert trigger copies the locked persisted document, never browser text.
  let result;
  try {
    result = await supabase.from("es_submissions")
      .insert({ document_id: documentId, source_version: version, submitted_at: date })
      .select("id").single();
  } catch {
    return failure("通信に失敗しました。入力内容は保持されています。再度お試しください。");
  }
  const { data, error } = result;

  if (error || !data) {
    if (error?.code === "40001") return failure("ESが更新されています。ページを再読み込みし、本文を確認してから記録してください。");
    if (error?.code === "22023") return failure("本文が空のESは提出版として記録できません。");
    return failure("提出版を保存できませんでした。入力内容を確認し、再度お試しください。");
  }
  revalidatePath(`/es/${documentId}`);
  redirect(`/es/${documentId}?saved=submitted#submission-history`);
}
