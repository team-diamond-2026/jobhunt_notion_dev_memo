import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const OWNER = "00000000-0000-0000-0000-000000000001";

function migration(name) {
  return readFileSync(
    new URL(`../../supabase/migrations/${name}`, import.meta.url),
    "utf8",
  );
}

test("企業登録の修復RPCはusers.idへauth UUIDを再挿入しない", async (t) => {
  const repairMigration = migration("202612050001_repair_company_registration.sql");
  assert.doesNotMatch(
    repairMigration,
    /insert into public\.users \(id\)[\s\S]*?current_user_id/,
  );
  assert.doesNotMatch(
    repairMigration,
    /insert into public\.users \(id\)[\s\S]*?new\.user_id/,
  );

  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon noinherit;
    create role authenticated noinherit;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb default '{}',
      created_at timestamptz default now()
    );
  `);
  await db.exec(
    migration("202606270001_mvp_schema_and_rls.sql")
      .replace('create extension if not exists "pgcrypto";', ""),
  );
  await db.exec(migration("202610030001_add_industry_category.sql"));
  await db.exec(`
    grant usage on schema public, auth to authenticated;
    grant select, insert, update, delete on public.users, public.workspaces,
      public.companies, public.tasks to authenticated;
    insert into auth.users (id, email) values ('${OWNER}', 'owner@example.test');
  `);
  await db.exec(repairMigration);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [OWNER]);
  await db.exec("set role authenticated");

  const result = (await db.query(`
    select public.create_company(
      '修復後の企業', null, 'IT', 3, '未応募', '登録できる'
    ) as id
  `)).rows[0];

  assert.match(result.id, /^[0-9a-f-]{36}$/);
  assert.equal(
    (await db.query("select company_name from public.companies where id = $1", [result.id])).rows[0].company_name,
    "修復後の企業",
  );
});
