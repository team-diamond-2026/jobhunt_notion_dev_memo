"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { deadlineLabel, isPendingTask, taskPriorities, taskStatuses, type Task, type TaskCompany, type TaskResult } from "../../lib/tasks";
import { deleteTask, saveTask, setTaskStatus } from "./actions";

const fieldClass = "min-h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-600";
const buttonClass = "min-h-11 rounded-md border border-slate-300 px-4 py-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50";

type Props = { tasks: Task[]; companies: TaskCompany[]; today: string; defaultCompanyId?: string; filtered?: boolean };

export function TaskManager({ tasks, companies, today, defaultCompanyId = "", filtered = false }: Props) {
  const [editing, setEditing] = useState<Task | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const saving = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (editing) formRef.current?.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
  }, [editing]);

  function run(action: () => Promise<TaskResult>, success: string, onSuccess?: () => void) {
    if (saving.current) return;
    saving.current = true;
    setError("");
    setMessage("保存中…");
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          setMessage("");
        } else {
          setMessage(success);
          onSuccess?.();
        }
      } catch {
        setError("通信に失敗しました。入力内容を確認して、もう一度お試しください。");
        setMessage("");
      } finally {
        saving.current = false;
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => saveTask(form), editing ? "タスクを更新しました。" : "タスクを登録しました。", () => {
      formRef.current?.reset();
      setEditing(null);
    });
  }

  return (
    <div className="space-y-6" aria-busy={pending}>
      <p role="status" className="min-h-6 text-sm text-slate-600">{message}</p>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}
      <section aria-labelledby="task-form-title" className="rounded-xl bg-white p-4 shadow sm:p-6">
        <h2 id="task-form-title" className="mb-4 text-xl font-bold">{editing ? "タスクを編集" : "タスクを追加"}</h2>
        <form key={editing?.id ?? `new-${defaultCompanyId}`} ref={formRef} onSubmit={submit}>
          <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2 disabled:opacity-60">
            <legend className="sr-only">タスクの入力</legend>
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <label className="min-w-0 space-y-1 sm:col-span-2">タスク名（必須）
              <input name="title" required maxLength={200} defaultValue={editing?.title ?? ""} placeholder="例: ESを提出する" className={fieldClass} />
            </label>
            <label className="min-w-0 space-y-1">期限
              <input name="due_date" type="date" min="0001-01-01" max="9999-12-31" defaultValue={editing?.due_date ?? ""} className={fieldClass} />
            </label>
            <label className="min-w-0 space-y-1">優先度
              <select name="priority" defaultValue={editing?.priority ?? "medium"} className={fieldClass}>
                {Object.entries(taskPriorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="min-w-0 space-y-1">ステータス
              <select name="status" defaultValue={editing?.status ?? "todo"} className={fieldClass}>
                {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="min-w-0 space-y-1">関連企業
              <select name="related_company_id" defaultValue={editing ? editing.related_company_id ?? "" : defaultCompanyId} className={fieldClass}>
                <option value="">企業の紐付けなし</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.company_name}</option>)}
              </select>
            </label>
            <label className="min-w-0 space-y-1 sm:col-span-2">詳細
              <textarea name="description" rows={3} maxLength={5000} defaultValue={editing?.description ?? ""} placeholder="準備する内容や提出先など" className={fieldClass} />
            </label>
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
              <button type="submit" className="min-h-11 rounded-md bg-blue-600 px-5 py-2 text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{pending ? "保存中…" : editing ? "変更を保存" : "タスクを登録"}</button>
              {editing && <button type="button" onClick={() => { setEditing(null); setError(""); }} className={buttonClass}>編集をキャンセル</button>}
            </div>
          </fieldset>
        </form>
      </section>

      <section id="task-list" aria-labelledby="task-list-title" className="rounded-xl bg-white p-4 shadow sm:p-6">
        <h2 id="task-list-title" className="mb-2 text-xl font-bold">タスク一覧（{tasks.length}件）</h2>
        <p className="mb-4 text-sm text-slate-600">未完了を先に、期限が近い順に表示します。同じ期限では優先度が高い順です。</p>
        {tasks.length === 0 && <p className="text-slate-600">{filtered ? "条件に一致するタスクはありません。" : "まだタスクがありません。締切や準備タスクを登録しましょう。"}</p>}
        <div className="space-y-4">
          {tasks.map((task) => {
            const company = companies.find((item) => item.id === task.related_company_id);
            const overdue = isPendingTask(task) && task.due_date && task.due_date < today;
            return (
              <article id={`task-${task.id}`} key={task.id} aria-label={task.title} className="min-w-0 space-y-3 rounded-lg border border-slate-200 p-4 [overflow-wrap:anywhere]">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <h3 className={`min-w-0 font-semibold ${task.status === "done" ? "text-slate-500 line-through" : ""}`}>{task.title}</h3>
                  <span className="w-fit shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm">{taskStatuses[task.status]}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <p className={overdue ? "font-semibold text-red-700" : "text-slate-600"}>{deadlineLabel(task, today)}</p>
                  <p>優先度: {taskPriorities[task.priority]}</p>
                </div>
                {company ? <Link href={`/tasks?company=${company.id}`} className="inline-flex min-h-11 items-center text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600">関連企業: {company.company_name}</Link> : <p className="text-sm text-slate-600">企業の紐付けなし</p>}
                {task.description && <p className="whitespace-pre-wrap text-slate-600">{task.description}</p>}
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <button type="button" disabled={pending} onClick={() => run(() => setTaskStatus(task.id, !isPendingTask(task) ? "todo" : "done"), !isPendingTask(task) ? "未完了に戻しました。" : "タスクを完了しました。") } className={buttonClass}>{!isPendingTask(task) ? "未完了に戻す" : "完了にする"}</button>
                  <button type="button" disabled={pending} onClick={() => { setEditing(task); setDeletingId(null); setError(""); setMessage(""); }} className={buttonClass}>編集</button>
                  <button type="button" disabled={pending} onClick={() => setDeletingId(task.id)} className={`${buttonClass} text-red-700`}>削除</button>
                </div>
                {deletingId === task.id && (
                  <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3">
                    <p>「{task.title}」を削除しますか？</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={pending} onClick={() => run(() => deleteTask(task.id), "タスクを削除しました。", () => { setDeletingId(null); if (editing?.id === task.id) setEditing(null); })} className={`${buttonClass} text-red-700`}>削除を確定</button>
                      <button type="button" disabled={pending} onClick={() => setDeletingId(null)} className={buttonClass}>削除をキャンセル</button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
