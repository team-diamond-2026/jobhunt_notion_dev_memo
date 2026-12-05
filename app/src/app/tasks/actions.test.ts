import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";
import { deleteTask, saveTask, setTaskStatus } from "./actions";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../lib/supabase/server", () => ({ createClient: vi.fn() }));
const id = "00000000-0000-0000-0000-000000000020";
const companyId = "00000000-0000-0000-0000-000000000021";
function form(fields: Record<string, string> = {}) {
  const result = new FormData();
  Object.entries({ title: " ESを提出する ", status: "todo", priority: "high", ...fields }).forEach(([key, value]) => result.set(key, value));
  return result;
}
function mockClient({ user = { id: "owner" } as { id: string } | null, authError = null as object | null, taskData = { id, workspace_id: "workspace" } as object | null, taskError = null as object | null, companyData = { id: companyId, workspace_id: "workspace" } as object | null, workspaceData = [{ id: "workspace" }] as object[] | null } = {}) {
  const query = (data: unknown, error: object | null = null) => ({
    insert: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), delete: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data, error }), maybeSingle: vi.fn().mockResolvedValue({ data, error }),
  });
  const tasks = query(taskData, taskError), companies = query(companyData), workspaces = query(workspaceData);
  const client = {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: authError }) },
    from: vi.fn((table: string) => table === "tasks" ? tasks : table === "companies" ? companies : workspaces),
  };
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return { client, tasks, companies, workspaces };
}
beforeEach(() => vi.resetAllMocks());

describe("saveTask", () => {
  it("本人の企業とワークスペースを確認し、既存形式のJST末尾の期限で登録する", async () => {
    const { tasks, companies } = mockClient();
    expect(await saveTask(form({ related_company_id: companyId, due_date: "2026-11-28", description: " 準備する " }))).toEqual({ ok: true });
    expect(companies.eq.mock.calls).toEqual([["id", companyId], ["user_id", "owner"]]);
    expect(tasks.insert).toHaveBeenCalledWith({ workspace_id: "workspace", title: "ESを提出する", description: "準備する", due_date: "2026-11-28T14:59:59.000Z", status: "todo", priority: "high", related_company_id: companyId });
    expect(revalidatePath).toHaveBeenCalledWith("/calendar");
    expect(revalidatePath).toHaveBeenCalledWith("/companies/[id]", "page");
  });
  it("期限と企業の解除、doingの保存を許可し、本人のタスクに限定する", async () => {
    const { tasks } = mockClient();
    expect(await saveTask(form({ id, status: "doing" }))).toEqual({ ok: true });
    expect(tasks.update).toHaveBeenCalledWith(expect.objectContaining({ due_date: null, description: null, related_company_id: null, status: "doing" }));
    expect(tasks.in).toHaveBeenCalledWith("workspace_id", ["workspace"]);
    expect(tasks.eq).toHaveBeenCalledWith("id", id);
  });
  it.each<Record<string, string>>([
    { title: "   " }, { title: "a".repeat(201) }, { description: "a".repeat(5001) },
    { id: "invalid" }, { due_date: "2026-02-30" }, { status: "in_progress" },
    { priority: "invalid" }, { related_company_id: "invalid" }, { status: "toString" },
  ])("不正な値をDB操作前に拒否する: %j", async (fields) => {
    expect((await saveTask(form(fields))).ok).toBe(false);
    expect(createClient).not.toHaveBeenCalled();
  });
  it.each([{ companyData: null }, { companyData: { id: companyId, workspace_id: "other" } }])("他人や削除済み企業には紐付けない", async (options) => {
    const { tasks } = mockClient(options);
    expect((await saveTask(form({ related_company_id: companyId }))).ok).toBe(false);
    expect(tasks.insert).not.toHaveBeenCalled();
  });
});

describe.each([
  ["create", () => saveTask(form())], ["update", () => saveTask(form({ id }))],
  ["status", () => setTaskStatus(id, "done")], ["delete", () => deleteTask(id)],
] as const)("%s の共通保護", (_name, action) => {
  it.each([{ user: null }, { authError: { message: "expired" } }])("認証失敗ではDBに触れない", async (options) => {
    const { client } = mockClient(options);
    expect((await action()).ok).toBe(false);
    expect(client.from).not.toHaveBeenCalled();
  });
  it("所有ワークスペースを確認できなければ操作しない", async () => {
    const { tasks } = mockClient({ workspaceData: null });
    expect((await action()).ok).toBe(false);
    expect(tasks.insert).not.toHaveBeenCalled(); expect(tasks.update).not.toHaveBeenCalled(); expect(tasks.delete).not.toHaveBeenCalled();
  });
  it.each([{ taskData: null }, { taskError: { message: "database error" } }])("対象なしやDB失敗を成功にしない", async (options) => {
    mockClient(options);
    expect((await action()).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
it("ステータス更新と削除は本人のワークスペースだけを対象にする", async () => {
  const { tasks } = mockClient();
  expect(await setTaskStatus(id, "done")).toEqual({ ok: true });
  expect(tasks.update).toHaveBeenCalledWith({ status: "done" });
  expect(tasks.in).toHaveBeenCalledWith("workspace_id", ["workspace"]);
  expect(await deleteTask(id)).toEqual({ ok: true });
  expect(tasks.delete).toHaveBeenCalledOnce();
});
it("更新・削除の不正な引数を拒否する", async () => {
  expect((await setTaskStatus(id, "invalid")).ok).toBe(false);
  expect((await setTaskStatus("invalid", "done")).ok).toBe(false);
  expect((await deleteTask("invalid")).ok).toBe(false);
  expect(createClient).not.toHaveBeenCalled();
});
