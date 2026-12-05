import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const company = "00000000-0000-0000-0000-000000000008";
const otherCompany = "00000000-0000-0000-0000-000000000009";
const documentId = "00000000-0000-0000-0000-000000000061";
let db: PGlite;
async function asUser(id: string) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("set role authenticated");
}
async function capture(version = 1) {
  return db.query<{ id: string }>(`insert into es_submissions(document_id, source_version, submitted_at)
    values ($1, $2, '2026-11-28T12:30:00+09:00') returning id`, [documentId, version]);
}

describe("提出版の実SQL・RLS・権限", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now());
    `);
    for (const file of ["202606270001_mvp_schema_and_rls.sql", "202610170001_es_document_versioning.sql", "202611140001_es_document_authenticated_access.sql"]) {
      const sql = await readFile(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8");
      await db.exec(sql.replace('create extension if not exists "pgcrypto";', ""));
    }
    await db.exec("grant select, insert, update, delete on users, workspaces, companies to authenticated");
    // Simulate Supabase projects with permissive default table grants too.
    await db.exec("alter default privileges in schema public grant all on tables to anon, authenticated");
    await db.exec(await readFile(new URL("../../../supabase/migrations/20261205060000_es_submission_history.sql", import.meta.url), "utf8"));
    await db.query("insert into auth.users(id) values ($1), ($2)", [owner, other]);
  }, 30_000);
  afterAll(async () => { await db?.close(); });
  beforeEach(async () => {
    await db.exec("reset role; truncate companies cascade");
    await db.query("insert into companies(id,user_id,company_name) values ($1,$2,'提出先A'),($3,$4,'他人の企業')", [company, owner, otherCompany, other]);
    await db.query("insert into es_documents(id,company_id,title,doc_type,content) values ($1,$2,'提出時のタイトル','self_pr',E'提出時の本文\\n2行目')", [documentId, company]);
    await asUser(owner);
  });

  it("本文・version・提出先をDBから一貫して記録し、元ESを更新しない", async () => {
    const before = (await db.query("select * from es_documents where id=$1", [documentId])).rows;
    await capture();
    expect((await db.query("select * from es_documents where id=$1", [documentId])).rows).toEqual(before);
    expect((await db.query("select user_id,company_id,company_name,title,doc_type,content,source_version from es_submissions")).rows).toEqual([
      { user_id: owner, company_id: company, company_name: "提出先A", title: "提出時のタイトル", doc_type: "self_pr", content: "提出時の本文\n2行目", source_version: 1 },
    ]);
  });

  it("本文やタイトル・種別の編集、企業名変更後も過去の提出版は変わらない", async () => {
    await capture();
    const before = (await db.query("select * from es_submissions")).rows;
    await db.query("update es_documents set content='新本文',title='新タイトル',doc_type='other' where id=$1", [documentId]);
    await db.query("update companies set company_name='変更後' where id=$1", [company]);
    expect((await db.query("select * from es_submissions")).rows).toEqual(before);
    await capture(2);
    expect((await db.query("select content,source_version,company_name from es_submissions order by source_version")).rows).toEqual([
      { content: "提出時の本文\n2行目", source_version: 1, company_name: "提出先A" },
      { content: "新本文", source_version: 2, company_name: "変更後" },
    ]);
  });

  it("同じ版を別の提出機会として複数回記録できる", async () => {
    const first = await capture();
    const second = await capture();
    expect(first.rows[0].id).not.toBe(second.rows[0].id);
  });

  it("古い画面のversionと空本文は拒否し、履歴を追加しない", async () => {
    await expect(capture(2)).rejects.toThrow(/version changed/);
    await db.query("update es_documents set content=E' \\n\\t ' where id=$1", [documentId]);
    await expect(capture(2)).rejects.toThrow(/content is required/);
    expect((await db.query("select * from es_submissions")).rows).toHaveLength(0);
  });

  it("本人だけが履歴を参照し提出日時を修正でき、他人は取得・更新・作成できない", async () => {
    const id = (await capture()).rows[0].id;
    expect((await db.query("update es_submissions set submitted_at='2026-11-27' where id=$1 returning id", [id])).rows).toHaveLength(1);
    await asUser(other);
    expect((await db.query("select * from es_submissions")).rows).toHaveLength(0);
    expect((await db.query("update es_submissions set submitted_at='2026-11-26' where id=$1 returning id", [id])).rows).toHaveLength(0);
    await expect(capture()).rejects.toThrow(/not available/);
    await asUser(owner);
    expect((await db.query("select id from es_submissions")).rows).toEqual([{ id }]);
  });

  it("本文・所有者・versionの偽造、提出版の書換え・単独削除・TRUNCATEを拒否する", async () => {
    const id = (await capture()).rows[0].id;
    for (const assignment of ["content='改ざん'", "user_id=null", "source_version=99", "company_name='偽装'", "document_id=null", "title='改ざん'", "created_at=now()"] ) {
      await expect(db.query(`update es_submissions set ${assignment} where id=$1`, [id])).rejects.toThrow(/permission denied/);
    }
    await expect(db.query("insert into es_submissions(document_id,source_version,submitted_at,content) values ($1,1,now(),'偽装')", [documentId])).rejects.toThrow(/permission denied/);
    await expect(db.query("delete from es_submissions where id=$1", [id])).rejects.toThrow(/permission denied/);
    await expect(db.exec("truncate es_submissions")).rejects.toThrow(/permission denied/);
  });

  it("未ログインのauthenticated・anonには作成・読取を許可しない", async () => {
    await capture();
    await asUser("");
    expect((await db.query("select * from es_submissions")).rows).toHaveLength(0);
    await expect(capture()).rejects.toThrow(/not available/);
    await db.exec("reset role; set role anon");
    await expect(db.query("select * from es_submissions")).rejects.toThrow(/permission denied/);
    await expect(capture()).rejects.toThrow(/permission denied/);
  });

  it("ESの紐付け先を変更しても履歴を保持し、元企業の削除でも消えない", async () => {
    await capture();
    await db.query("insert into companies(id,user_id,company_name) values ('00000000-0000-0000-0000-00000000000a',$1,'提出先B')", [owner]);
    await db.query("update es_documents set company_id='00000000-0000-0000-0000-00000000000a' where id=$1", [documentId]);
    await db.query("delete from companies where id=$1", [company]);
    expect((await db.query("select company_name,company_id from es_submissions")).rows).toEqual([{ company_name: "提出先A", company_id: company }]);
  });

  it("ES削除では関連する提出版も削除する", async () => {
    await capture();
    await db.query("delete from es_documents where id=$1", [documentId]);
    expect((await db.query("select * from es_submissions")).rows).toHaveLength(0);
  });

  it("対象環境用の読取専用チェックが全項目trueになる", async () => {
    const sql = await readFile(new URL("../../../supabase/checks/es_submission_history.sql", import.meta.url), "utf8");
    const { rows } = await db.query<{ check_name: string; ok: boolean }>(sql);
    expect(rows).toHaveLength(8);
    expect(rows.filter((row) => !row.ok)).toEqual([]);
  });
});
