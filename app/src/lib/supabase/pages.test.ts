import { beforeEach, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { createClient } from "./server";
import { loadPage, loadPages, pageContext } from "./pages";

vi.mock("./server", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("redirect"); }) }));
beforeEach(() => vi.resetAllMocks());

function mockQuery(data: unknown, error: object | null = null, workspaceData = [{ id: "workspace" }] as { id: string }[], workspaceError: object | null = null) {
  const response = { data, error };
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue(response), maybeSingle: vi.fn().mockResolvedValue(response) };
  const workspaces = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: workspaceData, error: workspaceError }) };
  const client = { from: vi.fn((table: string) => table === "workspaces" ? workspaces : query) };
  return { query, workspaces, client: client as unknown as Awaited<ReturnType<typeof createClient>> };
}

it("一覧は本人だけのページを更新順で取得し、本文全体は取得しない", async () => {
  const { client, query, workspaces } = mockQuery([{ id: "page" }]);
  expect(await loadPages(client, "owner")).toEqual({ pages: [{ id: "page" }], error: null });
  expect(workspaces.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(query.in).toHaveBeenCalledWith("workspace_id", ["workspace"]);
  expect(query.select).toHaveBeenCalledWith("id, title, template_key, created_at, updated_at");
  expect(query.order).toHaveBeenCalledWith("updated_at", { ascending: false });
});
it("詳細の取得はページIDと本人に限定する", async () => {
  const { client, query } = mockQuery({ id: "page", content: "本文" });
  expect((await loadPage(client, "owner", "page")).page?.content).toBe("本文");
  expect(query.eq.mock.calls).toEqual([["id", "page"]]);
  expect(query.in).toHaveBeenCalledWith("workspace_id", ["workspace"]);
});
it("ワークスペースなしとワークスペース取得エラーを区別し、不正な全件取得をしない", async () => {
  const empty = mockQuery([], null, []);
  expect(await loadPages(empty.client, "owner")).toEqual({ pages: [], error: null });
  expect(await loadPage(empty.client, "owner", "missing")).toEqual({ page: null, error: null });
  expect(empty.query.select).not.toHaveBeenCalled();
  const failed = mockQuery([], null, [], { message: "error" });
  expect((await loadPages(failed.client, "owner")).error).toBeTruthy();
  expect((await loadPage(failed.client, "owner", "missing")).error).toBeTruthy();
  expect(failed.query.select).not.toHaveBeenCalled();
});
it("取得エラーを空の一覧・対象なしから区別する", async () => {
  const { client } = mockQuery(null, { message: "missing table" });
  expect((await loadPages(client, "owner")).error).toBeTruthy();
  expect((await loadPage(client, "owner", "page")).error).toBeTruthy();
  const empty = mockQuery(null);
  expect(await loadPage(empty.client, "owner", "missing")).toEqual({ page: null, error: null });
});
it.each([{ user: null, error: null }, { user: { id: "owner" }, error: { message: "expired" } }])("未ログイン・認証エラーをログイン画面へ戻す: %j", async ({ user, error }) => {
  vi.mocked(createClient).mockResolvedValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error }) } } as unknown as Awaited<ReturnType<typeof createClient>>);
  await expect(pageContext()).rejects.toThrow("redirect");
  expect(redirect).toHaveBeenCalledWith("/login");
});
