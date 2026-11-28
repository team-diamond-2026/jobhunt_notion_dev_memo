-- Explicit Data API permissions for the calendar on projects without automatic grants.
do $$
begin
  if exists (
    select 1
    from (values
      ('events', 'Users can manage own events'),
      ('workspaces', 'Users can manage own workspaces'),
      ('companies', 'Users can manage own companies')
    ) as required(table_name, policy_name)
    where not exists (
      select 1
      from pg_tables t
      join pg_policies p on p.schemaname = t.schemaname and p.tablename = t.tablename
      where t.schemaname = 'public'
        and t.tablename = required.table_name
        and t.rowsecurity
        and p.policyname = required.policy_name
        and p.cmd = 'ALL'
        and p.qual is not null
        and p.with_check is not null
    )
  ) then
    raise exception 'Apply the MVP ownership policies and enable RLS before granting calendar access';
  end if;
end;
$$;

grant select, delete on table public.events to authenticated;
grant insert (workspace_id, title, event_type, start_at, end_at, related_company_id)
  on public.events to authenticated;
grant update (title, event_type, start_at, end_at, related_company_id)
  on public.events to authenticated;

grant select (id, user_id, created_at), insert (user_id, name)
  on public.workspaces to authenticated;
grant select (id, user_id, company_name)
  on public.companies to authenticated;
