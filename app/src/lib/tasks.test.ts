import { describe, expect, it } from "vitest";
import { deadlineLabel, isDateOnly, sortTasks, summarizeTasks, todayInJapan, type Task } from "./tasks";

const task = (id: string, fields: Partial<Task> = {}): Task => ({
  id, title: id, description: null, due_date: null, status: "todo", priority: "medium",
  related_company_id: null, created_at: "2026-11-01T00:00:00Z", ...fields,
});

describe("task deadlines and summary", () => {
  it.each(["2026-02-29", "2026-02-30", "2026-13-01", "2026-1-01", "not-a-date", "0000-01-01"])("実在しない日付を拒否する: %s", (date) => {
    expect(isDateOnly(date)).toBe(false);
  });
  it.each(["2028-02-29", "2026-11-28", "0001-01-01", "9999-12-31"])("正しい日付を受け入れる: %s", (date) => {
    expect(isDateOnly(date)).toBe(true);
  });
  it("UTCの日付境界でも日本時間の今日を返す", () => {
    expect(todayInJapan(new Date("2026-11-27T15:00:00Z"))).toBe("2026-11-28");
    expect(todayInJapan(new Date("2026-11-27T14:59:59Z"))).toBe("2026-11-27");
  });
  it("未完了・期限・優先度の順で並べ、期限なしと完了を後ろに置く", () => {
    const tasks = [
      task("done", { status: "done", due_date: "2026-01-01" }),
      task("no-date", { priority: "high" }),
      task("low", { due_date: "2026-11-28", priority: "low" }),
      task("high", { due_date: "2026-11-28", priority: "high" }),
      task("overdue", { due_date: "2026-11-27" }),
    ];
    expect(sortTasks(tasks).map((item) => item.id)).toEqual(["overdue", "high", "low", "no-date", "done"]);
    expect(tasks[0].id).toBe("done");
  });
  it("完了を件数と直近タスクから除き、未完了の期限なしは数える", () => {
    const result = summarizeTasks([
      task("done", { status: "done", due_date: "2026-11-20" }),
      task("overdue", { due_date: "2026-11-27" }),
      task("today", { due_date: "2026-11-28", status: "doing" }),
      ...Array.from({ length: 6 }, (_, index) => task(`undated-${index}`)),
    ], "2026-11-28");
    expect(result).toMatchObject({ pendingCount: 8, overdueCount: 1, dueTodayCount: 1 });
    expect(result.upcoming).toHaveLength(5);
    expect(result.upcoming.slice(0, 2).map((item) => item.id)).toEqual(["overdue", "today"]);
  });
  it("期限なし・今日・期限超過を表示し、完了には期限超過と表示しない", () => {
    expect(deadlineLabel(task("a"), "2026-11-28")).toBe("期限なし");
    expect(deadlineLabel(task("a", { due_date: "2026-11-28" }), "2026-11-28")).toBe("今日が期限: 2026/11/28");
    expect(deadlineLabel(task("a", { due_date: "2026-11-27" }), "2026-11-28")).toBe("期限超過: 2026/11/27");
    expect(deadlineLabel(task("a", { due_date: "2026-11-27", status: "done" }), "2026-11-28")).toBe("期限: 2026/11/27");
  });
});
