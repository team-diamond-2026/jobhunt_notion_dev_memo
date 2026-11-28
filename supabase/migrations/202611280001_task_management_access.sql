begin;

-- Reuse the existing workspace-owned tasks and timestamp schema.
revoke all on public.tasks from public, anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
alter table public.tasks enable row level security;

drop policy if exists "Users can manage own tasks" on public.tasks;
create policy "Users can manage own tasks" on public.tasks for all to authenticated
using (
  exists (select 1 from public.workspaces w
    where w.id = tasks.workspace_id and w.user_id = (select auth.uid()))
)
with check (
  exists (select 1 from public.workspaces w
    where w.id = tasks.workspace_id and w.user_id = (select auth.uid()))
  and (related_company_id is null or exists (
    select 1 from public.companies c
    where c.id = tasks.related_company_id and c.workspace_id = tasks.workspace_id
      and c.user_id = (select auth.uid())
  ))
);

create index if not exists tasks_workspace_due_idx on public.tasks(workspace_id, due_date);
create index if not exists tasks_related_company_idx on public.tasks(related_company_id);

commit;
