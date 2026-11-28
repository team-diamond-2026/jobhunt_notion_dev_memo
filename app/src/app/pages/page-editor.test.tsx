// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { savePage } from "./actions";
import { PageEditor } from "./page-editor";
import { PageContent } from "./page-content";
import { pageTemplates, type PageResult } from "../../lib/pages";

const navigation = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("./actions", () => ({ savePage: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

it("テンプレートのコピーを編集して独立したページとして保存する", async () => {
  const template = pageTemplates[0];
  vi.mocked(savePage).mockResolvedValue({ ok: true, id: "created" });
  render(<PageEditor initialTitle={template.title} initialContent={template.content} templateKey={template.key} />);
  fireEvent.change(screen.getByLabelText("タイトル（必須）"), { target: { value: "企業Aの研究" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "採用情報を確認する" }));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "ページを作成" })); });
  const form = vi.mocked(savePage).mock.calls[0][0];
  expect(form.get("id")).toBeNull();
  expect(form.get("title")).toBe("企業Aの研究");
  expect(form.get("template_key")).toBe(template.key);
  expect(form.get("content")).toContain("- [x] 採用情報を確認する");
  expect(template.content).toContain("- [ ] 採用情報を確認する");
  expect(navigation.push).toHaveBeenCalledWith("/pages/created");
  expect(navigation.refresh).toHaveBeenCalledOnce();
});

it("保存失敗後もタイトル・本文・チェック状態を保持して再試行できる", async () => {
  vi.mocked(savePage).mockResolvedValue({ ok: false, error: "保存できませんでした" });
  render(<PageEditor id="existing" initialTitle="研究" initialContent="- [ ] 確認" />);
  fireEvent.change(screen.getByLabelText("タイトル（必須）"), { target: { value: "編集後" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "確認" }));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "変更を保存" })); });
  expect(screen.getByRole("alert").textContent).toContain("保存できませんでした");
  expect((screen.getByLabelText("タイトル（必須）") as HTMLInputElement).value).toBe("編集後");
  expect((screen.getByLabelText("本文") as HTMLTextAreaElement).value).toBe("- [x] 確認");
  expect(navigation.push).not.toHaveBeenCalled();
  vi.mocked(savePage).mockResolvedValue({ ok: true, id: "existing" });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "変更を保存" })); });
  expect(vi.mocked(savePage).mock.calls[1][0].get("id")).toBe("existing");
  expect(navigation.push).toHaveBeenCalledWith("/pages/existing");
});

it("保存中の二重送信と入力を防ぐ", async () => {
  let complete!: (value: PageResult) => void;
  vi.mocked(savePage).mockReturnValue(new Promise((resolve) => { complete = resolve; }));
  render(<PageEditor initialTitle="研究" />);
  const button = screen.getByRole("button", { name: "ページを作成" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(savePage).toHaveBeenCalledOnce();
  expect((screen.getByLabelText("本文") as HTMLTextAreaElement).disabled || screen.getByLabelText("本文").closest("fieldset")?.disabled).toBe(true);
  await act(async () => { complete({ ok: false, error: "再試行" }); });
  expect((screen.getByRole("button", { name: "ページを作成" }) as HTMLButtonElement).disabled).toBe(false);
});

it("通信例外でも入力を失わない", async () => {
  vi.mocked(savePage).mockRejectedValue(new Error("offline"));
  render(<PageEditor initialTitle="研究" initialContent="本文を保持" />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "ページを作成" })); });
  expect(screen.getByRole("alert").textContent).toContain("通信に失敗");
  expect((screen.getByLabelText("本文") as HTMLTextAreaElement).value).toBe("本文を保持");
});

it("カーソル位置にチェック項目を挿入する", () => {
  render(<PageEditor initialContent="本文" />);
  const textarea = screen.getByLabelText("本文") as HTMLTextAreaElement;
  textarea.setSelectionRange(2, 2);
  fireEvent.click(screen.getByRole("button", { name: "チェック項目を追加" }));
  expect(textarea.value).toBe("本文\n- [ ] ");
});

it("HTMLはテキスト表示し、閲覧時はチェックを変更できない", () => {
  const { container } = render(<PageContent content={'<img src=x onerror=alert(1)>\n\n- [x] 完了'} />);
  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
  const checkbox = screen.getByRole("checkbox", { name: "完了" }) as HTMLInputElement;
  expect(checkbox.checked).toBe(true);
  expect(checkbox.disabled).toBe(true);
});
