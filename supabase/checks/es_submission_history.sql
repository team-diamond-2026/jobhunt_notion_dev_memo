-- Read-only catalog check for #61. Every row should be true after migration.
with target as (
  select to_regclass('public.es_submissions') as oid
), checks(check_name, ok) as (
  select 'table_exists', oid is not null from target
  union all
  select 'rls_enabled', coalesce((select relrowsecurity from pg_class, target where pg_class.oid = target.oid), false)
  union all
  select 'owner_policies', (select count(*) = 3 from pg_policy, target
    where polrelid = target.oid and polcmd in ('r', 'a', 'w')
      and pg_get_expr(polqual, polrelid) is not distinct from
        case when polcmd = 'a' then null else '(user_id = auth.uid())' end
      and pg_get_expr(polwithcheck, polrelid) is not distinct from
        case when polcmd = 'r' then null else '(user_id = auth.uid())' end)
  union all
  select 'snapshot_insert_trigger', exists (
    select 1 from pg_trigger, target where tgrelid = target.oid
      and tgname = 'capture_es_submission_before_insert' and tgtype = 7
      and tgenabled in ('O', 'A') and tgfoid = to_regprocedure('public.capture_es_submission()'))
  union all
  select 'capture_uses_invoker', exists (
    select 1 from pg_proc where oid = to_regprocedure('public.capture_es_submission()') and not prosecdef)
  union all
  select 'authenticated_read_and_input_columns', coalesce((select
    has_table_privilege('authenticated', oid, 'SELECT')
    and has_column_privilege('authenticated', oid, 'document_id', 'INSERT')
    and has_column_privilege('authenticated', oid, 'source_version', 'INSERT')
    and has_column_privilege('authenticated', oid, 'submitted_at', 'INSERT')
    and has_column_privilege('authenticated', oid, 'submitted_at', 'UPDATE')
    from target), false)
  union all
  select 'snapshot_columns_immutable', not exists (
    select 1 from pg_attribute a, target where a.attrelid = target.oid
      and a.attnum > 0 and not a.attisdropped and a.attname <> 'submitted_at'
      and (has_column_privilege('authenticated', target.oid, a.attnum, 'UPDATE')
        or (a.attname not in ('document_id', 'source_version')
          and has_column_privilege('authenticated', target.oid, a.attnum, 'INSERT'))))
  union all
  select 'no_anon_or_destructive_access', coalesce((select
    not has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    and not has_table_privilege('authenticated', oid, 'DELETE,TRUNCATE')
    from target), false)
)
select check_name, ok from checks order by check_name;
