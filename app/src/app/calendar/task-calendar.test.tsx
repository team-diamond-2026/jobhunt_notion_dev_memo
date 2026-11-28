// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createClient } from "../../lib/supabase/server";
import { loadTaskData } from "../../lib/supabase/tasks";
import type { Task } from "../../lib/tasks";
import CalendarPage from "./page";
vi.mock("../../lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("../../lib/supabase/tasks", () => ({ loadTaskData: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const task: Task = { id: "task-a", title: "ES提出", due_date: "2026-11-28", status: "doing", priority: "high", description: null, related_company_id: null, created_at: "2026-11-28" };

it.each(["month", "week"])("%s表示で期限あり未完了だけを予定と区別し、タスク管理へ移動できる", async (view) => {
  const query = { select: vi.fn().mockReturnThis(), lt: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: [], error: null }) };
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) }, from: () => query } as unknown as Awaited<ReturnType<typeof createClient>>);
  vi.mocked(loadTaskData).mockResolvedValue({ tasks: [task, { ...task, id: "done", title: "完了タスク", status: "done" }, { ...task, id: "archived", title: "保管タスク", status: "archived" }, { ...task, id: "undated", title: "期限なし", due_date: null }], companies: [], error: null });
  render(await CalendarPage({ searchParams: Promise.resolve({ view, date: "2026-11-28" }) }));
  const agenda = screen.getByRole("region", { name: `${view === "month" ? "月" : "週"}表示予定一覧` });
  expect(within(agenda).getByRole("link", { name: /タスク期限 · 終日\s*ES提出/ }).getAttribute("href")).toBe("/tasks?status=pending#task-task-a");
  expect(screen.queryByText("完了タスク")).toBeNull();
  expect(screen.queryByText("保管タスク")).toBeNull();
  expect(screen.queryByText("期限なし")).toBeNull();
});
