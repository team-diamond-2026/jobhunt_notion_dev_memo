"use server";

import { revalidatePath } from "next/cache";
import { canAdvanceSelectionStatus, isSelectionStatus, normalizeSelectionStatus, SELECTION_CONFLICT_MESSAGE, type SelectionCompany } from "../../../lib/selection-status";
import { createClient } from "../../../lib/supabase/server";

type UpdateSelectionResult = { ok: true } | { ok: false; error: string } | { ok: false; outcomeUnknown: true };

type ReadSelectionBoardResult =
  | { ok: true; companies: SelectionCompany[] }
  | { ok: false; reason: "unauthenticated" | "unavailable" };

export async function readSelectionBoard(): Promise<ReadSelectionBoardResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, reason: "unauthenticated" };

  const { data, error } = await supabase
    .from("companies")
    .select("id,company_name,industry,motivation_level,memo,selection_status,updated_at")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) return { ok: false, reason: "unavailable" };
  return { ok: true, companies: data ?? [] };
}

export async function updateSelectionStatus(
  companyId: string,
  status: string,
  expectedStatus: string | null,
  expectedUpdatedAt: string,
): Promise<UpdateSelectionResult> {
  if (
    typeof companyId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(companyId) ||
    !isSelectionStatus(status) ||
    (expectedStatus !== null && typeof expectedStatus !== "string") ||
    typeof expectedUpdatedAt !== "string" ||
    !expectedUpdatedAt
  ) {
    return { ok: false, error: "企業または選考ステータスが不正です。" } as const;
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "ログインし直してから、もう一度お試しください。" } as const;
  }

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("selection_status,updated_at")
    .eq("id", companyId)
    .eq("user_id", user.id)
    .single();

  if (companyError || !company) {
    return { ok: false, error: "更新対象の企業が見つかりません。" };
  }
  if (company.selection_status !== expectedStatus || company.updated_at !== expectedUpdatedAt) {
    return { ok: false, error: SELECTION_CONFLICT_MESSAGE };
  }

  if (!canAdvanceSelectionStatus(company.selection_status ?? "", status)) {
    return { ok: false, error: "選考状況を前の段階へ戻すことはできません。" };
  }

  if (normalizeSelectionStatus(company.selection_status ?? "") === status) return { ok: true };

  const update = supabase
    .from("companies")
    .update({ selection_status: status })
    .eq("id", companyId)
    .eq("user_id", user.id)
    .eq("updated_at", company.updated_at);
  const { data, error, status: responseStatus } = await (company.selection_status === null
    ? update.is("selection_status", null)
    : update.eq("selection_status", company.selection_status))
    .select("id,selection_status,updated_at")
    .maybeSingle();

  if (error) {
    // A transport or gateway failure can hide a committed update.
    if (responseStatus === 0 || responseStatus === 502 || responseStatus === 503 || responseStatus === 504) {
      return { ok: false, outcomeUnknown: true };
    }
    return { ok: false, error: "選考ステータスを保存できませんでした。もう一度お試しください。" } as const;
  }
  if (!data) return { ok: false, error: SELECTION_CONFLICT_MESSAGE };

  revalidatePath("/companies/board");
  revalidatePath("/companies");
  revalidatePath(`/companies/${companyId}`);
  revalidatePath(`/companies/${companyId}/edit`);
  revalidatePath("/");
  return { ok: true } as const;
}
