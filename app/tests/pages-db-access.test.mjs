import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, afterEach, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const readSql = (file) => readFile(new URL(`../../supabase/migrations/${file}`, import.meta.url), "utf8");
let workspace, otherWorkspace, legacyPage, page;

async function asUser(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("set role authenticated");
}

before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now());`);
  await db.exec((await readSql("202606270001_mvp_schema_and_rls.sql")).replace('create extension if not exists "pgcrypto";', ""));
  await db.query("insert into auth.users(id) values ($1), ($2)", [owner, other]);
  workspace = (await db.query("select id from public.workspaces where user_id=$1", [owner])).rows[0].id;
  otherWorkspace = (await db.query("select id from public.workspaces where user_id=$1", [other])).rows[0].id;
  legacyPage = (await db.query("insert into public.pages(workspace_id,title,icon) values ($1,$2,'memo') returning id", [workspace, "a".repeat(201)])).rows[0].id;
  await db.query("insert into public.page_blocks(page_id,content) values ($1, $2)", [legacyPage, { text: "既存ブロック" }]);
  const migration = await readSql("20261128060000_page_content_access.sql");
  await db.exec(migration);
  await db.exec(migration);
  await asUser(owner);
  page = (await db.query("insert into public.pages(workspace_id,title,content,template_key) values ($1,'企業研究','- [ ] 調べる','company-research') returning id", [workspace])).rows[0].id;
  await db.exec("reset role");
});
afterEach(() => db.exec("reset role"));
after(() => db.close());

test("migration can be repeated without changing legacy pages, blocks or ownership", async () => {
  const saved = (await db.query("select workspace_id,title,icon,content from public.pages where id=$1", [legacyPage])).rows[0];
  assert.deepEqual(saved, { workspace_id: workspace, title: "a".repeat(201), icon: "memo", content: "" });
  assert.deepEqual((await db.query("select content from public.page_blocks where page_id=$1", [legacyPage])).rows, [{ content: { text: "既存ブロック" } }]);
});

test("owner can read and edit title, Markdown and checks, with DB-managed timestamps", async () => {
  await asUser(owner);
  assert.deepEqual((await db.query("select id from public.workspaces")).rows, [{ id: workspace }]);
  const updated = (await db.query("update public.pages set title='編集済み',content='## 準備\n- [x] 調べる' where id=$1 returning title,content,updated_at", [page])).rows[0];
  assert.equal(updated.title, "編集済み");
  assert.equal(updated.content, "## 準備\n- [x] 調べる");
  assert.ok(updated.updated_at.getTime() >= Date.now() - 5000);
});

test("other users cannot read, update or insert into the owner's workspace", async () => {
  await asUser(other);
  assert.deepEqual((await db.query("select id from public.pages where id=$1", [page])).rows, []);
  assert.deepEqual((await db.query("update public.pages set title='不正' where id=$1 returning id", [page])).rows, []);
  await assert.rejects(db.query("insert into public.pages(workspace_id,title) values ($1,'不正')", [workspace]), { code: "42501" });
});

test("ownership, metadata, deletion and anonymous access remain restricted", async () => {
  await asUser(owner);
  for (const statement of [
    ["update public.pages set workspace_id=$1 where id=$2", [otherWorkspace, page]],
    ["update public.pages set updated_at=now() where id=$1", [page]],
    ["update public.pages set template_key='self-analysis' where id=$1", [page]],
    ["delete from public.pages where id=$1", [page]],
  ]) await assert.rejects(db.query(...statement), { code: "42501" });
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select id from public.pages"), { code: "42501" });
  await assert.rejects(db.query("insert into public.pages(workspace_id,title) values ($1,'匿名')", [workspace]), { code: "42501" });
});

test("DB constraints enforce title, content and template limits for direct API writes", async () => {
  await asUser(owner);
  for (const [title, content, template] of [["   ", "", null], ["a".repeat(201), "", null], ["本文超過", "a".repeat(50001), null], ["不正テンプレート", "", "unknown"]]) {
    await assert.rejects(db.query("insert into public.pages(workspace_id,title,content,template_key) values ($1,$2,$3,$4)", [workspace, title, content, template]), { code: "23514" });
  }
  await assert.rejects(db.query("update public.pages set content='新しい本文' where id=$1", [legacyPage]), { code: "23514" });
  await db.query("update public.pages set title='旧ページの修正',content='' where id=$1", [legacyPage]);
});
