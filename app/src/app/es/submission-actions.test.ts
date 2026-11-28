import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseSubmissionDate } from "@/lib/es-submission";
import { createEsSubmission } from "./submission-actions";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("redirect"); }) }));
const documentId = "00000000-0000-0000-0000-000000000061";
function form(values: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ document_id: documentId, source_version: "3", submitted_at: "2026-11-28T12:30:00", ...values })) data.set(key, value);
  return data;
}
function mockClient() {
  const query = {
    insert: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: { id: "submission" }, error: null }),
  };
  const client = {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "owner" } }, error: null }) },
    from: vi.fn().mockReturnValue(query),
  };
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return { client, query };
}
describe("提出版の保存アクション", () => {
  beforeEach(() => vi.resetAllMocks());
  it("本文・企業名・所有者をクライアントから受け取らず、JSTで保存する", async () => {
    const { query } = mockClient();
    await expect(createEsSubmission(undefined, form({ content: "改ざん", user_id: "other", company_name: "偽装" }))).rejects.toThrow("redirect");
    expect(query.insert).toHaveBeenCalledWith({ document_id: documentId, source_version: 3, submitted_at: "2026-11-28T03:30:00.000Z" });
    expect(revalidatePath).toHaveBeenCalledWith(`/es/${documentId}`);
    expect(redirect).toHaveBeenCalledWith(`/es/${documentId}?saved=submitted#submission-history`);
  });
  it.each<Record<string, string>>([
    { document_id: "invalid" }, { source_version: "0" }, { source_version: "1.5" },
    { source_version: "1e2" }, { source_version: "2147483648" }, { submitted_at: "2026-02-30T12:00" },
    { submitted_at: "2026-11-28T24:00" }, { submitted_at: "" },
  ])("不正入力では書き込まず提出日時を保持する: %j", async (values) => {
    const { client } = mockClient();
    const data = form(values);
    const result = await createEsSubmission(undefined, data);
    expect(result?.error).toBeTruthy();
    expect(result?.submittedAt).toBe(data.get("submitted_at"));
    expect(client.from).not.toHaveBeenCalled();
  });
  it.each([null, { id: "owner" }])("未認証・認証エラーならログインへ戻す: %j", async (user) => {
    const { client } = mockClient();
    client.auth.getUser.mockResolvedValue({ data: { user }, error: user ? { message: "invalid session" } : null });
    await expect(createEsSubmission(undefined, form())).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith("/login");
    expect(client.from).not.toHaveBeenCalled();
  });
  it.each([
    ["40001", "ESが更新されています"], ["22023", "本文が空"], ["42501", "保存できません"], ["XX000", "保存できません"],
  ])("DBエラーを入力保持付きで表示する: %s", async (code, expected) => {
    const { query } = mockClient();
    query.single.mockResolvedValue({ data: null, error: { code, message: "private details" } });
    const result = await createEsSubmission(undefined, form());
    expect(result?.error).toContain(expected);
    expect(result?.error).not.toContain("private details");
    expect(result?.submittedAt).toBe("2026-11-28T12:30:00");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("通信例外でも提出日時を保持し、再試行できる", async () => {
    const { query } = mockClient();
    query.single.mockRejectedValueOnce(new Error("network"));
    const failed = await createEsSubmission(undefined, form());
    expect(failed?.error).toContain("通信に失敗");
    expect(failed?.submittedAt).toBe("2026-11-28T12:30:00");
    await expect(createEsSubmission(failed, form())).rejects.toThrow("redirect");
  });
});
describe("提出日時の日本時間変換", () => {
  it("日付境界・うるう日・秒をホストのTZに依存せず変換する", () => {
    expect(parseSubmissionDate("2026-11-28T00:00")).toBe("2026-11-27T15:00:00.000Z");
    expect(parseSubmissionDate("2024-02-29T23:59:59")).toBe("2024-02-29T14:59:59.000Z");
    expect(parseSubmissionDate("2026-02-29T12:30")).toBeNull();
    expect(parseSubmissionDate("2026-11-28T12:30Z")).toBeNull();
    expect(parseSubmissionDate("0000-01-01T00:00")).toBeNull();
  });
});
