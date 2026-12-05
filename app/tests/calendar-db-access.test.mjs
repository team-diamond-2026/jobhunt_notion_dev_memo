import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, afterEach, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const owner = "00000000-0000-0000-0000-000000000001";
const otherUser = "00000000-0000-0000-0000-000000000002";
const company = "00000000-0000-0000-0000-000000000003";
const migrationFile = "../../supabase/migrations/20261128053000_calendar_authenticated_access.sql";
const readSql = (path) => readFile(new URL(path, import.meta.url), "utf8");
let migration;
let workspace;
let existingEvent;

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
  const baseline = await readSql("../../supabase/migrations/202606270001_mvp_schema_and_rls.sql");
  await db.exec(baseline.replace('create extension if not exists "pgcrypto";', ""));
  await db.query("insert into auth.users (id) values ($1), ($2)", [owner, otherUser]);
  await db.query("insert into public.companies (id, user_id, company_name) values ($1, $2, 'サンプル企業')", [company, owner]);
  const ownerWorkspace = await db.query("select id from public.workspaces where user_id = $1", [owner]);
  workspace = ownerWorkspace.rows[0].id;
  const seed = await db.query(`
    insert into public.events (workspace_id, title, event_type, start_at)
    values ($1, '既存の予定', 'interview', '2026-11-28T09:00+09:00')
    returning id
  `, [workspace]);
  existingEvent = seed.rows[0].id;

  await asUser(owner);
  for (const table of ["events", "workspaces", "companies"]) {
    await assert.rejects(db.query(`select id from public.${table}`), { code: "42501" });
  }
  await db.exec("reset role");
  migration = await readSql(migrationFile);
  await db.exec(migration);
  await db.exec(migration);
});

afterEach(() => db.exec("reset role"));
after(() => db.close());

test("calendar deployment checks pass after applying the grants twice, preserving existing events", async () => {
  const check = await readSql("../../supabase/checks/calendar_access.sql");
  const { rows } = await db.query(check);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.filter(({ ok }) => !ok), []);

  await asUser(owner);
  const saved = await db.query("select title from public.events where id = $1", [existingEvent]);
  assert.deepEqual(saved.rows, [{ title: "既存の予定" }]);
});

test("calendar owner can choose a company, create, change, re-read and delete an event", async () => {
  await asUser(owner);
  const workspaces = await db.query("select id from public.workspaces where user_id = $1 order by created_at limit 1", [owner]);
  assert.deepEqual(workspaces.rows, [{ id: workspace }]);
  const companies = await db.query("select id, company_name from public.companies where user_id = $1 order by company_name", [owner]);
  assert.deepEqual(companies.rows, [{ id: company, company_name: "サンプル企業" }]);

  const created = await db.query(`
    insert into public.events (workspace_id, title, event_type, start_at, end_at, related_company_id)
    values ($1, '説明会', 'briefing', '2026-11-28T10:00+09:00', '2026-11-28T11:00+09:00', $2)
    returning id, start_at
  `, [workspace, company]);
  const event = created.rows[0].id;
  assert.equal(created.rows[0].start_at.toISOString(), "2026-11-28T01:00:00.000Z");

  const edited = await db.query(`
    update public.events set title = '面接', event_type = 'interview',
      start_at = '2026-11-29T13:00+09:00', end_at = null, related_company_id = null
    where id = $1
    returning id, start_at
  `, [event]);
  assert.equal(edited.rows[0].start_at.toISOString(), "2026-11-29T04:00:00.000Z");
  const latest = await db.query("select title, event_type, end_at, related_company_id from public.events where id = $1", [event]);
  assert.deepEqual(latest.rows, [{ title: "面接", event_type: "interview", end_at: null, related_company_id: null }]);
  await db.query("delete from public.events where id = $1", [event]);
  assert.deepEqual((await db.query("select id from public.events where id = $1", [event])).rows, []);
});

test("other users and anonymous visitors cannot access existing events", async () => {
  await asUser(otherUser);
  assert.deepEqual((await db.query("select id from public.events where id = $1", [existingEvent])).rows, []);
  const updated = await db.query("update public.events set title = '変更' where id = $1 returning id", [existingEvent]);
  assert.deepEqual(updated.rows, []);
  const removed = await db.query("delete from public.events where id = $1 returning id", [existingEvent]);
  assert.deepEqual(removed.rows, []);
  await assert.rejects(db.query(`
    insert into public.events (workspace_id, title, event_type, start_at)
    values ($1, '面接', 'interview', '2026-11-29T13:00+09:00')
  `, [workspace]), { code: "42501", message: /row-level security/ });

  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select id from public.events"), { code: "42501" });
});

test("calendar permissions require RLS, and allow only the workspace creation fallback and event input columns", async () => {
  await assert.rejects(db.transaction(async (transaction) => {
    await transaction.exec("alter table public.events disable row level security");
    await transaction.exec(migration);
  }), /enable RLS before granting calendar access/);

  await asUser(owner);
  const createdWorkspace = await db.query("insert into public.workspaces (user_id, name) values ($1, 'Default workspace') returning id", [owner]);
  assert.equal(createdWorkspace.rows.length, 1);
  await assert.rejects(db.query("update public.events set workspace_id = $1 where id = $2", [workspace, existingEvent]), { code: "42501" });
});
