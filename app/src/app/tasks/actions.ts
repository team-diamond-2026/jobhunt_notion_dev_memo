"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";
import { deadlineDateKeyToIso } from "../../lib/task";
import { isDateOnly, isTaskPriority, isTaskStatus, isUuid, type TaskResult } from "../../lib/tasks";

function refreshTasks() {
  for (const path of ["/tasks", "/", "/companies", "/calendar"]) revalidatePath(path);
  revalidatePath("/companies/[id]", "page");
}

function textField(form: FormData, name: string): string | null {
  const value = form.get(name);
  return value === null ? "" : typeof value === "string" ? value.trim() : null;
}

async function taskContext() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { ok: false, error: "ログインし直してから、もう一度お試しください。" } as const;
  const { data, error } = await supabase.from("workspaces").select("id")
    .eq("user_id", user.id).order("created_at", { ascending: true });
  if (error || !data?.length) return { ok: false, error: "ワークスペースを取得できませんでした。再読み込みしてください。" } as const;
  return { ok: true, supabase, user, workspaceIds: data.map((workspace) => workspace.id as string) } as const;
}

export async function saveTask(form: FormData): Promise<TaskResult> {
  const id = textField(form, "id");
  const title = textField(form, "title");
  const description = textField(form, "description");
  const dueDate = textField(form, "due_date");
  const status = textField(form, "status");
  const priority = textField(form, "priority");
  const companyId = textField(form, "related_company_id");
  if (id === null || (id !== "" && !isUuid(id))) return { ok: false, error: "タスクの指定が不正です。" };
  if (!title || title.length > 200) return { ok: false, error: "タスク名は1〜200文字で入力してください。" };
  if (description === null || description.length > 5000) return { ok: false, error: "詳細は5000文字以内で入力してください。" };
  if (dueDate === null || (dueDate !== "" && !isDateOnly(dueDate))) return { ok: false, error: "期限に正しい日付を入力してください。" };
  const dueIso = dueDate ? deadlineDateKeyToIso(dueDate) : null;
  if (dueDate && !dueIso) return { ok: false, error: "期限に正しい日付を入力してください。" };
  if (!isTaskStatus(status) || !isTaskPriority(priority)) return { ok: false, error: "ステータスまたは優先度が不正です。" };
  if (companyId === null || (companyId !== "" && !isUuid(companyId))) return { ok: false, error: "関連企業の指定が不正です。" };

  const context = await taskContext();
  if (!context.ok) return context;
  const { supabase, user, workspaceIds } = context;
  let workspaceId = workspaceIds[0];
  if (id) {
    const { data, error } = await supabase.from("tasks").select("id, workspace_id")
      .eq("id", id).in("workspace_id", workspaceIds).maybeSingle();
    if (error || !data) return { ok: false, error: "タスクが見つかりません。再読み込みしてください。" };
    workspaceId = data.workspace_id;
  }
  if (companyId) {
    const { data, error } = await supabase.from("companies").select("id, workspace_id")
      .eq("id", companyId).eq("user_id", user.id).maybeSingle();
    if (error || !data || !workspaceIds.includes(data.workspace_id)) return { ok: false, error: "関連企業が見つかりません。自分の企業を選択してください。" };
    workspaceId = data.workspace_id;
  }

  const values = { title, description: description || null, due_date: dueIso,
    status, priority, related_company_id: companyId || null, workspace_id: workspaceId };
  const query = id
    ? supabase.from("tasks").update(values).eq("id", id).in("workspace_id", workspaceIds)
    : supabase.from("tasks").insert(values);
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "タスクを保存できませんでした。再読み込みして、もう一度お試しください。" };
  refreshTasks();
  return { ok: true };
}

export async function setTaskStatus(id: string, status: string): Promise<TaskResult> {
  if (!isUuid(id) || !isTaskStatus(status)) return { ok: false, error: "タスクまたはステータスが不正です。" };
  const context = await taskContext();
  if (!context.ok) return context;
  const { supabase, workspaceIds } = context;
  const { data, error } = await supabase.from("tasks").update({ status })
    .eq("id", id).in("workspace_id", workspaceIds).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "ステータスを保存できませんでした。もう一度お試しください。" };
  refreshTasks();
  return { ok: true };
}

export async function deleteTask(id: string): Promise<TaskResult> {
  if (!isUuid(id)) return { ok: false, error: "タスクの指定が不正です。" };
  const context = await taskContext();
  if (!context.ok) return context;
  const { supabase, workspaceIds } = context;
  const { data, error } = await supabase.from("tasks").delete()
    .eq("id", id).in("workspace_id", workspaceIds).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "タスクを削除できませんでした。もう一度お試しください。" };
  refreshTasks();
  return { ok: true };
}
