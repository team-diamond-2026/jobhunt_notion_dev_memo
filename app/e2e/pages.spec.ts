import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:54329";
test.beforeEach(async ({ context, request }) => {
  await request.post(`${api}/test/reset`);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const user = { id: "00000000-0000-0000-0000-000000000001" };
  const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, role: "authenticated", aud: "authenticated", exp })}.test-signature`;
  const session = { access_token, refresh_token: "test-refresh", expires_at: exp, expires_in: 3600, token_type: "bearer", user };
  await context.addCookies([{ name: "sb-127-auth-token", value: `base64-${encode(session)}`, domain: "127.0.0.1", path: "/" }]);
});

test("テンプレートから作成し、詳細の再読み込みとチェック状態の編集保存ができる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/pages");
  await expect(page.getByText("まだページがありません。", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "ページを新規作成", exact: true }).click();
  await page.getByRole("link", { name: "企業研究", exact: true }).click();
  await expect(page.getByLabel("タイトル（必須）")).toHaveValue("企業研究メモ");
  await page.getByLabel("タイトル（必須）").fill("企業Aの研究");
  await page.getByRole("checkbox", { name: "採用情報を確認する" }).check();
  await page.getByRole("button", { name: "ページを作成", exact: true }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("企業Aの研究");
  await expect(page.getByRole("checkbox", { name: "採用情報を確認する" })).toBeChecked();
  await page.getByRole("link", { name: "ページを編集", exact: true }).click();
  await page.getByLabel("タイトル（必須）").fill("企業Aの研究・編集後");
  await page.getByRole("checkbox", { name: "採用情報を確認する" }).uncheck();
  await page.getByRole("button", { name: "変更を保存", exact: true }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("企業Aの研究・編集後");
  await expect(page.getByRole("checkbox", { name: "採用情報を確認する" })).not.toBeChecked();
  await page.getByRole("link", { name: "ページ一覧", exact: true }).click();
  await expect(page.getByRole("link", { name: "企業Aの研究・編集後", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("ES下書きの保存失敗でも入力を保持し、4画面幅で再試行できる", async ({ page, request }) => {
  await page.goto("/pages/new?template=es-self-pr");
  await expect(page.getByLabel("タイトル（必須）")).toHaveValue("自己PRの下書き");
  const content = `## 長い本文\n${"https://example.test/".repeat(20)}\n- [ ] 確認する`;
  await page.getByLabel("本文", { exact: true }).fill(content);
  await page.getByRole("checkbox", { name: "確認する", exact: true }).check();
  await request.post(`${api}/test/fail-next-save`);
  await page.getByRole("button", { name: "ページを作成", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "保存できませんでした" })).toBeVisible();
  await expect(page.getByLabel("本文", { exact: true })).toHaveValue(content.replace("[ ]", "[x]"));
  await expect(page.getByLabel("タイトル（必須）")).toHaveValue("自己PRの下書き");
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath("page-editor.png"), fullPage: true });
  await page.getByRole("button", { name: "ページを作成", exact: true }).click();
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("checkbox", { name: "確認する", exact: true })).toBeChecked();
});

test("未ログインの一覧・作成・詳細・編集はログインへ戻る", async ({ page, context }) => {
  await context.clearCookies();
  const id = "00000000-0000-0000-0000-000000000021";
  for (const path of ["/pages", "/pages/new", `/pages/${id}`, `/pages/${id}/edit`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});
