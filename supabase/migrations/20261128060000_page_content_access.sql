begin;

-- Extend the existing workspace-owned pages without replacing tables or rows.
alter table public.pages add column if not exists content text not null default '';
alter table public.pages add column if not exists template_key text;

-- Keep legacy titles untouched; enforce the limits for new and edited pages.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.pages'::regclass and conname = 'pages_title_length') then
    alter table public.pages add constraint pages_title_length
      check (char_length(btrim(title)) between 1 and 200) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.pages'::regclass and conname = 'pages_content_length') then
    alter table public.pages add constraint pages_content_length check (char_length(content) <= 50000);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.pages'::regclass and conname = 'pages_template_key') then
    alter table public.pages add constraint pages_template_key
      check (template_key in ('company-research', 'self-analysis', 'interview-prep', 'es-self-pr', 'es-experience', 'es-motivation'));
  end if;
end;
$$;

create index if not exists pages_workspace_updated_idx on public.pages(workspace_id, updated_at desc);
alter table public.pages enable row level security;
revoke all on public.pages from public, anon, authenticated;
grant select on public.pages to authenticated;
grant select on public.workspaces to authenticated;
grant insert (workspace_id, title, content, template_key) on public.pages to authenticated;
grant update (title, content) on public.pages to authenticated;

drop policy if exists "Users can manage own pages" on public.pages;
create policy "Users can manage own pages" on public.pages for all to authenticated
using (
  exists (select 1 from public.workspaces w
    where w.id = pages.workspace_id and w.user_id = (select auth.uid()))
)
with check (
  exists (select 1 from public.workspaces w
    where w.id = pages.workspace_id and w.user_id = (select auth.uid()))
);

-- Reuse the MVP touch_pages_updated_at trigger for timestamps.
commit;
