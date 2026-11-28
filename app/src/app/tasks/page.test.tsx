// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { loadTaskData } from "../../lib/supabase/tasks";
import type { Task } from "../../lib/tasks";
import TasksPage from "./page";
import { TaskSummary } from "./task-summary";

vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("redirect"); }) }));
vi.mock("../../lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("../../lib/supabase/tasks", () => ({ loadTaskData: vi.fn() }));
vi.mock("./actions", () => ({ saveTask: vi.fn(), setTaskStatus: vi.fn(), deleteTask: vi.fn() }));

const companyId = "00000000-0000-0000-0000-000000000021";
const task: Task = { id: "00000000-0000-0000-0000-000000000020", title: "ES提出", description: null, due_date: "2026-11-28", status: "todo", priority: "high", related_company_id: companyId, created_at: "2026-11-01T00:00:00Z" };
const fixture = {
  tasks: [task, { ...task, id: "completed", title: "完了タスク", status: "done" as const }, { ...task, id: "unrelated", title: "自己分析", related_company_id: null }],
  companies: [{ id: companyId, company_name: "企業A" }], error: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "owner" } }, error: null }) } } as unknown as Awaited<ReturnType<typeof createClient>>);
  vi.mocked(loadTaskData).mockResolvedValue(fixture);
});
afterEach(cleanup);

it("企業と未完了を組み合わせて絞り込み、新規作成の企業にも反映する", async () => {
  render(await TasksPage({ searchParams: Promise.resolve({ company: companyId, status: "pending" }) }));
  expect(screen.getByRole("article", { name: "ES提出" })).toBeTruthy();
  expect(screen.queryByRole("article", { name: "完了タスク" })).toBeNull();
  expect(screen.queryByRole("article", { name: "自己分析" })).toBeNull();
  expect((screen.getByLabelText("関連企業") as HTMLSelectElement).value).toBe(companyId);
});

it("企業の紐付けなしで絞り込める", async () => {
  render(await TasksPage({ searchParams: Promise.resolve({ company: "none" }) }));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByRole("article", { name: "自己分析" })).toBeTruthy();
});

it("不正な検索条件は全件に戻し、完了だけの絞り込みにも対応する", async () => {
  const { unmount } = render(await TasksPage({ searchParams: Promise.resolve({ company: "invalid", status: "toString" }) }));
  expect(screen.getAllByRole("article")).toHaveLength(3);
  unmount();
  render(await TasksPage({ searchParams: Promise.resolve({ status: ["done", "todo"] }) }));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByRole("article", { name: "完了タスク" })).toBeTruthy();
});

it("未ログイン時はデータを取得せずログインへ遷移する", async () => {
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) } } as unknown as Awaited<ReturnType<typeof createClient>>);
  await expect(TasksPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect");
  expect(redirect).toHaveBeenCalledWith("/login");
  expect(loadTaskData).not.toHaveBeenCalled();
});

it("DB未適用などの読み込み失敗ではエラーを出し、登録フォームを表示しない", async () => {
  vi.mocked(loadTaskData).mockResolvedValue({ ...fixture, error: "タスク情報を取得できませんでした。" });
  render(await TasksPage({ searchParams: Promise.resolve({}) }));
  expect(screen.getByRole("alert").textContent).toContain("取得できませんでした");
  expect(screen.queryByRole("button", { name: "タスクを登録" })).toBeNull();
});

it("ダッシュボードに未完了タスクと企業別一覧への導線を表示する", () => {
  render(<TaskSummary {...fixture} today="2026-11-28" />);
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(screen.queryByText("完了タスク")).toBeNull();
  expect(screen.getByRole("link", { name: "ES提出" }).getAttribute("href")).toBe(`/tasks?company=${companyId}&status=pending`);
  expect(screen.getByText("未完了").nextElementSibling?.textContent).toBe("2件");
  expect(screen.getByText("今日期限").nextElementSibling?.textContent).toBe("2件");
});

it("ダッシュボードで読み込み失敗を0件として表示しない", () => {
  render(<TaskSummary {...fixture} tasks={[]} error="読み込み失敗" today="2026-11-28" />);
  expect(screen.getByRole("alert").textContent).toBe("読み込み失敗");
  expect(screen.queryByText("未完了")).toBeNull();
});
