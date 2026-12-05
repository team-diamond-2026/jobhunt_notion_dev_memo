"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import {
  INDUSTRY_CATEGORY_OTHER,
  isIndustryCategory,
} from "./industry";
import {
  canAdvanceSelectionStatus,
  isSelectionStatus,
  SELECTION_STATUS_OPTIONS,
} from "../../lib/selection-status";
import { normalizeTaskPriority } from "../../lib/task";

function getIndustryValues(formData: FormData) {
  const category = String(formData.get("industry_category") || "").trim();
  const other = String(formData.get("industry_other") || "").trim();
  const legacyIndustry = String(formData.get("industry") || "").trim();
  const categoryRequired = formData.has("industry_category_required");

  if (!category) {
    if (legacyIndustry) {
      return { category: null, industry: legacyIndustry };
    }

    if (!categoryRequired) {
      return { category: null, industry: null };
    }

    throw new Error("業界カテゴリを選択してください。もう一度入力してください。");
  }

  if (!isIndustryCategory(category)) {
    throw new Error("業界カテゴリの選択が正しくありません");
  }

  if (category === INDUSTRY_CATEGORY_OTHER) {
    const customIndustry = other || legacyIndustry;

    if (!customIndustry) {
      throw new Error("その他の業界名を入力してください");
    }

    return { category, industry: customIndustry };
  }

  return { category, industry: category };
}

function getDeadlineValues(formData: FormData) {
  const title = String(formData.get("deadline_title") || "").trim();
  const date = String(formData.get("deadline_date") || "").trim();
  const priority = normalizeTaskPriority(
    String(formData.get("deadline_priority") || "medium").trim(),
  );

  if (!title && !date) {
    return null;
  }

  if (!title || !date) {
    throw new Error("締切タスク名と締切日はセットで入力してください");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("締切日の形式が正しくありません");
  }

  return {
    title,
    due_date: `${date}T23:59:59+09:00`,
    priority,
  };
}

export async function createCompany(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("ログインが必要です");
  }

  const company_name = String(formData.get("company_name") || "").trim();
  const { category: industry_category, industry } = getIndustryValues(formData);
  const motivation_level = Number(formData.get("motivation_level") || 0);
  const selection_status = String(
    formData.get("selection_status") || SELECTION_STATUS_OPTIONS[0],
  ).trim();
  const memo = String(formData.get("memo") || "").trim();
  const deadline = getDeadlineValues(formData);

  if (!company_name) {
    throw new Error("企業名は必須です");
  }

  if (!isSelectionStatus(selection_status)) {
    throw new Error("選考状況の選択が正しくありません");
  }

  const safeMotivationLevel = Math.min(Math.max(motivation_level, 0), 5);

  const companyValues = {
    user_id: user.id,
    company_name,
    industry_category,
    industry: industry || null,
    motivation_level: safeMotivationLevel,
    selection_status,
    memo: memo || null,
  };

  const { error } = deadline
    ? await supabase.rpc("create_company_with_deadline", {
        p_company_name: companyValues.company_name,
        p_industry_category: companyValues.industry_category,
        p_industry: companyValues.industry,
        p_motivation_level: companyValues.motivation_level,
        p_selection_status: companyValues.selection_status,
        p_memo: companyValues.memo,
        p_deadline_title: deadline.title,
        p_deadline_due_date: deadline.due_date,
        p_deadline_priority: deadline.priority,
      })
    : await supabase.rpc("create_company", {
        p_company_name: companyValues.company_name,
        p_industry_category: companyValues.industry_category,
        p_industry: companyValues.industry,
        p_motivation_level: companyValues.motivation_level,
        p_selection_status: companyValues.selection_status,
        p_memo: companyValues.memo,
      });

  if (error) {
    throw new Error(`企業登録に失敗しました: ${error.message}`);
  }

  revalidatePath("/companies");
}

