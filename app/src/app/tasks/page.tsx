import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { loadTaskData } from "../../lib/supabase/tasks";
import { isPendingTask, isTaskStatus, isUuid, sortTasks, taskStatuses, todayInJapan } from "../../lib/tasks";
import { TaskManager } from "./task-manager";

type Props = { searchParams: Promise<{ company?: string | string[]; status?: string | string[] }> };
const linkClass = "inline-flex min-h-11 items-center rounded-md px-3 py-2 text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600";
const fieldClass = "min-h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-600";

export default async function TasksPage({ searchParams }: Props) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { tasks, companies, error } = await loadTaskData(supabase, user.id);
  const params = await searchParams;
  const first = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;
  const rawCompany = first(params.company) ?? "";
  const company = rawCompany === "none" || isUuid(rawCompany) ? rawCompany : "";
  const rawStatus = first(params.status) ?? "";
  const status = rawStatus === "pending" || isTaskStatus(rawStatus) ? rawStatus : "";
  const filtered = sortTasks(tasks.filter((task) =>
    (!company || (company === "none" ? !task.related_company_id : task.related_company_id === company)) &&
    (!status || (status === "pending" ? isPendingTask(task) : task.status === status)),
  ));
  const selectedCompany = companies.find((item) => item.id === company);

  return (
    <div className="ui-workspace">
      <nav className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h1 className="text-xl font-bold sm:text-2xl">タスク・締切管理</h1>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className={linkClass}>ホームへ戻る</Link>
            <Link href="/companies" className={linkClass}>企業一覧・登録</Link>
          </div>
        </div>
      </nav>
      <main id="main-content" className="ui-main space-y-6">
        <p className="text-slate-600">ES提出や面接準備など、次にやることを期限・優先度と一緒に管理できます。</p>
        {error ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            <p>{error}</p><Link href="/tasks" className={linkClass}>再読み込み</Link>
          </div>
        ) : (
          <>
            <section aria-labelledby="task-filter-title" className="rounded-xl bg-white p-4 shadow sm:p-6">
              <h2 id="task-filter-title" className="mb-4 text-lg font-semibold">表示するタスク</h2>
              <form key={`${company}-${status}`} action="/tasks" method="get" className="grid gap-3 sm:grid-cols-2">
                <label className="min-w-0 space-y-1">企業で絞り込み
                  <select name="company" defaultValue={company} className={fieldClass}>
                    <option value="">すべての企業</option>
                    <option value="none">企業の紐付けなし</option>
                    {company && company !== "none" && !selectedCompany && <option value={company}>選択した企業（利用できません）</option>}
                    {companies.map((item) => <option key={item.id} value={item.id}>{item.company_name}</option>)}
                  </select>
                </label>
                <label className="min-w-0 space-y-1">ステータスで絞り込み
                  <select name="status" defaultValue={status} className={fieldClass}>
                    <option value="">すべてのステータス</option>
                    <option value="pending">未完了すべて</option>
                    {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <button type="submit" className="min-h-11 rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">絞り込む</button>
                  <Link href="/tasks" className={linkClass}>全件表示</Link>
                </div>
              </form>
            </section>
            <TaskManager tasks={filtered} companies={companies} today={todayInJapan()} defaultCompanyId={selectedCompany?.id ?? ""} filtered={!!(company || status)} />
          </>
        )}
      </main>
    </div>
  );
}
