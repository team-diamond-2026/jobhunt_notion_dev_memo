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

test("企業登録の修復RPCはbigintのusers.id環境で既存利用者を再利用する", async (t) => {
  const repairMigration = migration("202612050001_repair_company_registration.sql");
  assert.doesNotMatch(repairMigration, /insert into public\.users \(id\)[\s\S]*?current_user_id/);
  assert.doesNotMatch(repairMigration, /insert into public\.users \(id\)[\s\S]*?new\.user_id/);

  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon noinherit;
    create role authenticated noinherit;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
    create table public.users (
      id bigint primary key,
      auth_user_id uuid not null unique,
      created_at timestamptz default now()
    );
    create table public.workspaces (
      id uuid primary key default md5(random()::text || clock_timestamp()::text)::uuid,
      user_id uuid not null,
      name text not null,
      created_at timestamptz default now()
    );
    create table public.companies (
      id uuid primary key default md5(random()::text || clock_timestamp()::text)::uuid,
      user_id uuid not null,
      workspace_id uuid,
      company_name text not null,
      industry_category text,
      industry text,
      motivation_level integer not null default 0,
      selection_status text not null default '未応募',
      memo text,
      created_at timestamptz default now(),
      updated_at timestamptz default now()
    );
    create table public.tasks (
      id uuid primary key default md5(random()::text || clock_timestamp()::text)::uuid,
      workspace_id uuid not null,
      title text not null,
      due_date timestamptz,
      status text not null default 'todo',
      priority text not null default 'medium',
      related_company_id uuid,
      created_at timestamptz default now(),
      updated_at timestamptz default now()
    );
    insert into auth.users (id, email) values ('${OWNER}', 'owner@example.test');
    insert into public.users (id, auth_user_id) values (1, '${OWNER}');
    insert into public.workspaces (user_id, name) values ('${OWNER}', '既存ワークスペース');

    create function public.create_company(
      p_company_name text, p_industry_category text, p_industry text,
      p_motivation_level integer, p_selection_status text, p_memo text
    ) returns uuid language plpgsql as $$
    declare current_user_id uuid := auth.uid();
    begin
      insert into public.users (id) values (current_user_id);
      return null;
    end;
    $$;

    create function public.create_company_with_deadline(
      p_company_name text, p_industry_category text, p_industry text,
      p_motivation_level integer, p_selection_status text, p_memo text,
      p_deadline_title text, p_deadline_due_date timestamptz, p_deadline_priority text
    ) returns uuid language plpgsql as $$
    declare current_user_id uuid := auth.uid();
    begin
      insert into public.users (id) values (current_user_id);
      return null;
    end;
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    grant insert on public.users to authenticated;
    grant select on public.companies, public.tasks to authenticated;
  `);

  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [OWNER]);
  await db.exec("set role authenticated");
  for (const sql of [
    `select public.create_company('修復前の企業', null, 'IT', 3, '未応募', '失敗する')`,
    `select public.create_company_with_deadline(
      '修復前の締切付き企業', null, 'IT', 3, '未応募', '失敗する',
      '修復前の締切', '2026-12-10T00:00:00+09:00', 'high'
    )`,
  ]) {
    await assert.rejects(db.query(sql), (error) => error.code === "42804");
  }

  await db.exec("set role postgres");
  await db.exec(repairMigration);
  await db.exec("set role authenticated");
  const companyWithoutDeadline = (await db.query(`
    select public.create_company('修復後の企業', null, 'IT', 3, '未応募', '登録できる') as id
  `)).rows[0].id;
  const companyWithDeadline = (await db.query(`
    select public.create_company_with_deadline(
      '修復後の締切付き企業', null, 'IT', 4, '未応募', '登録できる',
      '応募締切', '2026-12-10T00:00:00+09:00', 'high'
    ) as id
  `)).rows[0].id;

  const companies = await db.query(
    "select company_name from public.companies where id in ($1, $2) order by company_name",
    [companyWithoutDeadline, companyWithDeadline],
  );
  assert.deepEqual(companies.rows.map((row) => row.company_name), ["修復後の企業", "修復後の締切付き企業"]);

  const tasks = await db.query(
    "select related_company_id, due_date from public.tasks where related_company_id in ($1, $2)",
    [companyWithoutDeadline, companyWithDeadline],
  );
  assert.equal(tasks.rows.length, 1);
  assert.equal(tasks.rows[0].related_company_id, companyWithDeadline);
  assert.equal(tasks.rows[0].due_date.toISOString(), "2026-12-09T15:00:00.000Z");
});
