-- Read-only deployment check for Issue #9. Every row should be true.
with required_policies(table_name, policy_name) as (
  values
    ('events', 'Users can manage own events'),
    ('workspaces', 'Users can manage own workspaces'),
    ('companies', 'Users can manage own companies')
), required_columns(table_name, privilege, column_names) as (
  values
    ('events', 'SELECT', array['id', 'title', 'event_type', 'start_at', 'end_at', 'related_company_id']),
    ('events', 'INSERT', array['workspace_id', 'title', 'event_type', 'start_at', 'end_at', 'related_company_id']),
    ('events', 'UPDATE', array['title', 'event_type', 'start_at', 'end_at', 'related_company_id']),
    ('workspaces', 'SELECT', array['id', 'user_id', 'created_at']),
    ('workspaces', 'INSERT', array['user_id', 'name']),
    ('companies', 'SELECT', array['id', 'user_id', 'company_name'])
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
      has_column_privilege(
        to_regrole('authenticated'), a.attrelid, a.attnum, privilege
      ), false
    ))
    from unnest(column_names) as required(column_name)
    left join pg_attribute a
      on a.attrelid = to_regclass('public.' || table_name)
      and a.attname = required.column_name
      and a.attnum > 0
      and not a.attisdropped
  )
  from required_columns
  union all
  select 'events_authenticated_delete', coalesce(
    has_table_privilege(to_regrole('authenticated'), to_regclass('public.events'), 'DELETE'), false
  )
)
select check_name, ok from checks order by check_name;
