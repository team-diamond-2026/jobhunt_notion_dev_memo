import { expect, test } from "@playwright/test";

const documentId = "00000000-0000-0000-0000-000000000061";
const fakeApi = "http://127.0.0.1:54329";
const recordLabel = "現在の版を提出済みとして記録";

test.beforeEach(async ({ context, request }) => {
  await request.post(`${fakeApi}/test/reset`);
  await request.post(`${fakeApi}/test/es-setup`);
  const userId = "00000000-0000-0000-0000-000000000001";
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, role: "authenticated", aud: "authenticated", exp: expires_at })}.test-signature`;
  const session = { access_token, refresh_token: "test-refresh", expires_at, expires_in: 3600, token_type: "bearer", user: { id: userId } };
  await context.addCookies([{ name: "sb-127-auth-token", value: `base64-${encode(session)}`, domain: "127.0.0.1", path: "/" }]);
});

test("提出を記録・再読込し、編集後の本文を提出版と比較できる", async ({ page }) => {
  await page.goto(`/es/${documentId}`);
  await expect(page.getByText("提出版はまだありません。")).toBeVisible();
  await page.getByLabel("提出日時（日本時間・必須）").fill("2026-11-28T12:30:00");
  await page.getByRole("button", { name: recordLabel }).click();
  await expect(page.getByRole("status")).toHaveText("提出版を記録しました。");
  await page.reload();
  const history = page.getByRole("region", { name: "提出版の履歴" });
  await expect(history.getByText("現在の本文と同じ")).toBeVisible();
  await page.getByRole("link", { name: "編集", exact: true }).click();
  const edited = `編集後の本文\n${"LongWord".repeat(40)}`;
  await page.getByLabel("本文", { exact: true }).fill(edited);
  await page.getByRole("button", { name: "変更を保存", exact: true }).click();
  await expect(page).toHaveURL(/saved=updated/);
  await page.reload();
  await expect(history.getByText("現在の本文と異なります")).toBeVisible();
  await history.locator("summary").click();
  const submitted = history.locator("section").filter({ has: page.getByRole("heading", { name: "提出済み v1", exact: true }) });
  const current = history.locator("section").filter({ has: page.getByRole("heading", { name: "現在 v2", exact: true }) });
  await expect(submitted.getByText("提出する本文\nチーム開発の経験。", { exact: true })).toBeVisible();
  await expect(current.getByText(edited, { exact: true })).toBeVisible();
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: test.info().project.name === "mobile" ? 375 : 1280, height: 900 });
  await page.screenshot({ path: test.info().outputPath("es-submission-history.png"), fullPage: true });

  // Input order differs from submission chronology.
  await page.getByLabel("提出日時（日本時間・必須）").fill("2026-11-27T09:00:00");
  await page.getByRole("button", { name: recordLabel }).click();
  await expect(history.locator("summary")).toHaveCount(2);
  await expect(history.locator("summary").first()).toContainText("提出版 v1");
  await expect(history.locator("summary").last()).toContainText("提出版 v2");
});

test("保存失敗では日時を保持して再試行でき、古い版の記録を拒否する", async ({ page, request, context }) => {
  await page.goto(`/es/${documentId}`);
  await page.getByLabel("提出日時（日本時間・必須）").fill("2026-11-28T12:30:00");
  await request.post(`${fakeApi}/test/fail-next-save`);
  await page.getByRole("button", { name: recordLabel }).click();
  await expect(page.getByRole("alert").filter({ hasText: "提出版を保存できませんでした" })).toBeVisible();
  await expect(page.getByLabel("提出日時（日本時間・必須）")).toHaveValue("2026-11-28T12:30");
  await page.getByRole("button", { name: recordLabel }).click();
  await expect(page.getByRole("status")).toHaveText("提出版を記録しました。");

  const editor = await context.newPage();
  await editor.goto(`/es/${documentId}/edit`);
  await editor.getByLabel("本文", { exact: true }).fill("別タブで編集した本文");
  await editor.getByRole("button", { name: "変更を保存", exact: true }).click();
  await expect(editor).toHaveURL(/saved=updated/);
  await editor.close();
  await page.getByLabel("提出日時（日本時間・必須）").fill("2026-11-28T13:00:00");
  await page.getByRole("button", { name: recordLabel }).click();
  await expect(page.getByRole("alert").filter({ hasText: "ESが更新されています" })).toBeVisible();
  await expect(page.locator("#submission-history summary")).toHaveCount(1);
});

test("履歴取得エラーを空の履歴と区別し、空本文の記録を防ぐ", async ({ page, request }) => {
  await page.goto(`/es/${documentId}/edit`);
  await page.getByLabel("本文", { exact: true }).fill("");
  await page.getByRole("button", { name: "変更を保存", exact: true }).click();
  await expect(page.getByRole("button", { name: recordLabel })).toBeDisabled();
  await request.post(`${fakeApi}/test/fail-history`);
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "提出版の履歴を取得できませんでした" })).toBeVisible();
  await expect(page.getByText("提出版はまだありません。")).toHaveCount(0);
});
