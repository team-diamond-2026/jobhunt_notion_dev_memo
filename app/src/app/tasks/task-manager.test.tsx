// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deleteTask, saveTask, setTaskStatus } from "./actions";
import { TaskManager } from "./task-manager";
import type { Task, TaskResult } from "../../lib/tasks";

vi.mock("./actions", () => ({ saveTask: vi.fn(), setTaskStatus: vi.fn(), deleteTask: vi.fn() }));
const task: Task = { id: "00000000-0000-0000-0000-000000000020", title: "ES提出", description: "添削する", due_date: "2026-11-27", status: "todo", priority: "high", related_company_id: "00000000-0000-0000-0000-000000000021", created_at: "2026-11-01T00:00:00Z" };
const props = { tasks: [task], companies: [{ id: task.related_company_id!, company_name: "企業A" }], today: "2026-11-28" };
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

it("新規登録に企業の初期値を設定し、成功後に入力をリセットする", async () => {
  vi.mocked(saveTask).mockResolvedValue({ ok: true });
  render(<TaskManager {...props} defaultCompanyId={props.companies[0].id} />);
  fireEvent.change(screen.getByLabelText("タスク名（必須）"), { target: { value: "面接準備" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "タスクを登録" })); });
  const input = vi.mocked(saveTask).mock.calls[0][0];
  expect(input.get("title")).toBe("面接準備");
  expect(input.get("related_company_id")).toBe(props.companies[0].id);
  expect((screen.getByLabelText("タスク名（必須）") as HTMLInputElement).value).toBe("");
  expect(screen.getByRole("status").textContent).toContain("登録しました");
});

it("編集フォームに既存値を表示し、企業と期限を解除して保存する", async () => {
  vi.mocked(saveTask).mockResolvedValue({ ok: true });
  render(<TaskManager {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "編集" }));
  expect(document.activeElement).toBe(screen.getByLabelText("タスク名（必須）"));
  expect((screen.getByLabelText("詳細") as HTMLTextAreaElement).value).toBe("添削する");
  fireEvent.change(screen.getByLabelText("関連企業"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("期限"), { target: { value: "" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "変更を保存" })); });
  const input = vi.mocked(saveTask).mock.calls[0][0];
  expect(input.get("id")).toBe(task.id);
  expect(input.get("related_company_id")).toBe("");
  expect(input.get("due_date")).toBe("");
  expect(screen.getByRole("heading", { name: "タスクを追加" })).toBeTruthy();
});

it("保存失敗時に入力を保持して再試行できる", async () => {
  vi.mocked(saveTask).mockResolvedValue({ ok: false, error: "保存失敗" });
  render(<TaskManager {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "編集" }));
  fireEvent.change(screen.getByLabelText("タスク名（必須）"), { target: { value: "変更したタイトル" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "変更を保存" })); });
  expect(screen.getByRole("alert").textContent).toContain("保存失敗");
  expect((screen.getByLabelText("タスク名（必須）") as HTMLInputElement).value).toBe("変更したタイトル");
  expect((screen.getByRole("button", { name: "変更を保存" }) as HTMLButtonElement).disabled).toBe(false);
});

it("保存中の操作を防ぎ、完了・未完了の切替と再取得結果を反映する", async () => {
  let complete!: (result: TaskResult) => void;
  vi.mocked(setTaskStatus).mockReturnValue(new Promise((resolve) => { complete = resolve; }));
  const { rerender } = render(<TaskManager {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "完了にする" }));
  fireEvent.click(screen.getByRole("button", { name: "完了にする" }));
  expect(setTaskStatus).toHaveBeenCalledExactlyOnceWith(task.id, "done");
  expect((screen.getByRole("button", { name: "編集" }) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => {
    rerender(<TaskManager {...props} tasks={[{ ...task, status: "done" }]} />);
    complete({ ok: true });
  });
  expect(screen.queryByText(/期限超過/)).toBeNull();
  vi.mocked(setTaskStatus).mockResolvedValue({ ok: true });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "未完了に戻す" })); });
  expect(setTaskStatus).toHaveBeenLastCalledWith(task.id, "todo");
});

it("通信例外でも元の状態を維持し、再操作できる", async () => {
  vi.mocked(setTaskStatus).mockRejectedValue(new Error("offline"));
  render(<TaskManager {...props} />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "完了にする" })); });
  expect(screen.getByRole("alert").textContent).toContain("通信に失敗");
  expect(screen.getByText("未着手", { selector: "span" })).toBeTruthy();
  expect((screen.getByRole("button", { name: "完了にする" }) as HTMLButtonElement).disabled).toBe(false);
});

it("削除は確認後に実行し、キャンセルでは実行しない", async () => {
  vi.mocked(deleteTask).mockResolvedValue({ ok: true });
  render(<TaskManager {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "削除" }));
  expect(deleteTask).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "削除をキャンセル" }));
  expect(screen.queryByRole("button", { name: "削除を確定" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "削除" }));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "削除を確定" })); });
  expect(deleteTask).toHaveBeenCalledWith(task.id);
  expect(screen.getByRole("status").textContent).toContain("削除しました");
});

it("関連企業へのリンクと、空の検索結果を表示する", () => {
  const { rerender } = render(<TaskManager {...props} />);
  const card = screen.getByRole("article", { name: task.title });
  expect(within(card).getByRole("link", { name: "関連企業: 企業A" }).getAttribute("href")).toBe(`/tasks?company=${props.companies[0].id}`);
  rerender(<TaskManager {...props} tasks={[]} filtered />);
  expect(screen.getByText("条件に一致するタスクはありません。")).toBeTruthy();
});
