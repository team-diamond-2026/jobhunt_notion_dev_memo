import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "../../../lib/supabase/server";
import { revalidatePath } from "next/cache";
import { readSelectionBoard, updateSelectionStatus } from "./actions";

vi.mock("../../../lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const id = "00000000-0000-0000-0000-000000000047";
const updatedAt = "2026-11-21T00:00:00.000Z";

function mockClient({ user = { id: "current-user" } as { id: string } | null, error = null as object | null, data = { id } as { id: string } | null, currentStatus = "応募済み" } = {}) {
  const query = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: [], error: null }),
    single: vi.fn().mockResolvedValue({ data: { selection_status: currentStatus, updated_at: updatedAt }, error: null }),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
  };
  const client = {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
    from: vi.fn().mockReturnValue(query),
  };
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return { client, query };
}

describe("readSelectionBoard", () => {
  beforeEach(() => vi.resetAllMocks());

  it("ボードの再取得をログイン中の所有者に限定する", async () => {
    const { query } = mockClient();
    const company = { id, selection_status: "一次面接", updated_at: updatedAt };
    query.order.mockResolvedValue({ data: [company], error: null });

    expect(await readSelectionBoard()).toEqual({ ok: true, companies: [company] });
    expect(query.eq).toHaveBeenCalledWith("user_id", "current-user");
    expect(query.order).toHaveBeenCalledWith("updated_at", { ascending: false });
  });

  it("未ログインとDBエラーを空のボードとして返さない", async () => {
    const { client } = mockClient({ user: null });
    expect(await readSelectionBoard()).toEqual({ ok: false, reason: "unauthenticated" });
    expect(client.from).not.toHaveBeenCalled();

    const { query } = mockClient();
    query.order.mockResolvedValue({ data: null, error: { message: "database error" } });
    expect(await readSelectionBoard()).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("updateSelectionStatus", () => {
  beforeEach(() => vi.resetAllMocks());

  it("所有者と表示時点のステータス・更新日時が一致する場合だけ保存する", async () => {
    const { client, query } = mockClient();
    expect(await updateSelectionStatus(id, "一次面接", "応募済み", updatedAt)).toEqual({ ok: true });
    expect(client.from).toHaveBeenCalledWith("companies");
    expect(query.update).toHaveBeenCalledWith({ selection_status: "一次面接" });
    expect(query.eq.mock.calls).toEqual([
      ["id", id], ["user_id", "current-user"],
      ["id", id], ["user_id", "current-user"], ["updated_at", updatedAt], ["selection_status", "応募済み"],
    ]);
    expect(query.select).toHaveBeenCalledWith("id,selection_status,updated_at");
    expect(revalidatePath).toHaveBeenCalledWith("/companies");
    expect(revalidatePath).toHaveBeenCalledWith("/companies/board");
    expect(revalidatePath).toHaveBeenCalledWith(`/companies/${id}`);
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  it("前の段階への変更をサーバーでも拒否する", async () => {
    const { query } = mockClient({ currentStatus: "最終面接" });
    expect(await updateSelectionStatus(id, "一次面接", "最終面接", updatedAt)).toMatchObject({ ok: false });
    expect(query.update).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("同じステータスの場合はDBを更新しない", async () => {
    const { query } = mockClient({ currentStatus: "一次面接" });
    expect(await updateSelectionStatus(id, "一次面接", "一次面接", updatedAt)).toEqual({ ok: true });
    expect(query.update).not.toHaveBeenCalled();
  });

  it("表示後に同じ企業が更新された場合は書き込まない", async () => {
    const { query } = mockClient();
    expect(await updateSelectionStatus(id, "一次面接", "応募済み", "2026-11-20T00:00:00.000Z"))
      .toMatchObject({ ok: false, error: expect.stringContaining("別の画面") });
    expect(query.update).not.toHaveBeenCalled();
  });

  it("読取り後の競合で更新が0行なら成功を返さない", async () => {
    const { query } = mockClient({ data: null });
    expect(await updateSelectionStatus(id, "内定", "応募済み", updatedAt))
      .toMatchObject({ ok: false, error: expect.stringContaining("別の画面") });
    expect(query.eq).toHaveBeenCalledWith("updated_at", updatedAt);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([0, 502, 503, 504])("保存応答を受け取れない場合は結果不明を返す: %s", async (status) => {
    const { query } = mockClient();
    query.maybeSingle.mockResolvedValue({ data: null, error: { message: "network error" }, status });

    expect(await updateSelectionStatus(id, "内定", "応募済み", updatedAt))
      .toEqual({ ok: false, outcomeUnknown: true });
    expect(query.update).toHaveBeenCalledOnce();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("対象企業を取得できなければ更新しない", async () => {
    const { query } = mockClient();
    query.single.mockResolvedValue({ data: null, error: { message: "not found" } });
    expect((await updateSelectionStatus(id, "内定", "応募済み", updatedAt)).ok).toBe(false);
    expect(query.update).not.toHaveBeenCalled();
  });

  it.each([[id, "不正なステータス"], ["", "内定"], ["invalid-id", "内定"]])("不正な引数をDB操作前に拒否する: %s / %s", async (companyId, status) => {
    expect((await updateSelectionStatus(companyId, status, "応募済み", updatedAt)).ok).toBe(false);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("未ログインでは更新しない", async () => {
    const { client } = mockClient({ user: null });
    expect((await updateSelectionStatus(id, "内定", "応募済み", updatedAt)).ok).toBe(false);
    expect(client.from).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("認証エラーでは更新しない", async () => {
    const { client } = mockClient();
    client.auth.getUser.mockResolvedValue({ data: { user: { id: "current-user" } }, error: { message: "auth failed" } });
    expect((await updateSelectionStatus(id, "内定", "応募済み", updatedAt)).ok).toBe(false);
    expect(client.from).not.toHaveBeenCalled();
  });

  it.each([
    { error: { message: "database error" }, data: null },
    { error: null, data: null },
  ])("DBエラー、他人の企業や削除済み企業への更新を成功扱いしない: %j", async (result) => {
    mockClient(result);
    expect((await updateSelectionStatus(id, "内定", "応募済み", updatedAt)).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
