// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { notFound } from "next/navigation";
import { loadPage, loadPages, pageContext } from "../../lib/supabase/pages";
import type { NotePage } from "../../lib/pages";
import PagesPage from "./page";
import NewPage from "./new/page";
import PageDetail from "./[id]/page";
import EditPage from "./[id]/edit/page";

vi.mock("../../lib/supabase/pages", () => ({ loadPage: vi.fn(), loadPages: vi.fn(), pageContext: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), notFound: vi.fn(() => { throw new Error("not found"); }) }));
vi.mock("./actions", () => ({ savePage: vi.fn() }));
const id = "00000000-0000-0000-0000-000000000021";
const page: NotePage = { id, title: "企業Aのメモ", content: "## 準備\n- [x] 調査する", template_key: "company-research", created_at: "2026-11-28T01:00:00Z", updated_at: "2026-11-28T02:00:00Z" };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(pageContext).mockResolvedValue({ supabase: {} as Awaited<ReturnType<typeof pageContext>>["supabase"], user: { id: "owner" } as Awaited<ReturnType<typeof pageContext>>["user"] });
  vi.mocked(loadPages).mockResolvedValue({ pages: [page], error: null });
  vi.mocked(loadPage).mockResolvedValue({ page, error: null });
});
afterEach(cleanup);

it("一覧から詳細・新規作成へ進める", async () => {
  render(await PagesPage());
  expect(screen.getByRole("link", { name: page.title }).getAttribute("href")).toBe(`/pages/${id}`);
  expect(screen.getByRole("link", { name: "ページを新規作成" }).getAttribute("href")).toBe("/pages/new");
  expect(pageContext).toHaveBeenCalledOnce();
});
it("一覧取得エラーと0件を区別する", async () => {
  vi.mocked(loadPages).mockResolvedValue({ pages: [], error: "読み込み失敗" });
  const { unmount } = render(await PagesPage());
  expect(screen.getByRole("alert").textContent).toContain("読み込み失敗");
  expect(screen.queryByText(/まだページがありません/)).toBeNull();
  unmount();
  vi.mocked(loadPages).mockResolvedValue({ pages: [], error: null });
  render(await PagesPage());
  expect(screen.getByText(/まだページがありません/)).toBeTruthy();
});
it("選択したESテンプレートの内容を新規入力欄へコピーする", async () => {
  render(await NewPage({ searchParams: Promise.resolve({ template: "es-self-pr" }) }));
  expect((screen.getByLabelText("タイトル（必須）") as HTMLInputElement).value).toBe("自己PRの下書き");
  expect((screen.getByLabelText("本文") as HTMLTextAreaElement).value).toContain("## 自分の強み");
  expect(pageContext).toHaveBeenCalledOnce();
});
it("不明なテンプレートでは説明して空白から作成できる", async () => {
  render(await NewPage({ searchParams: Promise.resolve({ template: "toString" }) }));
  expect(screen.getByRole("alert").textContent).toContain("テンプレートがありません");
  expect((screen.getByLabelText("本文") as HTMLTextAreaElement).value).toBe("");
});
it("詳細で本文とチェック状態を表示し、編集へ進める", async () => {
  render(await PageDetail({ params: Promise.resolve({ id }) }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(page.title);
  expect((screen.getByRole("checkbox", { name: "調査する" }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByRole("link", { name: "ページを編集" }).getAttribute("href")).toBe(`/pages/${id}/edit`);
});
it("編集フォームに保存済みの内容を表示する", async () => {
  render(await EditPage({ params: Promise.resolve({ id }) }));
  expect((screen.getByLabelText("タイトル（必須）") as HTMLInputElement).value).toBe(page.title);
  expect((screen.getByLabelText("本文") as HTMLTextAreaElement).value).toBe(page.content);
});
it.each([PageDetail, EditPage])("詳細・編集で不正IDと他人・存在しないページを404にする", async (route) => {
  await expect(route({ params: Promise.resolve({ id: "bad" }) })).rejects.toThrow("not found");
  expect(loadPage).not.toHaveBeenCalled();
  vi.mocked(loadPage).mockResolvedValue({ page: null, error: null });
  await expect(route({ params: Promise.resolve({ id }) })).rejects.toThrow("not found");
  expect(notFound).toHaveBeenCalledTimes(2);
});
it.each([PageDetail, EditPage])("詳細・編集で取得失敗なら404や入力フォームにしない", async (route) => {
  vi.mocked(loadPage).mockResolvedValue({ page: null, error: "読み込み失敗" });
  render(await route({ params: Promise.resolve({ id }) }));
  expect(screen.getByRole("alert").textContent).toContain("読み込み失敗");
  expect(screen.queryByLabelText("タイトル（必須）")).toBeNull();
  expect(notFound).not.toHaveBeenCalled();
});
