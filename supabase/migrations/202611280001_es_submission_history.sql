-- One immutable document snapshot per submission, not per edit.
create table public.es_submissions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.es_documents(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  submitted_at timestamptz not null check (isfinite(submitted_at)),
  -- Historical identifiers/names deliberately do not follow company edits.
  company_id uuid not null,
  company_name text not null,
  source_version integer not null check (source_version >= 1),
  title text not null,
  doc_type text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create index idx_es_submissions_document_timeline
  on public.es_submissions(document_id, submitted_at desc, created_at desc, id desc);
create index idx_es_submissions_user_id on public.es_submissions(user_id);

create function public.capture_es_submission()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  source record;
begin
  -- RLS applies to both reads. Locks serialize snapshot capture with edits,
  -- reassignment/deletion, and destination renames until the insert commits.
  select d.*, c.user_id as owner_id, c.company_name as destination
    into source
    from public.es_documents d
    join public.companies c on c.id = d.company_id
   where d.id = new.document_id and c.user_id = auth.uid()
   for share of d, c;

  if not found then
    raise exception 'ES document not available' using errcode = '42501';
  end if;
  if new.source_version is distinct from source.version then
    raise exception 'ES version changed; reload before submitting' using errcode = '40001';
  end if;
  if source.content !~ '[^[:space:]]' then
    raise exception 'ES content is required for submission' using errcode = '22023';
  end if;

  -- Never trust snapshot contents or ownership supplied by an API caller.
  new.user_id = source.owner_id;
  new.company_id = source.company_id;
  new.company_name = source.destination;
  new.title = source.title;
  new.doc_type = source.doc_type;
  new.content = source.content;
  new.created_at = now();
  return new;
end;
$$;

create trigger capture_es_submission_before_insert
before insert on public.es_submissions
for each row execute function public.capture_es_submission();

alter table public.es_submissions enable row level security;
create policy "Users can read own ES submissions"
on public.es_submissions for select to authenticated
using (user_id = auth.uid());
create policy "Users can insert own ES submissions"
on public.es_submissions for insert to authenticated
with check (user_id = auth.uid());
create policy "Users can correct own ES submission dates"
on public.es_submissions for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Snapshot data is immutable through the authenticated API. Only a mistaken
-- submission timestamp may be corrected by its owner. No standalone deletion.
revoke all on public.es_submissions from public, anon, authenticated;
grant select on public.es_submissions to authenticated;
grant insert (document_id, source_version, submitted_at) on public.es_submissions to authenticated;
grant update (submitted_at) on public.es_submissions to authenticated;
