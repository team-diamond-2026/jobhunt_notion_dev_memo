import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { after, afterEach, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const migrations = new URL("../../supabase/migrations/", import.meta.url);
const accessFile = "20261128063000_selection_company_access.sql";
const owner = "00000000-0000-0000-0000-000000000101";
const otherUser = "00000000-0000-0000-0000-000000000102";
const company = "00000000-0000-0000-0000-000000000111";
const boardSelect = `
  select id, company_name, industry, motivation_level, memo, selection_status, updated_at::text
  from public.companies where user_id = $1 order by updated_at desc
`;
const boardUpdate = `
  update public.companies set selection_status = $1
  where id = $2 and user_id = $3 and selection_status = $4 and updated_at = $5
  returning id, selection_status, updated_at::text
`;
let accessMigration;

async function asUser(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("set role authenticated");
}

before(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    create table auth.users (
      id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now()
    );
  `);
  const files = (await readdir(migrations)).filter((name) => name.endsWith(".sql") && name < accessFile).sort();
  for (const name of files) {
    const sql = await readFile(new URL(name, migrations), "utf8");
    await db.exec(sql.replace('create extension if not exists "pgcrypto";', ""));
  }
  await db.query("insert into auth.users (id) values ($1), ($2)", [owner, otherUser]);
  await db.query(`
    insert into public.companies (id, user_id, company_name, memo, updated_at)
    values ($1, $2, '検証用企業', '元のメモ', '2020-01-01')
  `, [company, owner]);

  await asUser(owner);
  await assert.rejects(db.query(boardSelect, [owner]), { code: "42501" });
  await assert.rejects(db.query(boardUpdate, ["応募済み", company, owner, "未応募", "2020-01-01"]), { code: "42501" });
  await db.exec("reset role");
  accessMigration = await readFile(new URL(accessFile, migrations), "utf8");
  await db.exec(accessMigration);
  await db.exec(accessMigration);
});

afterEach(() => db.exec("reset role"));
after(() => db.close());

test("selection board grants, RLS, status constraint and timestamp trigger pass the deployment check", async () => {
  const sql = await readFile(new URL("../../supabase/checks/selection_board_access.sql", import.meta.url), "utf8");
  const { rows } = await db.query(sql);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.filter(({ ok }) => !ok), []);

  await assert.rejects(db.transaction(async (transaction) => {
    await transaction.exec("alter table public.workspaces disable row level security");
    await transaction.exec(accessMigration);
  }), /enable RLS before granting selection access/);
});

test("an owner can move and reload a card, and a stale move does not overwrite the new status", async () => {
  await asUser(owner);
  const initial = (await db.query(boardSelect, [owner])).rows[0];
  assert.equal(initial.selection_status, "未応募");
  const firstMove = await db.query(boardUpdate, ["応募済み", company, owner, initial.selection_status, initial.updated_at]);
  assert.equal(firstMove.rows[0].selection_status, "応募済み");
  assert.notEqual(firstMove.rows[0].updated_at, initial.updated_at);
  const staleMove = await db.query(boardUpdate, ["内定", company, owner, initial.selection_status, initial.updated_at]);
  assert.deepEqual(staleMove.rows, []);
  const reloaded = (await db.query(boardSelect, [owner])).rows[0];
  assert.equal(reloaded.selection_status, "応募済み");
  assert.equal(reloaded.memo, initial.memo);
});

test("the company forms can create and edit owned records without access to ownership or timestamp columns for writing", async () => {
  await asUser(owner);
  const created = await db.query(`
    insert into public.companies (user_id, company_name, industry_category, industry, motivation_level, selection_status, memo)
    values ($1, 'フォーム検証用', 'IT・通信', 'IT', 3, '未応募', '作成') returning id
  `, [owner]);
  const id = created.rows[0].id;
  const edited = await db.query(`
    update public.companies set company_name = '更新後', industry_category = 'IT・通信',
      industry = 'IT', motivation_level = 4, selection_status = '書類選考中', memo = '更新'
    where id = $1 returning id
  `, [id]);
  assert.equal(edited.rows[0].id, id);
  const detail = (await db.query("select * from public.companies where id = $1", [id])).rows[0];
  assert.equal(detail.selection_status, "書類選考中");
  assert.equal(detail.memo, "更新");
  await assert.rejects(db.query("update public.companies set updated_at = now() where id = $1", [id]), { code: "42501" });
  await assert.rejects(db.query("update public.companies set user_id = $1 where id = $2", [otherUser, id]), { code: "42501" });
});

test("other users and anonymous visitors cannot read or move a company card", async () => {
  await asUser(otherUser);
  assert.deepEqual((await db.query("select id from public.companies where id = $1", [company])).rows, []);
  assert.deepEqual((await db.query("update public.companies set selection_status = '内定' where id = $1 returning id", [company])).rows, []);
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select id from public.companies"), { code: "42501" });
});
