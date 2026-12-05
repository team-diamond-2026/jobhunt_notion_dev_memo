-- Keep the board and company forms usable when Data API grants are opt-in.
do $$
begin
  if exists (
    select 1
    from (values
      ('companies', 'Users can manage own companies'),
      ('workspaces', 'Users can manage own workspaces')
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
    raise exception 'Apply the MVP ownership policies and enable RLS before granting selection access';
  end if;
end;
$$;

-- Company detail and edit currently read the full owned row.
grant select on public.companies to authenticated;
grant insert (user_id, company_name, industry_category, industry, motivation_level, selection_status, memo)
  on public.companies to authenticated;
grant update (company_name, industry_category, industry, motivation_level, selection_status, memo)
  on public.companies to authenticated;

-- The companies write policy reads workspace ownership.
grant select (id, user_id) on public.workspaces to authenticated;
