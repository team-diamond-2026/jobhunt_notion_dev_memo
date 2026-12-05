import { deadlineDateInputValue, normalizeTaskPriority } from "../task";
import type { Task, TaskCompany } from "../tasks";
import type { createClient } from "./server";

export async function loadTaskData(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const [workspaces, companies] = await Promise.all([
    supabase.from("workspaces").select("id").eq("user_id", userId),
    supabase.from("companies").select("id, company_name").eq("user_id", userId).order("company_name", { ascending: true }),
  ]);
  const ids = (workspaces.data ?? []).map((workspace) => workspace.id);
  const tasks = !workspaces.error && ids.length > 0
    ? await supabase.from("tasks")
      .select("id, title, description, due_date, status, priority, related_company_id, created_at")
      .in("workspace_id", ids).order("due_date", { ascending: true, nullsFirst: false })
    : { data: [], error: workspaces.error };

  return {
    tasks: (tasks.data ?? []).map((task) => ({ ...task,
      due_date: task.due_date ? deadlineDateInputValue(task.due_date) : null,
      priority: normalizeTaskPriority(String(task.priority)),
    })) as Task[],
    companies: (companies.data ?? []) as TaskCompany[],
    error: tasks.error || workspaces.error || companies.error
      ? "タスク情報を取得できませんでした。時間をおいて再読み込みしてください。" : null,
  };
}
