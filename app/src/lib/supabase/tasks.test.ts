import { expect, it, vi } from "vitest";
import type { createClient } from "./server";
import { loadTaskData } from "./tasks";

it("本人のワークスペースだけを読み、既存の期限日時をJSTの日付へ変換する", async () => {
  const tasks = { select: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: [{ id: "task", due_date: "2026-11-27T15:30:00Z", priority: "high" }], error: null }) };
  const workspaces = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockResolvedValue({ data: [{ id: "workspace" }], error: null }) };
  const companies = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: [], error: null }) };
  const client = { from: (table: string) => table === "tasks" ? tasks : table === "workspaces" ? workspaces : companies };
  const result = await loadTaskData(client as unknown as Awaited<ReturnType<typeof createClient>>, "owner");
  expect(result.tasks[0].due_date).toBe("2026-11-28");
  expect(tasks.in).toHaveBeenCalledWith("workspace_id", ["workspace"]);
  expect(workspaces.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(companies.eq).toHaveBeenCalledWith("user_id", "owner");
});

it("所有ワークスペースの取得失敗ではタスクに触れず、エラーを返す", async () => {
  const workspaces = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockResolvedValue({ data: null, error: { message: "error" } }) };
  const companies = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: [], error: null }) };
  const from = vi.fn((table: string) => table === "workspaces" ? workspaces : companies);
  const result = await loadTaskData({ from } as unknown as Awaited<ReturnType<typeof createClient>>, "owner");
  expect(result.error).toContain("取得できませんでした");
  expect(from).not.toHaveBeenCalledWith("tasks");
});
