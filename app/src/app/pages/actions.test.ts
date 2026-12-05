import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";
import { savePage } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../lib/supabase/server", () => ({ createClient: vi.fn() }));
const id = "00000000-0000-0000-0000-000000000021";
function form(fields: Record<string, string> = {}) {
  const data = new FormData();
  Object.entries({ title: " 企業研究 ", content: "## 調べること\n- [ ] 採用情報\n", ...fields }).forEach(([key, value]) => data.set(key, value));
  return data;
}
function mockClient({ user = { id: "owner" } as { id: string } | null, authError = null as object | null, data = { id } as { id: string } | null, error = null as object | null, workspaceData = [{ id: "workspace" }] as { id: string }[] | null, workspaceError = null as object | null } = {}) {
  const query = { insert: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data, error }) };
  const workspaces = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: workspaceData, error: workspaceError }) };
  const client = { auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: authError }) }, from: vi.fn((table: string) => table === "workspaces" ? workspaces : query) };
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return { query, client, workspaces };
}
beforeEach(() => vi.resetAllMocks());

it("テンプレートからの新規作成は本人を所有者とし、本文の改行・空白を保持する", async () => {
  const { query, client, workspaces } = mockClient();
  expect(await savePage(form({ template_key: "company-research", user_id: "attacker" }))).toEqual({ ok: true, id });
  expect(client.from).toHaveBeenCalledWith("pages");
  expect(workspaces.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(query.insert).toHaveBeenCalledWith({ title: "企業研究", content: "## 調べること\n- [ ] 採用情報\n", template_key: "company-research", workspace_id: "workspace" });
  expect(revalidatePath).toHaveBeenCalledWith("/pages");
  expect(revalidatePath).toHaveBeenCalledWith(`/pages/${id}`);
});
it("空の本文を保存でき、既存ページの更新は本人とIDに限定する", async () => {
  const { query } = mockClient();
  expect(await savePage(form({ id, content: "" }))).toEqual({ ok: true, id });
  expect(query.eq.mock.calls).toEqual([["id", id]]);
  expect(query.in).toHaveBeenCalledWith("workspace_id", ["workspace"]);
  expect(query.update).toHaveBeenCalledWith({ title: "企業研究", content: "" });
  expect(query.insert).not.toHaveBeenCalled();
});
it("空白ページにはテンプレートを設定しない", async () => {
  const { query } = mockClient();
  await savePage(form());
  expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({ template_key: null }));
});
it.each<Record<string, string>>([{ title: "  " }, { title: "a".repeat(201) }, { content: "a".repeat(50001) }, { id: "bad" }, { template_key: "bad" }, { template_key: "toString" }])("不正な入力でDBにアクセスしない: %j", async (fields) => {
  expect((await savePage(form(fields))).ok).toBe(false);
  expect(createClient).not.toHaveBeenCalled();
});
it.each(["title", "content", "id", "template_key"])("文字列以外の%sは拒否する", async (field) => {
  const input = form();
  input.set(field, new Blob(["invalid"]));
  expect((await savePage(input)).ok).toBe(false);
  expect(createClient).not.toHaveBeenCalled();
});
describe.each(["", id])("ページID %s の保存保護", (pageId) => {
  it.each([{ user: null }, { authError: { message: "expired" } }])("認証が失敗した場合に保存しない: %j", async (options) => {
    const { client } = mockClient(options);
    expect((await savePage(form({ id: pageId }))).ok).toBe(false);
    expect(client.from).not.toHaveBeenCalled();
  });
  it.each([{ data: null }, { error: { message: "database error" } }])("他人のページ・対象なし・DB失敗を成功にしない: %j", async (options) => {
    mockClient(options);
    expect((await savePage(form({ id: pageId }))).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it.each([{ workspaceData: [] }, { workspaceError: { message: "database error" } }])("本人のワークスペースが取得できなければ保存しない: %j", async (options) => {
    const { query } = mockClient(options);
    expect((await savePage(form({ id: pageId }))).ok).toBe(false);
    expect(query.insert).not.toHaveBeenCalled();
    expect(query.update).not.toHaveBeenCalled();
  });
});
