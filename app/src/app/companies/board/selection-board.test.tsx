// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SelectionCompany } from "../../../lib/selection-status";
import { readSelectionBoard, updateSelectionStatus } from "./actions";
import { SelectionBoard } from "./selection-board";

vi.mock("./actions", () => ({ readSelectionBoard: vi.fn(), updateSelectionStatus: vi.fn() }));

const companies: SelectionCompany[] = [{
  id: "00000000-0000-0000-0000-000000000047",
  company_name: "サンプル企業",
  industry: "IT",
  motivation_level: 5,
  selection_status: "応募済み",
  updated_at: "2026-11-21T00:00:00.000Z",
}];

function dragTo(status: string) {
  const card = screen.getByRole("article", { name: "サンプル企業" });
  const destination = screen.getByRole("region", { name: status });
  const dataTransfer = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
  fireEvent.dragStart(card, { dataTransfer });
  fireEvent.dragOver(destination, { dataTransfer });
  return { card, destination, dataTransfer };
}

describe("SelectionBoard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(readSelectionBoard).mockResolvedValue({ ok: true, companies });
  });
  afterEach(cleanup);

  it("空の列を含めて9ステータスを表示する", () => {
    render(<SelectionBoard companies={[]} />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(9);
    expect(screen.getByText(/まだ企業が登録されていません/)).toBeTruthy();
  });

  it("ドラッグ先を強調し、ドロップで空の列へ移動して保存する", async () => {
    let complete!: (value: { ok: true }) => void;
    vi.mocked(updateSelectionStatus).mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    const { rerender } = render(<SelectionBoard companies={companies} />);
    const { destination, dataTransfer } = dragTo("一次面接");
    expect(destination.className).toContain("border-blue-500");
    fireEvent.drop(destination, { dataTransfer });

    expect(updateSelectionStatus).toHaveBeenCalledWith(companies[0].id, "一次面接", companies[0].selection_status, companies[0].updated_at);
    expect(within(destination).getByRole("article")).toBeTruthy();
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(true);
    expect(destination.className).not.toContain("border-blue-500");

    await act(async () => {
      // Server Actionによる再検証後のpropsを再現する。
      rerender(<SelectionBoard companies={[{ ...companies[0], selection_status: "一次面接" }]} />);
      complete({ ok: true });
    });
    expect(within(destination).getByRole("article")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("移動しました");
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(false);
  });

  it("保存失敗時に元の列へ戻し、再試行できる", async () => {
    vi.mocked(updateSelectionStatus).mockResolvedValue({ ok: false, error: "保存失敗" });
    render(<SelectionBoard companies={companies} />);
    const { destination, dataTransfer } = dragTo("内定");
    await act(async () => { fireEvent.drop(destination, { dataTransfer }); });
    expect(screen.getByRole("alert").textContent).toContain("保存失敗");
    expect(within(screen.getByRole("region", { name: "応募済み" })).getByRole("article")).toBeTruthy();
    expect(within(destination).queryByRole("article")).toBeNull();
    expect(readSelectionBoard).toHaveBeenCalledOnce();
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(false);
  });

  it("保存中の追加操作を止めて二重更新を防ぐ", async () => {
    let complete!: (value: { ok: false; error: string }) => void;
    vi.mocked(updateSelectionStatus).mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    render(<SelectionBoard companies={companies} />);
    fireEvent.change(screen.getByLabelText("移動先"), { target: { value: "一次面接" } });
    fireEvent.change(screen.getByLabelText("移動先"), { target: { value: "内定" } });
    expect(updateSelectionStatus).toHaveBeenCalledTimes(1);
    await act(async () => { complete({ ok: false, error: "保存失敗" }); });
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(false);
    expect(document.activeElement).toBe(screen.getByLabelText("移動先"));
  });

  it("再検証で取得した企業データをボードに反映する", () => {
    const { rerender } = render(<SelectionBoard companies={companies} />);
    rerender(<SelectionBoard companies={[{ ...companies[0], selection_status: "内定" }]} />);
    expect(within(screen.getByRole("region", { name: "内定" })).getByRole("article")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "応募済み" })).queryByRole("article")).toBeNull();
  });

  it("保存応答が失われても、再取得で移動を確認して次の操作に最新の更新日時を使う", async () => {
    const updatedCompany = { ...companies[0], selection_status: "一次面接", updated_at: "2026-11-21T00:01:00.000Z" };
    vi.mocked(updateSelectionStatus).mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ ok: true });
    let complete!: (value: Awaited<ReturnType<typeof readSelectionBoard>>) => void;
    vi.mocked(readSelectionBoard).mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));

    render(<SelectionBoard companies={companies} />);
    await act(async () => { fireEvent.change(screen.getByRole("combobox"), { target: { value: "一次面接" } }); });
    expect(screen.getByRole("status").textContent).toContain("最新の選考状況を確認中");
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(true);
    await act(async () => { complete({ ok: true, companies: [updatedCompany] }); });

    expect(within(screen.getByRole("region", { name: "一次面接" })).getByRole("article")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("一次面接になっていることを確認しました");
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(false);
    expect(updateSelectionStatus).toHaveBeenCalledOnce();
    await act(async () => { fireEvent.change(screen.getByRole("combobox"), { target: { value: "内定" } }); });
    expect(updateSelectionStatus).toHaveBeenLastCalledWith(updatedCompany.id, "内定", "一次面接", updatedCompany.updated_at);
  });

  it("再取得で移動が確認できなければDBの現在値を表示して操作を再開する", async () => {
    vi.mocked(updateSelectionStatus).mockResolvedValue({ ok: false, outcomeUnknown: true });
    render(<SelectionBoard companies={companies} />);
    await act(async () => { fireEvent.change(screen.getByRole("combobox"), { target: { value: "内定" } }); });

    expect(screen.getByRole("alert").textContent).toContain("最新の選考状況を表示しました");
    expect(within(screen.getByRole("region", { name: "応募済み" })).getByRole("article")).toBeTruthy();
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(false);
    expect(updateSelectionStatus).toHaveBeenCalledOnce();
  });

  it("競合時は再取得した状態を表示し、その後のサーバー再検証も反映する", async () => {
    const updatedCompany = { ...companies[0], selection_status: "一次面接" };
    vi.mocked(updateSelectionStatus).mockResolvedValue({ ok: false, error: "別の画面で更新されました" });
    vi.mocked(readSelectionBoard).mockResolvedValue({ ok: true, companies: [updatedCompany] });
    const { rerender } = render(<SelectionBoard companies={companies} />);
    await act(async () => { fireEvent.change(screen.getByRole("combobox"), { target: { value: "内定" } }); });

    expect(screen.getByRole("alert").textContent).toContain("別の画面");
    expect(within(screen.getByRole("region", { name: "一次面接" })).getByRole("article")).toBeTruthy();
    expect(updateSelectionStatus).toHaveBeenCalledOnce();
    rerender(<SelectionBoard companies={[{ ...updatedCompany, selection_status: "最終面接" }]} />);
    expect(within(screen.getByRole("region", { name: "最終面接" })).getByRole("article")).toBeTruthy();
  });

  it("通信断後の再取得にも失敗した場合は再読込まで移動を止める", async () => {
    vi.mocked(updateSelectionStatus).mockRejectedValue(new Error("network"));
    vi.mocked(readSelectionBoard).mockRejectedValue(new Error("network"));
    render(<SelectionBoard companies={companies} />);
    await act(async () => { fireEvent.change(screen.getByRole("combobox"), { target: { value: "内定" } }); });
    expect(readSelectionBoard).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert").textContent).toContain("最新の選考状況を確認できませんでした");
    expect(within(screen.getByRole("region", { name: "応募済み" })).getByRole("article")).toBeTruthy();
    const reloadButton = screen.getByRole("button", { name: "ボードを再読み込み" });
    expect(document.activeElement).toBe(reloadButton);
    expect(screen.getByRole<HTMLSelectElement>("combobox").disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "一次面接" } });
    expect(updateSelectionStatus).toHaveBeenCalledTimes(1);
  });

  it("移動先セレクトでも同じ保存処理を使う", async () => {
    vi.mocked(updateSelectionStatus).mockResolvedValue({ ok: false, error: "保存失敗" });
    render(<SelectionBoard companies={companies} />);
    await act(async () => { fireEvent.change(screen.getByLabelText("移動先"), { target: { value: "最終面接" } }); });
    expect(updateSelectionStatus).toHaveBeenCalledWith(companies[0].id, "最終面接", companies[0].selection_status, companies[0].updated_at);
  });

  it("同じ列へのドロップでは更新しない", () => {
    render(<SelectionBoard companies={companies} />);
    const { destination, dataTransfer } = dragTo("応募済み");
    fireEvent.drop(destination, { dataTransfer });
    expect(updateSelectionStatus).not.toHaveBeenCalled();
  });

  it("前の段階へのドロップや選択を禁止する", () => {
    render(<SelectionBoard companies={[{ ...companies[0], selection_status: "最終面接" }]} />);
    const { destination, dataTransfer } = dragTo("一次面接");
    expect(destination.className).not.toContain("border-blue-500");
    expect(screen.getByRole<HTMLOptionElement>("option", { name: "一次面接" }).disabled).toBe(true);
    fireEvent.drop(destination, { dataTransfer });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "一次面接" } });
    expect(updateSelectionStatus).not.toHaveBeenCalled();
  });

  it("ドラッグをキャンセルすると強調表示を解除し、保存しない", () => {
    render(<SelectionBoard companies={companies} />);
    const { card, destination } = dragTo("内定");
    fireEvent.dragEnd(card);
    expect(destination.className).not.toContain("border-blue-500");
    expect(updateSelectionStatus).not.toHaveBeenCalled();
  });

  it("ボード外からのドロップでは保存しない", () => {
    render(<SelectionBoard companies={companies} />);
    fireEvent.drop(screen.getByRole("region", { name: "内定" }));
    expect(updateSelectionStatus).not.toHaveBeenCalled();
  });

  it("既存の未定義ステータスも非表示にせず、標準ステータスへ変更できる", async () => {
    vi.mocked(updateSelectionStatus).mockResolvedValue({ ok: false, error: "保存失敗" });
    render(<SelectionBoard companies={[{ ...companies[0], selection_status: "書類選考" }]} />);
    expect(within(screen.getByRole("region", { name: "未応募" })).getByRole("article")).toBeTruthy();
    await act(async () => { fireEvent.change(screen.getByRole("combobox"), { target: { value: "一次面接" } }); });
    expect(updateSelectionStatus).toHaveBeenCalledWith(companies[0].id, "一次面接", "書類選考", companies[0].updated_at);
  });
});
