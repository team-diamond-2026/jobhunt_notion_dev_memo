import Link from "next/link";
import { deadlineLabel, summarizeTasks, taskPriorities, type Task, type TaskCompany } from "../../lib/tasks";

export function TaskSummary({ tasks, companies, today, error }: { tasks: Task[]; companies: TaskCompany[]; today: string; error: string | null }) {
  const summary = summarizeTasks(tasks, today);
  return (
    <section aria-labelledby="task-summary-title" className="min-w-0 space-y-4 rounded-lg border border-gray-200 p-4 text-gray-900 sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 id="task-summary-title" className="text-lg font-semibold">次にやること</h3>
        <Link href="/tasks" className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600">タスク一覧・登録</Link>
      </div>
      {error ? <p role="alert" className="text-red-700">{error}</p> : (
        <>
          <dl className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center">
            <div><dt className="text-sm text-slate-600">未完了</dt><dd className="text-2xl font-bold">{summary.pendingCount}<span className="text-sm">件</span></dd></div>
            <div><dt className="text-sm text-slate-600">期限超過</dt><dd className="text-2xl font-bold text-red-700">{summary.overdueCount}<span className="text-sm">件</span></dd></div>
            <div><dt className="text-sm text-slate-600">今日期限</dt><dd className="text-2xl font-bold">{summary.dueTodayCount}<span className="text-sm">件</span></dd></div>
          </dl>
          <p className="text-sm text-slate-600">未完了のタスクを期限が近い順に最大5件表示します。</p>
          {summary.upcoming.length === 0 ? <p className="text-slate-600">未完了のタスクはありません。次の準備タスクを登録しましょう。</p> : (
            <ul className="space-y-3">
              {summary.upcoming.map((task) => {
                const company = companies.find((item) => item.id === task.related_company_id);
                return <li key={task.id} className="min-w-0 space-y-1 rounded-md border border-slate-200 p-3 [overflow-wrap:anywhere]">
                  <Link href={company ? `/tasks?company=${company.id}&status=pending` : "/tasks?status=pending"} className="inline-flex min-h-11 items-center font-semibold text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600">{task.title}</Link>
                  <p className={`text-sm ${task.due_date && task.due_date < today ? "font-semibold text-red-700" : "text-slate-600"}`}>{deadlineLabel(task, today)} / 優先度: {taskPriorities[task.priority]}</p>
                  {company && <p className="text-sm text-slate-600">{company.company_name}</p>}
                </li>;
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
