-- Repair company registration for projects whose base migrations were applied
-- manually and therefore do not contain the workspace defaulting trigger.

create or replace function public.ensure_default_workspace_for_user(target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  workspace_id uuid;
begin
  select id into workspace_id
    from public.workspaces
   where user_id = target_user_id
   order by created_at asc
   limit 1;

  if workspace_id is null then
    insert into public.workspaces (user_id, name)
    values (target_user_id, 'Default workspace')
    returning id into workspace_id;
  end if;

  return workspace_id;
end;
$$;

create or replace function public.prepare_company_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  workspace_owner uuid;
begin
  new.user_id = coalesce(new.user_id, auth.uid());

  if new.user_id is null then
    raise exception 'companies.user_id is required';
  end if;

  insert into public.users (id)
  values (new.user_id)
  on conflict (id) do nothing;

  if new.workspace_id is null then
    new.workspace_id = public.ensure_default_workspace_for_user(new.user_id);
  end if;

  select user_id into workspace_owner
    from public.workspaces
   where id = new.workspace_id;

  if workspace_owner is null or workspace_owner <> new.user_id then
    raise exception 'company workspace does not belong to company user';
  end if;

  return new;
end;
$$;

drop trigger if exists prepare_company_defaults_before_write on public.companies;
create trigger prepare_company_defaults_before_write
before insert or update on public.companies
for each row execute function public.prepare_company_defaults();

create or replace function public.create_company(
  p_company_name text,
  p_industry_category text,
  p_industry text,
  p_motivation_level integer,
  p_selection_status text,
  p_memo text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  company_workspace_id uuid;
  created_company_id uuid;
begin
  if current_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  insert into public.users (id)
  values (current_user_id)
  on conflict (id) do nothing;

  company_workspace_id := public.ensure_default_workspace_for_user(current_user_id);

  insert into public.companies (
    user_id, workspace_id, company_name, industry_category, industry,
    motivation_level, selection_status, memo
  )
  values (
    current_user_id, company_workspace_id, p_company_name, p_industry_category,
    p_industry, p_motivation_level, p_selection_status, p_memo
  )
  returning id into created_company_id;

  return created_company_id;
end;
$$;

revoke all on function public.create_company(text, text, text, integer, text, text)
  from public, anon;
grant execute on function public.create_company(text, text, text, integer, text, text)
  to authenticated;

-- Keep RPC access working if an existing database has an equivalent function
-- with a slightly different timestamp or legacy argument type.
do $$
declare
  function_signature text;
begin
  for function_signature in
    select p.oid::regprocedure::text
      from pg_proc as p
      join pg_namespace as n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('create_company', 'create_company_with_deadline')
  loop
    execute format('grant execute on function %s to authenticated', function_signature);
  end loop;
end;
$$;

insert into public.workspaces (user_id, name)
select users.id, 'Default workspace'
  from public.users as users
 where not exists (
   select 1 from public.workspaces
    where workspaces.user_id = users.id
 );

create or replace function public.create_company_with_deadline(
  p_company_name text,
  p_industry_category text,
  p_industry text,
  p_motivation_level integer,
  p_selection_status text,
  p_memo text,
  p_deadline_title text,
  p_deadline_due_date timestamptz,
  p_deadline_priority text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  company_workspace_id uuid;
  created_company_id uuid;
begin
  if current_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  insert into public.companies (
    user_id, company_name, industry_category, industry,
    motivation_level, selection_status, memo
  )
  values (
    current_user_id, p_company_name, p_industry_category, p_industry,
    p_motivation_level, p_selection_status, p_memo
  )
  returning id, workspace_id into created_company_id, company_workspace_id;

  insert into public.tasks (
    workspace_id, title, due_date, status, priority, related_company_id
  )
  values (
    company_workspace_id, p_deadline_title, p_deadline_due_date,
    'todo', p_deadline_priority, created_company_id
  );

  return created_company_id;
end;
$$;

revoke all on function public.create_company_with_deadline(
  text, text, text, integer, text, text, text, timestamptz, text
) from public, anon;

grant execute on function public.create_company_with_deadline(
  text, text, text, integer, text, text, text, timestamptz, text
) to authenticated;
