export const taskStatuses = {
  todo: "未着手",
  doing: "進行中",
  done: "完了",
  archived: "アーカイブ",
} as const;

export const taskPriorities = { high: "高", medium: "中", low: "低" } as const;
export type TaskStatus = keyof typeof taskStatuses;
export type TaskPriority = keyof typeof taskPriorities;
export type Task = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  related_company_id: string | null;
  created_at: string;
};
export type TaskCompany = { id: string; company_name: string };
export type TaskResult = { ok: true } | { ok: false; error: string };

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && Object.hasOwn(taskStatuses, value);
}

export function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === "string" && Object.hasOwn(taskPriorities, value);
}

export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

// 日付のみの期限は日本時間の暦日で比較し、UTC変換による前日表示を避ける。
export function todayInJapan(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function deadlineLabel(task: Pick<Task, "due_date" | "status">, today: string): string {
  if (!task.due_date) return "期限なし";
  const date = task.due_date.replaceAll("-", "/");
  if (!isPendingTask(task)) return `期限: ${date}`;
  if (task.due_date < today) return `期限超過: ${date}`;
  if (task.due_date === today) return `今日が期限: ${date}`;
  return `期限: ${date}`;
}

export function isPendingTask(task: Pick<Task, "status">) {
  return task.status === "todo" || task.status === "doing";
}

export function sortTasks(tasks: Task[]): Task[] {
  const priorities = { high: 0, medium: 1, low: 2 };
  return [...tasks].sort((a, b) =>
    Number(!isPendingTask(a)) - Number(!isPendingTask(b)) ||
    (a.due_date ?? "9999-12-32").localeCompare(b.due_date ?? "9999-12-32") ||
    priorities[a.priority] - priorities[b.priority] ||
    b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
  );
}

export function summarizeTasks(tasks: Task[], today: string) {
  const pending = sortTasks(tasks.filter(isPendingTask));
  return {
    pendingCount: pending.length,
    overdueCount: pending.filter((task) => task.due_date && task.due_date < today).length,
    dueTodayCount: pending.filter((task) => task.due_date === today).length,
    upcoming: pending.slice(0, 5),
  };
}
