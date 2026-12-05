-- Read-only deployment check for the selection board. Every row should be true.
with required_policies(table_name, policy_name) as (
  values
    ('companies', 'Users can manage own companies'),
    ('workspaces', 'Users can manage own workspaces')
), required_columns(table_name, privilege, column_names) as (
  values
    ('companies', 'SELECT', array['id', 'user_id', 'workspace_id', 'company_name', 'industry', 'industry_category', 'motivation_level', 'memo', 'selection_status', 'created_at', 'updated_at']),
    ('companies', 'INSERT', array['user_id', 'company_name', 'industry', 'industry_category', 'motivation_level', 'memo', 'selection_status']),
    ('companies', 'UPDATE', array['company_name', 'industry', 'industry_category', 'motivation_level', 'memo', 'selection_status']),
    ('workspaces', 'SELECT', array['id', 'user_id'])
), checks(check_name, ok) as (
  select table_name || '_ownership_rls', exists (
    select 1 from pg_tables t
    join pg_policies p on p.schemaname = t.schemaname and p.tablename = t.tablename
    where t.schemaname = 'public'
      and t.tablename = required_policies.table_name
      and t.rowsecurity
      and p.policyname = required_policies.policy_name
      and p.cmd = 'ALL'
      and p.qual is not null
      and p.with_check is not null
  )
  from required_policies
  union all
  select table_name || '_authenticated_' || lower(privilege), (
    select bool_and(coalesce(
      has_column_privilege(to_regrole('authenticated'), a.attrelid, a.attnum, privilege),
      false
    ))
    from unnest(column_names) as required(column_name)
    left join pg_attribute a on a.attrelid = to_regclass('public.' || table_name)
      and a.attname = required.column_name and a.attnum > 0 and not a.attisdropped
  )
  from required_columns
  union all
  select 'companies_selection_status_constraint', exists (
    select 1 from pg_constraint
    where conrelid = to_regclass('public.companies')
      and conname = 'companies_selection_status_allowed' and contype = 'c' and convalidated
  )
  union all
  select 'companies_updated_at_trigger', exists (
    select 1 from pg_trigger
    where tgrelid = to_regclass('public.companies')
      and tgname = 'touch_companies_updated_at' and tgenabled in ('O', 'A') and tgtype = 19
      and tgfoid = to_regprocedure('public.touch_updated_at()')
  )
)
select check_name, ok from checks order by check_name;
