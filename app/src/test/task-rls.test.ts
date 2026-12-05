import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const company = "00000000-0000-0000-0000-000000000011";
const otherCompany = "00000000-0000-0000-0000-000000000012";
let db: PGlite;
let workspace: string;
let otherWorkspace: string;
async function asUser(id: string) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("set role authenticated");
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now());`);
  const baseline = await readFile(new URL("../../../supabase/migrations/202606270001_mvp_schema_and_rls.sql", import.meta.url), "utf8");
  await db.exec(baseline.replace('create extension if not exists "pgcrypto";', ""));
  await db.exec("grant all on all tables in schema public to authenticated");
  await db.query("insert into auth.users(id) values ($1),($2)", [owner, other]);
  await db.query("insert into companies(id,user_id,company_name) values ($1,$2,'自分'),($3,$4,'他人')", [company, owner, otherCompany, other]);
  workspace = (await db.query<{ id: string }>("select id from workspaces where user_id=$1", [owner])).rows[0].id;
  otherWorkspace = (await db.query<{ id: string }>("select id from workspaces where user_id=$1", [other])).rows[0].id;
  const sql = await readFile(new URL("../../../supabase/migrations/202611280001_task_management_access.sql", import.meta.url), "utf8");
  await db.exec(sql); await db.exec(sql);
}, 30_000);
afterAll(async () => { await db?.close(); });

it("既存データ形式で保存でき、他人のワークスペースや企業への直接API操作を拒否する", async () => {
  await asUser(owner);
  await expect(db.query("insert into tasks(workspace_id,title) values($1,'bad')", [otherWorkspace])).rejects.toThrow(/row-level security/);
  await expect(db.query("insert into tasks(workspace_id,title,related_company_id) values($1,'bad',$2)", [workspace, otherCompany])).rejects.toThrow(/row-level security/);
  const { rows } = await db.query<{ id: string }>("insert into tasks(workspace_id,title,related_company_id,due_date,status) values($1,'ES',$2,'2026-11-28T23:59:59+09:00','doing') returning id", [workspace, company]);
  const id = rows[0].id;
  await expect(db.query("update tasks set related_company_id=$1 where id=$2", [otherCompany, id])).rejects.toThrow(/row-level security/);
  await asUser(other);
  expect((await db.query("select id from tasks where id=$1", [id])).rows).toHaveLength(0);
  expect((await db.query("update tasks set status='done' where id=$1 returning id", [id])).rows).toHaveLength(0);
  expect((await db.query("delete from tasks where id=$1 returning id", [id])).rows).toHaveLength(0);
  await asUser(owner);
  expect((await db.query("update tasks set status='done' where id=$1 returning id", [id])).rows).toHaveLength(1);
  await db.query("delete from companies where id=$1", [company]);
  expect((await db.query<{ related_company_id: null }>("select related_company_id from tasks where id=$1", [id])).rows[0].related_company_id).toBeNull();
  expect((await db.query("delete from tasks where id=$1 returning id", [id])).rows).toHaveLength(1);
});

it("匿名の読み書きを拒否する", async () => {
  await db.exec("reset role; set role anon");
  await expect(db.query("select * from tasks")).rejects.toThrow(/permission denied/);
  await expect(db.query("insert into tasks(workspace_id,title) values($1,'bad')", [workspace])).rejects.toThrow(/permission denied/);
});