export async function deleteCompany(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("ログインが必要です");
  }

  const companyId = String(formData.get("company_id") || "").trim();

  if (!companyId) {
    throw new Error("削除対象の企業IDがありません");
  }

  const { error } = await supabase
    .from("companies")
    .delete()
    .eq("id", companyId)
    .eq("user_id", user.id);

  if (error) {
    throw new Error(`企業削除に失敗しました: ${error.message}`);
  }

  revalidatePath("/companies");
}

export async function updateCompany(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("ログインが必要です");
  }

  const companyId = String(formData.get("company_id") || "").trim();
  const expectedUpdatedAt = String(formData.get("expected_updated_at") ?? "");
  const company_name = String(formData.get("company_name") || "").trim();
  const { category: industry_category, industry } = getIndustryValues(formData);
  const motivation_level = Number(formData.get("motivation_level") || 0);
  const selection_status = String(
    formData.get("selection_status") || SELECTION_STATUS_OPTIONS[0],
  ).trim();
  const memo = String(formData.get("memo") || "").trim();
  const deadline = getDeadlineValues(formData);

  if (!companyId) {
    throw new Error("更新対象の企業IDがありません");
  }

  if (!company_name) {
    throw new Error("企業名は必須です");
  }

  if (!isSelectionStatus(selection_status)) {
    throw new Error("選考状況の選択が正しくありません");
  }

  const { data: currentCompany, error: currentCompanyError } = await supabase
    .from("companies")
    .select("selection_status,updated_at")
    .eq("id", companyId)
    .eq("user_id", user.id)
    .single();

  if (currentCompanyError || !currentCompany) {
    throw new Error("更新対象の企業が見つかりません");
  }

  const companyPath = `/companies/${companyId}`;
  const conflictPath = formData.get("return_to") === "edit"
    ? `${companyPath}/edit?error=conflict`
    : `${companyPath}?error=conflict#company-update`;
  if (currentCompany.updated_at !== expectedUpdatedAt) {
    redirect(conflictPath);
  }

  if (!canAdvanceSelectionStatus(currentCompany.selection_status, selection_status)) {
    throw new Error("選考状況を前の段階へ戻すことはできません");
  }

  const safeMotivationLevel = Math.min(Math.max(motivation_level, 0), 5);

  if (deadline) {
    const { data, error } = await supabase.rpc("update_company_with_deadline", {
      p_company_id: companyId,
      p_expected_updated_at: expectedUpdatedAt,
      p_current_selection_status: currentCompany.selection_status,
      p_company_name: company_name,
      p_industry_category: industry_category,
      p_industry: industry || null,
      p_motivation_level: safeMotivationLevel,
      p_selection_status: selection_status,
      p_memo: memo || null,
      p_deadline_title: deadline.title,
      p_deadline_due_date: deadline.due_date,
      p_deadline_priority: deadline.priority,
      p_deadline_task_id: String(formData.get("deadline_task_id") ?? "") || null,
      p_deadline_task_updated_at: String(formData.get("deadline_task_updated_at") ?? "") || null,
    });

    if (error?.code === "40001") redirect(conflictPath);
    if (error) {
      throw new Error(`企業と締切タスクの更新に失敗しました: ${error.message}`);
    }
    if (!data) {
      redirect(conflictPath);
    }
  } else {
    const { data, error } = await supabase
      .from("companies")
      .update({
        company_name,
        industry_category,
        industry: industry || null,
        motivation_level: safeMotivationLevel,
        selection_status,
        memo: memo || null,
      })
      .eq("id", companyId)
      .eq("user_id", user.id)
      .eq("selection_status", currentCompany.selection_status)
      .eq("updated_at", currentCompany.updated_at)
      .select("id")
      .maybeSingle();

    if (error) {
      throw new Error(`企業更新に失敗しました: ${error.message}`);
    }
    if (!data) {
      redirect(conflictPath);
    }
  }

  revalidatePath("/");
  revalidatePath("/companies");
  revalidatePath(`/companies/${companyId}`);
  revalidatePath(`/companies/${companyId}/edit`);
  redirect(`/companies/${companyId}`);
}
